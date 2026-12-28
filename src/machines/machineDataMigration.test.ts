/** Run with `bun test src/machines/machineDataMigration.test.ts`: a chat's unsent text survives the move to another entry. */

import { planStorageMigration } from './machineDataMigration';

declare const require: (name: string) => any;
const { expect, test } = require('bun:test');

const [HIDDEN, KEPT] = ['11111111-aaaa-4aaa-8aaa-000000000001', '22222222-bbbb-4bbb-8bbb-000000000002'];
const key = (id: string): string => `ghostex.sessionChat.draft.remote-${id}:P9o0q:G0s7v`;
const draft = (text: string, at: number): string =>
  JSON.stringify({ w: at, v: JSON.stringify({ text, updatedAt: at, submitted: text === '', parked: false }) });

/** The draft left when `hidden` moves to an entry that holds `kept`. */
function moved(hidden: string, kept: string): string {
  const rows: [string, string][] = [
    [key(HIDDEN), hidden],
    [key(KEPT), kept],
  ];
  const plan = planStorageMigration(rows, new Map([[HIDDEN, KEPT]]));
  expect(plan.remove).toEqual([key(HIDDEN)]);
  return new Map([...rows, ...plan.set]).get(key(KEPT))!;
}

test('unsent text is not lost to the empty draft a chat keeps after a send', () => {
  expect(moved(draft('half a thought', 1), draft('', 2))).toBe(draft('half a thought', 1));
  expect(moved(draft('', 2), draft('half a thought', 1))).toBe(draft('half a thought', 1));
});

test('of two unsent texts the later one stays', () => {
  expect(moved(draft('newer', 2), draft('older', 1))).toBe(draft('newer', 2));
  expect(moved(draft('older', 1), draft('newer', 2))).toBe(draft('newer', 2));
});
