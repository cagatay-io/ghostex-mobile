/**
 * The Sessions page's top in its "One title" look (Settings › Sessions, `sessionsPageTop`): the open Space's name, one
 * grey line under it, and a dot for every Space. A tap opens the sheet with all of them, a swipe on the list goes to
 * the next one (SpaceSwipe.tsx).
 *
 * CDXC:Spaces 2026-12-27 DECISION: The user picked this over the row of Space icons ("I like option B. It's very good,
 * actually"), with the icon row, cleaned up, kept as the other choice of the setting. So a Space's name can be read
 * without trying icons, which supersedes the icon-only tiles of 2026-11-12 for this look.
 */

import { useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWasmMaskedTexts } from '../../broadcast/wasmMask';
import {
  tileStatusLines,
  type ProjectHeaderItem,
  type SessionItem,
  type TileStatusCounts,
} from '../../contract/grouping';
import { SessionCopy } from '../../copy';
import { SessionsPageCopy } from '../../copy/sessionsPage';
import { useComputerShortName } from '../../machines/computerIcons';
import type { SpaceRowItem } from '../../spaces/spaceFilter';
import { useAppearance } from '../../theme/useAppearance';
import BottomSheet from '../common/BottomSheet';
import type { DrawerBlock } from './drawerModel';
import { ChevronDownGlyph, MoreGlyph } from './icons';
import { usualComputer } from './projectListRows';
import { useSidebarInk } from './rows';
import { AutopilotGlyph, SpaceIcon } from './SpaceTabs';
import { tileStatusColor } from './StatusDotStack';

/** More dots than this say less than the few that have something to say. */
const MOST_DOTS = 10;

/** How many chats these blocks hold, and where they run: null computer when a closed project keeps it unknown. */
function chatsShown(blocks: readonly DrawerBlock[]): {
  count: number;
  computer: { machineId: string; all: boolean } | null;
} {
  const cards = blocks.flatMap((block) =>
    block.kind === 'project'
      ? [block.card]
      : block.kind === 'collection' && !block.header.collapsed
        ? block.projects
        : [],
  );
  // A closed project group brings no projects, only its own count.
  const groups = blocks.flatMap((block) =>
    block.kind === 'collection' && block.header.collapsed ? [block.header] : [],
  );
  const closed = [...groups, ...cards.map((card) => card.header)].some(
    (header) => header.collapsed && header.sessionCount > 0,
  );
  const chats = cards.flatMap((card) =>
    card.children.filter((child): child is SessionItem => child.type === 'SESSION'),
  );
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
  const { count, computer } = chatsShown(blocks);
  const name = useComputerShortName(computer?.machineId ?? '', '');
  return (
    <Text style={[styles.under, styles.chats, { color: ink.muted }]} numberOfLines={1}>
      {chatsLine(count, named && computer !== null && name.length > 0 ? { name, all: computer.all } : null)}
    </Text>
  );
}

export type SpacesTitleProps = {
  /** The row's order (SpaceTabs.tsx `spaceRowOrder`). */
  spaces: readonly SpaceRowItem[];
  selectedSpaceId: string;
  countsBySpaceId: Readonly<Record<string, TileStatusCounts>>;
  onSelect: (spaceId: string) => void;
  onSpaceMenu: (space: SpaceRowItem) => void;
  /** The one project shown, whose name is the title then; null with several. */
  project: { machineId: string; header: ProjectHeaderItem } | null;
  onProjectMenu: () => void;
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
  const { spaces, selectedSpaceId, countsBySpaceId, onSelect, project, autopilot, workspace } = props;
  const appearance = useAppearance();
  const ink = useSidebarInk();
  const [open, setOpen] = useState(false);
  const projectsBySpace = new Map(open ? spaces.map((space) => [space.spaceId, props.projectsIn(space.spaceId)]) : []);
  const mask = useWasmMaskedTexts([
    ...spaces.flatMap((space) => [
      space.name,
      space.joinedWorkspaceName ?? '',
      projectsBySpace.get(space.spaceId) ?? '',
    ]),
    ...(project === null ? [] : [project.header.title]),
  ]);
  const selected = spaces.find((space) => space.spaceId === selectedSpaceId);
  const title =
    autopilot?.shown === true
      ? SessionCopy.autopilotKindLabel
      : project !== null
        ? mask(project.header.title)
        : mask(selected?.name ?? '');
  const colorOf = (counts: TileStatusCounts | undefined): string | null =>
    counts === undefined ? null : tileStatusColor(counts);
  const dots =
    spaces.length <= MOST_DOTS
      ? spaces
      : spaces
          .filter((space) => space.spaceId === selectedSpaceId || colorOf(countsBySpaceId[space.spaceId]) !== null)
          .slice(0, MOST_DOTS);
  const row = (
    key: string,
    shown: boolean,
    icon: ReactNode,
    name: string,
    under: string,
    counts: TileStatusCounts | undefined,
    onPress: () => void,
    onLongPress: (() => void) | undefined,
    trailing: ReactNode,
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
        {trailing}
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
          style={styles.title}
        >
          <Text style={[styles.titleText, { color: appearance.foreground }]} numberOfLines={1}>
            {title}
          </Text>
          <ChevronDownGlyph size={20} color={ink.muted} />
        </Pressable>
        {props.buttons}
      </View>
      <View style={styles.second}>
        <View style={styles.slot}>{props.line}</View>
        {/* The sheet says the same in words, so a screen reader hears it there. */}
        <Pressable
          onPress={() => setOpen(true)}
          hitSlop={14}
          style={styles.dots}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {dots.map((space) => {
            const color = colorOf(countsBySpaceId[space.spaceId]);
            const shown = space.spaceId === selectedSpaceId && autopilot?.shown !== true;
            return (
              <View
                key={space.spaceId}
                style={[
                  styles.page,
                  shown ? styles.pageShown : null,
                  { backgroundColor: color ?? ink.muted, opacity: color === null && !shown ? 0.45 : 1 },
                ]}
              />
            );
          })}
        </Pressable>
      </View>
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
                null,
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
              shown && project !== null ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={SessionsPageCopy.options(mask(project.header.title))}
                  onPress={() => {
                    setOpen(false);
                    props.onProjectMenu();
                  }}
                  style={styles.more}
                >
                  <MoreGlyph size={18} color={ink.muted} />
                </Pressable>
              ) : null,
            );
          })}
        </View>
      </BottomSheet>
    </>
  );
}

const LEAD = 22;

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  title: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4 },
  titleText: { flexShrink: 1, fontSize: 25, lineHeight: 31, fontWeight: '700', letterSpacing: -0.3 },
  second: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -4, paddingHorizontal: 4, minHeight: 18 },
  slot: { flex: 1, minWidth: 0 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  page: { width: 7, height: 7, borderRadius: 4 },
  pageShown: { width: 18 },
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
  more: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});
