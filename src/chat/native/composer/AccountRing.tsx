/**
 * The account button before the model pill: the agent's logo in a circle filled by the account's tightest limit
 * (`optionLabels.accountRing`). A tap opens Switch Account.
 *
 * CDXC:AgentProviders 2026-12-30 SEE-ALSO: the user's decision (which limit, yellow from 80%, red from 90%) in
 * packages/gx-chat-core/src/menus/account_ring.rs, and the desktop's drawing,
 * apps/desktop/src/app/native_chat/account_ring.rs.
 */

import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { ChatDocument } from '../../rust/document';
import { themedStyles, useTranscriptTheme } from '../transcript/theme';
import { isTrue, num, obj, str, type JsonRecord } from './json';

const SIZE = 28;
const LINE = 2;
const RADIUS = (SIZE - LINE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** The circle's facts, or null while the logo stays inside the model pill. */
export function accountRingOf(document: ChatDocument): JsonRecord | null {
  const labels = obj(document.optionLabels);
  if (!isTrue(labels, 'showModel') || str(labels, 'agentIcon').length === 0) return null;
  return obj(labels?.accountRing);
}

export function ringColor(tone: string, light: boolean, normal: string): string {
  if (tone === 'full') return light ? '#dc2626' : '#ef4444';
  if (tone === 'warn') return light ? '#ca8a04' : '#facc15';
  return normal;
}

export function AccountRing({
  ring,
  signInNote,
  mark,
  onPress,
}: {
  ring: JsonRecord;
  /** Why sending won't work, while the account is signed out. */
  signInNote: string;
  /** The logo with the account's letters. */
  mark: ReactNode;
  onPress: () => void;
}) {
  const styles = useStyles();
  const P = useTranscriptTheme();
  const fraction = Math.min(1, Math.max(0, (num(ring, 'percent') ?? 0) / 100));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Switch account, ${signInNote || str(ring, 'label')}`}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 2 }}
      onPress={onPress}
      style={({ pressed }) => [styles.ring, pressed ? styles.pressed : null]}
    >
      <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} stroke={P.meterTrack} strokeWidth={LINE} fill="none" />
        {fraction > 0 ? (
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke={ringColor(str(ring, 'tone'), P.light, P.meterFill)}
            strokeWidth={LINE}
            fill="none"
            strokeDasharray={`${LENGTH * fraction} ${LENGTH}`}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        ) : null}
      </Svg>
      <View>{mark}</View>
    </Pressable>
  );
}

const useStyles = themedStyles((P) => ({
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: P.border },
}));
