/**
 * The Sessions page's top in its "One title" look (Settings › Sessions, `sessionsPageTop`): the open Space's name, one
 * grey line under it, and a dot for every Space. A tap opens the sheet with all of them, a swipe on the list goes to
 * the next one (SpaceSwipe.tsx).
 *
 * CDXC:Spaces 2026-12-27 DECISION: The user picked this over the row of Space icons ("I like option B. It's very good,
 * actually"), with the icon row, cleaned up, kept as the other choice of the setting. So a Space's name can be read
 * without trying icons, which supersedes the icon-only tiles of 2026-11-12 for this look.
 *
 * CDXC:Spaces 2026-12-28 DECISION: User (Q3464, picked "Yes, and the list shows only my order"; before it "allow me to
 * adjust the order in the list too"): with many Spaces the list has a search and is in the user's own order, which a
 * drag changes. With fewer than seven the sheet stays as it was.
 * SEE-ALSO: apps/desktop/src/app/native_sidebar/space_row_fit.rs (the desktop's row and list).
 */

import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useWasmMaskedTexts } from '../../broadcast/wasmMask';
import { tileStatusLines, type ProjectHeaderItem, type TileStatusCounts } from '../../contract/grouping';
import { SessionCopy, SessionGroupsCopy } from '../../copy';
import { SessionsPageCopy } from '../../copy/sessionsPage';
import { useComputerShortName } from '../../machines/computerIcons';
import type { SpaceRowItem } from '../../spaces/spaceFilter';
import { dropPosition, foundSpaces, MANY_SPACES, movedTo } from '../../spaces/spaceOrder';
import { GhostexRadii } from '../../theme/palette';
import { useAppearance } from '../../theme/useAppearance';
import BottomSheet from '../common/BottomSheet';
import { ReorderHandle } from '../common/ReorderHandle';
import type { DrawerBlock } from './drawerModel';
import { ChevronDownGlyph, MoreGlyph } from './icons';
import { cardsShown, chatsShown, usualComputer } from './projectListRows';
import { useSidebarInk } from './rows';
import { AutopilotGlyph, SpaceIcon } from './SpaceTabs';
import { tileStatusColor } from './StatusDotStack';

/** More dots than this say less than the few that have something to say. */
const MOST_DOTS = 10;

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

export type SpacesTitleProps = {
  /** The row's order (SpaceTabs.tsx `spaceRowOrder`). */
  spaces: readonly SpaceRowItem[];
  selectedSpaceId: string;
  countsBySpaceId: Readonly<Record<string, TileStatusCounts>>;
  onSelect: (spaceId: string) => void;
  onSpaceMenu: (space: SpaceRowItem) => void;
  /** Whether the user can put this Space in another place: one of the computer's own, on a computer that answers. */
  canMove: (space: SpaceRowItem) => boolean;
  /** The movable Spaces in the order the user dragged them into. */
  onOrder: (spaceIds: readonly string[]) => void;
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
  const [typed, setTyped] = useState('');
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null);
  const frames = useRef(new Map<string, { y: number; height: number }>());
  const show = (): void => {
    setTyped('');
    setOpen(true);
  };
  const many = spaces.length >= MANY_SPACES;
  const movable = many && typed.trim().length === 0 ? spaces.filter(props.canMove).map((space) => space.spaceId) : [];
  const move = (spaceId: string, position: number): void => {
    const next = movedTo(movable, spaceId, position);
    if (next !== movable) props.onOrder(next);
  };
  const drop = (spaceId: string, dy: number): void => {
    setDrag(null);
    const frame = frames.current.get(spaceId);
    if (frame === undefined) return;
    move(spaceId, dropPosition(movable, spaceId, frame.y + frame.height / 2 + dy, frames.current));
  };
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
  const found = open && many ? foundSpaces(spaces, typed) : spaces;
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
    /** The row has a handle beside it, and the two share one highlight. */
    withHandle = false,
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
        style={({ pressed }) => [styles.sheetRow, (shown && !withHandle) || (pressed && !shown) ? { backgroundColor: appearance.cardActive } : null]}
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
          onPress={show}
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
          onPress={show}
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
      <BottomSheet visible={open} onClose={() => setOpen(false)} scrollEnabled={drag === null}>
        {/* Android's windows are outside the app's own gesture root. */}
        <GestureHandlerRootView style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: appearance.foreground }]} accessibilityRole="header">
              {SessionsPageCopy.spaces}
            </Text>
            {workspace}
          </View>
          {many ? (
            <TextInput
              accessibilityLabel={SessionsPageCopy.findSpace}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardAppearance={appearance.light ? 'light' : 'dark'}
              onChangeText={setTyped}
              onSubmitEditing={() => {
                const first = typed.trim().length > 0 ? found[0] : undefined;
                if (first === undefined) return;
                setOpen(false);
                onSelect(first.spaceId);
              }}
              placeholder={SessionsPageCopy.findSpace}
              placeholderTextColor={appearance.muted}
              returnKeyType="go"
              style={[
                styles.search,
                { backgroundColor: appearance.input, borderColor: appearance.border, color: appearance.foreground },
              ]}
              value={typed}
            />
          ) : null}
          {found.length === 0 ? (
            <Text style={[styles.under, styles.none, { color: ink.muted }]}>{SessionsPageCopy.noSpaceFound}</Text>
          ) : null}
          {autopilot === undefined || typed.trim().length > 0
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
          {found.map((space) => {
            const shown = space.spaceId === selectedSpaceId && autopilot?.shown !== true;
            const at = movable.indexOf(space.spaceId);
            const name = mask(space.name);
            const projects = mask(projectsBySpace.get(space.spaceId) ?? '');
            const from = space.joinedWorkspaceName === undefined ? '' : mask(space.joinedWorkspaceName);
            const under = [from, projects.toLowerCase() === name.toLowerCase() ? '' : projects]
              .filter((part) => part.length > 0)
              .join(' · ');
            const line = row(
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
              at >= 0,
            );
            if (at < 0) return line;
            const dy = drag !== null && drag.id === space.spaceId ? drag.dy : null;
            return (
              // A view of its own from the start: one Android only makes once the row lifts takes the touch away.
              <View
                key={space.spaceId}
                collapsable={false}
                onLayout={(event) => {
                  const { y, height } = event.nativeEvent.layout;
                  frames.current.set(space.spaceId, { y, height });
                }}
                style={[
                  styles.movable,
                  dy === null
                    ? shown
                      ? { backgroundColor: appearance.cardActive }
                      : null
                    : [styles.lifted, { backgroundColor: appearance.cardActive, transform: [{ translateY: dy }] }],
                ]}
              >
                <View style={styles.words}>{line}</View>
                <ReorderHandle
                  label={SessionGroupsCopy.tags.handleLabel(name, at + 1, movable.length)}
                  color={ink.muted}
                  onAccessibilityAction={(event) =>
                    move(space.spaceId, at + (event.nativeEvent.actionName === 'moveUp' ? -1 : 1))
                  }
                  onLift={() => setDrag({ id: space.spaceId, dy: 0 })}
                  onMove={(moved) => setDrag({ id: space.spaceId, dy: moved })}
                  onDrop={(moved) => drop(space.spaceId, moved)}
                  onCancel={() => setDrag(null)}
                />
              </View>
            );
          })}
        </GestureHandlerRootView>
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
  search: {
    marginHorizontal: 20,
    marginBottom: 8,
    height: 44,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: GhostexRadii.input,
    fontSize: 16,
  },
  none: { paddingHorizontal: 20, paddingVertical: 12 },
  movable: { flexDirection: 'row', alignItems: 'center', paddingRight: 8 },
  lifted: { zIndex: 1, opacity: 0.92 },
  lead: { width: LEAD, alignItems: 'center' },
  words: { flex: 1, minWidth: 0 },
  name: { fontSize: 17, lineHeight: 22 },
  nameShown: { fontWeight: '600' },
  under: { fontSize: 14, lineHeight: 19 },
  chats: { fontSize: 13, lineHeight: 18 },
  more: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
});
