/**
 * The Sessions page's line about computers: the one that needs the user (sign in again, set it up), whose list the phone
 * never read, that is slow, or that is still connecting after 5 s, and a phone with no internet of its own
 * (`machineNotice` and `noticeLine` in src/components/sessions/machineNotice.ts hold the rule). It is the grey line
 * under the page's title, or stands in the screen's flow where there is none, so nothing ever covers the rows. Its tap
 * opens the Connections sheet (src/components/sessions/ConnectionsSheet.tsx), which has the full reason, the fix, Retry
 * and Logs. A computer that just can't be reached is said by its rows instead (src/machines/awayComputers.ts).
 *
 * CDXC:RemoteMachines 2026-12-06 DECISION:
 * User: "I dont like seeing the machine icons on the top right here", then (Q717) "Show only on a problem": "Hide the
 * row completely while all computers are connected. If one goes offline, turns slow, or stalls while connecting, show
 * a single quiet alert line above the tabs that opens Connections on tap." Supersedes the 2026-11-12 row of computer
 * icons (Q2739) and the 2026-11-15 rule that left this line out while those icons showed. 2026-12-28: a computer that
 * can't be reached dims its chats instead, and the line has no red mark any more: the user called that "very ugly".
 */

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { noticeLine, saidByRows, type NoticeEntry } from '../../components/sessions/machineNotice';
import { useAwayCardStore } from '../../components/sessions/AwayMark';
import { ChevronRightGlyph } from '../../components/sessions/icons';
import { SpinningLoader } from '../../components/sessions/MachineTabs';
import { MachineNoticeCopy } from '../../copy';
import { useAwayComputersStore } from '../../machines/awayComputers';
import type { SidebarAppearance } from '../../theme/sidebarAppearance';
import { useWasmMaskedText } from '../../broadcast/wasmMask';

/** A computer connecting this long is said on the line; a quicker connect says nothing. */
const CONNECTING_SHOWN_AFTER_MS = 5_000;

/**
 * What the line speaks for: `entries` with each connecting computer left out until it has been connecting for 5 s, and
 * with a computer that can't be reached left to its dimmed rows. `rowsSayIt` is off on a list without such rows (GBots,
 * Ghostex Air), where the line says it, as soon as the rows would.
 *
 * CDXC:RemoteMachines 2026-11-12 DECISION:
 * User (Q2739): the Sessions screen says nothing while everything works, and "Connecting to …" only if it takes more
 * than 5 s. A failure that needs the user shows at once.
 */
export function useShownNotices(entries: readonly NoticeEntry[], rowsSayIt: boolean): NoticeEntry[] {
  const away = useAwayComputersStore((state) => state.away);
  const since = useRef(new Map<string, number>());
  const [, setTick] = useState(0);
  const now = Date.now();
  const connecting = new Set(
    entries.filter(({ notice }) => notice.kind === 'connecting').map(({ machineId }) => machineId),
  );
  for (const machineId of [...since.current.keys()]) if (!connecting.has(machineId)) since.current.delete(machineId);
  for (const machineId of connecting) if (!since.current.has(machineId)) since.current.set(machineId, now);
  const waiting = [...since.current.values()].filter((at) => now - at < CONNECTING_SHOWN_AFTER_MS);
  const nextDue = waiting.length === 0 ? null : Math.min(...waiting) + CONNECTING_SHOWN_AFTER_MS;
  useEffect(() => {
    if (nextDue === null) return;
    const timer = setTimeout(() => setTick((tick) => tick + 1), Math.max(0, nextDue - Date.now()) + 20);
    return () => clearTimeout(timer);
  }, [nextDue]);
  return entries.filter(({ machineId, notice }) => {
    if (saidByRows(notice)) return !rowsSayIt && away[machineId] !== undefined;
    return notice.kind !== 'connecting' || now - (since.current.get(machineId) ?? now) >= CONNECTING_SHOWN_AFTER_MS;
  });
}

/** The clock the card's "Last seen 2 min ago" reads (AwayCard.tsx); ticks only while it is open. */
export function useNoticeClock(ticking: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [ticking]);
  return now;
}

/** The line; null when there is nothing to say (`useShownNotices` leaves none, and the phone is online). */
export function MachineNoticeLine({
  entries,
  phoneOffline,
  appearance,
  onPress,
}: {
  entries: readonly NoticeEntry[];
  phoneOffline: boolean;
  appearance: SidebarAppearance;
  onPress: () => void;
}) {
  // No computer can be reached without internet, so that is the one thing to say.
  const line = phoneOffline
    ? { kind: 'failure' as const, text: MachineNoticeCopy.phoneOffline, needsYou: true }
    : noticeLine(entries);
  const away = useAwayComputersStore((state) => state.away);
  // The line carries the computer's title, which is `user@host` for an unnamed computer (machineDisplayLabel).
  const shownText = useWasmMaskedText(line?.text ?? '');
  if (line === null) return null;
  // Brighter when waiting will not help.
  const color = line.needsYou ? appearance.foreground : appearance.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shownText}
      accessibilityHint={phoneOffline ? undefined : MachineNoticeCopy.detailsHint}
      accessibilityLiveRegion="polite"
      hitSlop={{ top: 6, bottom: 12, left: 8, right: 8 }}
      onPress={
        // Every computer waits for the same thing then, so any of them opens the card that says so (AwayCard.tsx).
        phoneOffline ? () => useAwayCardStore.setState({ machineId: Object.keys(away)[0] ?? null }) : onPress
      }
      style={({ pressed }) => [styles.line, pressed ? styles.pressed : null]}
    >
      {line.kind === 'connecting' ? <SpinningLoader color={appearance.mutedGlyph} size={12} /> : null}
      {/* One line: it stands in for the title's own line, and the computer's name is the only part that can be long. */}
      <Text numberOfLines={1} style={[styles.text, { color }]}>
        {shownText}
      </Text>
      <ChevronRightGlyph size={12} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 0, maxWidth: '100%' },
  text: { fontSize: 13, lineHeight: 18, flexShrink: 1 },
  pressed: { opacity: 0.6 },
});
