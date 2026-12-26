/** Run with `bun test src/chat/native/composer/draftProjectChoices.test.ts`. */

import { movedAnyway } from './draftProjectChoices';

declare const test: (name: string, body: () => Promise<void>) => void;
declare const expect: (value: unknown) => { toBe(value: unknown): void };

/** Taking a lost answer for "not moved" left the message in a chat that no longer exists. */
test('only an answer says where the chat is', async () => {
  const after = (answers: (boolean | null)[]) => {
    let asked = 0;
    return movedAnyway(async () => answers[Math.min(asked++, answers.length - 1)] ?? null, 0);
  };
  expect(await after([true])).toBe(true);
  expect(await after([null, null, true])).toBe(true);
  expect(await after([false, true])).toBe(true);
  expect(await after([false, false, true])).toBe(false);
  expect(await after([false, null, false, true])).toBe(true);
  expect(await after([null])).toBe(false);
});
