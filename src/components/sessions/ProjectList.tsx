/**
 * The Sessions page's project list: projects, their headings and chats as flat rows (`projectListRows`), drawn the same
 * in both looks of the page. Every action goes back to SessionsScreen through `ProjectListActions`.
 *
 * On the session wall (`tileColumns`) each run of chats is a row of tiles (`screens/wall/`); the other rows stay.
 *
 * CDXC:Sessions 2026-12-27 DECISION: The user chose this calmer list ("I like option B. It's very good, actually", and
 * the cleaned-up page beside it) over the one drawn like the desktop's sidebar (2026-10-27): one left edge, no tree
 * lines or boxes, project names over their chats, and one text size for names.
 *
 * CDXC:Sessions 2026-12-27 DECISION: An open project's header has two buttons, ⋯ and a + with everything that can be
 * started in it. The user picked "Terminal button in the + menu", which supersedes the header's own terminal button
 * (2026-10-20) and the agent button beside its menu (2026-10-08) for the phone's project list.
 */

import { useCallback, useMemo, useRef, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWasmMaskedText } from '../../broadcast/wasmMask';
import type { GlyphName } from '../../chat/native/cards/icons';
import { sessionLinksDisplay } from '../../chat/native/sessionLinks';
import { HOME_LABEL } from '../../contract/chief';
import type {
  CollectionHeaderItem,
  GroupHeaderItem,
  ProjectHeaderItem,
  SessionItem,
  SessionKindLabelItem,
  StateCardItem,
  TileStatusCounts,
} from '../../contract/grouping';
import type { GhostexAgentLauncher, GhostexMobileSummary } from '../../contract/mobileSummary';
import { SessionsPageCopy } from '../../copy/sessionsPage';
import { itemsOf, type InboxItem, type InboxList } from '../../inbox/list';
import { useInbox } from '../../inbox/store';
import { machineDisplayLabel, useMachinesStore } from '../../machines/store';
import SessionTile from '../../screens/wall/SessionTile';
import WallTileRow from '../../screens/wall/WallTileRow';
import { useSettingsStore } from '../../settings/store';
import { colorWithOpacity } from '../../theme/palette';
import type { SidebarAppearance } from '../../theme/sidebarAppearance';
import { NoticeCard } from '../common/NoticeCard';
import ChatRow, { CHAT_ROW_HEIGHT, LIST_GAP, LIST_ICON, LIST_MARGIN, type ChatRowActions } from './ChatRow';
import { ChiefPlaceholderRow } from './ChiefRow';
import type { MenuAnchor } from './ContextMenu';
import type { DrawerBlock } from './drawerModel';
import {
  ChevronRightGlyph,
  FlowerGlyph,
  FolderGlyph,
  LaptopOffGlyph,
  MessageGlyph,
  MoreGlyph,
  PlusGlyph,
} from './icons';
import { ListLoading } from './ListLoading';
import { noteLongPress } from './longPressHint';
import { ProjectFolderRows, ProjectFoldersChip } from './ProjectFolders';
import { chatsShown, projectListRows, titleProject, usualComputer, type ProjectListRow } from './projectListRows';
import { collectionHeaderTint, inkStyleSheets, inkWash, ProjectIcon, projectRailColor, useSidebarInk } from './rows';
import { SectionActiveRing } from './SectionKindLabelRow';
import StatusDotStack from './StatusDotStack';
import type { WorkChipActions } from './WorkChips';

export type ProjectListActions = {
  toggleProject: (machineId: string, header: ProjectHeaderItem) => void;
  toggleCollection: (machineId: string, header: CollectionHeaderItem) => void;
  toggleGroup: (machineId: string, item: GroupHeaderItem) => void;
  toggleSessionKind: (machineId: string, item: SessionKindLabelItem) => void;
  toggleCoordinator: (machineId: string, item: SessionItem) => void;
  toggleCoordinatorOlder: (machineId: string, coordinatorKey: string) => void;
  openSession: (machineId: string, item: SessionItem) => void;
  sessionMenu: (machineId: string, item: SessionItem, anchor: MenuAnchor) => void;
  projectMenu: (machineId: string, header: ProjectHeaderItem) => void;
  collectionMenu: (machineId: string, header: CollectionHeaderItem) => void;
  groupMenu: (machineId: string, item: GroupHeaderItem) => void;
  /** Only the Parked heading has a menu. */
  parkedMenu: (machineId: string, item: SessionKindLabelItem) => void;
  launchPrimary: (machineId: string, header: ProjectHeaderItem, agent: GhostexAgentLauncher) => void;
  createProjectTerminal: (machineId: string, header: ProjectHeaderItem) => void;
  createGroupTerminal: (machineId: string, item: GroupHeaderItem) => void;
  agentMenu: (machineId: string, header: ProjectHeaderItem) => void;
  /** The slashed computer of a project whose folder is missing: its sheet (contract/folderProblem.ts). */
  folderMark: (machineId: string, header: ProjectHeaderItem) => void;
  /** A press on one of a project's folder rows (ProjectFolders.tsx): its menu; null is the main folder. */
  folderMenu: (machineId: string, header: ProjectHeaderItem, folder: string | null) => void;
  /** Main Hub's "Ask anything" row: starts the computer's Chief of Staff on its default agent. */
  openHomeChief: (machineId: string, header: ProjectHeaderItem) => void;
  /** Main Hub's "Ask anything" row long press: opens Earlier Chats even while no chat is open. */
  openHomeChiefMenu: (machineId: string, header: ProjectHeaderItem) => void;
  /** Main Hub's long press: what it is, Start Chief of Staff before its first open, the project's options. */
  homeMenu: (machineId: string, header: ProjectHeaderItem) => void;
  /** A state card's main button (its label is the item's `actionHint`). */
  stateCard: (machineId: string, item: StateCardItem) => void;
  /** An empty list's Try again: reads the computer again. */
  stateCardRetry: (machineId: string) => void;
  workChipActions: (machineId: string, item: SessionItem) => WorkChipActions | undefined;
};

export type ProjectListInput = {
  blocks: readonly DrawerBlock[];
  /** The computer picked on the page. */
  openMachineId: string | null;
  /** The page's title names the open Space (`sessionsPageTop` "title"), so the list needs fewer headings. */
  oneTitle: boolean;
  /** Two: a grey line under every chat's name. One: names only. */
  lines: 1 | 2;
  /** The open session's attachSessionKey (`<machineId>:<sessionId>`). */
  selectedSessionKey: string | null;
  appearance: SidebarAppearance;
  groupsOpacityPercent: number;
  summaryOf: (machineId: string) => GhostexMobileSummary | null;
  /** The session a voice call on the phone is about right now, if any. */
  voiceCallSessionKey: string | null;
  primaryAgent: (header: ProjectHeaderItem) => GhostexAgentLauncher | null;
  /** A failure card the machine notice already says is drawn as nothing. */
  hideStateCard: (machineId: string, item: StateCardItem) => boolean;
  actions: ProjectListActions;
  /** The session wall: sessions as tiles, this many side by side; null for rows. */
  tileColumns: number | null;
  /** The open Space's tile shows its first project's icon, so no project header draws one (spaces/firstProjectIcon.ts). */
  hideProjectIcons: boolean;
};

/**
 * What each chat asks, or what it finished, by `<machineId>:<sessionId>`: the words its computer's Inbox shows for it.
 * A computer from before the Inbox sends none, and its rows show only what they know themselves.
 */
export function chatWords(inbox: InboxList): Map<string, string> {
  const words = new Map<string, string>();
  const rank = new Map<string, number>();
  const rankOf = (item: InboxItem): number => (item.finished ? 2 : item.urgent ? 0 : 1);
  for (const project of inbox.projects) {
    for (const item of itemsOf(project)) {
      if (item.sessionId.length === 0 || item.kind === 'suggestion') continue;
      const key = `${project.machineId}:${item.sessionId}`;
      const mine = rankOf(item);
      if ((rank.get(key) ?? 3) <= mine) continue;
      const text = (item.notice.length > 0 ? item.notice : item.title).replace(/\s+/g, ' ').trim();
      if (text.length === 0 || text === item.chat) continue;
      rank.set(key, mine);
      words.set(key, text);
    }
  }
  return words;
}

const countsOf = (header: TileCounts): TileCounts => ({
  workingCount: header.workingCount,
  attentionCount: header.attentionCount,
  questionCount: header.questionCount,
  approvalCount: header.approvalCount,
  backgroundWorkCount: header.backgroundWorkCount,
});
type TileCounts = Pick<
  TileStatusCounts,
  'workingCount' | 'attentionCount' | 'questionCount' | 'approvalCount' | 'backgroundWorkCount'
>;
const anyOf = (counts: TileCounts): boolean => Object.values(countsOf(counts)).some((count) => count > 0);

/** The list's props for a FlatList of `ProjectListRow`s. */
export function useProjectList(input: ProjectListInput): {
  data: ProjectListRow[];
  keyExtractor: (row: ProjectListRow) => string;
  renderItem: (info: { item: ProjectListRow }) => ReactElement | null;
} {
  const { blocks, openMachineId, oneTitle, tileColumns, lines, selectedSessionKey, appearance, voiceCallSessionKey } =
    input;
  const data = useMemo(
    () =>
      projectListRows(blocks, {
        quietHeadings: oneTitle,
        hideHeader: oneTitle && titleProject(blocks) !== null,
        tileColumns,
        // The title's line names the computer most of the chats run on; without it, the open computer needs no name.
        usual: oneTitle ? usualComputer(chatsShown(blocks)) : openMachineId,
      }),
    [blocks, oneTitle, tileColumns, openMachineId],
  );
  const inbox = useInbox();
  const words = useMemo(() => (lines === 2 ? chatWords(inbox) : new Map<string, string>()), [inbox, lines]);
  // The rows keep one set of callbacks, which read what the page last drew with.
  const latest = useRef(input);
  latest.current = input;
  const chat = useMemo(
    (): ChatRowActions => ({
      open: (item) => latest.current.actions.openSession(item.machineId, item),
      menu: (item, anchor) => {
        noteLongPress();
        latest.current.actions.sessionMenu(item.machineId, item, anchor);
      },
      toggleThreads: (item) => latest.current.actions.toggleCoordinator(item.machineId, item),
      work: (item) => latest.current.actions.workChipActions(item.machineId, item),
    }),
    [],
  );
  const renderItem = useCallback(
    ({ item: row }: { item: ProjectListRow }): ReactElement | null => {
      const { actions, summaryOf, groupsOpacityPercent } = latest.current;
      const drawn = ((): ReactElement | null => {
        switch (row.kind) {
          case 'chat': {
            const { item } = row;
            const key = `${item.machineId}:${item.session.sessionId}`;
            const summary = summaryOf(item.machineId);
            return (
              <ChatRow
                item={item}
                lines={lines}
                active={selectedSessionKey === key || item.nesting?.containsActive === true}
                usual={row.usual}
                says={words.get(key) ?? null}
                surface={appearance.background}
                customSessionTags={summary?.customSessionTags}
                linksDisplay={sessionLinksDisplay(summary?.sidebarSessionLinks)}
                dimSleeping={summary?.dimSleepingSessions === true}
                voiceCall={voiceCallSessionKey === key}
                showPin={oneTitle}
                answersOffers={
                  item.session.work?.offerCleanup === true &&
                  actions.workChipActions(item.machineId, item) !== undefined
                }
                actions={chat}
              />
            );
          }
          case 'project':
            return <ProjectHeader row={row} input={latest} />;
          case 'underHeader':
            return <UnderHeader row={row} actions={actions} />;
          case 'group':
            return <GroupHeader row={row} actions={actions} surface={appearance.background} />;
          case 'collection':
            return <CollectionHeader row={row} actions={actions} appearance={appearance} />;
          case 'heading':
            return (
              <Heading
                row={row}
                surface={appearance.background}
                active={row.item.status.sessionIds.some((id) => `${row.machineId}:${id}` === selectedSessionKey)}
                actions={actions}
              />
            );
          case 'line':
            return <View style={[styles.hairline, { backgroundColor: appearance.border }]} />;
          case 'older':
            return (
              <QuietRow
                text={row.item.label}
                indent={LIST_MARGIN + (row.item.depth + 1) * 28 + LIST_ICON + LIST_GAP}
                onPress={() => actions.toggleCoordinatorOlder(row.machineId, row.item.coordinatorKey)}
              />
            );
          case 'empty': {
            const { header } = row;
            if (header === null) return <QuietRow text={row.text} indent={LIST_MARGIN} />;
            // The project's remembered agent (GitHub #1426); a terminal only when no agent is offered.
            const agent = latest.current.primaryAgent(header);
            const [machineId, target] = acting(row.machineId, header);
            return (
              <QuietRow
                text={row.text}
                indent={LIST_MARGIN}
                lead={<PlusGlyph size={18} color={appearance.muted} />}
                onPress={() =>
                  agent !== null
                    ? actions.launchPrimary(machineId, target, agent)
                    : actions.createProjectTerminal(machineId, target)
                }
              />
            );
          }
          case 'tiles':
            return (
              <View style={styles.tiles}>
                <WallTileRow firstKey={row.items[0]!.key} columns={row.columns}>
                  {row.items.map((item) => (
                    <SessionTile
                      key={item.key}
                      item={item}
                      sessionKey={`${item.machineId}:${item.session.sessionId}`}
                      appearance={appearance}
                      onPress={() => chat.open(item)}
                      onMenu={(anchor) => chat.menu(item, anchor)}
                    />
                  ))}
                </WallTileRow>
              </View>
            );
          case 'state':
            return latest.current.hideStateCard(row.machineId, row.item) ? null : (
              <StateCard row={row} actions={actions} />
            );
        }
      })();
      if (drawn === null || row.rail === undefined) return drawn;
      const tint = row.kind === 'collection' ? collectionHeaderTint : projectRailColor;
      const rail = colorWithOpacity(projectRailColor(row.rail, appearance.background), groupsOpacityPercent);
      return (
        <View
          style={
            row.kind === 'collection'
              ? { backgroundColor: colorWithOpacity(tint(row.rail, appearance.background), groupsOpacityPercent) }
              : null
          }
        >
          {drawn}
          <View pointerEvents="none" style={[styles.rail, { backgroundColor: rail }]} />
        </View>
      );
    },
    // `data` too: a header's own words come from it, and the list draws a row again only when this changes.
    [appearance, chat, lines, oneTitle, selectedSessionKey, voiceCallSessionKey, words],
  );
  return { data, keyExtractor, renderItem };
}

const keyExtractor = (row: ProjectListRow): string => `${row.machineId}:${row.key}`;

/**
 * Where a header's creating actions go: in the one list of every computer, the copy of the entry a session last
 * started in (`actionTarget`, contract/mergedComputers.ts), as the desktop's header does; else the list's own.
 */
function acting<H extends ProjectHeaderItem | GroupHeaderItem>(machineId: string, header: H): [string, H] {
  return header.actionTarget === undefined
    ? [machineId, header]
    : [header.actionTarget.machineId, { ...header, projectId: header.actionTarget.projectId }];
}

/** A header button: as tall as its row, wide enough for a finger. */
function HeaderButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed ? styles.buttonPressed : null]}
    >
      {children}
    </Pressable>
  );
}

/** What a project, a session group and a project group share: an icon, the name, what stands at its right. */
function HeaderRow({
  title,
  lead,
  collapsed,
  containsActive,
  counts,
  count,
  surface,
  first = false,
  small = false,
  onToggle,
  onMenu,
  beside,
  buttons,
}: {
  title: string;
  lead: ReactNode;
  collapsed: boolean;
  /** Closed with the open session inside. */
  containsActive: boolean;
  counts: TileCounts;
  /** How many chats a closed one holds. */
  count: number | null;
  surface: string;
  first?: boolean;
  small?: boolean;
  onToggle: () => void;
  onMenu: () => void;
  beside?: ReactNode;
  buttons?: ReactNode;
}) {
  const ink = useSidebarInk();
  const inkStyle = inkStyles(ink);
  const shownTitle = useWasmMaskedText(title);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shownTitle}
      accessibilityState={{ expanded: !collapsed }}
      onPress={onToggle}
      onLongPress={() => {
        noteLongPress();
        onMenu();
      }}
      style={({ pressed }) => [
        styles.header,
        first ? null : styles.headerApart,
        containsActive ? inkStyle.active : pressed ? inkStyle.pressed : null,
      ]}
    >
      {lead === null ? null : <View style={styles.lead}>{lead}</View>}
      <Text style={[styles.headerName, small ? styles.groupName : null, { color: ink.selectedText }]} numberOfLines={2}>
        {shownTitle}
      </Text>
      {beside}
      {collapsed ? (
        <View style={styles.end}>
          {anyOf(counts) ? <StatusDotStack {...countsOf(counts)} ringColor={surface} /> : null}
          {count === null ? null : <Text style={[styles.small, { color: ink.muted }]}>{count}</Text>}
          <ChevronRightGlyph size={16} color={ink.muted} />
        </View>
      ) : (
        <View style={styles.buttons}>{buttons}</View>
      )}
    </Pressable>
  );
}

function ProjectHeader({
  row,
  input,
}: {
  row: Extract<ProjectListRow, { kind: 'project' }>;
  input: { readonly current: ProjectListInput };
}) {
  const { header, machineId } = row;
  const { actions, hideProjectIcons, appearance, blocks } = input.current;
  const ink = useSidebarInk();
  const showIcons = useSettingsStore((state) => state.settings.sessionsShowProjectIcons);
  const home = header.isHome === true;
  const title = home ? HOME_LABEL : header.title;
  const shownTitle = useWasmMaskedText(title);
  const menu = (): void =>
    home ? actions.homeMenu(machineId, header) : actions.projectMenu(...acting(machineId, header));
  const problem = home ? undefined : header.folderProblem;
  const lead = hideProjectIcons ? null : home ? (
    <FlowerGlyph size={LIST_ICON} color={ink.muted} />
  ) : header.isNoProject === true ? (
    <MessageGlyph size={LIST_ICON} color={ink.muted} />
  ) : showIcons ? (
    <ProjectIcon icon={header.icon} title={shownTitle} size={LIST_ICON} />
  ) : null;
  const firstBlock = blocks[0];
  return (
    <HeaderRow
      title={title}
      lead={lead}
      collapsed={header.collapsed}
      containsActive={header.containsActive}
      counts={header}
      count={header.sessionCount}
      surface={appearance.background}
      first={firstBlock?.kind === 'project' && firstBlock.card.header.key === header.key}
      onToggle={() => actions.toggleProject(machineId, header)}
      onMenu={menu}
      beside={
        <>
          {home || header.isNoProject === true ? null : <ProjectFoldersChip machineId={machineId} header={header} />}
          {problem === undefined ? null : (
            <HeaderButton
              label={problem.quiet ? `${shownTitle}: drive not connected` : `${shownTitle}: folder missing, fix it`}
              onPress={() => actions.folderMark(machineId, header)}
            >
              {/* Amber, apart from the soft red of an offline computer (desktop folder_mark.rs); grey while its drive is away. */}
              <LaptopOffGlyph size={18} color={problem.quiet ? ink.muted : ink.light ? '#b8650a' : '#e8a33d'} />
            </HeaderButton>
          )}
        </>
      }
      buttons={
        <>
          <HeaderButton label={SessionsPageCopy.options(shownTitle)} onPress={menu}>
            <MoreGlyph size={18} color={ink.muted} />
          </HeaderButton>
          {/*
            CDXC:Chief 2026-11-27 DECISION: User (Q5299): the Ghostex AI header keeps only what belongs to Ghostex AI:
            nothing to start a terminal or an agent with, and its ⋯ opens the same menu as the long press.
          */}
          {home ? null : (
            <HeaderButton
              label={SessionsPageCopy.startIn(shownTitle)}
              onPress={() => actions.agentMenu(...acting(machineId, header))}
            >
              <PlusGlyph size={20} color={ink.text} />
            </HeaderButton>
          )}
        </>
      }
    />
  );
}

function GroupHeader({
  row,
  actions,
  surface,
}: {
  row: Extract<ProjectListRow, { kind: 'group' }>;
  actions: ProjectListActions;
  surface: string;
}) {
  const { item, machineId } = row;
  const ink = useSidebarInk();
  const shownTitle = useWasmMaskedText(item.title);
  const menu = (): void => actions.groupMenu(...acting(machineId, item));
  return (
    <HeaderRow
      title={item.title}
      lead={<FolderGlyph size={18} color={ink.muted} />}
      small
      collapsed={item.collapsed}
      containsActive={item.containsActive}
      counts={item.status}
      count={null}
      surface={surface}
      onToggle={() => actions.toggleGroup(machineId, item)}
      onMenu={menu}
      buttons={
        <>
          <HeaderButton label={SessionsPageCopy.options(shownTitle)} onPress={menu}>
            <MoreGlyph size={18} color={ink.muted} />
          </HeaderButton>
          <HeaderButton
            label={`New terminal in ${shownTitle}`}
            onPress={() => actions.createGroupTerminal(...acting(machineId, item))}
          >
            <PlusGlyph size={20} color={ink.text} />
          </HeaderButton>
        </>
      }
    />
  );
}

function CollectionHeader({
  row,
  actions,
  appearance,
}: {
  row: Extract<ProjectListRow, { kind: 'collection' }>;
  actions: ProjectListActions;
  appearance: SidebarAppearance;
}) {
  const { header, machineId } = row;
  return (
    <HeaderRow
      title={header.title}
      lead={null}
      collapsed={header.collapsed}
      containsActive={header.containsActive}
      counts={header}
      count={header.sessionCount}
      surface={appearance.background}
      first
      onToggle={() => actions.toggleCollection(machineId, header)}
      onMenu={() => actions.collectionMenu(machineId, header)}
    />
  );
}

/** Ghostex AI's row before its first open, and a project's folders while their chip is open. */
function UnderHeader({
  row,
  actions,
}: {
  row: Extract<ProjectListRow, { kind: 'underHeader' }>;
  actions: ProjectListActions;
}) {
  const { header, machineId } = row;
  const record = useMachinesStore((state) => state.machines.find((machine) => machine.id === machineId));
  if (header.isHome === true && header.chief === null) {
    return (
      <ChiefPlaceholderRow
        onPress={() => actions.openHomeChief(machineId, header)}
        onLongPress={() => actions.openHomeChiefMenu(machineId, header)}
        machineId={machineId}
        machineLabel={record === undefined ? undefined : machineDisplayLabel(record)}
      />
    );
  }
  // The folders are this list's own copy's, so their menu acts there, not on `actionTarget`.
  return (
    <ProjectFolderRows
      machineId={machineId}
      header={header}
      onMenu={(folder) => actions.folderMenu(machineId, { ...header, actionTarget: undefined }, folder)}
    />
  );
}

/** Pinned, Sessions, Drafts, Parked, Snoozed, Working or Browser: a tap folds it, a hold on Parked opens its menu. */
function Heading({
  row,
  surface,
  active,
  actions,
}: {
  row: Extract<ProjectListRow, { kind: 'heading' }>;
  surface: string;
  active: boolean;
  actions: ProjectListActions;
}) {
  const { item, machineId } = row;
  const ink = useSidebarInk();
  const { collapsed, status, label } = item;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={collapsed ? `${label} section, ${status.count}` : `${label} section`}
      onPress={() => actions.toggleSessionKind(machineId, item)}
      onLongPress={
        item.section !== 'parked'
          ? undefined
          : () => {
              noteLongPress();
              actions.parkedMenu(machineId, item);
            }
      }
      style={({ pressed }) => [styles.heading, pressed ? inkStyles(ink).pressed : null]}
    >
      <Text style={[styles.headingText, { color: ink.muted }]}>{label}</Text>
      {collapsed && active ? <SectionActiveRing /> : null}
      {collapsed ? (
        <View style={[styles.end, styles.headingEnd]}>
          {anyOf(status) ? <StatusDotStack {...countsOf(status)} ringColor={surface} /> : null}
          <Text style={[styles.small, { color: ink.muted }]}>{status.count}</Text>
          <ChevronRightGlyph size={14} color={ink.muted} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** A quiet line in the list: a coordinator's older threads, a project's New Session. */
function QuietRow({
  text,
  indent,
  lead,
  onPress,
}: {
  text: string;
  indent: number;
  lead?: ReactNode;
  onPress?: () => void;
}) {
  const ink = useSidebarInk();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={onPress === undefined}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, { paddingLeft: indent }, pressed ? inkStyles(ink).pressed : null]}
    >
      {lead === undefined ? null : <View style={styles.lead}>{lead}</View>}
      <Text style={[styles.quietText, { color: ink.muted }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const STATE_CARD_ICON: Record<StateCardItem['variant'], GlyphName> = {
  noMachines: 'device-desktop',
  connecting: 'loader',
  failure: 'wifi-off',
  empty: 'inbox',
};

function StateCard({ row, actions }: { row: Extract<ProjectListRow, { kind: 'state' }>; actions: ProjectListActions }) {
  const { item, machineId } = row;
  if (item.variant === 'connecting') return <ListLoading />;
  return (
    <View style={styles.stateCard}>
      <NoticeCard
        icon={STATE_CARD_ICON[item.variant]}
        title={item.title}
        detail={item.body}
        action={
          item.actionHint.length > 0
            ? { label: item.actionHint, onPress: () => actions.stateCard(machineId, item) }
            : null
        }
        // An empty list (not the tag filter's, whose button clears it) can also be read again.
        secondaryAction={
          item.variant === 'empty' && item.tagFilter !== true
            ? { label: 'Try again', onPress: () => actions.stateCardRetry(machineId) }
            : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIST_GAP,
    paddingHorizontal: LIST_MARGIN,
  },
  headerApart: { marginTop: 14 },
  headerName: { flex: 1, minWidth: 0, fontSize: 17, lineHeight: 22, fontWeight: '600' },
  groupName: { fontSize: 15, lineHeight: 20 },
  lead: { width: LIST_ICON, alignItems: 'center' },
  end: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  /** The last button's icon stands on the list's margin. */
  buttons: { flexDirection: 'row', marginRight: -12 },
  button: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center' },
  buttonPressed: { opacity: 0.5 },
  small: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 34,
    paddingTop: 10,
    paddingBottom: 4,
    paddingHorizontal: LIST_MARGIN,
  },
  headingText: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  headingEnd: { marginLeft: 'auto' },
  hairline: {
    height: StyleSheet.hairlineWidth,
    marginLeft: LIST_MARGIN + LIST_ICON + LIST_GAP,
    marginRight: LIST_MARGIN,
    marginVertical: 8,
  },
  quiet: {
    minHeight: CHAT_ROW_HEIGHT.one,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIST_GAP,
    paddingRight: LIST_MARGIN,
  },
  quietText: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  tiles: { paddingHorizontal: LIST_MARGIN },
  stateCard: { paddingHorizontal: LIST_MARGIN, paddingVertical: 8 },
  /** A project group's colour beside everything in it. */
  rail: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
});

const inkStyles = inkStyleSheets((ink) =>
  StyleSheet.create({
    active: { backgroundColor: ink.selected },
    pressed: { backgroundColor: inkWash(ink, 0.06) },
  }),
);
