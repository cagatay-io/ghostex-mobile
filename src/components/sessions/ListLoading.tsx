/**
 * The sessions list while no computer has given it a row yet: a few quiet card shapes and no words. The line above the
 * list names a computer that takes longer than 5 s or fails (screens/sessions-screen/MachineNotice.tsx).
 */

import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { SessionsLoadingCopy } from '../../copy';
import { useSidebarInk } from './rows';

/** A list that comes at once never shows the shapes. */
const SHOWN_AFTER_MS = 250;
const FADE_IN_MS = 250;
/** Each shape's two lines, as parts of the row's width. */
const ROWS = [
  [0.62, 0.38],
  [0.48, 0.3],
  [0.7, 0.44],
  [0.55, 0.26],
  [0.66, 0.36],
  [0.42, 0.32],
] as const;

export function ListLoading() {
  const ink = useSidebarInk();
  const shown = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const fade = Animated.timing(shown, {
      toValue: 1,
      delay: SHOWN_AFTER_MS,
      duration: FADE_IN_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [shown]);
  const fill = { backgroundColor: ink.text };
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={SessionsLoadingCopy.label}
      style={[styles.rows, { opacity: shown }]}
    >
      {ROWS.map(([title, detail], index) => (
        <View key={index} style={styles.row}>
          <View style={[styles.icon, fill]} />
          <View style={styles.lines}>
            <View style={[styles.bar, fill, { width: `${title * 100}%` }]} />
            <View style={[styles.bar, styles.detail, fill, { width: `${detail * 100}%` }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rows: { paddingHorizontal: 9, paddingTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56 },
  icon: { width: 24, height: 24, borderRadius: 7, opacity: 0.1 },
  lines: { flex: 1, gap: 8 },
  bar: { height: 9, borderRadius: 4.5, opacity: 0.1 },
  detail: { height: 7, opacity: 0.06 },
});
