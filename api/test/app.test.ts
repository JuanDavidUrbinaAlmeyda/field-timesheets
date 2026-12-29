import { randomUUID } from 'node:crypto';
import { DEMO_PASSWORD, gaps, type ActivityId, type Change, type HoursChange, type State, type SyncAnswer } from '@demo/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { seedPeople } from '../src/auth.ts';
import type { Db } from '../src/db.ts';
import { sandboxes, sessions, users } from '../src/schema.ts';
import { openTestDatabase } from './database.ts';

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await openTestDatabase());
  await seedPeople(db);
});
afterAll(() => close());

let visitors = 0;
const typedAt = '2026-12-17T21:40:00.000Z';
const hours = (sheetId: string, personId: string, activityId: ActivityId, minutes: number, base = 0, more: Partial<HoursChange> = {}): HoursChange => ({ kind: 'hours', id: randomUUID(), sheetId, personId, activityId, minutes, base, settled: false, typedAt, ...more });
const send = (sheetId: string): Change => ({ kind: 'send', id: randomUUID(), sheetId, typedAt });

/** A visitor with their own cookies and address, signed in as Marco. */
async function visitor() {
  const app = buildApp({ db });
  const cookies: Record<string, string> = {};
  const remoteAddress = `10.0.0.${++visitors}`;
  const call = async <T = State>(method: 'GET' | 'POST', url: string, payload?: object) => {
    const response = await app.inject({ method, url: `/api${url}`, remoteAddress, cookies, ...(payload ? { payload } : {}) });
    for (const c of response.cookies) cookies[c.name] = c.value;
    return { status: response.statusCode, body: response.json() as T & { code: string } };
  };
  const as = (name: string, password = DEMO_PASSWORD) => call('POST', '/sign-in', { email: `${name}@northvale.example`, password });
  const { body } = await as('marco');
  const today = body.sheets[0]!;
  return {
    cookies,
    state: body,
    today,
    call,
    as,
    sync: async (...changes: Change[]) => (await call<SyncAnswer>('POST', '/sync', { changes })).body,
    office: (personId: string, activityId: ActivityId, typed: number) => call('POST', '/demo/office', { sheetId: today.id, personId, activityId, typed }),
  };
}
const entry = (state: State, personId: string, activityId: ActivityId) => state.sheets[0]!.entries.find((e) => e.personId === personId && e.activityId === activityId);
/** What is missing today: Rosa needs 8 hours and Luis 8 and a half. */
const complete = (sheetId: string) => [hours(sheetId, 'rosa', 'concrete', 300), hours(sheetId, 'rosa', 'cleanup', 180), hours(sheetId, 'luis', 'rebar', 510)];

describe('the sample data', () => {
  it('gives a lead only their own sheets, with two people to fill in today', async () => {
    const { state, today } = await visitor();
    expect(state.user).toEqual({ email: 'marco@northvale.example', name: 'Marco Silva', role: 'lead' });
    expect(state.sheets.map((s) => [s.day, s.status])).toEqual([['2026-12-17', 'open'], ['2026-12-16', 'open'], ['2026-12-15', 'approved'], ['2026-12-14', 'approved']]);
    expect(gaps(today)).toEqual([{ personId: 'rosa', minutes: 480 }, { personId: 'luis', minutes: 510 }]);
  });

  it('has every sent and approved sheet adding up', async () => {
    const v = await visitor();
    const { body } = await v.as('elena');
    expect(body.sheets.length).toBeGreaterThan(4);
    for (const s of body.sheets.filter((s) => s.status !== 'open')) expect(gaps(s), s.day).toEqual([]);
  });
});

describe('syncing', () => {
  it('saves hours, raises their version and logs what changed', async () => {
    const v = await visitor();
    const { outcomes, state } = await v.sync(hours(v.today.id, 'rosa', 'concrete', 300));
    expect(outcomes).toMatchObject([{ outcome: 'saved', version: 1 }]);
    expect(entry(state, 'rosa', 'concrete')).toMatchObject({ minutes: 300, version: 1, by: 'Marco Silva' });
    expect(state.sheets[0]!.events.at(-1)).toMatchObject({ kind: 'changed', actor: 'Marco Silva', person: 'Rosa Medina', activityId: 'concrete', from: 0, to: 300, settled: false, typedAt });
  });

  it('counts a repeated change once', async () => {
    const v = await visitor();
    const change = hours(v.today.id, 'rosa', 'concrete', 300);
    await v.sync(change);
    const { outcomes, state } = await v.sync(change);
    expect(outcomes).toEqual([{ id: change.id, outcome: 'repeated', version: 1 }]);
    expect(entry(state, 'rosa', 'concrete')).toMatchObject({ minutes: 300, version: 1 });
    expect(state.sheets[0]!.events.filter((e) => e.kind === 'changed' && e.person === 'Rosa Medina')).toHaveLength(1);
  });

  it('counts it once even when both copies arrive together', async () => {
    const v = await visitor();
    const change = hours(v.today.id, 'rosa', 'concrete', 300);
    const answers = await Promise.all([v.sync(change), v.sync(change), v.sync(change)]);
    expect(answers.map((a) => a.outcomes[0]!.outcome).sort()).toEqual(['repeated', 'repeated', 'saved']);
  });

  it('stops when someone else changed the same entry, and changes nothing', async () => {
    const v = await visitor();
    await v.office('rosa', 'concrete', 300);
    const { outcomes, state } = await v.sync(hours(v.today.id, 'rosa', 'concrete', 300));
    const office = entry(state, 'rosa', 'concrete')!;
    expect(outcomes).toMatchObject([{ outcome: 'conflict', theirs: { minutes: office.minutes, version: 1, by: 'Elena Ruiz' } }]);
    expect(office.minutes).not.toBe(300);
  });

  it('accepts the person’s choice after a conflict, and says so in the history', async () => {
    const v = await visitor();
    await v.office('rosa', 'concrete', 300);
    const { outcomes, state } = await v.sync(hours(v.today.id, 'rosa', 'concrete', 300, 1, { settled: true }));
    expect(outcomes).toMatchObject([{ outcome: 'saved', version: 2 }]);
    expect(state.sheets[0]!.events.at(-1)).toMatchObject({ kind: 'changed', to: 300, settled: true });
  });

  it('isn’t a conflict when both typed the same', async () => {
    const v = await visitor();
    await v.sync(hours(v.today.id, 'rosa', 'concrete', 300));
    expect((await v.sync(hours(v.today.id, 'rosa', 'concrete', 300))).outcomes).toMatchObject([{ outcome: 'saved', version: 1 }]);
  });

  it('holds the rest of the same person’s day, whatever the order', async () => {
    const v = await visitor();
    await v.office('rosa', 'concrete', 240);
    const { outcomes, state } = await v.sync(hours(v.today.id, 'rosa', 'formwork', 240), hours(v.today.id, 'rosa', 'concrete', 240));
    expect(outcomes.map((o) => o.outcome)).toEqual(['held', 'conflict']);
    expect(entry(state, 'rosa', 'formwork')).toBeUndefined();
  });

  it('doesn’t let one person block another', async () => {
    const v = await visitor();
    await v.office('rosa', 'concrete', 300);
    const { outcomes } = await v.sync(hours(v.today.id, 'rosa', 'concrete', 300), hours(v.today.id, 'luis', 'rebar', 510));
    expect(outcomes.map((o) => o.outcome)).toEqual(['conflict', 'saved']);
  });
});

describe('sending a sheet', () => {
  it('goes out after its entries, and closes', async () => {
    const v = await visitor();
    const { outcomes, state } = await v.sync(...complete(v.today.id), send(v.today.id));
    expect(outcomes.map((o) => o.outcome)).toEqual(['saved', 'saved', 'saved', 'saved']);
    expect(state.sheets[0]!.status).toBe('sent');
    expect((await v.sync(hours(v.today.id, 'rosa', 'concrete', 60, 1))).outcomes).toMatchObject([{ outcome: 'rejected', reason: 'closed' }]);
  });

  it('is refused when the hours don’t add up', async () => {
    const v = await visitor();
    expect((await v.sync(send(v.today.id))).outcomes).toMatchObject([{ outcome: 'rejected', reason: 'hours_off' }]);
  });

  it('waits while one of its entries is in conflict', async () => {
    const v = await visitor();
    await v.office('rosa', 'concrete', 300);
    const { outcomes, state } = await v.sync(...complete(v.today.id), send(v.today.id));
    expect(outcomes.at(-1)).toMatchObject({ outcome: 'held' });
    expect(state.sheets[0]!.status).toBe('open');
  });

  it('can be sent twice by mistake without a second record', async () => {
    const v = await visitor();
    const sending = send(v.today.id);
    await v.sync(...complete(v.today.id), sending);
    const { outcomes, state } = await v.sync(sending);
    expect(outcomes).toMatchObject([{ outcome: 'repeated' }]);
    expect(state.sheets[0]!.events.filter((e) => e.kind === 'sent')).toHaveLength(1);
  });
});

describe('the office', () => {
  it('makes a correction that adds up and isn’t what the lead typed', async () => {
    const v = await visitor();
    for (const typed of [0, 240, 270, 480]) {
      const { body } = await v.office('rosa', 'concrete', typed);
      expect(entry(body, 'rosa', 'concrete')!.minutes).not.toBe(typed);
      expect(gaps(body.sheets[0]!).map((g) => g.personId)).toEqual(['luis']);
    }
  });

  it('approves or returns with a note, and the lead can correct and send again', async () => {
    const v = await visitor();
    await v.sync(...complete(v.today.id), send(v.today.id));
    const decide = (body: object) => v.call('POST', `/sheets/${v.today.id}/decision`, body);
    expect((await decide({ decision: 'approve' })).status).toBe(403);
    await v.as('elena');
    expect((await decide({ decision: 'return', note: ' ' })).status).toBe(400);
    expect((await decide({ decision: 'return', note: 'Check Luis' })).body.sheets.find((s) => s.id === v.today.id)).toMatchObject({ status: 'open', note: 'Check Luis' });
    expect((await decide({ decision: 'approve' })).body.code).toBe('not_waiting');
    await v.as('marco');
    expect((await v.sync(send(v.today.id))).state.sheets[0]).toMatchObject({ status: 'sent', note: null });
    await v.as('elena');
    expect((await decide({ decision: 'approve' })).body.sheets.find((s) => s.id === v.today.id)!.status).toBe('approved');
  });

  it('can’t sync hours as if it were a lead', async () => {
    const v = await visitor();
    await v.as('elena');
    expect((await v.call('POST', '/sync', { changes: [] })).status).toBe(403);
  });
});

describe('the limits', () => {
  it('rejects a person, a sheet or an amount that doesn’t belong', async () => {
    const v = await visitor();
    const { outcomes } = await v.sync(hours(v.today.id, 'nobody', 'concrete', 60), hours(randomUUID(), 'rosa', 'concrete', 60));
    expect(outcomes).toMatchObject([{ outcome: 'rejected', reason: 'not_found' }, { outcome: 'rejected', reason: 'not_found' }]);
    for (const minutes of [-30, 45, 17 * 60]) expect((await v.call('POST', '/sync', { changes: [hours(v.today.id, 'rosa', 'concrete', minutes)] })).status).toBe(400);
  });

  it('keeps each lead and each visitor apart', async () => {
    const [a, b] = await Promise.all([visitor(), visitor()]);
    expect((await b.sync(hours(a.today.id, 'rosa', 'concrete', 60))).outcomes).toMatchObject([{ outcome: 'rejected', reason: 'not_found' }]);
    await a.as('ana');
    expect((await a.sync(hours(a.today.id, 'rosa', 'concrete', 60))).outcomes).toMatchObject([{ outcome: 'rejected', reason: 'not_found' }]);
  });

  it('keeps the same data when another account signs in, and starts over when asked', async () => {
    const v = await visitor();
    await v.sync(hours(v.today.id, 'rosa', 'concrete', 60));
    expect((await v.as('elena')).body.sandbox).toBe(v.state.sandbox);
    await v.as('marco');
    const { body } = await v.call('POST', '/reset');
    expect(entry(body, 'rosa', 'concrete')).toBeUndefined();
  });

  it('removes copies older than a day', async () => {
    const v = await visitor();
    await db.update(sandboxes).set({ createdAt: sql`now() - interval '25 hours'` }).where(eq(sandboxes.id, v.state.sandbox));
    await visitor();
    expect(await db.select().from(sandboxes).where(eq(sandboxes.id, v.state.sandbox))).toEqual([]);
  });
});

describe('signing in', () => {
  it('answers nobody before signing in, and refuses every change', async () => {
    const app = buildApp({ db });
    expect((await app.inject({ url: '/api/state' })).json()).toEqual({ user: null });
    for (const url of ['/api/sync', '/api/reset', '/api/demo/office']) expect((await app.inject({ method: 'POST', url, payload: { changes: [] } })).statusCode).toBe(401);
  });

  it('never sends the password hash, and stores neither the password nor the cookie', async () => {
    const v = await visitor();
    expect(JSON.stringify(v.state)).not.toContain('passwordHash');
    expect((await db.select().from(users)).every((u) => !u.passwordHash.includes(DEMO_PASSWORD))).toBe(true);
    expect((await db.select().from(sessions)).some((s) => s.tokenHash === v.cookies.session)).toBe(false);
  });

  it('gives the same answer for a wrong password and an unknown email, and closes after five', async () => {
    const v = await visitor();
    const wrong = await v.as('ana', 'nope');
    expect(wrong).toEqual(await v.as('nobody'));
    expect(wrong).toMatchObject({ status: 401, body: { code: 'wrong_credentials' } });
    for (let i = 0; i < 4; i++) await v.as('ana', 'nope');
    expect((await v.as('ana')).body.code).toBe('too_many_attempts');
    expect((await v.as('elena')).status).toBe(200);
  });

  it('ends the session when signing out, and when it expires', async () => {
    const v = await visitor();
    const { session } = v.cookies;
    await v.call('POST', '/sign-out');
    v.cookies.session = session!;
    expect((await v.call('GET', '/state')).body).toEqual({ user: null });
    await v.as('marco');
    await db.update(sessions).set({ expiresAt: sql`now() - interval '1 minute'` }).where(eq(sessions.sandboxId, v.state.sandbox));
    expect((await v.call('POST', '/sync', { changes: [] })).body.code).toBe('signed_out');
  });
});
