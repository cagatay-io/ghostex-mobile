/**
 * A short notice anywhere in the app: `showToast("No microphone permission.")` fades the app's own toast
 * (`NoticeToast`) in above the bottom of the screen and away by itself. `ToastHost` sits once at the app's root.
 *
 * CDXC:PhoneDialogs 2026-11-28 DECISION:
 * User, picking from the dialogs page: short notices use the app's own toast on both phones, in place of Android's
 * system toast and the title-only system alert iOS showed for the same message.
 */

import { useRef, useSyncExternalStore } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import NoticeToast, { staysUnderNext, type Notice } from './NoticeToast';
import { useKeyboardTop } from './keyboard/keyboardFrame';

/** A notice on screen, or on its way out (`notice` null) until it has faded. */
type Shown = { id: number; notice: Notice | null };

/**
 * The notices on screen, oldest first.
 *
 * CDXC:PhoneDialogs 2026-12-25 DECISION:
 * User, asked about notices that left before their button could be pressed, "Do it": a notice with a button stays long enough to read and press it (about 8 seconds, or until it is used or closed), and a new notice never takes it away unseen. A new notice stands above the ones whose button is still unused, which keep their place under the finger; one without a button is still replaced by the next.
 *
 * CDXC:PhoneDialogs 2026-12-25 WHY: two with a button at most (`staysUnderNext`). Six quick Inbox answers put six on screen, over half the list and the rows wanted next, so a third takes the oldest away.
 */
let stack: readonly Shown[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function setStack(next: readonly Shown[]): void {
  stack = next;
  for (const listener of listeners) listener();
}

export function showToast(
  message: string,
  {
    error = false,
    title,
    action,
    lasting,
    kind,
    durationMs,
  }: Partial<Pick<Notice, 'error' | 'title' | 'action' | 'lasting' | 'kind' | 'durationMs'>> = {},
): number {
  if (message.length === 0) return 0;
  const id = nextId++;
  const notice: Notice = { id, title, message, error, kind, announce: true, action, lasting, durationMs };
  const stays = staysUnderNext(stack, (shown) => shown.notice?.action !== undefined, action !== undefined);
  setStack([...stays, { id, notice }]);
  return id;
}

/** Puts `message` in the notice `showToast` returned `id` for, if it still shows, without announcing it again. */
export function replaceToastMessage(id: number, message: string): void {
  if (message.length === 0) return;
  setStack(
    stack.map(({ id: shownId, notice }) => ({
      id: shownId,
      notice: shownId === id && notice !== null ? { ...notice, message, announce: false } : notice,
    })),
  );
}

/** Takes the notice `showToast` returned `id` for away, if it still shows. */
export function clearToast(id: number): void {
  if (!stack.some((shown) => shown.id === id && shown.notice !== null)) return;
  setStack(stack.map((shown) => (shown.id === id ? { id, notice: null } : shown)));
}

/** The room something floating above a screen's bottom bar takes (the Inbox card), which the notice stands above. */
let lift = 0;

export function setToastLift(points: number): void {
  if (lift === points) return;
  lift = points;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Clear of the bottom bars and the home indicator, or just above the keyboard while it is up. */
export function ToastHost() {
  const shown = useSyncExternalStore(subscribe, () => stack);
  const lifted = useSyncExternalStore(subscribe, () => lift);
  // The lowest holds still while it shows, only giving way to something taller: a card that shrinks under it would move its
  // button from under the finger.
  const held = useRef({ id: 0, lift: 0 });
  const lowest = shown[0]?.id ?? 0;
  if (lowest === 0 || lowest !== held.current.id || lifted === 0 || lifted > held.current.lift) {
    held.current = { id: lowest, lift: lifted };
  }
  const insets = useSafeAreaInsets();
  const windowHeight = useWindowDimensions().height;
  const keyboardTop = useKeyboardTop();
  const bottom = keyboardTop !== null ? windowHeight - keyboardTop + 16 : insets.bottom + 96 + held.current.lift;
  if (shown.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={[styles.stack, { bottom }]}>
      {shown.map(({ id, notice }) => (
        <NoticeToast
          key={id}
          notice={notice}
          onDismiss={() => clearToast(id)}
          onHidden={() => setStack(stack.filter((other) => other.id !== id))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // Reversed: the oldest is the lowest, and a new one comes above it.
  stack: { position: 'absolute', left: 16, right: 16, flexDirection: 'column-reverse', gap: 8 },
});
