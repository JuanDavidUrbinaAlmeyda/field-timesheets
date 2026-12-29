import type { Clocked, Entry, Sheet } from './domain.ts';

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Time at work, without the break. */
export const worked = (p: Clocked) => minutesOf(p.out) - minutesOf(p.in) - p.breakMinutes;

export const assigned = (entries: Pick<Entry, 'personId' | 'minutes'>[], personId: string) =>
  entries.reduce((sum, e) => (e.personId === personId ? sum + e.minutes : sum), 0);

/** The one rule: hours by activity add up to the hours on the clock. Positive is missing, negative is too much. */
export function gaps(sheet: Pick<Sheet, 'people'> & { entries: Pick<Entry, 'personId' | 'minutes'>[] }) {
  return sheet.people.map((p) => ({ personId: p.id, minutes: worked(p) - assigned(sheet.entries, p.id) })).filter((g) => g.minutes !== 0);
}
