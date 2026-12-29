import { expect, test } from 'bun:test';

import { noteAge } from './questionAge';

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

test("a row's time is short whatever chat core the app has", () => {
  const at = (hours: number) => NOW - hours * HOUR;
  expect(noteAge({ at: at(30), age: '30h' }, NOW)).toBe('1d');
  expect(noteAge({ at: at(63 * 24), age: '63d' }, NOW)).toBe('9w');
  expect(noteAge({ at: at(400 * 24), age: '400d' }, NOW)).toBe('1y');
  expect(noteAge({ at: at(5), age: '2 times', count: '2 times' }, NOW)).toBe('5h');
  expect(noteAge({ at: at(5), sent: '2:10 PM' }, NOW)).toBe('2:10 PM');
  expect(noteAge(null, NOW)).toBe('');
});
