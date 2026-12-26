/**
 * The small chip at the top of a user's bubble that says what the message answers: the Live page a
 * change was asked for, or the card, question or thread a Reply, Do it, Approve or pick went to
 * (`pageChange`, gx-chat-core `transcript/card_reply.rs`, which has the user's decision). A tap opens
 * it. Desktop: `native_chat/reply_chip.rs`.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTranscriptEnv, useTranscriptFlags } from './context';
import { Glyph, type GlyphName } from './icons';
import { arr, obj, str, type JsonRecord } from './json';
import { openReplyCard } from './replyCardStore';
import { PROSE_SIZE } from './theme';

const ICONS: Record<string, GlyphName> = {
  status: 'circle-check',
  suggestion: 'bulb',
  question: 'help-circle',
  todo: 'checkbox',
  thread: 'message-circle',
  several: 'checks',
};

type ChipProps = {
  change: JsonRecord;
  /** Runs the tap's action: a sheet closes itself first. */
  run?: (open: () => void) => void;
};

/** Whether the chip has a title to show; without one nothing is drawn. */
export function useReplyChipLabel(change: JsonRecord | null): string {
  const { replyCards } = useTranscriptFlags();
  if (change === null) return '';
  return str(change, 'label') || str(change, 'title') || str(obj(replyCards[str(change, 'ref')]), 'title');
}

export function ReplyChip({ change, run }: ChipProps) {
  const [open, setOpen] = useState(false);
  const items = arr(change.items)
    .map(obj)
    .filter((item): item is JsonRecord => item !== null);
  if (items.length === 0) return <Chip change={change} run={run} />;
  return (
    <View style={styles.items}>
      <Chip change={change} fold={{ open, toggle: () => setOpen(!open) }} />
      {open ? items.map((item, index) => <Chip key={index} change={item} run={run} />) : null}
    </View>
  );
}

function Chip({ change, run, fold }: ChipProps & { fold?: { open: boolean; toggle: () => void } }) {
  const { dispatch, theme } = useTranscriptEnv();
  const { replyCards } = useTranscriptFlags();
  const label = useReplyChipLabel(change);
  if (label.length === 0) return null;
  const pageId = str(change, 'pageId');
  const pageUrl = str(obj(change.page), 'url');
  const card = obj(replyCards[str(change, 'ref')]);
  const cardOpen = obj(card?.open);
  const action =
    pageUrl.length > 0
      ? () => dispatch({ type: 'openMarkdownLink', href: pageUrl, external: false })
      : pageId.length > 0
        ? () => dispatch({ type: 'openResource', id: pageId })
        : cardOpen !== null
          ? () => dispatch(cardOpen as never)
          : card !== null
            ? () => openReplyCard(card)
            : null;
  const press = fold !== undefined ? fold.toggle : action === null ? null : () => (run ? run(action) : action());
  const fill = theme.ink(theme.light ? 0.05 : 0.08);
  const inner = (
    <>
      <Glyph name={ICONS[str(change, 'icon')] ?? 'file-text'} size={12} color={theme.muted} />
      <Text numberOfLines={1} style={[styles.label, { color: theme.muted }]}>
        {label}
      </Text>
      {fold !== undefined ? (
        <Glyph name={fold.open ? 'chevron-down' : 'chevron-right'} size={12} color={theme.muted} />
      ) : null}
    </>
  );
  if (press === null) return <View style={[styles.chip, { backgroundColor: fill }]}>{inner}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={fold !== undefined ? { expanded: fold.open } : undefined}
      hitSlop={8}
      onPress={press}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: pressed ? theme.ink(theme.light ? 0.1 : 0.15) : fill },
      ]}
    >
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  items: { alignItems: 'flex-start', maxWidth: '100%' },
  chip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginBottom: 5,
  },
  label: { fontSize: PROSE_SIZE - 2.5, lineHeight: 16, flexShrink: 1 },
});
