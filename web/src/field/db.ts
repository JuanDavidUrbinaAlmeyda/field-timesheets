import type { ActivityId, Change, Entry, Refusal, Sheet } from '@demo/shared';
import Dexie, { type EntityTable } from 'dexie';

/** A change that hasn't been confirmed by the server. */
export interface Queued {
  seq: number;
  /** The ID of the change. */
  id: string;
  sheetId: string;
  change: Change;
  state: 'waiting' | 'conflict' | 'rejected';
  /** It left the device at least once, so the server may already have it. It can't be edited any more, only repeated. */
  tried: boolean;
  /** The person's whole day as it looked here when it was typed. In a conflict, this is "mine". */
  seen?: Record<ActivityId, number>;
  theirs?: Entry;
  reason?: Refusal;
}

/** What happened to the last changes, for the person to see. */
export interface Done {
  seq: number;
  at: string;
  outcome: 'saved' | 'repeated';
  change: Change;
}

/** Each person who uses the device has their own. */
export class FieldDb extends Dexie {
  /** The sheets as the server last sent them. What was typed since lives in the queue. */
  sheets!: EntityTable<Sheet, 'id'>;
  queue!: EntityTable<Queued, 'seq'>;
  journal!: EntityTable<Done, 'seq'>;
  meta!: EntityTable<{ key: 'sandbox' | 'synced'; value: string }, 'key'>;

  constructor(name: string) {
    super(`field-timesheets:${name}`);
    this.version(1).stores({ sheets: 'id', queue: '++seq, &id, sheetId', journal: '++seq', meta: 'key' });
  }
}
