/**
 * The key bar and command pad's shared input for the shown session (`terminalKeyInput.ts`) wired to the native
 * module, platform haptics and the key haptics setting. Switching tabs starts with no armed modifier; the
 * native view's report that a software-keyboard key used a one-shot modifier clears it here too.
 * `useKeyPress`: a finger's press on a key of the pad or its Keys layer.
 */

import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Platform, type GestureResponderEvent, type NativeTouchEvent } from 'react-native';
import * as Haptics from 'expo-haptics';

import { GhostexNative } from '../../../modules/ghostex-native/src';
import { useSettingsStore } from '../../settings/store';
import { reportTerminalEscape } from '../../terminal/attention';
import { pressFromTouch, TerminalKeyInput, type ModifierState } from './terminalKeyInput';

const haptics = {
  click: (): void => {
    const feedback =
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Keyboard_Tap)
        : Haptics.selectionAsync();
    // Haptics are best effort; a failed tick must not prevent terminal input.
    void feedback.catch(() => undefined);
  },
  // A distinct, crisp second click when a held modifier locks, so arming is felt without looking.
  lock: (): void => {
    const feedback =
      Platform.OS === 'android'
        ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
    // Haptics are best effort, as for the ordinary press tick.
    void feedback.catch(() => undefined);
  },
};

const hapticsEnabled = (): boolean => useSettingsStore.getState().settings.keyBarHapticsEnabled;

export type TerminalKeyInputState = { input: TerminalKeyInput; modifiers: ModifierState };

/** `sessionKey` null: no terminal is shown; the input exists but nothing renders that uses it. */
export function useTerminalKeyInput(sessionKey: string | null): TerminalKeyInputState {
  const input = useMemo(
    () =>
      new TerminalKeyInput({
        sessionKey: sessionKey ?? '',
        native: GhostexNative,
        haptics,
        hapticsEnabled,
        onEscape: sessionKey === null ? undefined : () => reportTerminalEscape(sessionKey),
      }),
    [sessionKey],
  );
  useEffect(() => {
    if (sessionKey === null) return;
    input.clearModifiers();
    const subscription = GhostexNative.addListener('onKeyModifiersConsumed', (event) => {
      if (event.sessionKey === sessionKey) input.modifiersConsumed();
    });
    return () => {
      subscription.remove();
      input.dispose();
    };
  }, [input, sessionKey]);
  const modifiers = useSyncExternalStore(input.subscribe, input.getModifiers, input.getModifiers);
  return { input, modifiers };
}

type TouchId = NativeTouchEvent['identifier'];

/**
 * The fingers that `event`, a touch's start, reports as new on the view they hit. `changedTouches` alone also names a
 * finger that landed elsewhere in the same moment, whose end this view never hears; React Native sends `targetTouches`
 * (every finger on that view) but leaves it out of its types.
 */
function landedHere({ nativeEvent }: GestureResponderEvent): TouchId[] {
  const event: NativeTouchEvent & { targetTouches?: readonly NativeTouchEvent[] } = nativeEvent;
  const landed = event.changedTouches.map((touch) => touch.identifier);
  if (event.targetTouches === undefined) return landed;
  return event.targetTouches.map((touch) => touch.identifier).filter((id) => landed.includes(id));
}

export type KeyPress = {
  /** For the key's `Pressable`. */
  touch: {
    onStartShouldSetResponderCapture: (event: GestureResponderEvent) => boolean;
    onTouchEnd: (event: GestureResponderEvent) => void;
    onTouchCancel: (event: GestureResponderEvent) => void;
  };
  /** Its `onPressIn`: `key` sends the key and returns what ends its repeat (`TerminalKeyInput.pressKey`). */
  send: (key: () => (() => void) | undefined) => void;
  /** Its `onPressOut`. */
  end: () => void;
  /** Asked in its `onPress` and `onLongPress`: whether what acts then may act. Always, for a press without a touch. */
  stands: (event: GestureResponderEvent) => boolean;
};

/**
 * One key's press by touch. It belongs to the finger that began it: React Native keeps a press until every finger on
 * the screen is up, and lets any of them slide back onto the key, but the key's repeat ends with its own finger, and no
 * other one sends it. A key that goes away while it is held stops as well: it never hears its finger lift.
 * It also belongs to the terminal it began on. Each change of the shown session brings a new `input`
 * (`useTerminalKeyInput`), so a press that finds another one, also after a change and back, does nothing any more.
 */
export function useKeyPress(input: TerminalKeyInput): KeyPress {
  const press = useRef<{
    input: TerminalKeyInput;
    finger: TouchId | undefined;
    lifted: boolean;
    stop?: () => void;
  } | null>(null);
  useEffect(() => () => press.current?.stop?.(), []);
  const lift = (event: GestureResponderEvent): void => {
    const current = press.current;
    if (current === null || !event.nativeEvent.changedTouches.some((touch) => touch.identifier === current.finger)) {
      return;
    }
    current.lifted = true;
    current.stop?.();
  };
  return {
    touch: {
      // React Native asks this once before each press; `onPressIn` comes again when the finger slides off and back.
      onStartShouldSetResponderCapture: (event) => {
        press.current = { input, finger: landedHere(event).at(0), lifted: false };
        return false;
      },
      onTouchEnd: lift,
      onTouchCancel: lift,
    },
    send: (key) => {
      const current = press.current;
      if (current === null || current.lifted || current.input !== input) return;
      current.stop = key();
    },
    end: () => press.current?.stop?.(),
    stands: (event) => !pressFromTouch(event) || press.current?.input === input,
  };
}
