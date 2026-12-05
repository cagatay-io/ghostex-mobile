/**
 * The Inbox's Being built row and the sheet it opens (gx-chat-core `extras::being_built`, the
 * dock's `beingBuilt`): the Live pages the user asked for that are not shown yet, each with its
 * title, the user's words, who is making it, when it was asked and where it stands, with Restart
 * and Drop on a stopped one. The phone only lays out what the core gives; an older core sends no
 * `beingBuilt` and nothing is drawn.
 *
 * CDXC:Coordinators 2026-12-06 SEE-ALSO: the user's decision lives in the main repo's
 * server/src/coordinators/coming_pages.rs; the desktop draws the same list over the chat
 * (apps/desktop/src/app/native_chat/being_built.rs).
 */
import { Pressable, ScrollView, Text, View } from 'react-native';

import { CountBadge } from '../../../components/common/CountBadge';
import type { ChatDocument } from '../../rust/document';
import { Sheet } from '../composer/Sheet';
import { PROSE_LINE, PROSE_SIZE, themedStyles, useTranscriptTheme } from '../transcript/theme';
import { AgentMark } from './agentMark';
import { Glyph, type GlyphName } from './icons';
import { arr, isTrue, obj, str, type JsonRecord } from './json';
import { ToneButton } from './ToneCard';

/** The dock's Being built value, or null when nothing is being built. */
export function dockBeingBuilt(document: ChatDocument | null): JsonRecord | null {
  return obj(obj(document?.workDock)?.beingBuilt);
}

function stateGlyph(icon: string): GlyphName {
  if (icon === 'half') return 'circle-half';
  if (icon === 'stop') return 'player-stop';
  return 'loader';
}

/** The row under the pings, beside Snoozed and Recent: a tap opens the sheet. */
export function BeingBuiltRow({
  value,
  dispatch,
}: {
  value: JsonRecord;
  dispatch: (action: never) => void;
}) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const count = typeof value.count === 'number' ? value.count : 0;
  const toggle = obj(value.toggle);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={str(value, 'countLabel')}
      accessibilityState={{ expanded: isTrue(value, 'open') }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: P.ink(0.04) }]}
      onPress={() => {
        if (toggle !== null) dispatch(toggle as never);
      }}
    >
      <Glyph name="tool" size={13} color={P.cardMuted} />
      <View style={styles.rowMain}>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {str(value, 'label') || 'Being built'}
        </Text>
        <CountBadge count={count} light={P.light} />
      </View>
      <Glyph name="chevron-right" size={12} color={P.cardMuted} />
    </Pressable>
  );
}

/** The list as a sheet from the bottom, open while the core says so. */
export function BeingBuiltSheet({
  value,
  dispatch,
}: {
  value: JsonRecord | null;
  dispatch: (action: never) => void;
}) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const panel = obj(value?.panel);
  const close = obj(panel?.close);
  const entries = arr(panel?.entries)
    .map(obj)
    .filter((entry): entry is JsonRecord => entry !== null);
  const visible = value !== null && isTrue(value, 'open') && entries.length > 0;
  return (
    <Sheet
      visible={visible}
      onClose={() => {
        if (close !== null) dispatch(close as never);
      }}
      title={panel === null ? 'Being built' : `${str(panel, 'title')} · ${str(panel, 'subtitle')}`}
      maxHeight="85%"
    >
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        {entries.map((entry, index) => {
          const buttons = arr(entry.buttons)
            .map(obj)
            .filter((button): button is JsonRecord => button !== null);
          const meta = [str(entry, 'who'), str(entry, 'asked'), str(entry, 'why')].filter((part) => part.length > 0);
          const agent = str(entry, 'agent');
          return (
            <View key={str(entry, 'id')} style={[styles.entry, index > 0 && styles.entryLine]}>
              <Text style={styles.entryTitle}>{str(entry, 'title')}</Text>
              <View style={styles.state}>
                <Glyph name={stateGlyph(str(entry, 'stateIcon'))} size={13} color={P.cardMuted} />
                <Text style={styles.stateLabel}>{str(entry, 'stateLabel')}</Text>
              </View>
              {str(entry, 'ask').length > 0 ? <Text style={styles.ask}>{str(entry, 'ask')}</Text> : null}
              <View style={styles.meta}>
                {agent.length > 0 ? <AgentMark icon={agent} size={12} /> : null}
                <Text style={styles.metaText}>{meta.join(' · ')}</Text>
              </View>
              {buttons.length > 0 ? (
                <View style={styles.buttons}>
                  {buttons.map((button) => (
                    <ToneButton
                      key={str(button, 'label')}
                      label={str(button, 'label')}
                      kind="secondary"
                      onPress={() => {
                        const command = obj(button.command);
                        if (command !== null) dispatch(command as never);
                      }}
                    />
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = themedStyles((P) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  rowMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowLabel: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.muted },
  sheet: { flexGrow: 0 },
  sheetContent: { paddingHorizontal: 12, paddingBottom: 12 },
  entry: { paddingVertical: 11, gap: 4 },
  entryLine: { borderTopWidth: 1, borderTopColor: P.composerBorder },
  entryTitle: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.foreground, fontWeight: '600' },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateLabel: { fontSize: 13, color: P.cardMuted },
  ask: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.prose },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  metaText: { fontSize: 12.5, lineHeight: 19, color: P.cardMuted, flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: 6, paddingTop: 4 },
}));
