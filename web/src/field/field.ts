import type { ActivityId, Change, Entry, Outcome, State, SyncAnswer } from '@demo/shared';
import { ApiError } from '../api.ts';
import { FieldDb, type Queued } from './db.ts';
import { isHours, view } from './view.ts';

export type SyncResult = 'ok' | 'offline' | 'signed_out' | 'server';
const JOURNAL = 12;

const sameEntry = (a: Queued, b: Queued) => isHours(a) && isHours(b) && a.sheetId === b.sheetId && a.change.personId === b.change.personId && a.change.activityId === b.change.activityId;

/** The crew lead's data on this device: what the server said last, and what was typed since. */
export class Field {
  readonly db: FieldDb;
  private running: Promise<SyncResult> | null = null;
  private again = false;

  constructor(
    readonly name: string,
    private readonly send: (changes: Change[]) => Promise<SyncAnswer>,
  ) {
    this.db = new FieldDb(name);
  }

  /** Writes hours on the device. They go up with the next sync. */
  async setHours(sheetId: string, personId: string, activityId: ActivityId, minutes: number) {
    const { db } = this;
    await db.transaction('rw', db.sheets, db.queue, async () => {
      const sheet = await db.sheets.get(sheetId);
      const known = sheet?.entries.find((e) => e.personId === personId && e.activityId === activityId);
      const earlier = (await db.queue.where({ sheetId }).sortBy('seq')).filter((q) => isHours(q) && q.change.personId === personId && q.change.activityId === activityId);
      const last = earlier.at(-1);
      if (!sheet || last?.state === 'conflict') return;
      const change = { kind: 'hours' as const, id: crypto.randomUUID(), sheetId, personId, activityId, minutes, base: known?.version ?? 0, settled: false, typedAt: new Date().toISOString() };
      if (!last) {
        if (minutes !== (known?.minutes ?? 0)) await this.enqueue(change);
        return;
      }
      if (!isHours(last)) return;
      // The base stays: it's the version the person saw when they started typing.
      const next = { ...change, base: last.change.base };
      if (last.tried) return void (await this.enqueue(next));
      if (earlier.length === 1 && minutes === (known?.minutes ?? 0) && last.change.base === (known?.version ?? 0)) return void (await db.queue.delete(last.seq));
      await db.queue.put({ seq: last.seq, id: next.id, sheetId, change: next, state: 'waiting', tried: false });
    });
  }

  private enqueue(change: Change) {
    return this.db.queue.add({ id: change.id, sheetId: change.sheetId, change, state: 'waiting', tried: false });
  }

  async sendSheet(sheetId: string) {
    const { db } = this;
    await db.transaction('rw', db.queue, async () => {
      const sends = (await db.queue.where({ sheetId }).toArray()).filter((q) => q.change.kind === 'send');
      if (sends.some((q) => q.state === 'waiting')) return;
      await db.queue.bulkDelete(sends.map((q) => q.seq));
      await this.enqueue({ kind: 'send', id: crypto.randomUUID(), sheetId, typedAt: new Date().toISOString() });
    });
  }

  /** Only while it hasn't left the device. After that, the server may already have it. */
  async takeBack(sheetId: string) {
    await this.db.queue.where({ sheetId }).filter((q) => q.change.kind === 'send' && !q.tried).delete();
  }

  /** Removes a change the server refused. */
  async dismiss(seq: number) {
    await this.db.queue.where({ seq }).filter((q) => q.state === 'rejected').delete();
  }

  /** The person compared both versions of someone's hours and chose one. */
  async settle(sheetId: string, personId: string, choice: 'mine' | 'office') {
    const { db } = this;
    await this.running;
    await db.transaction('rw', db.queue, async () => {
      const theirs = (await db.queue.where({ sheetId }).toArray()).filter(isHours).filter((q) => q.change.personId === personId);
      if (choice === 'office') return void (await db.queue.bulkDelete(theirs.map((q) => q.seq)));
      for (const q of theirs) {
        if (q.state !== 'conflict') continue;
        const change = { ...q.change, id: crypto.randomUUID(), base: q.theirs!.version, settled: true, typedAt: new Date().toISOString() };
        await db.queue.put({ seq: q.seq, id: change.id, sheetId, change, state: 'waiting', tried: false });
      }
    });
  }

  /** Keeps the server's version of everything. Changes for an older copy of the demo data have nowhere to go. */
  async adopt(state: State): Promise<{ dropped: number }> {
    const { db } = this;
    return db.transaction('rw', db.sheets, db.queue, db.journal, db.meta, async () => {
      let dropped = 0;
      const before = await db.meta.get('sandbox');
      if (before && before.value !== state.sandbox) {
        dropped = await db.queue.count();
        await Promise.all([db.queue.clear(), db.journal.clear()]);
      }
      await db.sheets.clear();
      await db.sheets.bulkAdd(state.sheets);
      await db.meta.bulkPut([{ key: 'sandbox', value: state.sandbox }, { key: 'synced', value: new Date().toISOString() }]);
      // A conflict always compares with the latest version from the office.
      const entries = new Map(state.sheets.flatMap((s) => s.entries.map((e): [string, Entry] => [`${s.id} ${e.personId} ${e.activityId}`, e])));
      for (const q of await db.queue.toArray()) {
        if (q.state !== 'conflict' || !isHours(q)) continue;
        const theirs = entries.get(`${q.sheetId} ${q.change.personId} ${q.change.activityId}`);
        if (theirs?.minutes === q.change.minutes) await db.queue.delete(q.seq);
        else if (theirs) await db.queue.update(q.seq, { theirs });
      }
      return { dropped };
    });
  }

  async clear() {
    const { db } = this;
    await this.running;
    await db.transaction('rw', db.sheets, db.queue, db.journal, db.meta, () => Promise.all([db.sheets.clear(), db.queue.clear(), db.journal.clear(), db.meta.clear()]));
  }

  /** One at a time. Asking again while one is on its way makes it go around once more. */
  sync(): Promise<SyncResult> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    const alone = () => this.run();
    // Two tabs of the same person share the database, so they take turns.
    this.running = ('locks' in navigator ? navigator.locks.request(this.db.name, alone) : alone()).finally(() => (this.running = null)) as Promise<SyncResult>;
    return this.running;
  }

  private async run(): Promise<SyncResult> {
    try {
      let batch: Queued[];
      do {
        this.again = false;
        batch = await this.next();
        const { outcomes, state } = await this.send(batch.map((q) => q.change));
        await this.settleOutcomes(outcomes);
        await this.adopt(state);
      } while (this.again || (batch.length > 0 && (await this.ready()).length > 0));
      return 'ok';
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
      return e.code === 'offline' || e.code === 'signed_out' ? e.code : 'server';
    }
  }

  /** What can go now: one change per entry, and a sheet only when nothing of it is stuck. */
  private async ready() {
    const [queue, sheets] = await Promise.all([this.db.queue.orderBy('seq').toArray(), this.db.sheets.toArray()]);
    const picked: Queued[] = [];
    const later = new Set<string>();
    for (const q of queue) {
      if (q.state !== 'waiting') continue;
      if (isHours(q)) {
        if (queue.some((o) => o.seq < q.seq && sameEntry(o, q))) later.add(q.sheetId);
        else picked.push(q);
      } else {
        const sheet = sheets.find((s) => s.id === q.sheetId);
        if (q.tried || (!later.has(q.sheetId) && (!sheet || view(sheet, queue).sending === 'waiting'))) picked.push(q);
      }
    }
    return picked;
  }

  /** Marks them before they leave: from here on nobody knows whether they arrived until the server says so. */
  private next() {
    return this.db.transaction('rw', this.db.queue, this.db.sheets, async () => {
      const batch = await this.ready();
      await this.db.queue.bulkUpdate(batch.map((q) => ({ key: q.seq, changes: { tried: true } })));
      return batch;
    });
  }

  private async settleOutcomes(outcomes: Outcome[]) {
    const { db } = this;
    await db.transaction('rw', db.queue, db.journal, async () => {
      for (const o of outcomes) {
        const q = await db.queue.get({ id: o.id });
        if (!q) continue;
        const followers = (await db.queue.where('seq').above(q.seq).sortBy('seq')).filter((f) => sameEntry(f, q));
        if ('version' in o) {
          await db.queue.delete(q.seq);
          await db.journal.add({ at: new Date().toISOString(), outcome: o.outcome, change: q.change });
          // What was typed after it builds on the version that was just saved.
          for (const f of followers) if (isHours(f)) await db.queue.update(f.seq, { change: { ...f.change, base: o.version } });
          continue;
        }
        if (o.outcome === 'held') {
          await db.queue.update(q.seq, { tried: false });
          continue;
        }
        // It stopped, so the last thing typed for this entry is the one that counts.
        const last = followers.at(-1) ?? q;
        const stopped = 'theirs' in o ? { state: 'conflict' as const, theirs: o.theirs } : { state: 'rejected' as const, reason: o.reason };
        await db.queue.bulkDelete(followers.map((f) => f.seq));
        await db.queue.put({ seq: q.seq, id: q.id, sheetId: q.sheetId, change: { ...last.change, id: q.id }, tried: false, ...stopped });
      }
      const old = await db.journal.orderBy('seq').reverse().offset(JOURNAL).primaryKeys();
      await db.journal.bulkDelete(old);
    });
  }
}
