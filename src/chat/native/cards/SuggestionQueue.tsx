/**
 * What the user queued from the suggestions (gx-chat-core `extras::suggestion_queue`, the dock's `queued`): a group
 * line like Snoozed and In progress that folds open to the queued ones, each with Take back, and Send now for all of
 * them. It stands over the Inbox's list, so the line that comes with the first one moves no row under the finger. An
 * older core sends no `queued` and nothing is drawn.
 *
 * CDXC:Coordinators 2026-12-26 SEE-ALSO: the user's decision lives in the main repo's
 * server/src/session_needs_you/suggestion_queue.rs; the desktop draws the same line
 * (apps/desktop/src/app/native_chat/suggestion_queue.rs). Queue it itself is in InboxStatuses.tsx.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';

import { coreText } from '../../../i18n/coreText';
import { CountBadge } from '../../../components/common/CountBadge';
import type { ChatDocument } from '../../rust/document';
import { animateNextFold } from '../transcript/foldMotion';
import { PROSE_LINE, PROSE_SIZE, themedStyles, useTranscriptTheme } from '../transcript/theme';
import { Glyph } from './icons';
import { DOCK_HEADER_PAD_R, DockHeaderEnd } from './InboxPings';
import { InboxRowIcon, inboxRow } from './InboxRow';
import { suggestionIcon } from './InboxStatuses';
import { arr, obj, str, type JsonRecord } from './json';

/** The closed group's height on one line of standard type. */
export const QUEUED_LINE = 42;
const KEEP_HEIGHT_MS = 4000;

/** The dock's queued suggestions, or null with none. */
export function dockQueued(document: ChatDocument | null): JsonRecord | null {
  return obj(obj(document?.workDock)?.queued);
}

export function QueuedGroup({
  value,
  dispatch,
  open,
  onToggle,
}: {
  value: JsonRecord;
  dispatch: (action: never) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const quiet = (action: JsonRecord | null, spoken: string) => {
    const command = obj(action?.command);
    if (command === null) return null;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        hitSlop={{ top: 11, bottom: 11, left: 6, right: 6 }}
        onPress={() => {
          animateNextFold();
          dispatch(command as never);
        }}
        style={({ pressed }) => [styles.quiet, pressed && { backgroundColor: P.neutralFillPressed }]}
      >
        <Text style={styles.quietText}>{coreText(str(action, 'label'))}</Text>
      </Pressable>
    );
  };
  const count = typeof value.count === 'number' ? value.count : 0;
  const sendNow = obj(value.sendNow);
  return (
    <View style={styles.group}>
      <Pressable
        accessible={false}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={str(value, 'countLabel')}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          style={styles.headMain}
        >
          <Text style={styles.headLabel} numberOfLines={1}>
            {coreText(str(value, 'label'))}
          </Text>
          <CountBadge count={count} light={P.light} />
        </Pressable>
        <DockHeaderEnd open={open}>{quiet(sendNow, coreText(str(sendNow, 'label')))}</DockHeaderEnd>
      </Pressable>
      {open ? (
        <ScrollView style={styles.rows} nestedScrollEnabled>
          {/* The desktop says this on hover. */}
          <Text style={styles.hint}>{coreText(str(value, 'hint'))}</Text>
          {arr(value.rows)
            .map(obj)
            .filter((row): row is JsonRecord => row !== null)
            .map((row) => {
              const takeBack = obj(row.takeBack);
              const title = str(row, 'title');
              return (
                <View key={str(row, 'id')} style={styles.row}>
                  <View style={[inboxRow.line, styles.line]}>
                    <InboxRowIcon>
                      <Glyph name={suggestionIcon(obj(row.suggestionType) ?? {})} size={13} color={P.cardMuted} />
                    </InboxRowIcon>
                    <Text style={[inboxRow.title, styles.title]}>{title}</Text>
                  </View>
                  {quiet(takeBack, `${coreText(str(takeBack, 'label'))}: ${title}`)}
                </View>
              );
            })}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** Whether any of the dock's `rows` can be queued. */
export function queuesAny(rows: readonly unknown[]): boolean {
  return rows.some((row) => obj(obj(obj(row)?.suggestion)?.doIt)?.queues === true);
}

/**
 * The list's height, kept for a moment after each Queue it: the Inbox stands on the chat box, so a row that leaves
 * would bring the ones above it down. Kept, the next suggestion comes up under the finger. `wanted` is false with
 * none left to queue. The desktop keeps it while the pointer is over the list (`keep_inbox_height`).
 */
export function useKeptListHeight(wanted: boolean) {
  const [height, setHeight] = useState<number | null>(null);
  const now = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  return {
    height: wanted ? height : null,
    onLayout: (event: LayoutChangeEvent) => {
      now.current = event.nativeEvent.layout.height;
    },
    keep: () => {
      setHeight((was) => was ?? now.current);
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        animateNextFold();
        setHeight(null);
      }, KEEP_HEIGHT_MS);
    },
  };
}

/** The suggestion after `key` among the rows Queue it was pressed on, or null with none left. */
export function nextSuggestion(rows: readonly JsonRecord[], key: string): string | null {
  const open = rows.filter((row) => obj(obj(row.suggestion)?.doIt) !== null);
  const at = open.findIndex((row) => str(row, 'key') === key);
  const next = open[at + 1] ?? open[0];
  return next === undefined || str(next, 'key') === key ? null : str(next, 'key');
}

const useStyles = themedStyles((P) => ({
  group: { paddingHorizontal: 4, paddingTop: 4 },
  /** Four rows and a half, then it scrolls. */
  rows: { maxHeight: 200 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: DOCK_HEADER_PAD_R,
    borderRadius: 8,
  },
  pressed: { backgroundColor: P.ink(0.04) },
  headMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  headLabel: { flexShrink: 1, fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted },
  quiet: { height: 26, paddingHorizontal: 6, borderRadius: 6, justifyContent: 'center', flexShrink: 0 },
  quietText: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.cardMuted },
  hint: { paddingHorizontal: 8, paddingBottom: 4, fontSize: 12, lineHeight: 17, color: P.cardMuted },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingLeft: 8, paddingRight: 8 },
  line: { flex: 1, minWidth: 0 },
  title: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted },
}));
