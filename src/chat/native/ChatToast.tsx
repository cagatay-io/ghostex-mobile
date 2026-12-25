/**
 * The chat's short-lived toast ("Copied", a link's error, the Inbox's Undo), shown just above the chat's controls:
 * it sits at the bottom of the transcript, over the cards and the chat box (`NativeChatScreen.tsx`), as the
 * desktop puts a chat's toast above its Inbox bar or chat box (CDXC:AppModal 2026-12-22 in
 * apps/desktop/src/app/window/toast/placement.rs). It is the shared toast card (`toastLook.ts`): a neutral card with
 * its kind's dot, and an action as the word alone behind a thin divider.
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { useWasmMaskedText } from '../../broadcast/wasmMask';
import { NOTICE_WITH_BUTTON_MS, staysUnderNext } from '../../components/common/NoticeToast';
import {
  TOAST_DOT_SIZE,
  toastCardColors,
  toastDotColor,
  toastShadow,
  type ToastKind,
} from '../../components/common/toastLook';
import { useTranscriptTheme } from './transcript/theme';

/** One toast; a new `id` shows it again even with the same words. One with an `action` (the
 * Inbox's Undo) shows its button and a close button at its end and stays `durationMs`, else long enough to press it.
 * `kind` colours its dot; without one an error is red and anything else green. */
type ChatNotice = {
  id: number;
  title?: string;
  message: string;
  error: boolean;
  kind?: ToastKind;
  action?: { label: string; onPress: () => void };
  durationMs?: number;
};
export type Toast = ChatNotice | null;

/** How long a toast without a button stays. */
const SHOWN_MS = 2600;

/** The dot's kind for a chat toast request's `level`. */
export function toastKindOfLevel(level: string | undefined): ToastKind | undefined {
  return level === 'info' || level === 'success' || level === 'warning' || level === 'error' ? level : undefined;
}

/**
 * The chat's toasts just above its controls: a new one stands above the newest whose button is still unused, and one without
 * a button is replaced by the next (CDXC:PhoneDialogs 2026-12-25 in src/components/common/appToast.tsx).
 */
export function ChatToast({ toast }: { toast: Toast }) {
  const [stack, setStack] = useState<readonly ChatNotice[]>([]);
  useEffect(() => {
    if (toast === null) return;
    const hasButton = (shown: ChatNotice): boolean => shown.action !== undefined;
    setStack((now) => [...staysUnderNext(now, hasButton, hasButton(toast)), toast]);
  }, [toast]);
  if (stack.length === 0) return null;
  return (
    <View pointerEvents="box-none" style={styles.stack}>
      {stack.map((shown) => (
        <ToastCard
          key={shown.id}
          shown={shown}
          onGone={() => setStack((now) => now.filter((other) => other.id !== shown.id))}
        />
      ))}
    </View>
  );
}

function ToastCard({ shown, onGone }: { shown: ChatNotice; onGone: () => void }) {
  const theme = useTranscriptTheme();
  const opacity = useRef(new Animated.Value(0)).current;
  const gone = useEffectEvent(onGone);
  const shownMs = shown.durationMs ?? (shown.action === undefined ? SHOWN_MS : NOTICE_WITH_BUTTON_MS);
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => gone());
    }, shownMs);
    return () => clearTimeout(timer);
  }, [opacity, shownMs]);
  // A notice can quote agent text (a tapped answer, a session's title), so it is read as Markdown.
  const shownTitle = useWasmMaskedText(shown.title ?? '', { chat: true });
  const shownMessage = useWasmMaskedText(shown.message, { chat: true });
  const action = shown.action;
  const colors = toastCardColors(theme.light);
  const kind: ToastKind = shown.kind ?? (shown.error ? 'error' : 'success');
  return (
    <Animated.View
      pointerEvents={action === undefined ? 'none' : 'box-none'}
      style={[styles.row, { opacity }]}
      accessibilityLiveRegion="polite"
    >
      <View
        style={[
          styles.toast,
          toastShadow(theme.light),
          { backgroundColor: colors.background, borderColor: colors.border },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: toastDotColor(kind, theme.light) }]} />
        <View style={styles.words}>
          {shown.title !== undefined ? (
            <Text style={[styles.toastTitle, { color: colors.title }]} numberOfLines={1}>
              {shownTitle}
            </Text>
          ) : null}
          <Text
            style={[
              shown.title === undefined ? styles.toastTitle : styles.toastText,
              { color: shown.title === undefined ? colors.title : colors.detail },
            ]}
            numberOfLines={shown.title === undefined ? 1 : 2}
          >
            {shownMessage}
          </Text>
        </View>
        {action !== undefined ? (
          <View style={[styles.actionCell, { borderLeftColor: colors.divider }]}>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                action.onPress();
                onGone();
              }}
              style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.pressed }]}
            >
              <Text style={[styles.actionText, { color: colors.title }]}>{action.label}</Text>
            </Pressable>
          </View>
        ) : null}
        {action !== undefined ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onGone} hitSlop={10}>
            <Text style={[styles.actionText, { color: colors.detail }]}>✕</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Reversed: the oldest is the lowest, and a new one comes above it.
  stack: { position: 'absolute', bottom: 8, left: 16, right: 16, flexDirection: 'column-reverse', gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'center' },
  toast: {
    flexShrink: 1,
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    alignSelf: 'flex-start',
    marginTop: (18 - TOAST_DOT_SIZE) / 2,
    width: TOAST_DOT_SIZE,
    height: TOAST_DOT_SIZE,
    borderRadius: TOAST_DOT_SIZE / 2,
  },
  words: { flexShrink: 1, gap: 2 },
  toastTitle: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  toastText: { fontSize: 12, lineHeight: 17 },
  actionCell: { borderLeftWidth: StyleSheet.hairlineWidth * 2, paddingLeft: 6 },
  action: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  actionText: { fontSize: 13, fontWeight: '600' },
});
