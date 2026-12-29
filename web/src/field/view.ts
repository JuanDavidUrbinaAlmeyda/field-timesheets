import { ACTIVITIES, worked, type ActivityId, type Clocked, type HoursChange, type Sheet } from '@demo/shared';
import type { Queued } from './db.ts';

export interface Hours {
  minutes: number;
  /** Missing when the server already has it. */
  state?: Queued['state'];
}
export interface PersonView extends Clocked {
  worked: number;
  assigned: number;
  /** Positive is missing, negative is too much. */
  gap: number;
  hours: Record<ActivityId, Hours>;
}
export interface SheetView extends Omit<Sheet, 'people'> {
  people: PersonView[];
  /** The sheet was sent from here and hasn't arrived. `held` waits for the person to settle something. */
  sending?: 'waiting' | 'held' | 'rejected';
  /** It left the device, so it can't be taken back. */
  gone: boolean;
  /** Who has a conflict. */
  conflicts: string[];
  /** How many changes are still on the device. */
  pending: number;
}

export type QueuedHours = Queued & { change: HoursChange };
export const isHours = (q: Queued): q is QueuedHours => q.change.kind === 'hours';

/** One person's day, activity by activity. */
export const minutesOf = (sheet: SheetView, personId: string) => dayMinutes(sheet.people.find((p) => p.id === personId)!);
export const dayMinutes = (p: PersonView) => Object.fromEntries(ACTIVITIES.map((a) => [a, p.hours[a].minutes])) as Record<ActivityId, number>;

/** The server's sheet with what was typed on this device on top. */
export function view(sheet: Sheet, queue: Queued[]): SheetView {
  const mine = queue.filter((q) => q.sheetId === sheet.id).sort((a, b) => a.seq - b.seq);
  const typed = new Map<string, Hours>(mine.filter(isHours).map((q) => [`${q.change.personId} ${q.change.activityId}`, { minutes: q.change.minutes, state: q.state }]));
  const known = new Map(sheet.entries.map((e) => [`${e.personId} ${e.activityId}`, e.minutes]));
  const conflicts = [...new Set(mine.filter(isHours).filter((q) => q.state === 'conflict').map((q) => q.change.personId))];
  const people = sheet.people.map((p): PersonView => {
    // Until it's settled, the day looks the way the person left it, without what the office added since.
    const seen = conflicts.includes(p.id) ? mine.filter(isHours).findLast((q) => q.change.personId === p.id)?.seen : undefined;
    const hours = Object.fromEntries(
      ACTIVITIES.map((a): [ActivityId, Hours] => {
        const own = typed.get(`${p.id} ${a}`);
        return [a, seen ? { ...own, minutes: seen[a] } : (own ?? { minutes: known.get(`${p.id} ${a}`) ?? 0 })];
      }),
    ) as PersonView['hours'];
    const total = worked(p);
    const assigned = ACTIVITIES.reduce((sum, a) => sum + hours[a].minutes, 0);
    return { ...p, hours, worked: total, assigned, gap: total - assigned };
  });
  const send = mine.findLast((q) => q.change.kind === 'send');
  const stuck = conflicts.length > 0 || people.some((p) => p.gap !== 0) || mine.some((q) => isHours(q) && q.state === 'rejected');
  return {
    ...sheet,
    people,
    conflicts,
    pending: mine.length,
    gone: send?.tried ?? false,
    ...(send && { sending: send.state === 'rejected' ? 'rejected' : stuck ? 'held' : 'waiting' }),
  };
}
