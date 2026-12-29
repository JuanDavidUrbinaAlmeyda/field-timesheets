import { ACTIVITIES, assigned, gaps, STEP, worked, type ActivityId, type Change, type DecisionBody, type HoursChange, type OfficeBody, type Outcome, type Role, type Sheet, type SheetEvent, type State } from '@demo/shared';
import { and, asc, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Visitor } from './auth.ts';
import type { Db } from './db.ts';
import { UserError } from './errors.ts';
import { SAMPLES } from './samples.ts';
import { changes, entries, events, sandboxes, sheets, users, type EventData } from './schema.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type SheetRow = typeof sheets.$inferSelect;

const COORDINATOR = 'Elena Ruiz';

export async function createSandbox(db: Db) {
  await db.delete(sandboxes).where(lt(sandboxes.createdAt, sql`now() - interval '24 hours'`));
  return db.transaction(async (tx) => {
    const [sandbox] = await tx.insert(sandboxes).values({}).returning();
    await seed(tx, sandbox!.id);
    return sandbox!;
  });
}

export async function findSandbox(db: Db, id: string) {
  const [sandbox] = await db.select().from(sandboxes).where(eq(sandboxes.id, id));
  return sandbox;
}

export async function resetSandbox(db: Db, { sandboxId }: Visitor) {
  await db.transaction(async (tx) => {
    await tx.delete(sheets).where(eq(sheets.sandboxId, sandboxId));
    await seed(tx, sandboxId);
  });
}

async function seed(tx: Tx, sandboxId: string) {
  const ids = new Map((await tx.select({ id: users.id, name: users.name }).from(users)).map((u) => [u.name, u.id]));
  const rows = await tx
    .insert(sheets)
    .values(SAMPLES.map(({ lead, crew, day, project, status, note }) => ({ sandboxId, leadId: ids.get(lead)!, day, project, status, note: note ?? null, people: crew.map(([person]) => person) })))
    .returning({ id: sheets.id });
  const hours: (typeof entries.$inferInsert)[] = [];
  const log: (typeof events.$inferInsert)[] = [];
  SAMPLES.forEach(({ lead, day, crew, status, note }, i) => {
    const sheetId = rows[i]!.id;
    for (const [person, typed] of crew) for (const [activityId, h] of Object.entries(typed)) hours.push({ sheetId, personId: person.id, activityId: activityId as ActivityId, minutes: h * 60, by: lead });
    const add = (kind: (typeof events.$inferInsert)['kind'], actor: string, time: string, data: EventData = {}) => log.push({ sheetId, kind, actor, data, createdAt: new Date(`${day}T${time}Z`) });
    add('opened', lead, '12:05:00');
    if (status !== 'open' || note) add('sent', lead, '21:48:00');
    if (note) add('returned', COORDINATOR, '22:31:00', { note });
    if (status === 'approved') add('approved', COORDINATOR, '22:20:00');
  });
  await tx.insert(entries).values(hours);
  await tx.insert(events).values(log);
}

/** A lead sees their own sheets. The coordinator sees everyone's. */
const visibleTo = ({ user, sandboxId }: Visitor) => and(eq(sheets.sandboxId, sandboxId), user.role === 'lead' ? eq(sheets.leadId, user.id) : undefined);

export async function getState(db: Db, visitor: Visitor): Promise<State> {
  const { email, name, role } = visitor.user;
  // One snapshot for the three queries, so a sheet never comes with the entries of another moment.
  return db.transaction(
    async (tx) => {
      const rows = await tx.select({ sheet: sheets, lead: users.name }).from(sheets).innerJoin(users, eq(users.id, sheets.leadId)).where(visibleTo(visitor)).orderBy(desc(sheets.day), asc(users.name));
      const ids = rows.map((r) => r.sheet.id);
      const entryRows = await tx.select().from(entries).where(inArray(entries.sheetId, ids));
      const eventRows = await tx.select().from(events).where(inArray(events.sheetId, ids)).orderBy(asc(events.id));
      return {
        user: { email, name, role },
        sandbox: visitor.sandboxId,
        sheets: rows.map(({ sheet: { sandboxId: _, leadId: __, ...sheet }, lead }): Sheet => ({
          ...sheet,
          lead,
          entries: entryRows.filter((e) => e.sheetId === sheet.id).map(({ sheetId: _, ...e }) => e),
          events: eventRows.filter((e) => e.sheetId === sheet.id).map((e) => ({ id: String(e.id), at: e.createdAt.toISOString(), actor: e.actor, typedAt: e.typedAt?.toISOString() ?? null, kind: e.kind, ...e.data }) as SheetEvent),
        })),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}

export function requireRole({ user }: Visitor, role: Role) {
  if (user.role !== role) throw new UserError(403, 'not_allowed');
}

/** Everything that changes a sheet locks its row first, so two requests are handled one after the other. */
async function lockSheet(tx: Tx, visitor: Visitor, id: string): Promise<SheetRow | undefined> {
  const [row] = await tx.select().from(sheets).where(and(eq(sheets.id, id), visibleTo(visitor))).for('update');
  return row;
}

const entriesOf = (tx: Tx, sheetId: string) => tx.select().from(entries).where(eq(entries.sheetId, sheetId));

async function writeEntry(tx: Tx, sheet: SheetRow, change: { personId: string; activityId: ActivityId; minutes: number }, from: number, by: string, more: { settled?: boolean; typedAt?: Date } = {}) {
  const [row] = await tx
    .insert(entries)
    .values({ sheetId: sheet.id, personId: change.personId, activityId: change.activityId, minutes: change.minutes, by })
    .onConflictDoUpdate({ target: [entries.sheetId, entries.personId, entries.activityId], set: { minutes: change.minutes, by, version: sql`${entries.version} + 1` } })
    .returning({ version: entries.version });
  const person = sheet.people.find((p) => p.id === change.personId)!.name;
  await tx.insert(events).values({ sheetId: sheet.id, actor: by, kind: 'changed', typedAt: more.typedAt ?? null, data: { person, activityId: change.activityId, from, to: change.minutes, settled: more.settled ?? false } });
  return row!.version;
}

async function applyHours(tx: Tx, visitor: Visitor, sheet: SheetRow, change: HoursChange, stuck: boolean): Promise<Outcome> {
  const { id, base, minutes } = change;
  if (sheet.status !== 'open') return { id, outcome: 'rejected', reason: 'closed' };
  if (!sheet.people.some((p) => p.id === change.personId)) return { id, outcome: 'rejected', reason: 'not_found' };
  const [current] = await tx.select().from(entries).where(and(eq(entries.sheetId, sheet.id), eq(entries.personId, change.personId), eq(entries.activityId, change.activityId)));
  if ((current?.version ?? 0) !== base) {
    // Two people who typed the same thing agree.
    if (current?.minutes === minutes) return { id, outcome: 'saved', version: current.version };
    const { sheetId: _, ...theirs } = current ?? { sheetId: '', personId: change.personId, activityId: change.activityId, minutes: 0, version: 0, by: '' };
    return { id, outcome: 'conflict', theirs };
  }
  if (stuck) return { id, outcome: 'held' };
  return { id, outcome: 'saved', version: await writeEntry(tx, sheet, change, current?.minutes ?? 0, visitor.user.name, { settled: change.settled, typedAt: new Date(change.typedAt) }) };
}

async function applySend(tx: Tx, visitor: Visitor, sheet: SheetRow, change: Change): Promise<Outcome> {
  const { id } = change;
  if (sheet.status !== 'open') return { id, outcome: 'rejected', reason: 'closed' };
  if (gaps({ people: sheet.people, entries: await entriesOf(tx, sheet.id) }).length) return { id, outcome: 'rejected', reason: 'hours_off' };
  await tx.update(sheets).set({ status: 'sent', note: null }).where(eq(sheets.id, sheet.id));
  await tx.insert(events).values({ sheetId: sheet.id, actor: visitor.user.name, kind: 'sent', typedAt: new Date(change.typedAt) });
  return { id, outcome: 'saved', version: 0 };
}

const dayOf = (c: HoursChange) => `${c.sheetId} ${c.personId}`;

/** Whose day has a conflict in this batch. The rest of that day waits with it, so the person chooses between two whole days and not a mix of both. */
async function daysInConflict(db: Db, visitor: Visitor, list: Change[]) {
  const hours = list.filter((c) => c.kind === 'hours');
  if (hours.length < 2) return new Set<string>();
  const [known, done] = await Promise.all([
    db.select().from(entries).where(inArray(entries.sheetId, hours.map((c) => c.sheetId))),
    db.select({ id: changes.id }).from(changes).where(and(eq(changes.sandboxId, visitor.sandboxId), inArray(changes.id, hours.map((c) => c.id)))),
  ]);
  const clash = (c: HoursChange) => {
    const current = known.find((e) => e.sheetId === c.sheetId && e.personId === c.personId && e.activityId === c.activityId);
    return (current?.version ?? 0) !== c.base && current?.minutes !== c.minutes && !done.some((d) => d.id === c.id);
  };
  return new Set(hours.filter(clash).map(dayOf));
}

/**
 * Changes go one by one, each in its own transaction: a conflict stops that person's day and nobody else's.
 * The ID is stored in the same transaction as its effect, so either both happened or neither did.
 */
export async function sync(db: Db, visitor: Visitor, list: Change[]): Promise<Outcome[]> {
  const outcomes: Outcome[] = [];
  const unfinished = new Set<string>();
  const stuck = await daysInConflict(db, visitor, list);
  for (const change of list) {
    if (change.kind === 'send' && unfinished.has(change.sheetId)) {
      outcomes.push({ id: change.id, outcome: 'held' });
      continue;
    }
    const outcome = await db.transaction(async (tx): Promise<Outcome> => {
      const sheet = await lockSheet(tx, visitor, change.sheetId);
      if (!sheet) return { id: change.id, outcome: 'rejected', reason: 'not_found' };
      const [done] = await tx.select().from(changes).where(and(eq(changes.sandboxId, visitor.sandboxId), eq(changes.id, change.id)));
      if (done) return { id: change.id, outcome: 'repeated', version: done.version };
      const result = change.kind === 'hours' ? await applyHours(tx, visitor, sheet, change, stuck.has(dayOf(change))) : await applySend(tx, visitor, sheet, change);
      if (result.outcome === 'saved') await tx.insert(changes).values({ sandboxId: visitor.sandboxId, id: change.id, version: result.version });
      return result;
    });
    if (outcome.outcome !== 'saved' && outcome.outcome !== 'repeated') unfinished.add(change.sheetId);
    outcomes.push(outcome);
  }
  return outcomes;
}

export async function decide(db: Db, visitor: Visitor, sheetId: string, body: DecisionBody) {
  requireRole(visitor, 'coordinator');
  await db.transaction(async (tx) => {
    const sheet = await lockSheet(tx, visitor, sheetId);
    if (!sheet) throw new UserError(404, 'not_found');
    if (sheet.status !== 'sent') throw new UserError(409, 'not_waiting');
    const approved = body.decision === 'approve';
    const note = approved ? null : body.note;
    await tx.update(sheets).set({ status: approved ? 'approved' : 'open', note }).where(eq(sheets.id, sheetId));
    await tx.insert(events).values({ sheetId, actor: visitor.user.name, kind: approved ? 'approved' : 'returned', data: note ? { note } : {} });
  });
}

/** Part of the demo, not of the product: the office corrects one person's hours, so a visitor can meet a conflict without a second device. */
export async function correctAsOffice(db: Db, visitor: Visitor, { sheetId, personId, activityId, typed }: OfficeBody) {
  requireRole(visitor, 'lead');
  await db.transaction(async (tx) => {
    const sheet = await lockSheet(tx, visitor, sheetId);
    const person = sheet?.people.find((p) => p.id === personId);
    if (!sheet || !person) throw new UserError(404, 'not_found');
    if (sheet.status !== 'open') throw new UserError(409, 'closed');
    const total = worked(person);
    const now = new Map((await entriesOf(tx, sheetId)).filter((e) => e.personId === personId).map((e) => [e.activityId, e.minutes]));
    const half = Math.round(total / 2 / STEP) * STEP;
    const minutes = [half, half + 60, half - 60].find((m) => m !== typed && m !== (now.get(activityId) ?? 0))!;
    const rest: ActivityId = activityId === 'cleanup' ? 'concrete' : 'cleanup';
    const next = new Map<ActivityId, number>([[activityId, minutes], [rest, total - minutes]]);
    for (const a of ACTIVITIES) {
      const [from, to] = [now.get(a) ?? 0, next.get(a) ?? 0];
      if (from !== to) await writeEntry(tx, sheet, { personId, activityId: a, minutes: to }, from, COORDINATOR);
    }
    if (assigned(await entriesOf(tx, sheetId), personId) !== total) throw new Error('The office correction doesn’t add up');
  });
}
