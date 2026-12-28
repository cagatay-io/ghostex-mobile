/**
 * What the Sessions page's rows wear while their computer can't be reached (machines/awayComputers.ts): a chat turns
 * dim and carries a crossed-out laptop, a closed project says "not live". A tap on either opens the card about that
 * computer (screens/sessions-screen/AwayCard.tsx); the row itself still opens its chat as it was last read.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { create } from 'zustand';

import { MachineNoticeCopy } from '../../copy';
import { useAwayComputersStore } from '../../machines/awayComputers';
import { useMachinesStore } from '../../machines/store';
import { LaptopOffGlyph } from './icons';
import { machineShortName } from './machineNotice';
import { useSidebarInk } from './rows';

/** Clearly behind the live chats, and still easy to read: 4.6 to 1 on both appearances. */
const DIM = 0.65;
const FADE_MS = 250;

/** The computer the card is open about; null while it is closed. */
export const useAwayCardStore = create<{ machineId: string | null }>(() => ({ machineId: null }));

/** Whether a chat's computer can't be reached, so what its row says is old. */
export const useAway = (machineId: string | undefined): boolean =>
  useAwayComputersStore((state) => machineId !== undefined && state.away[machineId] !== undefined);

/** A row's opacity: 1, fading to `DIM` while its computer is away. */
export function useAwayOpacity(away: boolean): Animated.Value {
  const opacity = useRef<Animated.Value | null>(null);
  opacity.current ??= new Animated.Value(away ? DIM : 1);
  const drawn = useRef(away);
  useEffect(() => {
    if (drawn.current === away) return;
    drawn.current = away;
    Animated.timing(opacity.current!, {
      toValue: away ? DIM : 1,
      duration: FADE_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [away]);
  return opacity.current;
}

/** A row drawn elsewhere, dimmed as a chat of the list is. */
export function AwayDim({
  machineId,
  style,
  children,
}: {
  machineId: string | undefined;
  style?: ViewStyle;
  children: ReactNode;
}) {
  const opacity = useAwayOpacity(useAway(machineId));
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

function useCannotReach(machineId: string): string {
  const record = useMachinesStore((state) => state.machines.find((machine) => machine.id === machineId));
  return record === undefined ? '' : MachineNoticeCopy.cannotReach(machineShortName(record));
}

/**
 * "Can't reach Studio" as VoiceOver's and TalkBack's value for a row with a name of its own, which hides what stands in
 * it; undefined while the computer answers.
 */
export function useAwayValue(machineId: string | undefined, away: boolean): { text: string } | undefined {
  const text = useCannotReach(machineId ?? '');
  return away ? { text } : undefined;
}

/** The crossed-out laptop at a chat's right, where its computer's icon stands otherwise; nothing while it answers. */
export function AwayMark({ machineId, size }: { machineId: string; size: number }) {
  const ink = useSidebarInk();
  const away = useAway(machineId);
  const label = useCannotReach(machineId);
  if (!away) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 16, bottom: 16, left: 12, right: 10 }}
      onPress={(event) => {
        event.stopPropagation();
        useAwayCardStore.setState({ machineId });
      }}
    >
      <LaptopOffGlyph size={size} color={ink.text} />
    </Pressable>
  );
}

/** Whether every one of these computers can't be reached: those a project's chats run on. */
export const useAllAway = (machineIds: readonly string[]): boolean =>
  useAwayComputersStore(
    (state) => machineIds.length > 0 && machineIds.every((machineId) => state.away[machineId] !== undefined),
  );

/** On a project that shows no chat of its own (closed, or none in it) while its computers are away (`useAllAway`). */
export function NotLive({ machineId }: { machineId: string }) {
  const ink = useSidebarInk();
  const label = useCannotReach(machineId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 14, bottom: 14, left: 12, right: 6 }}
      onPress={(event) => {
        event.stopPropagation();
        useAwayCardStore.setState({ machineId });
      }}
    >
      <Text style={[styles.notLive, { color: ink.muted }]}>{MachineNoticeCopy.notLive}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ notLive: { fontSize: 13, lineHeight: 18 } });
