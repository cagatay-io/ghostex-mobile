/**
 * The time an Undo has left: a ring that empties clockwise with the seconds in it. The desktop's is
 * `apps/desktop/src/app/window/toast/undo_clock.rs`, with the user's words (CDXC:AppModal 2026-12-30 DECISION). It is also
 * the countdown beside a message that waits to leave (`UnsendControls.tsx`).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { GhostexUiScale } from '../../theme/palette';
import { useReduceMotion } from './reduceMotion';

/** When an Undo is over, and how long it had. */
export type UndoTime = { readonly untilMs: number; readonly waitMs: number };

const RING = 20;
const STROKE = 1.5;
const RADIUS = (RING - STROKE) / 2;
const AROUND = 2 * Math.PI * RADIUS;
const FRAME_MS = 50;
/** With Reduce Motion only the second changes. */
const STILL_FRAME_MS = 200;

export function CountdownRing({ time, track, color }: { time: UndoTime; track: string; color: string }) {
  const still = useReduceMotion();
  const [now, setNow] = useState(() => Date.now());
  const { untilMs } = time;
  useEffect(() => {
    const timer = setInterval(
      () => {
        const at = Date.now();
        setNow(at);
        if (at >= untilMs) clearInterval(timer);
      },
      still ? STILL_FRAME_MS : FRAME_MS,
    );
    return () => clearInterval(timer);
  }, [still, untilMs]);
  const left = Math.max(0, untilMs - now);
  const seconds = Math.max(1, Math.ceil(left / 1000));
  const share = Math.min(1, (still ? seconds * 1000 : left) / Math.max(1, time.waitMs));
  return (
    <View
      style={styles.ring}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={RING} height={RING} style={styles.turned}>
        <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={track} strokeWidth={STROKE} fill="none" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={RADIUS}
          stroke={color}
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={[AROUND, AROUND]}
          strokeDashoffset={-AROUND * (1 - share)}
        />
      </Svg>
      <Text style={[styles.seconds, { color }]} allowFontScaling={false}>
        {seconds}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  turned: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
  seconds: { fontSize: GhostexUiScale.textMin, lineHeight: 13, fontVariant: ['tabular-nums'] },
});
