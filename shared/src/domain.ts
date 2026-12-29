/** Everything is counted in minutes and typed in steps of half an hour. */
export const STEP = 30;
export const MAX_MINUTES = 16 * 60;

export const ACTIVITIES = ['concrete', 'formwork', 'rebar', 'electrical', 'cleanup'] as const;
export type ActivityId = (typeof ACTIVITIES)[number];

/** `open` is with the crew lead, `sent` is with the coordinator. A returned sheet is open again, with a note. */
export type SheetStatus = 'open' | 'sent' | 'approved';
export type Role = 'lead' | 'coordinator';

/** What the time clock says about one person on one day. */
export interface Clocked {
  id: string;
  name: string;
  in: string;
  out: string;
  breakMinutes: number;
}

/** One person, one activity, on the day of the sheet. The version goes up with every change. */
export interface Entry {
  personId: string;
  activityId: ActivityId;
  minutes: number;
  version: number;
  /** Who changed it last. */
  by: string;
}

/** Codes and values, not sentences: the screen says them in the person's language. */
export type SheetEvent = { id: string; at: string; actor: string; typedAt: string | null } & (
  | { kind: 'opened' | 'sent' | 'approved' }
  | { kind: 'returned'; note: string }
  | { kind: 'changed'; person: string; activityId: ActivityId; from: number; to: number; settled: boolean }
);

export interface Sheet {
  id: string;
  day: string;
  project: string;
  lead: string;
  status: SheetStatus;
  note: string | null;
  people: Clocked[];
  entries: Entry[];
  /** Oldest first. */
  events: SheetEvent[];
}

export const DEMO_PASSWORD = 'demo-2026';
export const DEMO_PEOPLE: { email: string; name: string; role: Role }[] = [
  { email: 'marco@northvale.example', name: 'Marco Silva', role: 'lead' },
  { email: 'ana@northvale.example', name: 'Ana Becker', role: 'lead' },
  { email: 'elena@northvale.example', name: 'Elena Ruiz', role: 'coordinator' },
];
