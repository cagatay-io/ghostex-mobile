/**
 * The chat's text size on this phone (Settings › Chat › Text size): every transcript style sheet made with
 * `chatTextSheet` has its font sizes and line heights scaled by it. A sheet is made once per size; the transcript
 * remounts its list when the size changes (`useChatTextKey`), so every row reads its sheet anew.
 *
 * CDXC:SessionChat 2026-12-03 DECISION:
 * User picked Build now for "Chat text size and code font on the phone" (Q5437), then "Stepper" for the text size
 * (Q5927: a minus and plus row in steps of 10% from 80% to 150%, like the terminal font size row), and on the code
 * font (Q5928) wrote "I think no need for font changing on phone tho", so there is no code font setting: code keeps
 * the phone's monospace and follows the text size. The size is this phone's own setting, never synced, and the phone's
 * system text size still applies on top. JavaScript only, so it reaches phones over the air.
 */

import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useSettingsStore } from '../../../settings/store';

/** The text size as a multiple (1 is the chat's own sizes). */
function scaleNow(): number {
  return useSettingsStore.getState().settings.chatTextScale / 100;
}

/** The text size, re-rendering when it changes. */
export function useChatTextScale(): number {
  return useSettingsStore((state) => state.settings.chatTextScale) / 100;
}

/** A key that changes with the text size: the transcript remounts its list on it. */
export function useChatTextKey(): string {
  return String(useSettingsStore((state) => state.settings.chatTextScale));
}

/** `size` at the chat's text size (now, or `scale`), to the nearest quarter point. */
export function scaledSize(size: number, scale: number = scaleNow()): number {
  return scale === 1 ? size : Math.round(size * scale * 4) / 4;
}

type AnyStyle = ViewStyle | TextStyle | ImageStyle;

/** One style with its font size and line height at `scale`. */
function styleAt<S extends AnyStyle>(style: S, scale: number): S {
  const text = style as TextStyle;
  const hasSize = typeof text.fontSize === 'number';
  const hasLine = typeof text.lineHeight === 'number';
  if (!hasSize && !hasLine) return style;
  return {
    ...text,
    ...(hasSize ? { fontSize: scaledSize(text.fontSize as number, scale) } : {}),
    ...(hasLine ? { lineHeight: scaledSize(text.lineHeight as number, scale) } : {}),
  } as S;
}

/**
 * `StyleSheet.create` for a transcript sheet kept at module level: each style reads, when used, as set for the
 * current text size (a sheet per size, made once).
 */
export function chatTextSheet<T extends { [P in keyof T]: AnyStyle }>(styles: T): T {
  const base = StyleSheet.create(styles);
  const made = new Map<number, T>([[1, base]]);
  const current = (): T => {
    const scale = scaleNow();
    let sheet = made.get(scale);
    if (sheet === undefined) {
      const scaled = {} as T;
      for (const name of Object.keys(base) as (keyof T)[]) scaled[name] = styleAt(base[name], scale);
      sheet = StyleSheet.create(scaled);
      made.set(scale, sheet);
    }
    return sheet;
  };
  const view = {} as T;
  for (const name of Object.keys(base) as (keyof T)[]) {
    Object.defineProperty(view, name, { enumerable: true, get: () => current()[name] });
  }
  return view;
}
