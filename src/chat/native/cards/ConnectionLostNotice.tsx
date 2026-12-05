/**
 * "Reconnecting to <computer>…": a one-line card in its own row above the working card and the
 * cards, while the chat has heard nothing from its computer for `NOTICE_AFTER_MS`
 * (`silentSince` on the chat link, `rust/machine-link.ts`). It goes away as soon as the computer
 * answers again.
 *
 * Phone only: the phone reaches its computer through an SSH tunnel that can stall without closing,
 * so the link checks that the computer still answers. The desktop chat has no such check yet.
 */

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ChatDocument } from '../../rust/document';
import type { MachineConnectionTarget } from '../../../machines/credentials';
import { useMachinesStore } from '../../../machines/store';
import { useCloudBoxesStore } from '../../../cloudBoxes/store';
import { boxIdOfMachine, wakesOnSend } from '../../../cloudBoxes/types';
import { chatMachineLink } from '../../rust/machine-link';
import { SINGLE_LINE_CARD, SINGLE_LINE_TITLE, singleLineBoxedShell } from '../transcript/singleLineCard';
import { useTranscriptTheme } from '../transcript/theme';
import { STACK_GAP } from './NativeChatCards';
import { Spinner } from './primitives';
import { cardGap, workingCardShown } from './WorkingCard';

/** A quick reconnect stays quiet; Voice mode waits as long before its "Reconnecting to …" line (`voice/readAloud.ts`). */
const NOTICE_AFTER_MS = 5_000;

/** Whether `ConnectionLostNotice` would currently render for `machine` and `document`. */
export function useConnectionLostNoticeShown(
  machine: MachineConnectionTarget,
  active: boolean,
  document: ChatDocument | null,
): boolean {
  const lost = useConnectionLost(machine, active);
  const box = useCloudBoxesStore((state) => {
    const boxId = boxIdOfMachine(machine.id);
    return boxId === null ? null : (state.entries[boxId]?.box ?? null);
  });
  if (document?.computerNotice != null) return false;
  return lost && !(box !== null && wakesOnSend(box.state));
}

export function ConnectionLostNotice({
  machine,
  active,
  document,
  gapBelow: explicitGapBelow,
}: {
  machine: MachineConnectionTarget;
  active: boolean;
  document: ChatDocument | null;
  gapBelow?: number;
}) {
  const lost = useConnectionLost(machine, active);
  const box = useCloudBoxesStore((state) => {
    const boxId = boxIdOfMachine(machine.id);
    return boxId === null ? null : (state.entries[boxId]?.box ?? null);
  });
  const computer = useMachinesStore((state) => {
    const record = state.machines.find((entry) => entry.id === machine.id);
    if (record !== undefined && record.name.length > 0) return record.name;
    // A box's hidden machine is not saved, so it is named by its box.
    return box?.name ?? machine.username;
  });
  // A stopped or paused box is asleep, not lost: its chat already says sending a message wakes it.
  if (!lost || (box !== null && wakesOnSend(box.state))) return null;
  const title = `Reconnecting to ${computer}…`;
  const bottomPad = explicitGapBelow ?? (document === null ? STACK_GAP : gapBelow(document));
  return <SpinnerNotice title={title} gapBelow={bottomPad} />;
}

/**
 * The one-line card with a spinner this notice draws, in its own row: also the chat's
 * "Switching to Terminal-based" while the agent reopens (`NativeChatScreen.tsx`).
 */
export function SpinnerNotice({ title, gapBelow: bottomPad }: { title: string; gapBelow: number }) {
  const theme = useTranscriptTheme();
  return (
    <View
      style={[styles.row, { paddingBottom: bottomPad }]}
      accessibilityLiveRegion="polite"
    >
      <View style={[singleLineBoxedShell(theme), styles.card]} accessible accessibilityLabel={title}>
        <View style={styles.spinner}>
          <Spinner size={SINGLE_LINE_CARD.tile.glyphSize} color={theme.muted} />
        </View>
        <Text style={[SINGLE_LINE_TITLE, styles.title, { color: theme.foreground }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </View>
  );
}

/**
 * The notice's share of the stack's gap under it, like the working card's (`cardGap`): a full
 * `STACK_GAP` above the working card, otherwise what that card would leave above the cards band or
 * the composer.
 */
function gapBelow(document: ChatDocument): number {
  return workingCardShown(document) ? STACK_GAP : cardGap(document);
}

/** Whether `machine`'s chat link has been silent for `NOTICE_AFTER_MS`. Watches it only while `active`. */
function useConnectionLost(machine: MachineConnectionTarget, active: boolean): boolean {
  const latest = useRef(machine);
  latest.current = machine;
  const [since, setSince] = useState<number | null>(null);
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!active) {
      setSince(null);
      return;
    }
    const link = chatMachineLink(latest.current);
    const update = () => setSince(link.silentSince());
    update();
    return link.watchSilence(update);
  }, [active, machine.id]);
  useEffect(() => {
    if (since === null) {
      setDue(false);
      return;
    }
    const wait = since + NOTICE_AFTER_MS - Date.now();
    setDue(wait <= 0);
    if (wait <= 0) return;
    const timer = setTimeout(() => setDue(true), wait);
    return () => clearTimeout(timer);
  }, [since]);
  return due;
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  card: {
    height: SINGLE_LINE_CARD.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: SINGLE_LINE_CARD.paddingX,
  },
  spinner: {
    width: SINGLE_LINE_CARD.tile.size,
    height: SINGLE_LINE_CARD.tile.size,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
});
