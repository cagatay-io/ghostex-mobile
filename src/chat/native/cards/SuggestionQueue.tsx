/**
 * What the user queued from the suggestions (gx-chat-core `extras::suggestion_queue`, the dock's `queued`): a group
 * line like Snoozed and In progress that folds open to the queued ones, each with Take back, and Send now for all of
 * them. An older core sends no `queued` and nothing is drawn.
 *
 * CDXC:Coordinators 2026-12-26 SEE-ALSO: the user's decision lives in the main repo's
 * server/src/session_needs_you/suggestion_queue.rs; the desktop draws the same line
 * (apps/desktop/src/app/native_chat/suggestion_queue.rs). Queue it itself is in InboxStatuses.tsx.
 */
import { Pressable, Text, View } from 'react-native';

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

/** The dock's queued suggestions, or null with none. */
export function dockQueued(document: ChatDocument | null): JsonRecord | null {
  return obj(obj(document?.workDock)?.queued);
}

export function QueuedGroup({
  value,
  dispatch,
  part,
  open,
  onToggle,
}: {
  value: JsonRecord;
  dispatch: (action: never) => void;
  /** Only the header or only what is under it, for the Inbox's sticky headers (WorkCards.tsx). */
  part: 'header' | 'body';
  open: boolean;
  onToggle?: () => void;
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
  if (part === 'header') {
    const count = typeof value.count === 'number' ? value.count : 0;
    const sendNow = obj(value.sendNow);
    return (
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
    );
  }
  if (!open) return null;
  return (
    <>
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
    </>
  );
}

/** The suggestion after `key` among the rows Queue it was pressed on, or null with none left. */
export function nextSuggestion(rows: readonly JsonRecord[], key: string): string | null {
  const open = rows.filter((row) => obj(obj(row.suggestion)?.doIt) !== null);
  const at = open.findIndex((row) => str(row, 'key') === key);
  const next = open[at + 1] ?? open[0];
  return next === undefined || str(next, 'key') === key ? null : str(next, 'key');
}

const useStyles = themedStyles((P) => ({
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
