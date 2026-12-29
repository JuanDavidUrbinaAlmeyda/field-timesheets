import { expect, test } from 'vitest';
import { DICTIONARIES } from './words.ts';

const server = Object.values(import.meta.glob<string>('../../api/src/*.ts', { query: '?raw', import: 'default', eager: true })).join('\n');
const found = (pattern: RegExp) => [...new Set([...server.matchAll(pattern)].map((m) => m[1]!))];

const leaves = (value: unknown, path = ''): [string, unknown][] =>
  value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, v]) => leaves(v, `${path}.${key}`)) : [[path, value]];

test('both languages have the same texts, and none is empty', () => {
  const [en, es] = [leaves(DICTIONARIES.en), leaves(DICTIONARIES.es)];
  expect(es.map(([path]) => path)).toEqual(en.map(([path]) => path));
  expect([...en, ...es].filter(([, text]) => text === '')).toEqual([]);
});

test('every error the server can answer has words', () => {
  const codes = found(/UserError\(\d+, '(\w+)'/g);
  expect(codes).toContain('closed');
  expect(codes.filter((code) => !DICTIONARIES.en.errors[code])).toEqual([]);
});

test('every reason to refuse a change has words', () => {
  const reasons = found(/outcome: 'rejected', reason: '(\w+)'/g);
  expect(reasons).toContain('hours_off');
  expect(reasons.filter((reason) => !(reason in DICTIONARIES.en.reasons))).toEqual([]);
});
