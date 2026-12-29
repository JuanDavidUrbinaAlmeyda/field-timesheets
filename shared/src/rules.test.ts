import { expect, it } from 'vitest';
import { gaps, worked, type Clocked } from './index.ts';

const rosa: Clocked = { id: 'rosa', name: 'Rosa', in: '07:00', out: '16:30', breakMinutes: 60 };
const luis: Clocked = { id: 'luis', name: 'Luis', in: '07:30', out: '12:00', breakMinutes: 0 };

it('doesn’t count the break as work', () => {
  expect(worked(rosa)).toBe(510);
  expect(worked(luis)).toBe(270);
});

it('finds who has hours missing and who has too many', () => {
  const entries = [{ personId: 'rosa', minutes: 480 }, { personId: 'luis', minutes: 240 }, { personId: 'luis', minutes: 60 }];
  expect(gaps({ people: [rosa, luis], entries })).toEqual([{ personId: 'rosa', minutes: 30 }, { personId: 'luis', minutes: -30 }]);
});

it('finds nothing when every person adds up', () => {
  expect(gaps({ people: [luis], entries: [{ personId: 'luis', minutes: 270 }] })).toEqual([]);
});
