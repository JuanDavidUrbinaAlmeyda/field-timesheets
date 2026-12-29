import 'fake-indexeddb/auto';
import { DEMO_PASSWORD, type ActivityId, type Change, type State, type SyncAnswer } from '@demo/shared';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../api/src/app.ts';
import { seedPeople } from '../../api/src/auth.ts';
import type { Db } from '../../api/src/db.ts';
import { sessions } from '../../api/src/schema.ts';
import { openTestDatabase } from '../../api/test/database.ts';
import { ApiError } from '../src/api.ts';
import { Field } from '../src/field/field.ts';
import { view } from '../src/field/view.ts';

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await openTestDatabase());
  await seedPeople(db);
});
afterAll(() => close());

let devices = 0;
/** A phone with its own database, talking to the real server through a connection the test can cut. */
async function phone() {
  const app = buildApp({ db });
  const cookies: Record<string, string> = {};
  const remoteAddress = `10.1.0.${++devices}`;
  const post = async <T>(url: string, payload: object = {}) => {
    const response = await app.inject({ method: 'POST', url: `/api${url}`, payload, cookies, remoteAddress });
    for (const c of response.cookies) cookies[c.name] = c.value;
    if (response.statusCode !== 200) throw new ApiError(response.json().code);
    return response.json() as T;
  };
  const link = { up: true, reachable: true, loseAnswer: false, batches: [] as Change[][] };
  const field = new Field(`phone-${devices}`, async (changes) => {
    if (!link.up) throw new ApiError('offline');
    link.batches.push(changes);
    const answer = await post<SyncAnswer>('/sync', { changes });
    if (link.loseAnswer) throw new ApiError('offline');
    return answer;
  }, () => link.reachable);
  const signIn = () => post<State>('/sign-in', { email: 'marco@northvale.example', password: DEMO_PASSWORD });
  const state = await signIn();
  await field.adopt(state);
  const id = state.sheets[0]!.id;
  const look = async () => view((await field.db.sheets.get(id))!, await field.db.queue.toArray());
  return {
    field,
    link,
    id,
    post,
    signIn,
    look,
    set: (person: string, activity: ActivityId, hours: number) => field.setHours(id, person, activity, hours * 60),
    office: (person: string, activity: ActivityId, typed = 0) => post<State>('/demo/office', { sheetId: id, personId: person, activityId: activity, typed: typed * 60 }),
    person: async (name: string) => (await look()).people.find((p) => p.id === name)!,
    server: async () => (await post<SyncAnswer>('/sync', { changes: [] })).state.sheets.find((s) => s.id === id)!,
    fill: async () => {
      await field.setHours(id, 'rosa', 'concrete', 300);
      await field.setHours(id, 'rosa', 'cleanup', 180);
      await field.setHours(id, 'luis', 'rebar', 510);
    },
  };
}
const changed = (sheet: { events: { kind: string }[] }) => sheet.events.filter((e) => e.kind === 'changed').length;

describe('without a signal', () => {
  it('shows what was typed at once, and keeps it', async () => {
    const p = await phone();
    p.link.up = false;
    await p.set('rosa', 'concrete', 5);
    expect(await p.field.sync()).toBe('offline');
    expect((await p.person('rosa')).hours.concrete).toEqual({ minutes: 300, state: 'waiting' });
    // Another tab, or the same one after a reload.
    const again = new Field(p.field.name, async () => { throw new ApiError('offline'); });
    expect(await again.db.queue.count()).toBe(1);
  });

  it('sends only the last version of what was typed several times', async () => {
    const p = await phone();
    p.link.up = false;
    for (const h of [2, 3, 5]) await p.set('rosa', 'concrete', h);
    p.link.up = true;
    expect(await p.field.sync()).toBe('ok');
    expect(p.link.batches).toHaveLength(1);
    expect(p.link.batches[0]).toMatchObject([{ kind: 'hours', minutes: 300, base: 0 }]);
    expect(await p.field.db.queue.count()).toBe(0);
  });

  it('doesn’t count a change as gone when there was nothing to send it through', async () => {
    const p = await phone();
    p.link.reachable = false;
    await p.fill();
    await p.field.sendSheet(p.id);
    expect(await p.field.sync()).toBe('offline');
    expect(p.link.batches).toHaveLength(0);
    expect((await p.field.db.queue.toArray()).filter((q) => q.tried)).toEqual([]);
    await p.field.takeBack(p.id);
    expect((await p.look()).sending).toBeUndefined();
  });

  it('doesn’t count a change as gone when the server refused to listen', async () => {
    const p = await phone();
    await p.post('/sign-out');
    await p.set('rosa', 'concrete', 5);
    expect(await p.field.sync()).toBe('signed_out');
    expect((await p.field.db.queue.toArray()).map((q) => q.tried)).toEqual([false]);
  });

  it('forgets a change that was undone', async () => {
    const p = await phone();
    p.link.up = false;
    await p.set('kofi', 'concrete', 4);
    await p.set('kofi', 'concrete', 6);
    expect(await p.field.db.queue.count()).toBe(0);
  });

  it('sends the sheet after its hours, and closes it', async () => {
    const p = await phone();
    p.link.up = false;
    await p.fill();
    await p.field.sendSheet(p.id);
    expect((await p.look()).sending).toBe('waiting');
    p.link.up = true;
    await p.field.sync();
    expect((await p.look()).status).toBe('sent');
    expect((await p.server()).status).toBe('sent');
  });

  it('lets a sheet be taken back before it goes out', async () => {
    const p = await phone();
    p.link.up = false;
    await p.fill();
    await p.field.sendSheet(p.id);
    await p.field.takeBack(p.id);
    p.link.up = true;
    await p.field.sync();
    expect((await p.server()).status).toBe('open');
  });
});

describe('a connection that drops halfway', () => {
  it('doesn’t count anything twice when the answer never arrives', async () => {
    const p = await phone();
    p.link.loseAnswer = true;
    await p.fill();
    await p.field.sendSheet(p.id);
    expect(await p.field.sync()).toBe('offline');
    expect(await p.field.db.queue.count()).toBe(4);
    p.link.loseAnswer = false;
    expect(await p.field.sync()).toBe('ok');
    const sheet = await p.server();
    expect(changed(sheet)).toBe(3);
    expect(sheet.events.filter((e) => e.kind === 'sent')).toHaveLength(1);
    expect(await p.field.db.queue.count()).toBe(0);
    expect((await p.field.db.journal.toArray()).map((j) => j.outcome)).toEqual(['repeated', 'repeated', 'repeated', 'repeated']);
  });

  it('isn’t a conflict with oneself to keep typing after the lost answer', async () => {
    const p = await phone();
    p.link.loseAnswer = true;
    await p.set('rosa', 'concrete', 5);
    await p.field.sync();
    p.link.up = false;
    await p.set('rosa', 'concrete', 6);
    expect((await p.person('rosa')).hours.concrete.minutes).toBe(360);
    Object.assign(p.link, { up: true, loseAnswer: false });
    expect(await p.field.sync()).toBe('ok');
    expect((await p.server()).entries.find((e) => e.personId === 'rosa')).toMatchObject({ minutes: 360, version: 2 });
    expect(await p.field.db.queue.count()).toBe(0);
  });

  it('keeps what is typed while a sync is on its way', async () => {
    const p = await phone();
    await p.set('rosa', 'concrete', 5);
    const [result] = await Promise.all([p.field.sync(), p.set('rosa', 'concrete', 6), p.field.sync()]);
    expect(result).toBe('ok');
    await p.field.sync();
    expect((await p.server()).entries.find((e) => e.personId === 'rosa')!.minutes).toBe(360);
    expect((await p.person('rosa')).hours.concrete).toEqual({ minutes: 360 });
  });
});

describe('a conflict', () => {
  /** Rosa gets 5 and 3 hours on the phone while the office gives her something else. */
  async function conflict() {
    const p = await phone();
    p.link.up = false;
    await p.fill();
    await p.field.sendSheet(p.id);
    const office = (await p.office('rosa', 'concrete', 5)).sheets[0]!;
    p.link.up = true;
    await p.field.sync();
    return { ...p, theirs: (a: ActivityId) => office.entries.find((e) => e.personId === 'rosa' && e.activityId === a)!.minutes };
  }

  it('stops only that person, and holds the sheet', async () => {
    const p = await conflict();
    const sheet = await p.look();
    expect(sheet.conflicts).toEqual(['rosa']);
    expect(sheet.sending).toBe('held');
    expect((await p.person('rosa')).hours.concrete).toEqual({ minutes: 300, state: 'conflict' });
    expect((await p.person('luis')).hours.rebar).toEqual({ minutes: 510 });
    expect((await p.server()).status).toBe('open');
  });

  it('settled with mine: my hours stay, and the sheet goes out', async () => {
    const p = await conflict();
    await p.field.settle(p.id, 'rosa', 'mine');
    await p.field.sync();
    const sheet = await p.server();
    expect(sheet.status).toBe('sent');
    expect(sheet.entries.filter((e) => e.personId === 'rosa' && e.minutes).map((e) => [e.activityId, e.minutes]).sort()).toEqual([['cleanup', 180], ['concrete', 300]]);
    expect(sheet.events.filter((e) => e.kind === 'changed' && e.settled)).toHaveLength(2);
  });

  it('settled with the office’s: their hours stay, and the sheet goes out', async () => {
    const p = await conflict();
    await p.field.settle(p.id, 'rosa', 'office');
    await p.field.sync();
    const sheet = await p.server();
    expect(sheet.status).toBe('sent');
    expect(sheet.entries.find((e) => e.personId === 'rosa' && e.activityId === 'concrete')!.minutes).toBe(p.theirs('concrete'));
    expect(await p.field.db.queue.count()).toBe(0);
  });

  /** The typical visit: one tap gives Rosa her whole day, and the office splits it in two. */
  async function oneTap() {
    const p = await phone();
    p.link.up = false;
    await p.set('rosa', 'concrete', 8);
    await p.set('luis', 'rebar', 8.5);
    await p.field.sendSheet(p.id);
    await p.office('rosa', 'concrete', 8);
    p.link.up = true;
    await p.field.sync();
    return p;
  }
  const rosa = (sheet: { entries: { personId: string; activityId: string; minutes: number }[] }) =>
    Object.fromEntries(sheet.entries.filter((e) => e.personId === 'rosa' && e.minutes).map((e) => [e.activityId, e.minutes]));

  it('shows mine as I saw it, without what the office added', async () => {
    const p = await oneTap();
    const mine = await p.person('rosa');
    expect([mine.gap, mine.hours.concrete.minutes, mine.hours.cleanup.minutes]).toEqual([0, 480, 0]);
  });

  it('settled with mine: what the office added goes away too', async () => {
    const p = await oneTap();
    await p.field.settle(p.id, 'rosa', 'mine');
    await p.field.sync();
    const sheet = await p.server();
    expect(rosa(sheet)).toEqual({ concrete: 480 });
    expect(sheet.status).toBe('sent');
  });

  it('holds the rest of that person’s day, so each choice is a whole day', async () => {
    const p = await phone();
    p.link.up = false;
    await p.set('rosa', 'formwork', 4);
    await p.set('rosa', 'concrete', 4);
    await p.office('rosa', 'concrete', 4);
    p.link.up = true;
    await p.field.sync();
    expect(rosa(await p.server())).not.toHaveProperty('formwork');
    expect((await p.person('rosa')).gap).toBe(0);
    await p.field.settle(p.id, 'rosa', 'office');
    await p.field.sync();
    expect((await p.person('rosa')).gap).toBe(0);
    expect(rosa(await p.server())).not.toHaveProperty('formwork');
  });

  it('asks again if the office changes it once more before the choice arrives', async () => {
    const p = await conflict();
    await p.field.settle(p.id, 'rosa', 'mine');
    await p.office('rosa', 'concrete', 5);
    await p.field.sync();
    expect((await p.look()).conflicts).toEqual(['rosa']);
  });
});

it('keeps the queue when the session ends, and sends it after signing in', async () => {
  const p = await phone();
  p.link.up = false;
  await p.set('rosa', 'concrete', 5);
  await db.update(sessions).set({ expiresAt: sql`now() - interval '1 minute'` });
  p.link.up = true;
  expect(await p.field.sync()).toBe('signed_out');
  expect(await p.field.db.queue.count()).toBe(1);
  await p.field.adopt(await p.signIn());
  expect(await p.field.sync()).toBe('ok');
  expect((await p.server()).entries.find((e) => e.personId === 'rosa')!.minutes).toBe(300);
});

it('says so when the demo data expired with changes still waiting', async () => {
  const p = await phone();
  p.link.up = false;
  await p.set('rosa', 'concrete', 5);
  const state = await p.signIn();
  expect(await p.field.adopt({ ...state, sandbox: crypto.randomUUID() })).toEqual({ dropped: 1 });
  expect(await p.field.db.queue.count()).toBe(0);
});
