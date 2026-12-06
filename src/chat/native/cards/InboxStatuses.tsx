/**
 * The Inbox's Statuses section (gx-chat-core `extras::inbox_statuses`, the dock's `statuses`): the
 * Live pages that ask nothing, under the asks, each with a gray page mark, its title and when it
 * was sent. Its header folds it (the core keeps the fold); a tap opens the page, which moves it to
 * Recent; "N more" shows the rest in place; Mark all read clears them all with the Inbox's Undo
 * toast. The phone only lays out what the core gives; an older core sends no `statuses` and
 * nothing is drawn.
 *
 * CDXC:Coordinators 2026-12-06 SEE-ALSO: the user's decision lives in the main repo's
 * packages/gx-chat-core/src/extras/inbox_statuses.rs; the desktop draws the same section
 * (apps/desktop/src/app/native_chat/inbox_statuses.rs).
 */
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { CountBadge } from '../../../components/common/CountBadge';
import type { ChatDocument } from '../../rust/document';
import { FoldChevron } from '../transcript/foldChevron';
import { animateNextFold } from '../transcript/foldMotion';
import { PROSE_LINE, PROSE_SIZE, themedStyles, useTranscriptTheme } from '../transcript/theme';
import { Glyph } from './icons';
import { VISUAL as WORKING_VISUAL } from './WorkingStrip';
import { arr, isTrue, obj, str, type JsonRecord } from './json';

/** The dock's Statuses section, or null when no status is unread. */
export function dockStatuses(document: ChatDocument | null): JsonRecord | null {
  return obj(obj(document?.workDock)?.statuses);
}

/** How many statuses are unread: the header's gray number beside the pings. */
export function dockStatusCount(document: ChatDocument | null): number {
  const count = obj(document?.workDock)?.statusCount;
  return typeof count === 'number' ? count : 0;
}

/** The header's gray status count, its word only when no ping sits beside it. */
export function StatusCount({ count, named }: { count: number; named: boolean }) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  if (count <= 0) return null;
  const word = count === 1 ? 'status' : 'statuses';
  return (
    <View accessibilityLabel={`${count} ${word}`} style={styles.count}>
      <Glyph name="file" size={13} color={P.cardMuted} />
      <Text style={styles.countNumber}>{count}</Text>
      {named ? <Text style={styles.countNumber}>{word}</Text> : null}
    </View>
  );
}

/**
 * The section: its header (page mark, "Statuses", count, Mark all read while open, chevron), then
 * while open its rows and "N more". `wrapRow` lets the dock give each row its swipe (Seen, Snooze).
 */
export function StatusesSection({
  value,
  dispatch,
  wrapRow,
}: {
  value: JsonRecord;
  dispatch: (action: never) => void;
  wrapRow: (row: JsonRecord, content: ReactNode) => ReactNode;
}) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const open = !isTrue(value, 'folded');
  const count = typeof value.count === 'number' ? value.count : 0;
  const toggle = obj(value.toggle);
  const markAll = obj(value.markAllRead);
  const markAllCommand = obj(markAll?.command);
  const more = obj(value.more);
  const moreCommand = obj(more?.command);
  const shown = typeof value.shown === 'number' ? value.shown : Number.POSITIVE_INFINITY;
  const rows = arr(value.rows)
    .map(obj)
    .filter((row): row is JsonRecord => row !== null)
    .slice(0, shown);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Statuses, ${str(value, 'countLabel')}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.head, pressed && { backgroundColor: P.ink(0.04) }]}
        onPress={() => {
          if (toggle === null) return;
          animateNextFold();
          dispatch(toggle as never);
        }}
      >
        <Glyph name="file" size={13} color={P.cardMuted} />
        <View style={styles.headMain}>
          <Text style={styles.headLabel} numberOfLines={1}>
            {str(value, 'label') || 'Statuses'}
          </Text>
          <CountBadge count={count} light={P.light} />
        </View>
        {open && markAllCommand !== null ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={(event) => {
              event.stopPropagation?.();
              dispatch(markAllCommand as never);
            }}
          >
            {({ pressed }) => (
              <Text style={[styles.markAll, pressed && { color: P.foreground }]}>
                {str(markAll, 'label') || 'Mark all read'}
              </Text>
            )}
          </Pressable>
        ) : null}
        <FoldChevron open={open} half size={12} color={P.cardMuted} />
      </Pressable>
      {open
        ? rows.map((row) => {
            const openCommand = obj(row.open);
            const sent = str(row, 'sent');
            return (
              <View key={str(row, 'key')}>
                {wrapRow(
                  row,
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={sent.length > 0 ? `${str(row, 'title')}, ${sent}` : str(row, 'title')}
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: P.ink(0.04) }]}
                    onPress={() => {
                      if (openCommand !== null) dispatch(openCommand as never);
                    }}
                  >
                    <Glyph name="file" size={13} color={P.cardMuted} />
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {str(row, 'title')}
                    </Text>
                    {sent.length > 0 ? <Text style={styles.rowSent}>{sent}</Text> : null}
                  </Pressable>,
                )}
              </View>
            );
          })
        : null}
      {open && more !== null && moreCommand !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isTrue(more, 'expanded') }}
          hitSlop={8}
          onPress={() => {
            animateNextFold();
            dispatch(moreCommand as never);
          }}
        >
          <Text style={styles.more}>{str(more, 'label')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = themedStyles((P) => ({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  headMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  headLabel: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted },
  markAll: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  rowTitle: { flex: 1, minWidth: 0, fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.foreground },
  rowSent: { flexShrink: 0, fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted, fontVariant: ['tabular-nums'] },
  more: { paddingLeft: 31, paddingRight: 8, paddingTop: 2, paddingBottom: 6, fontSize: PROSE_SIZE, color: P.muted },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0, paddingHorizontal: 4 },
  countNumber: { fontSize: WORKING_VISUAL.fontSize, color: P.muted, fontVariant: ['tabular-nums'] },
}));
