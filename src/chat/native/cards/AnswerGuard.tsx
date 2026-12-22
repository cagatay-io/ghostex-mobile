/**
 * Keeps an answer with the card it was pressed on: it goes out only when the same card with the same answers was on
 * screen from touch-down to lift, and had been there for `ANSWER_ARM_MS` at the lift. Every card that answers an
 * approval or a question uses it.
 *
 * A card that is replaced in place keeps its buttons mounted, so a finger that landed on one card's Deny would lift on
 * the next card's answer. Locking the buttons is not enough: React Native calls `onPress` at the lift even for a button
 * disabled under the finger. So the buttons take `key`, which mounts new ones for another card or list and ends the
 * press with the old ones, and send through `press`, which waits for a tap meant for what was there before. Only the
 * buttons take the key, not their card: a remounted card would drop the keyboard and what is typed in it.
 */

import { useEffect, useRef } from 'react';

/** How long a card's answers stand before they take a tap (desktop `approval_armed`). */
const ANSWER_ARM_MS = 400;

export type AnswerGuard = {
  /** The card and its answers, for the `key` of every button that answers it. */
  key: string;
  /** Whether the answers have stood long enough to take a tap. */
  armed: () => boolean;
  /** `send` as a button's `onPress`: nothing goes out before the answers are armed. */
  press: (send: () => void) => () => void;
};

/** The guard of `card` (what tells it from the next one) and its `answers`, their words in order. */
export function useAnswerGuard(card: string, answers: string[]): AnswerGuard {
  const key = JSON.stringify([card, answers]);
  // An elapsed-time clock, so a change of the device's clock does not lock the answers.
  const shown = useRef({ key: '', at: 0 });
  useEffect(() => {
    shown.current = { key, at: performance.now() };
  }, [key]);
  const armed = () => shown.current.key === key && performance.now() - shown.current.at >= ANSWER_ARM_MS;
  return {
    key,
    armed,
    press: (send) => () => {
      if (armed()) send();
    },
  };
}
