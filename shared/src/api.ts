import { z } from 'zod';
import { ACTIVITIES, MAX_MINUTES, STEP, type ActivityId, type Entry, type Role, type Sheet } from './domain.ts';

export const signInBody = z.object({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) });
export type SignInBody = z.infer<typeof signInBody>;

/** A change made on a device. Its ID is made there too, so sending it twice is the same as sending it once. */
const change = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('hours'),
    id: z.uuid(),
    sheetId: z.uuid(),
    personId: z.string().max(40),
    activityId: z.enum(ACTIVITIES),
    minutes: z.number().int().min(0).max(MAX_MINUTES).multipleOf(STEP),
    /** The version the person was looking at. 0 is an entry that didn't exist. */
    base: z.number().int().min(0),
    /** They saw both versions and chose this one. */
    settled: z.boolean(),
    typedAt: z.iso.datetime(),
  }),
  z.object({ kind: z.literal('send'), id: z.uuid(), sheetId: z.uuid(), typedAt: z.iso.datetime() }),
]);
export type Change = z.infer<typeof change>;
export type HoursChange = Extract<Change, { kind: 'hours' }>;

export const syncBody = z.object({ changes: z.array(change).max(100) });

export type Refusal = 'closed' | 'hours_off' | 'not_found';
export type Outcome =
  | { id: string; outcome: 'saved' | 'repeated'; version: number }
  /** Someone else changed the same entry first. */
  | { id: string; outcome: 'conflict'; theirs: Entry }
  /** It waits for a conflict: a sheet for its entries, or an entry for the same person's others. */
  | { id: string; outcome: 'held' }
  | { id: string; outcome: 'rejected'; reason: Refusal };

export interface User {
  email: string;
  name: string;
  role: Role;
}
export interface State {
  user: User;
  /** The visitor's private copy of the data. It lasts up to a day. */
  sandbox: string;
  /** Newest first. */
  sheets: Sheet[];
}
export interface SignedOut {
  user: null;
}
export interface SyncAnswer {
  outcomes: Outcome[];
  state: State;
}

export const decisionBody = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve') }),
  z.object({ decision: z.literal('return'), note: z.string().trim().min(1).max(300) }),
]);
export type DecisionBody = z.infer<typeof decisionBody>;

/** The demo's button. `typed` is what the lead has just entered, so the office always lands on something else. */
export const officeBody = z.object({ sheetId: z.uuid(), personId: z.string().max(40), activityId: z.enum(ACTIVITIES), typed: z.number().int() });
export type OfficeBody = { sheetId: string; personId: string; activityId: ActivityId; typed: number };
