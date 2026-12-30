/**
 * Unsend beside a message that still waits to leave (desktop native_chat/unsend.rs): the three dots hold Turn off
 * Unsend, the arrow brings it back to the chat box, and the countdown, next to the message, sends it now. The waiting
 * itself is the core's (packages/gx-chat-core/src/composer/unsend.rs).
 *
 * CDXC:SessionChat 2026-12-23 DECISION: User, on Unsend: "with button like 3 dots next to it to "disable undo"". So
 * these three stay visible beside a waiting message, like the two icons of a queued one (CDXC:SessionChat 2026-10-22 in
 * MessageActions.tsx).
 *
 * CDXC:SessionChat 2026-12-24 DECISION: User: "clicking on the timer itself, like hovering on it, should show an up
 * arrow, and if you click on it, it just sends". The phone has no hover, so the countdown is a filled button that
 * always shows Send's arrow beside the seconds, set apart from Unsend so a tap meant for one never lands on the other.
 *
 * CDXC:SessionChat 2026-12-24 DECISION: User, "i dont like the order of the buttons", picked dots, Unsend, countdown on
 * the Live page, the countdown beside the message.
 */

import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { CountdownRing } from '../../../components/common/CountdownRing';
import { t } from '../../../i18n';
import { setUnsendOn } from '../../../settingsSync/unsend';
import { useTranscriptEnv, type UnsendingMessage } from './context';
import { Glyph } from './icons';
import { openMessageActionsMenu, type MessageMenuAction } from './transcriptMenuStore';

export const turnOffUnsend = (): MessageMenuAction => ({
  label: t('Turn off Unsend'),
  icon: 'circle-off',
  run: () => setUnsendOn(false),
});

/** `start`: beside a message on the left, whose controls stand on its right, so the order is mirrored. */
export function UnsendControls({
  waiting,
  start = false,
  style,
}: {
  waiting: UnsendingMessage;
  start?: boolean;
  style: StyleProp<ViewStyle>;
}) {
  const { dispatch, theme } = useTranscriptEnv();
  const arrow = (
    <Pressable
      key="unsend"
      style={styles.button}
      hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={t('Unsend')}
      onPress={() => dispatch({ type: 'unsend', messageId: waiting.id })}
    >
      <Glyph name="arrow-back-up" size={16} color={theme.foreground} />
    </Pressable>
  );
  const last =
    waiting.attaching === true ? (
      <View
        key="last"
        style={styles.button}
        accessibilityRole="progressbar"
        accessibilityLabel="Image is being uploaded"
      >
        <ActivityIndicator size={13} color={theme.muted} />
      </View>
    ) : (
      <Pressable
        key="last"
        style={({ pressed }) => [
          styles.sendNow,
          start ? styles.sendNowStart : styles.sendNowEnd,
          { backgroundColor: theme.mutedInk(pressed ? 0.35 : 0.18) },
        ]}
        hitSlop={{ top: 10, bottom: 10, left: 2, right: 2 }}
        accessibilityRole="button"
        accessibilityLabel={t('Send now')}
        onPress={() => dispatch({ type: 'sendWaitingNow', messageId: waiting.id })}
      >
        <CountdownRing
          time={{ untilMs: waiting.dueMs, waitMs: waiting.waitMs }}
          track={theme.border}
          color={theme.muted}
        />
        <Glyph name="arrow-up" size={14} color={theme.foreground} strokeWidth={2.4} />
      </Pressable>
    );
  const more = (
    <Pressable
      key="more"
      style={styles.button}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 1 }}
      accessibilityRole="button"
      accessibilityLabel={t('More actions')}
      onPress={() => openMessageActionsMenu([turnOffUnsend()])}
    >
      <Glyph name="dots" size={14} color={theme.muted} />
    </Pressable>
  );
  return (
    <View style={[styles.row, style]}>
      {start ? [last, arrow, more] : [more, arrow, last]}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  button: { width: 24, height: 26, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  sendNow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 26,
    paddingLeft: 3,
    paddingRight: 6,
    borderRadius: 13,
  },
  // Apart from Unsend, on the side away from the message.
  sendNowEnd: { marginLeft: 7 },
  sendNowStart: { marginRight: 7 },
});
