/**
 * The Sessions page's top in its "One title" look (Settings › Sessions, `sessionsPageTop`): the open Space's name and
 * one grey line under it. A tap opens the sheet with all of them, a swipe on the list goes to the next one
 * (SpaceSwipe.tsx).
 *
 * CDXC:Spaces 2026-12-27 DECISION: The user picked this over the row of Space icons ("I like option B. It's very good,
 * actually"), with the icon row, cleaned up, kept as the other choice of the setting. So a Space's name can be read
 * without trying icons, which supersedes the icon-only tiles of 2026-11-12 for this look.
 *
 * CDXC:Spaces 2026-12-28 DECISION: No row of coloured dots, one for each Space, under the buttons: "i dont like the dots
 * thing at the top right with colors etc just remove it". The sheet still says which Space needs the user.
 *
 * CDXC:Spaces 2026-12-29 DECISION: The user, of the title at 25 points: "the active projects thing at the very top left is
 * huge, so it's getting cut off". So it is small enough for the usual names on a phone 360 wide, and grows with the
 * phone's text size only as far as the whole name fits (`titleScale`); only a name too long at its own size is cut.
 */

import { useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWasmMaskedTexts } from '../../broadcast/wasmMask';
import { tileStatusLines, type TileStatusCounts } from '../../contract/grouping';
import { SessionCopy } from '../../copy';
import { SessionsPageCopy } from '../../copy/sessionsPage';
import { useComputerShortName } from '../../machines/computerIcons';
import type { SpaceRowItem } from '../../spaces/spaceFilter';
import { useAppearance } from '../../theme/useAppearance';
import BottomSheet from '../common/BottomSheet';
import type { DrawerBlock } from './drawerModel';
import { ChevronDownGlyph } from './icons';
import { cardsShown, chatsShown, usualComputer } from './projectListRows';
import { useSidebarInk } from './rows';
import { AutopilotGlyph, SpaceIcon } from './SpaceTabs';
import { tileStatusColor } from './StatusDotStack';

/** How many chats these blocks hold, and where they run: null computer when a closed project keeps it unknown. */
function countChats(blocks: readonly DrawerBlock[]): {
  count: number;
  computer: { machineId: string; all: boolean } | null;
} {
  const cards = cardsShown(blocks);
  // A closed project group brings no projects, only its own count.
  const groups = blocks.flatMap((block) =>
    block.kind === 'collection' && block.header.collapsed ? [block.header] : [],
  );
  const closed = [...groups, ...cards.map((card) => card.header)].some(
    (header) => header.collapsed && header.sessionCount > 0,
  );
  const chats = chatsShown(blocks);
  const usual = usualComputer(chats);
  return {
    count: [...groups, ...cards.map((card) => card.header)].reduce((sum, header) => sum + header.sessionCount, 0),
    computer:
      usual === null || closed ? null : { machineId: usual, all: chats.every((chat) => chat.machineId === usual) },
  };
}

/** "6 chats on Studio", "47 chats, most on Studio", "6 chats". */
function chatsLine(count: number, computer: { name: string; all: boolean } | null): string {
  if (count === 0) return SessionsPageCopy.noChats;
  if (computer === null) return count === 1 ? SessionsPageCopy.oneChat : SessionsPageCopy.chats(count);
  if (count === 1) return SessionsPageCopy.oneChatOn(computer.name);
  return computer.all
    ? SessionsPageCopy.chatsOn(count, computer.name)
    : SessionsPageCopy.chatsMostOn(count, computer.name);
}

/** The grey line under the title while nothing else is there to say. */
export function ChatsLine({ blocks, named }: { blocks: readonly DrawerBlock[]; named: boolean }): ReactElement {
  const ink = useSidebarInk();
  const { count, computer } = countChats(blocks);
  const name = useComputerShortName(computer?.machineId ?? '', '');
  return (
    <Text style={[styles.under, styles.chats, { color: ink.muted }]} numberOfLines={1}>
      {chatsLine(count, named && computer !== null && name.length > 0 ? { name, all: computer.all } : null)}
    </Text>
  );
}

/** Each title's width at its unscaled size, kept so a name is measured once. */
const titleWidths = new Map<string, number>();

/** How far the title may grow with the phone's text size; as it is until both widths are known. */
function titleScale(title: string, rowWidth: number): number {
  const wanted = titleWidths.get(title) ?? 0;
  const room = rowWidth - TITLE_START - TITLE_GAP - TITLE_ARROW;
  // A little less than fits: Android rounds the size up to a whole pixel, which would cut the last letters.
  return wanted === 0 ? 1 : Math.max(1, (room / wanted) * 0.96);
}

export type SpacesTitleProps = {
  /** The row's order (SpaceTabs.tsx `spaceRowOrder`). */
  spaces: readonly SpaceRowItem[];
  selectedSpaceId: string;
  countsBySpaceId: Readonly<Record<string, TileStatusCounts>>;
  onSelect: (spaceId: string) => void;
  onSpaceMenu: (space: SpaceRowItem) => void;
  /** The names of a Space's projects, for the line under it in the sheet; asked only while the sheet is open. */
  projectsIn: (spaceId: string) => string;
  autopilot?: { shown: boolean; counts: TileStatusCounts; onPress: () => void };
  /** The workspace's tile (WorkspaceTile.tsx), in the sheet's top corner. */
  workspace?: ReactNode;
  /** What stands under the title: a notice about a computer, a status, else how many chats there are. */
  line: ReactNode;
  /** The page's own menu, on a long press. */
  onMenu: () => void;
  /** What stands at the title's right. */
  buttons: ReactNode;
};

export default function SpacesTitle(props: SpacesTitleProps): ReactElement {
  const { spaces, selectedSpaceId, countsBySpaceId, onSelect, autopilot, workspace } = props;
  const appearance = useAppearance();
  const ink = useSidebarInk();
  const [open, setOpen] = useState(false);
  const [titleRoom, setTitleRoom] = useState(0);
  const [, setMeasured] = useState(0);
  const projectsBySpace = new Map(open ? spaces.map((space) => [space.spaceId, props.projectsIn(space.spaceId)]) : []);
  const mask = useWasmMaskedTexts(
    spaces.flatMap((space) => [
      space.name,
      space.joinedWorkspaceName ?? '',
      projectsBySpace.get(space.spaceId) ?? '',
    ]),
  );
  const selected = spaces.find((space) => space.spaceId === selectedSpaceId);
  const title = autopilot?.shown === true ? SessionCopy.autopilotKindLabel : mask(selected?.name ?? '');
  const colorOf = (counts: TileStatusCounts | undefined): string | null =>
    counts === undefined ? null : tileStatusColor(counts);
  const row = (
    key: string,
    shown: boolean,
    icon: ReactNode,
    name: string,
    under: string,
    counts: TileStatusCounts | undefined,
    onPress: () => void,
    onLongPress: (() => void) | undefined,
  ): ReactElement => {
    const color = colorOf(counts);
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: shown }}
        accessibilityLabel={[name, under, ...(counts === undefined ? [] : tileStatusLines(counts))]
          .filter((part) => part.length > 0)
          .join(', ')}
        accessibilityHint={onLongPress === undefined ? undefined : SessionsPageCopy.spaceMenuHint}
        onPress={() => {
          setOpen(false);
          onPress();
        }}
        onLongPress={
          onLongPress === undefined
            ? undefined
            : () => {
                setOpen(false);
                onLongPress();
              }
        }
        style={({ pressed }) => [styles.sheetRow, shown || pressed ? { backgroundColor: appearance.cardActive } : null]}
      >
        <View style={styles.lead}>{icon}</View>
        <View style={styles.words}>
          <Text
            style={[styles.name, shown ? styles.nameShown : null, { color: appearance.foreground }]}
            numberOfLines={2}
          >
            {name}
          </Text>
          {under.length > 0 ? (
            <Text style={[styles.under, { color: ink.muted }]} numberOfLines={1}>
              {under}
            </Text>
          ) : null}
        </View>
        {color !== null ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      </Pressable>
    );
  };
  return (
    <>
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={SessionsPageCopy.titleHint}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(true)}
          onLongPress={props.onMenu}
          onLayout={(event) => setTitleRoom(event.nativeEvent.layout.width)}
          style={styles.title}
        >
          <Text
            style={[styles.titleText, { color: appearance.foreground }]}
            numberOfLines={1}
            maxFontSizeMultiplier={titleScale(title, titleRoom)}
          >
            {title}
          </Text>
          <ChevronDownGlyph size={TITLE_ARROW} color={ink.muted} />
        </Pressable>
        {props.buttons}
        {titleWidths.has(title) ? null : (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.measure}
          >
            <Text
              key={title}
              allowFontScaling={false}
              style={styles.titleText}
              onLayout={(event) => {
                titleWidths.set(title, Math.ceil(event.nativeEvent.layout.width));
                setMeasured((count) => count + 1);
              }}
            >
              {title}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.second}>{props.line}</View>
      <BottomSheet visible={open} onClose={() => setOpen(false)}>
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: appearance.foreground }]} accessibilityRole="header">
              {SessionsPageCopy.spaces}
            </Text>
            {workspace}
          </View>
          {autopilot === undefined
            ? null
            : row(
                'autopilot',
                autopilot.shown,
                <AutopilotGlyph size={LEAD} color={ink.muted} />,
                SessionCopy.autopilotKindLabel,
                '',
                autopilot.counts,
                autopilot.onPress,
                undefined,
              )}
          {spaces.map((space) => {
            const shown = space.spaceId === selectedSpaceId && autopilot?.shown !== true;
            const name = mask(space.name);
            const projects = mask(projectsBySpace.get(space.spaceId) ?? '');
            const from = space.joinedWorkspaceName === undefined ? '' : mask(space.joinedWorkspaceName);
            const under = [from, projects.toLowerCase() === name.toLowerCase() ? '' : projects]
              .filter((part) => part.length > 0)
              .join(' · ');
            return row(
              space.spaceId,
              shown,
              <SpaceIcon item={space} size={LEAD} />,
              name,
              under,
              countsBySpaceId[space.spaceId],
              () => onSelect(space.spaceId),
              () => props.onSpaceMenu(space),
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

const LEAD = 22;
const TITLE_START = 4;
const TITLE_GAP = 4;
const TITLE_ARROW = 18;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  title: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: TITLE_GAP, paddingLeft: TITLE_START },
  titleText: { flexShrink: 1, fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
  /** Wide enough for any name; nobody sees it. */
  measure: { position: 'absolute', left: 0, top: 0, width: 2000, flexDirection: 'row', opacity: 0 },
  second: { marginTop: -6, paddingHorizontal: 4, minHeight: 18 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  sheet: { paddingBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 20, paddingBottom: 8 },
  sheetTitle: { flex: 1, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  sheetRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  lead: { width: LEAD, alignItems: 'center' },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, lineHeight: 22 },
  nameShown: { fontWeight: '600' },
  under: { fontSize: 14, lineHeight: 19 },
  chats: { fontSize: 13, lineHeight: 18 },
});
