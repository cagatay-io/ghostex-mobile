/**
 * Gx Air's list, in the place of the Sessions screen's own (src/screens/SessionsScreen.tsx, which keeps its header, its
 * menus and everything else it opens): the Inbox, Gx AI, then the projects with their coordinators and sessions.
 */

import { useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type RefreshControlProps,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
// The Sessions screen's RefreshControl is gesture-handler's, which throws in React Native's own ScrollView.
import { ScrollView } from 'react-native-gesture-handler';

import { Glyph } from '../chat/native/cards/icons';
import { measureInWindow } from '../components/common/measureInWindow';
import type { MenuAnchor } from '../components/sessions/ContextMenu';
import { useShortSessionId } from '../components/sessions/ShortSessionId';
import { ChevronRightGlyph, PlusGlyph } from '../components/sessions/icons';
import { inkStyleSheets, inkWash, useSidebarInk, type SidebarInk } from '../components/sessions/rows';
import { airLine, type AirChat, type AirDot, type AirList as List, type AirProject } from '../contract/airList';
import { gbotTimeLabel } from '../contract/gbots';
import type { GhostexSession } from '../contract/mobileSummary';
import { GxAirCopy } from '../copy/gxAir';
import { useInbox } from '../inbox/store';
import { useAppearance } from '../theme/useAppearance';
import { ChatFace, GxAiFace, ProjectFace, type BigFace } from './faces';
import { useAirFolds } from './store';

const FACE = 36;
const SMALL_FACE = 24;
/** The sessions of a project that show before Show more. */
const SESSIONS_SHOWN = 3;
const DOT_COLORS: Record<AirDot, string> = { needsYou: '#f277b0', new: '#6ea8ff', working: '#e5a03a' };

export type AirListActions = {
  openInbox: () => void;
  openGxAi: () => void;
  gxAiMenu: () => void;
  openProject: (project: AirProject) => void;
  projectMenu: (project: AirProject) => void;
  openChat: (chat: AirChat) => void;
  chatMenu: (chat: AirChat, anchor: MenuAnchor) => void;
  addCoordinator: (project: AirProject) => void;
};

function spoken(title: string, dot: AirDot | null): string {
  return dot === null ? title : `${title}, ${GxAirCopy[dot]}`;
}

function timeLabel(atMs: number | null, nowMs: number): string {
  if (atMs === null) return '';
  const day = (at: number): number => new Date(at).setHours(0, 0, 0, 0);
  const days = Math.round((day(nowMs) - day(atMs)) / 86_400_000);
  return days === 1 ? GxAirCopy.yesterday : gbotTimeLabel(atMs, nowMs);
}

export function AirList({
  list,
  gxAi,
  big,
  nowMs,
  selectedSessionKey,
  actions,
  refreshControl,
  footer,
  style,
  contentContainerStyle,
}: {
  list: List;
  gxAi: GhostexSession | null;
  big: BigFace;
  nowMs: number;
  selectedSessionKey: string | null;
  actions: AirListActions;
  refreshControl: ReactElement<RefreshControlProps>;
  footer: ReactNode;
  style: StyleProp<ViewStyle>;
  contentContainerStyle: StyleProp<ViewStyle>;
}) {
  const ink = useSidebarInk();
  const styles = airStyles(ink);
  const behind = useAppearance().background;
  const waiting = useInbox().count;
  const open = useAirFolds((state) => state.open);
  const archivedOpen = useAirFolds((state) => state.archivedOpen);
  const foldArchived = useAirFolds((state) => state.foldArchived);
  useEffect(() => void useAirFolds.getState().hydrate(), []);
  const openSet = useMemo(() => new Set(open), [open]);

  const project = (entry: AirProject) => (
    <ProjectRow
      key={entry.key}
      project={entry}
      big={big}
      behind={behind}
      open={openSet.has(entry.key)}
      nowMs={nowMs}
      selectedSessionKey={selectedSessionKey}
      actions={actions}
    />
  );
  return (
    <ScrollView style={style} contentContainerStyle={contentContainerStyle} refreshControl={refreshControl}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={waiting > 0 ? `${GxAirCopy.inbox}, ${waiting}` : GxAirCopy.inbox}
        onPress={actions.openInbox}
        style={({ pressed }) => [styles.inbox, pressed ? styles.pressed : null]}
      >
        <View style={styles.inboxIcon}>
          <Glyph name="inbox" size={18} color={ink.text} />
        </View>
        <Text style={[styles.name, styles.grow]} numberOfLines={1}>
          {GxAirCopy.inbox}
        </Text>
        {waiting > 0 ? (
          <View style={styles.count}>
            <Text style={styles.countText}>{waiting}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Gx AI"
        onPress={actions.openGxAi}
        onLongPress={actions.gxAiMenu}
        style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
      >
        <GxAiFace ink={ink.text} behind={behind} size={FACE} />
        <View style={styles.text}>
          <Text style={styles.name}>Gx AI</Text>
          <Text style={styles.line} numberOfLines={1}>
            {gxAi?.lastMessage?.text ?? GxAirCopy.askAnything}
          </Text>
        </View>
      </Pressable>
      <Text accessibilityRole="header" style={styles.heading}>
        {GxAirCopy.projects}
      </Text>
      {list.projects.length === 0 && list.archived.length === 0 ? (
        <Text style={styles.empty}>{GxAirCopy.noProjects}</Text>
      ) : null}
      {list.projects.map(project)}
      {list.archived.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={GxAirCopy.archived}
          accessibilityState={{ expanded: archivedOpen }}
          onPress={foldArchived}
          style={({ pressed }) => [styles.archived, pressed ? styles.pressed : null]}
        >
          <Text style={[styles.headingText, styles.grow]}>{GxAirCopy.archived}</Text>
          <Text style={styles.time}>{list.archived.length}</Text>
          <View style={styles.chevron}>
            <ChevronRightGlyph size={16} color={ink.muted} rotated={archivedOpen} />
          </View>
        </Pressable>
      ) : null}
      {archivedOpen ? list.archived.map(project) : null}
      {footer}
    </ScrollView>
  );
}

function ProjectRow({
  project,
  big,
  behind,
  open,
  nowMs,
  selectedSessionKey,
  actions,
}: {
  project: AirProject;
  big: BigFace;
  behind: string;
  open: boolean;
  nowMs: number;
  selectedSessionKey: string | null;
  actions: AirListActions;
}) {
  const ink = useSidebarInk();
  const styles = airStyles(ink);
  const foldProject = useAirFolds((state) => state.foldProject);
  const [allShown, setAllShown] = useState(false);
  const line = project.outOfReach === null ? airLine(project) : GxAirCopy.notConnected(project.outOfReach);
  const sessions = allShown ? project.sessions : project.sessions.slice(0, SESSIONS_SHOWN);
  const more = project.sessions.length - sessions.length;
  // Folded out, each chat below says its own.
  const dot = open ? (project.main?.dot ?? null) : project.dot;
  return (
    <View style={project.outOfReach === null ? null : styles.away}>
      <View style={styles.projectLine}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spoken(project.title, dot)}
          accessibilityHint={line ?? undefined}
          onPress={() => actions.openProject(project)}
          onLongPress={() => actions.projectMenu(project)}
          style={({ pressed }) => [styles.row, styles.grow, pressed ? styles.pressed : null]}
        >
          <ProjectFace project={project} big={big} behind={behind} size={FACE} />
          <View style={styles.text}>
            <Text style={styles.name} numberOfLines={1}>
              {project.title}
            </Text>
            {line === null ? null : (
              <Text style={styles.line} numberOfLines={1}>
                {line}
              </Text>
            )}
          </View>
          <Dot dot={dot} styles={styles} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${project.title}, ${GxAirCopy.fold}`}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setAllShown(false);
            foldProject(project.key);
          }}
          style={({ pressed }) => [styles.fold, pressed ? styles.pressed : null]}
        >
          <ChevronRightGlyph size={18} color={ink.muted} rotated={open} />
        </Pressable>
      </View>
      {open ? (
        <View style={styles.inside}>
          <Text accessibilityRole="header" style={styles.smallHeading}>
            {GxAirCopy.coordinators}
          </Text>
          {project.coordinators.map((chat) => (
            <ChatRow
              key={chat.key}
              chat={chat}
              face={<ChatFace project={project} sessionId={chat.item.session.sessionId} size={SMALL_FACE} />}
              active={chat.key === selectedSessionKey}
              nowMs={nowMs}
              actions={actions}
            />
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={GxAirCopy.addCoordinator}
            onPress={() => actions.addCoordinator(project)}
            style={({ pressed }) => [styles.chat, pressed ? styles.pressed : null]}
          >
            <View style={styles.plus}>
              <PlusGlyph size={16} color={ink.muted} />
            </View>
            <Text style={[styles.chatName, { color: ink.muted }]}>{GxAirCopy.addCoordinator}</Text>
          </Pressable>
          {project.sessions.length > 0 ? (
            <Text accessibilityRole="header" style={styles.smallHeading}>
              {GxAirCopy.sessions}
            </Text>
          ) : null}
          {sessions.map((chat) => (
            <ChatRow
              key={chat.key}
              chat={chat}
              face={null}
              active={chat.key === selectedSessionKey}
              nowMs={nowMs}
              actions={actions}
            />
          ))}
          {more > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={GxAirCopy.showMore(more)}
              onPress={() => setAllShown(true)}
              style={({ pressed }) => [styles.chat, pressed ? styles.pressed : null]}
            >
              <Text style={styles.more}>{GxAirCopy.showMore(more)}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ChatRow({
  chat,
  face,
  active,
  nowMs,
  actions,
}: {
  chat: AirChat;
  /** A coordinator's; a session has none and plays a smaller part. */
  face: ReactElement | null;
  active: boolean;
  nowMs: number;
  actions: AirListActions;
}) {
  const ink = useSidebarInk();
  const styles = airStyles(ink);
  const id = useShortSessionId(chat.item.session.sessionId, ink);
  const row = useRef<ViewInstance | null>(null);
  return (
    <Pressable
      ref={row}
      accessibilityRole="button"
      accessibilityLabel={id ? `${spoken(chat.title, chat.dot)}, ${id.spoken}` : spoken(chat.title, chat.dot)}
      accessibilityState={{ selected: active }}
      onPress={() => actions.openChat(chat)}
      onLongPress={() => measureInWindow(row, (anchor) => actions.chatMenu(chat, anchor))}
      style={({ pressed }) => [styles.chat, active ? styles.active : null, pressed ? styles.pressed : null]}
    >
      {face}
      <View style={styles.text}>
        <Text style={[styles.chatName, face === null ? { color: ink.muted } : null]} numberOfLines={1}>
          {chat.title}
        </Text>
        {face !== null && chat.lastMessage !== null ? (
          <Text style={styles.chatLine} numberOfLines={1}>
            {chat.lastMessage}
          </Text>
        ) : null}
      </View>
      {id?.chip}
      <Dot dot={chat.dot} styles={styles} />
      {face === null ? <Text style={styles.time}>{timeLabel(chat.lastAtMs, nowMs)}</Text> : null}
    </Pressable>
  );
}

function Dot({ dot, styles }: { dot: AirDot | null; styles: ReturnType<typeof airStyles> }) {
  // Work going on has no mark here, as on the computer: only what is for the user does.
  if (dot === null || dot === 'working') return null;
  return <View style={[styles.dot, { backgroundColor: DOT_COLORS[dot] }]} />;
}

const airStyles = inkStyleSheets((ink: SidebarInk) =>
  StyleSheet.create({
    grow: { flex: 1, minWidth: 0 },
    pressed: { backgroundColor: inkWash(ink, 0.06) },
    active: { backgroundColor: ink.selected },
    away: { opacity: 0.55 },
    inbox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 48,
      paddingHorizontal: 10,
      borderRadius: 12,
    },
    inboxIcon: { width: FACE, alignItems: 'center' },
    count: {
      minWidth: 22,
      height: 22,
      paddingHorizontal: 7,
      borderRadius: 11,
      backgroundColor: DOT_COLORS.needsYou,
      alignItems: 'center',
      justifyContent: 'center',
    },
    countText: { color: '#161616', fontSize: 12, fontWeight: '600' },
    projectLine: { flexDirection: 'row', alignItems: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      minHeight: 62,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 12,
    },
    text: { flex: 1, minWidth: 0, gap: 2 },
    name: { color: ink.text, fontSize: 16, lineHeight: 21, fontWeight: '500' },
    line: { color: ink.muted, fontSize: 14, lineHeight: 19 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    fold: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
    heading: {
      color: ink.sectionLabel,
      fontSize: 13,
      lineHeight: 18,
      marginTop: 14,
      marginBottom: 4,
      paddingHorizontal: 10,
    },
    headingText: { color: ink.sectionLabel, fontSize: 13, lineHeight: 18 },
    archived: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 44,
      marginTop: 10,
      paddingLeft: 10,
      borderRadius: 12,
    },
    chevron: { width: 44, alignItems: 'center' },
    empty: { color: ink.muted, fontSize: 15, lineHeight: 21, paddingHorizontal: 10, paddingVertical: 10 },
    // Under the project's name, past its face.
    inside: { paddingLeft: 24, paddingBottom: 8 },
    smallHeading: { color: ink.sectionLabel, fontSize: 12, lineHeight: 16, marginTop: 8, paddingHorizontal: 10 },
    chat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    chatName: { color: ink.text, fontSize: 15, lineHeight: 20 },
    chatLine: { color: ink.muted, fontSize: 13, lineHeight: 17 },
    plus: { width: SMALL_FACE, alignItems: 'center' },
    more: { color: ink.text, fontSize: 13, fontWeight: '600' },
    time: { color: ink.muted, fontSize: 12, lineHeight: 16 },
  }),
);
