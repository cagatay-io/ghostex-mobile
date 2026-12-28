/**
 * Ghostex AI's row above the project list, drawn like a project's header there (ProjectList.tsx): the flower on the
 * list's margin, the name beside it. Once other computers have one too, a chevron at its right folds theirs under it
 * (contract/chief.ts). A tap on the row opens the chat. The desktop draws the same row
 * (apps/desktop/src/app/native_sidebar/chief_row_view.rs, CDXC:Chief 2026-11-08 there).
 */

import { PLAIN_COMPUTER } from '../../machines/computerLook';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { CHIEF_LABEL, CHIEF_NAME, chiefCounts, chiefHasDot as hasDot, type ChiefRowModel } from '../../contract/chief';
import type { GhostexSession } from '../../contract/mobileSummary';
import { SessionsMenuCopy } from '../../copy/sessionsMenu';
import { ChevronRightGlyph, FlowerGlyph } from './icons';
import { AwayDim, useAway, useAwayValue } from './AwayMark';
import { ComputerIconGlyph } from './ComputerIconGlyph';
import { useComputerShortName, useComputerTabIcon } from '../../machines/computerIcons';
import { CHAT_ROW_HEIGHT, LIST_ARROW, LIST_EDGE, LIST_GAP, LIST_ICON, LIST_MARGIN } from './ChatRow';
import { ds, inkStyleSheets, inkWash, useSidebarInk } from './rows';
import StatusDotStack from './StatusDotStack';

export { CHIEF_LABEL, CHIEF_NAME } from '../../contract/chief';

export default function ChiefRow({
  rows,
  onOpen,
  onPickAgent,
  onMenu,
}: {
  /** contract/chief.ts `chiefRows`: the selected computer's first. */
  rows: readonly ChiefRowModel[];
  /** Opens a Chief's chat. */
  onOpen: (row: ChiefRowModel & { session: GhostexSession }) => void;
  /** The selected computer's Chief was never opened: ask which agent runs it. */
  onPickAgent: (machineId: string) => void;
  /** Long press: New Chat, Earlier Chats, Change Agent. */
  onMenu: (row: ChiefRowModel) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const ink = useSidebarInk();
  const styles = chiefStyles(ink);
  const [main, ...others] = rows;
  const mainAway = useAwayValue(main?.machineId, useAway(main?.machineId));
  if (main === undefined) return null;
  const mainSession = main.session;
  const counts = mainSession === null ? null : chiefCounts(mainSession);
  const folds = others.some((row) => row.session !== null);
  const unfolded = expanded && folds;
  return (
    <View style={styles.block}>
      <AwayDim machineId={main.machineId}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={CHIEF_LABEL}
          accessibilityValue={mainAway}
          onPress={() => (mainSession === null ? onPickAgent(main.machineId) : onOpen({ ...main, session: mainSession }))}
          onLongPress={() => onMenu(main)}
          style={({ pressed }) => [styles.header, pressed ? styles.pressed : null]}
        >
          <View style={styles.icon}>
            <FlowerGlyph size={LIST_ICON} color={ink.muted} />
          </View>
          <Text numberOfLines={1} style={styles.title}>
            {CHIEF_LABEL}
          </Text>
          {mainSession === null ? <Text style={styles.hint}>{SessionsMenuCopy.askAnything}</Text> : null}
          {counts !== null && hasDot(counts) ? <StatusDotStack {...counts} ringColor={ink.chipCard} /> : null}
          {folds ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                unfolded ? `Fold ${CHIEF_NAME} on the other computers` : `Show ${CHIEF_NAME} on the other computers`
              }
              accessibilityState={{ expanded: unfolded }}
              onPress={() => setExpanded((value) => !value)}
              style={styles.fold}
            >
              <ChevronRightGlyph size={16} color={ink.muted} rotated={unfolded} />
            </Pressable>
          ) : null}
        </Pressable>
      </AwayDim>
      {unfolded
        ? others.map((row) => {
            if (row.session === null) return null;
            const session = row.session;
            const otherCounts = chiefCounts(session);
            return (
              <AwayDim key={row.machineId} machineId={row.machineId}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${CHIEF_LABEL} on ${row.machineLabel}`}
                  onPress={() => onOpen({ ...row, session })}
                  onLongPress={() => onMenu({ ...row, session })}
                  style={({ pressed }) => [styles.header, pressed ? styles.pressed : null]}
                >
                  <View style={styles.icon}>
                    <FlowerGlyph size={17} color={ink.muted} />
                  </View>
                  <ComputerShortName machineId={row.machineId} fullName={row.machineLabel} style={styles.otherTitle} />
                  {hasDot(otherCounts) ? <StatusDotStack {...otherCounts} ringColor={ink.chipCard} /> : null}
                </Pressable>
              </AwayDim>
            );
          })
        : null}
    </View>
  );
}

const chiefStyles = inkStyleSheets((ink) =>
  StyleSheet.create({
    /** From edge to edge, like the project list under it (the page pads 12). */
    block: { marginTop: 6, marginHorizontal: -12 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: CHAT_ROW_HEIGHT,
      // Its icon stands under the projects' icons, which have an arrow before them.
      paddingLeft: LIST_MARGIN + LIST_ARROW + LIST_GAP,
      paddingRight: LIST_MARGIN,
      gap: LIST_GAP,
    },
    inProject: { paddingLeft: LIST_EDGE },
    pressed: { backgroundColor: inkWash(ink, 0.06) },
    fold: { width: 44, height: 46, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    icon: { width: LIST_ICON, alignItems: 'center' },
    title: { flex: 1, minWidth: 0, color: ink.selectedText, fontSize: 17, lineHeight: 22, fontWeight: '600' },
    hint: { color: ink.muted, fontSize: 14, lineHeight: 19 },
    /** Another computer's, under the first: as a chat's name (ChatRow.tsx). */
    otherTitle: {
      flex: 1,
      minWidth: 0,
      color: ink.text,
      fontSize: ds(15.5),
      lineHeight: ds(20),
      fontWeight: '300',
    },
  }),
);

/**
 * Main Hub's first row before Chief of Staff's first open: the flower, "Chief of Staff" and "Ask anything"; a tap starts
 * it on the computer's default agent (an older computer asks which agent), then its real row (pinned first) takes
 * this place. The desktop draws the same row
 * (apps/desktop/src/app/native_sidebar/chief.rs `render_native_sidebar_chief_placeholder`).
 */
/**
 * Ghostex AI's row before its first open: like the opened row, the computer's name and icon (CDXC:Chief 2026-11-27 in
 * components/sessions/drawerModel.ts `nameHomeMachineRows`), else Ask Ghostex AI and the flower.
 */
export function ChiefPlaceholderRow({
  onPress,
  onLongPress,
  machineId,
  machineLabel,
}: {
  onPress: () => void;
  onLongPress?: () => void;
  machineId?: string;
  machineLabel?: string;
}) {
  const ink = useSidebarInk();
  const styles = chiefStyles(ink);
  const computerIcon = useComputerTabIcon(machineId ?? '');
  const named = machineLabel !== undefined && machineLabel.length > 0;
  const shortName = useComputerShortName(machineId ?? '', machineLabel ?? '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${CHIEF_LABEL}: ask anything`}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.header, styles.inProject, pressed ? styles.pressed : null]}
    >
      <View style={styles.icon}>
        {named ? (
          <ComputerIconGlyph look={computerIcon ?? PLAIN_COMPUTER} size={17} color={ink.muted} />
        ) : (
          <FlowerGlyph size={17} color={ink.muted} />
        )}
      </View>
      <Text numberOfLines={1} style={styles.otherTitle}>
        {named ? shortName : CHIEF_LABEL}
      </Text>
      <Text style={styles.hint}>{SessionsMenuCopy.askAnything}</Text>
    </Pressable>
  );
}

/** A computer's short name on its Ghostex AI row (machines/computerShortNames.ts); the full name is the row's menu title. */
function ComputerShortName({
  machineId,
  fullName,
  style,
}: {
  machineId: string;
  fullName: string;
  style: StyleProp<TextStyle>;
}) {
  return (
    <Text numberOfLines={1} style={style}>
      {useComputerShortName(machineId, fullName)}
    </Text>
  );
}
