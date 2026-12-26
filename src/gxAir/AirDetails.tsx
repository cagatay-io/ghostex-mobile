/**
 * The details of the open chat in Gx Air: what stands as pills above the chat box in Gx Max. Each row opens the pill's
 * own sheet.
 *
 * CDXC:GxAir 2026-12-26 SEE-ALSO: apps/desktop/src/app/native_chat/session_details/air.rs in the main repo, the desktop's panel, where the user's words are.
 */

import { useRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { InlineDots, pillGlyph } from '../chat/native/cards/ChatPills';
import { Glyph } from '../chat/native/cards/icons';
import { Sheet } from '../chat/native/composer/Sheet';
import { themedStyles, useTranscriptTheme } from '../chat/native/transcript/theme';
import type { ChatPill } from '../chat/rust/document';
import { GxAirCopy } from '../copy/gxAir';
import type { AirOwner } from './owner';

/** What the chat box adds to the details, whose sheets it has. */
export type AirBoxActions = { modelLabel: string; openModel: () => void; openMore: () => void };

export type AirDetailsProps = {
  owner: AirOwner | null;
  open: boolean;
  onClose: () => void;
};

type Row = { key: string; glyph: Parameters<typeof Glyph>[0]['name']; label: string; end: ReactNode; open: () => void };

export function AirDetails({
  owner,
  open,
  onClose,
  box,
  pills,
  onPill,
  onBoost,
  onSentMessages,
  links,
}: AirDetailsProps & {
  box: AirBoxActions;
  pills: readonly ChatPill[];
  onPill: (pill: ChatPill) => void;
  onBoost: (() => void) | null;
  onSentMessages: (() => void) | null;
  links: { label: string; onOpen: () => void } | null;
}) {
  const styles = useStyles();
  const P = useTranscriptTheme();
  // iOS cannot present a sheet while this one is up or sliding away.
  const afterDismiss = useRef<(() => void) | null>(null);
  const openRow = (action: () => void): void => {
    if (Platform.OS === 'ios') afterDismiss.current = action;
    else action();
    onClose();
  };
  const detail = (text: string): ReactNode =>
    text.length === 0 ? null : (
      <Text style={styles.detail} numberOfLines={1}>
        {text}
      </Text>
    );
  const rows: Row[] = pills.map((pill) => ({
    key: pill.id,
    glyph: pillGlyph(pill.id, pill.running),
    label:
      pill.id === 'threads'
        ? GxAirCopy.helpers
        : // The pill says "Autopilot off"; the row says that at its end.
          pill.id === 'autopilot'
          ? 'Autopilot'
          : pill.label || pill.ariaLabel,
    end:
      pill.switch !== undefined ? (
        detail(pill.switch ? 'On' : 'Off')
      ) : (pill.dots ?? []).length > 0 ? (
        <InlineDots dots={pill.dots ?? []} />
      ) : (
        detail(pill.count)
      ),
    open: () => onPill(pill),
  }));
  const add = (key: string, glyph: Row['glyph'], label: string, end: string, open: (() => void) | null): void => {
    if (open !== null) rows.push({ key, glyph, label, end: detail(end), open });
  };
  add('model', 'robot', GxAirCopy.model, box.modelLabel, box.openModel);
  add('boost', 'bolt', 'Boost', '', onBoost);
  add('links', 'link', 'Links', links?.label ?? '', links?.onOpen ?? null);
  add('sent', 'history', GxAirCopy.sentMessages, '', onSentMessages);
  add('more', 'dots', GxAirCopy.moreActions, '', box.openMore);
  return (
    <Sheet
      visible={open}
      onClose={onClose}
      onDismissed={() => {
        const action = afterDismiss.current;
        afterDismiss.current = null;
        action?.();
      }}
    >
      <ScrollView>
        <View style={styles.head}>
          {owner?.face == null ? null : owner.face(64, P.foreground, P.cardBackground)}
          <Text accessibilityRole="header" style={styles.name} numberOfLines={2}>
            {owner?.name ?? GxAirCopy.details}
          </Text>
        </View>
        {rows.map((row) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            onPress={() => openRow(row.open)}
            style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
          >
            <Glyph name={row.glyph} size={18} color={P.foreground} />
            <Text style={styles.label} numberOfLines={1}>
              {row.label}
            </Text>
            {row.end}
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const useStyles = themedStyles((P) => ({
  head: { alignItems: 'center', gap: 12, paddingTop: 6, paddingBottom: 16, paddingHorizontal: 24 },
  name: { color: P.foreground, fontSize: 18, fontWeight: '600', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: 16, borderRadius: 10 },
  pressed: { opacity: 0.6 },
  label: { flex: 1, minWidth: 0, color: P.foreground, fontSize: 16 },
  detail: { flexShrink: 1, maxWidth: '50%', color: P.cardMuted, fontSize: 14 },
}));
