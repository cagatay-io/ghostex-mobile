/**
 * Autopilot's line at the bottom of the card it is looking at (gx-chat-core `extras/autopilot_card.rs`, desktop
 * `native_chat/autopilot_cards.rs`): "Autopilot is looking at this.", "Autopilot is asking its supervisor.",
 * "Autopilot answers this at 3:42 PM if you don't." or "Autopilot won't run this: <reason>.", with "Leave it to me"
 * while Autopilot has not decided. The core words it and decides when it shows; a computer that sends none of this
 * leaves `line` empty and nothing is drawn.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { UserAction } from '../../rust/actions';
import { useTranscriptTheme } from '../transcript/theme';
import { Glyph } from './icons';
import { obj, str } from './json';

export function AutopilotLine({
  line,
  dispatch,
}: {
  /** The core's `{ text, leave }`, or nothing. */
  line: unknown;
  dispatch: (action: UserAction) => void;
}) {
  const P = useTranscriptTheme();
  const value = obj(line);
  const text = str(value, 'text');
  if (value === null || text.length === 0) return null;
  const leave = obj(value.leave);
  const command = obj(leave?.command);
  return (
    <View style={styles.line}>
      <Glyph name="plane" size={13} color={P.cardMuted} />
      <Text style={[styles.text, { color: P.cardMuted }]}>{text}</Text>
      {leave !== null && command !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={str(leave, 'label')}
          hitSlop={6}
          onPress={() => dispatch(command as unknown as UserAction)}
          style={({ pressed }) => [
            styles.leave,
            { backgroundColor: P.ink(pressed ? (P.light ? 0.09 : 0.11) : P.light ? 0.05 : 0.06) },
          ]}
        >
          <Text style={[styles.leaveText, { color: P.ink(0.85) }]}>{str(leave, 'label')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 6, minWidth: 0 },
  text: { flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 17 },
  leave: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  leaveText: { fontSize: 12.5, fontWeight: '500' },
});
