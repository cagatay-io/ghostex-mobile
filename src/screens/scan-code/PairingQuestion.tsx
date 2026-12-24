/**
 * The frame of the questions a pairing code meets before it is used (PairingConfirmView, PairingSyncView): a round mark,
 * the question, a card naming the computer as its code does, a sentence, and two answers at the bottom.
 */

import { useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Masked } from '../../broadcast/Masked';
import { SetupButton, useSetupText } from '../../components/onboarding/SetupPrimitives';
import { PairingConfirmCopy } from '../../copy';
import { GhostexRadii, GhostexStrokeWidth } from '../../theme/palette';
import { useAppearance, type Appearance } from '../../theme/useAppearance';

export type PairingQuestionProps = {
  mark: ReactNode;
  title: string;
  /** The computer's name as the code says it; null when the code carries none. */
  computer: string | null;
  rows?: readonly { label: string; value: string }[];
  body: string;
  problem?: string | null;
  yes: { label: string; busy?: boolean; onPress: () => void };
  no: { label: string; disabled?: boolean; onPress: () => void };
};

export default function PairingQuestion({
  mark,
  title,
  computer,
  rows = [],
  body,
  problem = null,
  yes,
  no,
}: PairingQuestionProps) {
  const appearance = useAppearance();
  const setupText = useSetupText();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.mark}>{mark}</View>
        <Text style={[setupText.titleLg, setupText.center]} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.card}>
          <Text style={styles.name} numberOfLines={3}>
            {computer === null ? PairingConfirmCopy.noName : <Masked text={computer} />}
          </Text>
          {rows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Text style={styles.label}>{row.label}</Text>
              <Text style={styles.value} numberOfLines={2}>
                <Masked text={row.value} />
              </Text>
            </View>
          ))}
        </View>
        <Text style={[setupText.lede, setupText.center]}>{body}</Text>
        {problem !== null ? (
          <Text style={styles.problem} accessibilityLiveRegion="polite">
            {problem}
          </Text>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        <SetupButton variant="primary" large label={yes.label} busy={yes.busy} onPress={yes.onPress} />
        <SetupButton large label={no.label} disabled={no.disabled} onPress={no.onPress} />
      </View>
    </View>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    container: {
      flex: 1,
    },
    body: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: 24,
      paddingVertical: 16,
      gap: 18,
    },
    footer: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 8,
      gap: 10,
    },
    mark: {
      alignSelf: 'center',
      width: 68,
      height: 68,
      borderRadius: 34,
      backgroundColor: appearance.card,
      borderWidth: GhostexStrokeWidth,
      borderColor: appearance.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      gap: 8,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: GhostexRadii.section,
      backgroundColor: appearance.card,
      borderWidth: GhostexStrokeWidth,
      borderColor: appearance.border,
    },
    name: {
      color: appearance.foreground,
      fontSize: 18,
      fontWeight: '600',
      textAlign: 'center',
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 12,
    },
    label: {
      color: appearance.muted,
      fontSize: 13.5,
    },
    value: {
      flexShrink: 1,
      color: appearance.foreground,
      fontSize: 13.5,
      textAlign: 'right',
    },
    problem: {
      color: appearance.danger,
      fontSize: 13.5,
      lineHeight: 19,
      textAlign: 'center',
    },
  });
