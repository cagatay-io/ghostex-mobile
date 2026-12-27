/**
 * A chat in the Sessions page's project list, in both of its looks (Settings › Sessions, `sessionsPageTop`): its icon,
 * its name, its status dot, and one grey line under the name. What it draws follows the same rules as `SessionRow`,
 * which the Unified sidebar and the GBots keep: this row only places it more calmly.
 *
 * CDXC:Sessions 2026-12-27 DECISION: The user, on the calmer Sessions page: "each session can only have one line for
 * the title and one line for the subtitle, not any more than that. I don't like when they are up to two sometimes and
 * sometimes they are one." So every row is exactly as high as the others: a name that does not fit ends in "…" (a long
 * press shows it whole), and what used to add a line (a worktree's branch, another project, links) shares the one line
 * under the name. This supersedes the links line and the branch line for this list.
 *
 * CDXC:Sessions 2026-12-27 DECISION: The user picked names in normal weight here ("Yes" to "Chat names in normal
 * weight instead of light"); the light names of 2026-10-27 stay in the Unified sidebar. A name turns semibold while its
 * chat needs the reader or has an answer they have not seen. A coordinator's name stays as heavy as the others (the
 * user's "no bold" of 2026-11-15 in SessionRow.tsx) unless Bold coordinator title is on.
 */

import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type ViewInstance } from 'react-native';

import { AGENT_ICONS } from '../../assets/agentIcons.generated';
import { useWasmMaskedTexts } from '../../broadcast/wasmMask';
import { sessionLinkSummary, type SessionLinksDisplay } from '../../chat/native/sessionLinks';
import { isWorker, showsWorkerWorkingDot, type CoordinatorBadge } from '../../contract/coordinatorTree';
import { gitHostTerms, resolveGitHostProvider } from '../../contract/gitProvider';
import type { SessionItem } from '../../contract/grouping';
import {
  agentIconColor,
  hasQuestion,
  resolveAgentArtId,
  type GhostexCustomSessionTags,
} from '../../contract/mobileSummary';
import { isIndefinite } from '../../contract/unified/snooze';
import { resolveSessionTag } from '../../contract/sessionTags';
import { SessionCopy } from '../../copy';
import { SessionsPageCopy } from '../../copy/sessionsPage';
import { useComputerShortName, useComputerTabIcon, useSessionComputerIcon } from '../../machines/computerIcons';
import { PLAIN_COMPUTER } from '../../machines/computerLook';
import { plural } from '../../plural';
import { useSettingsStore } from '../../settings/store';
import { SidebarPalette } from '../../theme/palette';
import { ComputerIconGlyph } from './ComputerIconGlyph';
import type { MenuAnchor } from './ContextMenu';
import { crewTint } from './CoordinatorBadgeView';
import {
  BoxGlyph,
  ChevronRightGlyph,
  ClockGlyph,
  CloudGlyph,
  CoordinatorGlyph,
  CrewGlyph,
  CrownGlyph,
  HeadsetGlyph,
  PencilGlyph,
  PinGlyph,
} from './icons';
import MergedPrSheet from './MergedPrSheet';
import { ds, inkStyleSheets, inkWash, STATUS_DOT_SIZE, useSidebarInk } from './rows';
import { looksAsleep, rowLinks, useCompletionFlash, useRenameShake, useRowLabelClock } from './SessionRow';
import {
  isAwaitingApproval,
  quotaBadgeAccessibilityLabel,
  quotaCountdownBadge,
  rowActivityIndicator,
  rowClockKind,
  shownFoldedStatus,
  timerTrailingLabel,
} from './sessionStatus';
import StatusDotStack from './StatusDotStack';
import { ChipGlyph, type WorkChipActions } from './WorkChips';

/** The list's side margin, and the width of a row's icon. */
export const LIST_MARGIN = 16;
export const LIST_ICON = 20;
/** From an icon to the words beside it. */
export const LIST_GAP = 12;
/** How far a thread stands in from its coordinator. */
const THREAD_INDENT = 28;
/** Threads of threads stop moving in here, so a name keeps its room. */
const DEEPEST = 3;
/** The minimum height of a row: with a line under its name, and without. */
export const CHAT_ROW_HEIGHT = { two: 58, one: 46 } as const;

/** What the computers name an automation's chats (server/src/automations/launch.rs). */
const AUTOMATION_TITLE = 'Automation: ';

export type ChatRowProps = {
  item: SessionItem;
  /** One line under the name, or none. */
  lines: 1 | 2;
  /** The chat that is open. */
  active: boolean;
  /** The computer most of its project's chats run on; null names no other computer. */
  usual: string | null;
  /** What it asks, or what it finished, from the Inbox (`chatWords`); null without one. */
  says: string | null;
  /** The page's own colour, which overlapping status dots are ringed in. */
  surface: string;
  customSessionTags?: GhostexCustomSessionTags;
  linksDisplay: SessionLinksDisplay;
  dimSleeping: boolean;
  voiceCall: boolean;
  /** No heading says Pinned above it, so the row does. */
  showPin: boolean;
  /** Its computer can answer a merged PR's Clean up / Keep offer. */
  answersOffers: boolean;
  /** Stable over the list's life, so a draw of the page does not draw every row again. */
  actions: ChatRowActions;
};

export type ChatRowActions = {
  open: (item: SessionItem) => void;
  menu: (item: SessionItem, anchor: MenuAnchor) => void;
  toggleThreads: (item: SessionItem) => void;
  work: (item: SessionItem) => WorkChipActions | undefined;
};

/** "Just now", "5 min ago", "3 h ago", "6 d ago". */
function agoWords(atIso: string, nowMs: number): string | null {
  const at = Date.parse(atIso);
  if (Number.isNaN(at)) return null;
  const minutes = Math.floor(Math.max(0, nowMs - at) / 60_000);
  if (minutes < 1) return SessionsPageCopy.justNow;
  if (minutes < 60) return SessionsPageCopy.minutesAgo(minutes);
  if (minutes < 1440) return SessionsPageCopy.hoursAgo(Math.floor(minutes / 60));
  return SessionsPageCopy.daysAgo(Math.floor(minutes / 1440));
}

/** The same in the few letters a row without a second line has room for. */
function shortAge(atIso: string, nowMs: number): string | null {
  const at = Date.parse(atIso);
  if (Number.isNaN(at)) return null;
  const minutes = Math.floor(Math.max(0, nowMs - at) / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
}

/** How long a snoozed chat still sleeps; null for one that does not. */
function snoozeWords(until: string | undefined, nowMs: number): string | null {
  const wake = Date.parse(until ?? '');
  if (Number.isNaN(wake) || wake <= nowMs) return null;
  if (isIndefinite(wake)) return SessionsPageCopy.snoozed;
  const minutes = Math.max(1, Math.floor((wake - nowMs) / 60_000));
  if (minutes < 60) return SessionsPageCopy.snoozedMinutes(minutes);
  if (minutes < 1440) return SessionsPageCopy.snoozedHours(Math.floor(minutes / 60));
  return SessionsPageCopy.snoozedDays(Math.floor(minutes / 1440));
}

function CrewPill({
  threads,
  folded,
  badge,
  onPress,
}: {
  threads: number;
  folded: boolean;
  badge: CoordinatorBadge | undefined;
  onPress: () => void;
}) {
  const ink = useSidebarInk();
  // At rest the pill counts the threads it folds; while they work or wait it is the crew badge, in its colour.
  const tint = badge === undefined || badge.tone === 'idle' ? ink.muted : crewTint(badge.tone);
  const busy = badge !== undefined && badge.tone !== 'idle';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={folded ? SessionsPageCopy.showThreads(threads) : SessionsPageCopy.hideThreads(threads)}
      accessibilityState={{ expanded: !folded }}
      hitSlop={{ top: 18, bottom: 14, left: 16, right: 16 }}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: ink.chipCard }]}
    >
      {busy ? <CrewGlyph size={14} color={tint} /> : null}
      <Text style={[styles.small, { color: tint }]}>{busy && badge.count > 0 ? badge.count : threads}</Text>
      <ChevronRightGlyph size={13} color={ink.muted} rotated={!folded} />
    </Pressable>
  );
}

const DOT_COLOR = {
  approval: SidebarPalette.ROW_APPROVAL,
  failed: SidebarPalette.ROW_FAILED,
  working: SidebarPalette.ROW_WORKING,
  attention: SidebarPalette.ROW_ATTENTION,
  backgroundWork: SidebarPalette.ROW_BACKGROUND_WORK,
} as const;

function ChatRow(props: ChatRowProps) {
  const { item, lines, active, usual, says, surface, dimSleeping, voiceCall, answersOffers, actions } = props;
  const { session, capabilities, nesting, machineId } = item;
  const rowRef = useRef<ViewInstance | null>(null);
  const ink = useSidebarInk();
  const inkStyle = inkStyles(ink);
  const two = lines === 2;
  const nowMs = useRowLabelClock(session);
  const flash = useCompletionFlash(session);
  const shake = useRenameShake(session);
  const showAge = useSettingsStore((state) => state.settings.sessionsShowLastActive);
  const showAgentIcon = useSettingsStore((state) => state.settings.sessionsShowAgentIcons);
  const boldCoordinator = useSettingsStore((state) => state.settings.sessionsBoldCoordinatorTitle);

  // The status, by SessionRow's rules: a worker shows only that it works, its coordinator says what needs the user.
  const quiet = isWorker(session);
  const working = showsWorkerWorkingDot(session);
  const approval = !quiet && isAwaitingApproval(session);
  const folded = quiet ? undefined : shownFoldedStatus(session, nesting?.foldedStatus ?? nesting?.teamStatus);
  const question =
    !quiet &&
    !approval &&
    folded === undefined &&
    hasQuestion(session.pendingQuestionCount, capabilities.awaitingAnswer && session.awaitingAnswer);
  const indicator = working
    ? 'working'
    : quiet || question || folded !== undefined
      ? null
      : rowActivityIndicator(session);
  const quota = !quiet && !question && !approval && folded === undefined ? quotaCountdownBadge(session, nowMs) : null;
  const waits = question || approval || indicator === 'failed';
  const unseen = indicator === 'attention';

  /*
   * CDXC:RemoteMachines 2026-12-27 DECISION: The user picked the computer's mark in this list "only when it is another
   * computer" than the one its project's other chats run on. This supersedes, for this list, the icon on every row while
   * more than one computer is connected (2026-11-12, machines/computerIcons.ts).
   */
  const connectedLook = useSessionComputerIcon(machineId);
  const ownLook = useComputerTabIcon(machineId);
  const elsewhere = item.machineFold === undefined && connectedLook !== null && usual !== null && usual !== machineId;
  const shortName = useComputerShortName(machineId, '');
  const computer = elsewhere ? shortName : '';

  const title =
    item.machineFold?.machineLabel ??
    (session.displayTitle.length > 0 ? session.displayTitle : SessionCopy.fallbackTitle);
  const automation = two && title.startsWith(AUTOMATION_TITLE) && title.length > AUTOMATION_TITLE.length;
  const name = automation ? title.slice(AUTOMATION_TITLE.length) : title;
  // Its links in the badge's words whatever the setting says of a line, since there is one line for everything.
  const links = useMemo(() => {
    const named = !session.isCoordinator && !session.isChief && (session.coordinatorSessionId ?? '').length === 0;
    const row = rowLinks(session, props.linksDisplay, named);
    return row.line.length > 0 ? rowLinks(session, 'badge', named).badge : row.badge;
  }, [session, props.linksDisplay]);
  const offer = !session.linksHidden && session.work?.offerCleanup === true && nesting?.cleanupInBanner !== true;
  const merged = offer && answersOffers;
  const link = offer || links === null || links.suggested ? null : links;
  const suggested = !offer && links?.suggested === true ? links : null;

  const timer = timerTrailingLabel(session, nowMs);
  const clock = rowClockKind(session);
  const snooze = snoozeWords(session.snoozedUntil, nowMs);
  const idle = !waits && !unseen && indicator === null && folded === undefined && quota === null && timer === null;
  const age = idle && showAge && snooze === null ? session.lastInteractionAt : '';
  const tells = waits || unseen ? says : null;
  const box = session.cloudBox?.boxName ?? session.agentbox?.boxName ?? '';
  const facts: { text: string; mask: boolean }[] = two
    ? [
        ...(tells !== null ? [{ text: tells, mask: true }] : []),
        ...(timer !== null
          ? [
              {
                text: clock === 'closeAfterDone' ? SessionsPageCopy.closesIn(timer) : SessionsPageCopy.sendsIn(timer),
                mask: false,
              },
            ]
          : []),
        ...(quota?.label != null ? [{ text: SessionsPageCopy.resetsIn(quota.label), mask: false }] : []),
        ...(snooze !== null ? [{ text: snooze, mask: false }] : []),
        ...((item.threadProject ?? '').length > 0 ? [{ text: item.threadProject!, mask: true }] : []),
        ...((item.worktree ?? '').length > 0 ? [{ text: item.worktree!, mask: true }] : []),
        ...(automation ? [{ text: SessionsPageCopy.automation, mask: false }] : []),
        ...(box.length > 0 ? [{ text: box, mask: true }] : []),
        ...(computer.length > 0 ? [{ text: SessionsPageCopy.onComputer(computer), mask: false }] : []),
        ...(tells === null && showAge && timer === null && quota === null && snooze === null
          ? [{ text: agoWords(session.lastInteractionAt, nowMs) ?? '', mask: false }]
          : []),
      ].filter((fact) => fact.text.length > 0)
    : [];
  // Every chat has its second line, also one with nothing to tell and its age turned off.
  if (two && facts.length === 0 && link === null && session.agentName.length > 0) {
    facts.push({ text: session.agentName, mask: false });
  }
  const maskInputs = useMemo(
    () => [
      ...(item.machineFold === undefined ? [name] : []),
      ...facts.filter((fact) => fact.mask).map((fact) => fact.text),
      ...(link !== null ? [link.label] : []),
    ],
    // The facts are plain text made anew each time; their words are what changes.
    [name, link?.label, item.machineFold, facts.map((fact) => fact.text).join('\n')],
  );
  const mask = useWasmMaskedTexts(maskInputs);
  const shownName = item.machineFold === undefined ? mask(name) : name;
  const shownFacts = facts.map((fact) => (fact.mask ? mask(fact.text) : fact.text)).join(' · ');

  const tag = resolveSessionTag(session, props.customSessionTags);
  const iconId = resolveAgentArtId(session.agentIcon, session.agentName.length > 0 ? session.agentName : session.agent);
  const AgentIcon = AGENT_ICONS[iconId] ?? AGENT_ICONS.terminal;
  const draft =
    clock === null &&
    !(tag?.Icon !== undefined && tag.color !== null) &&
    session.isDraft === true &&
    iconId !== 'browser';
  const asleep = looksAsleep(session);
  const lead: ReactNode =
    item.machineFold !== undefined ? (
      <ComputerIconGlyph look={ownLook ?? connectedLook ?? PLAIN_COMPUTER} size={17} color={ink.muted} />
    ) : clock !== null ? (
      <ClockGlyph
        size={20}
        color={
          clock === 'delayedSend' ? SidebarPalette.ROW_DELAYED_SEND_CLOCK : SidebarPalette.ROW_CLOSE_AFTER_DONE_CLOCK
        }
      />
    ) : tag?.Icon !== undefined && tag.color !== null ? (
      <tag.Icon size={18} color={tag.color} strokeWidth={1.9} />
    ) : draft ? (
      <PencilGlyph size={18} color={ink.muted} />
    ) : session.isCoordinator && nesting?.containsActive === true ? (
      <View style={[styles.ring, { borderColor: ink.activeRing }]} />
    ) : session.isCoordinator && session.isChief ? (
      <CrownGlyph size={17} color={ink.crown} />
    ) : session.isCoordinator ? (
      <CoordinatorGlyph size={19} color={session.isMainCoordinator ? ink.mainCrown : ink.crown} />
    ) : showAgentIcon ? (
      <AgentIcon size={17} color={agentIconColor(iconId, ink.light, ink.text)} />
    ) : null;

  const [sheet, setSheet] = useState(false);
  // Mounted from the first open on, so the sheet still slides away when the answer takes the offer away.
  const [sheetUsed, setSheetUsed] = useState(false);
  const prNumber = session.work?.pullRequestNumber ?? null;
  const provider = resolveGitHostProvider({
    provider: session.work?.pullRequestProvider,
    prUrl: session.work?.pullRequestUrl,
  });
  const answer = (choice: 'cleanUp' | 'keep'): void => {
    actions.work(item)?.answerCleanup(choice);
    setSheet(false);
  };

  const status =
    folded !== undefined ? (
      <View style={styles.stack}>
        <StatusDotStack
          questionCount={folded.question ? 1 : 0}
          workingCount={folded.working ? 1 : 0}
          attentionCount={folded.attention ? 1 : 0}
          backgroundWorkCount={folded.backgroundWork ? 1 : 0}
          approvalCount={folded.approval ? 1 : 0}
          ringColor={surface}
        />
      </View>
    ) : question && (session.activity === 'working' || session.activity === 'attention') ? (
      <View style={styles.stack}>
        <StatusDotStack
          questionCount={1}
          workingCount={session.activity === 'working' ? 1 : 0}
          attentionCount={session.activity === 'attention' ? 1 : 0}
          backgroundWorkCount={0}
          ringColor={surface}
        />
      </View>
    ) : question || indicator !== null ? (
      <View
        style={[
          styles.dot,
          { backgroundColor: indicator === null ? SidebarPalette.ROW_QUESTION : DOT_COLOR[indicator] },
        ]}
      />
    ) : null;

  const amber = ink.light ? '#B45309' : '#FBBF24';
  const queued = session.queuedPromptCount;
  const queueFailed = session.queuedPromptFailedCount > 0;
  const threads = nesting?.threadCount ?? 0;
  const badge = item.coordinatorBadge?.tone === 'idle' ? undefined : item.coordinatorBadge;
  const pull =
    link !== null ? (
      <Text
        accessibilityLabel={(session.links?.items ?? []).map(sessionLinkSummary).join(', ')}
        style={[styles.small, { color: link.color }]}
      >
        {`${mask(link.label)}${link.more > 0 ? '+' : ''}`}
      </Text>
    ) : null;
  /** What stands at the row's right, beside the line under the name or, without one, beside the name. */
  const marks = (
    <>
      {suggested !== null ? (
        <View
          accessible
          accessibilityLabel={plural(suggested.count, 'suggested link', 'suggested links')}
          style={styles.pair}
        >
          <ChipGlyph glyph="link" color={ink.muted} size={13} />
          <Text style={[styles.small, { color: ink.muted }]}>{suggested.label}</Text>
        </View>
      ) : null}
      {merged ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={SessionCopy.mergedPrTitle(prNumber, provider)}
          accessibilityHint={SessionCopy.mergedPrBadgeHint}
          hitSlop={{ top: 18, bottom: 14, left: 12, right: 12 }}
          onPress={(event) => {
            event.stopPropagation();
            setSheetUsed(true);
            setSheet(true);
          }}
          style={[styles.pill, { backgroundColor: ink.chipCard }]}
        >
          <ChipGlyph glyph="merged" color={SidebarPalette.WORK_MERGED} size={14} />
          {prNumber !== null ? (
            <Text style={[styles.small, { color: SidebarPalette.WORK_MERGED }]}>
              {`${gitHostTerms(provider).numberPrefix}${prNumber}`}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
      {queued > 0 || queueFailed ? (
        <View
          pointerEvents="none"
          style={[styles.queue, { backgroundColor: queueFailed ? SidebarPalette.ERROR_DOT : inkWash(ink, 0.14) }]}
        >
          <Text style={[styles.queueText, { color: queueFailed ? '#FFFFFF' : ink.text }]}>
            {queued === 0 ? '!' : queued > 99 ? '99+' : queued}
          </Text>
        </View>
      ) : null}
      {voiceCall ? (
        <View accessible accessibilityLabel="Voice call about this session">
          <HeadsetGlyph size={15} color={SidebarPalette.WORK_OPEN} />
        </View>
      ) : null}
      {session.claudeCloud !== undefined || session.cloudBox !== undefined ? (
        <View accessible accessibilityLabel={session.claudeCloud !== undefined ? SessionCopy.claudeCloud : box}>
          {session.cloudBox !== undefined ? <CloudGlyph size={14} color={ink.muted} /> : null}
        </View>
      ) : session.agentbox !== undefined ? (
        <BoxGlyph size={14} color={ink.muted} />
      ) : null}
      {!two && computer.length > 0 && connectedLook !== null ? (
        <View accessible accessibilityLabel={SessionsPageCopy.onComputer(computer)}>
          <ComputerIconGlyph look={connectedLook} size={14} color={ink.muted} />
        </View>
      ) : null}
      {threads > 0 ? (
        <CrewPill
          threads={threads}
          folded={nesting?.collapsed === true}
          badge={badge}
          onPress={() => actions.toggleThreads(item)}
        />
      ) : badge !== undefined ? (
        <View style={styles.pair}>
          <CrewGlyph size={14} color={crewTint(badge.tone)} />
          {badge.count > 0 ? <Text style={[styles.small, { color: crewTint(badge.tone) }]}>{badge.count}</Text> : null}
        </View>
      ) : null}
      {props.showPin && session.isPinned && threads === 0 && (nesting?.depth ?? 0) === 0 ? (
        <PinGlyph size={13} color={ink.muted} />
      ) : null}
    </>
  );
  const depth = Math.min(nesting?.depth ?? 0, DEEPEST);
  const indent = LIST_MARGIN + depth * THREAD_INDENT;
  const bold = waits || unseen || (boldCoordinator && session.isCoordinator);
  const nameText = (
    <Animated.Text
      style={[
        styles.name,
        bold ? styles.nameBold : null,
        {
          color: active || bold || session.isCoordinator ? ink.selectedText : ink.text,
          transform: [{ translateX: shake }],
        },
      ]}
      numberOfLines={1}
      ellipsizeMode="tail"
    >
      {shownName}
    </Animated.Text>
  );
  const openMenu = (): void =>
    rowRef.current?.measureInWindow((x, y, width, height) => actions.menu(item, { x, y, width, height }));
  return (
    <Animated.View style={{ opacity: dimSleeping && asleep ? 0.5 : flash }}>
      <Pressable
        ref={rowRef}
        accessibilityRole="button"
        onPress={() => actions.open(item)}
        onLongPress={openMenu}
        style={({ pressed }) => [
          styles.row,
          two ? styles.rowTwo : null,
          { paddingLeft: indent },
          active ? inkStyle.active : pressed ? inkStyle.pressed : null,
        ]}
      >
        {Array.from({ length: depth }, (_, level) => (
          <View
            key={level}
            pointerEvents="none"
            style={[
              styles.threadLine,
              inkStyle.threadLine,
              { left: LIST_MARGIN + LIST_ICON / 2 + level * THREAD_INDENT },
            ]}
          />
        ))}
        <View
          accessible={session.claudeCloud !== undefined}
          accessibilityLabel={session.claudeCloud !== undefined ? SessionCopy.claudeCloud : undefined}
          style={styles.lead}
        >
          <View
            style={
              active || clock !== null || tag !== undefined || session.isCoordinator
                ? null
                : asleep || draft
                  ? styles.leadAsleep
                  : styles.leadAwake
            }
          >
            {lead}
          </View>
          {session.sessionNote.length > 0 ? <View style={[styles.noteDot, { backgroundColor: ink.noteDot }]} /> : null}
          {session.hasComposerDraft === true ? <View style={styles.draftDot} /> : null}
        </View>
        {two ? (
          <View style={styles.words}>
            <View style={styles.line}>
              {nameText}
              {status}
            </View>
            <View style={styles.line}>
              {quota !== null ? (
                <View accessible accessibilityLabel={quotaBadgeAccessibilityLabel(quota)}>
                  <ClockGlyph size={14} color={amber} />
                </View>
              ) : null}
              <Text
                style={[styles.second, { color: waits && tells !== null ? ink.text : ink.muted }]}
                numberOfLines={1}
              >
                {link !== null ? (
                  <Text style={{ color: link.color }}>{`${mask(link.label)}${link.more > 0 ? '+' : ''}`}</Text>
                ) : null}
                {link !== null && shownFacts.length > 0 ? ' · ' : null}
                {shownFacts}
              </Text>
              {marks}
            </View>
          </View>
        ) : (
          <>
            {nameText}
            <View style={styles.end}>
              {pull}
              {marks}
              {quota !== null ? (
                <View accessible accessibilityLabel={quotaBadgeAccessibilityLabel(quota)} style={styles.pair}>
                  <ClockGlyph size={14} color={amber} />
                  {quota.label !== null ? <Text style={[styles.small, { color: amber }]}>{quota.label}</Text> : null}
                </View>
              ) : null}
              {status}
              {timer !== null ? (
                <Text style={[styles.small, { color: ink.muted }]}>{timer}</Text>
              ) : status === null && age.length > 0 ? (
                <Text style={[styles.small, { color: ink.muted }]}>{shortAge(age, nowMs)}</Text>
              ) : null}
            </View>
          </>
        )}
      </Pressable>
      {sheetUsed ? (
        <MergedPrSheet
          visible={sheet && merged}
          prNumber={prNumber}
          prUrl={session.work?.pullRequestUrl ?? ''}
          prProvider={session.work?.pullRequestProvider ?? null}
          branch={(session.work?.branch ?? '').length > 0 ? (session.work?.branch ?? '') : (item.worktree ?? '')}
          onOpenPr={() => {
            const url = session.work?.pullRequestUrl ?? '';
            if (url.length > 0) actions.work(item)?.openLink(url);
            setSheet(false);
          }}
          onKeep={() => answer('keep')}
          onCleanUp={() => answer('cleanUp')}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </Animated.View>
  );
}

function sameFields(left: unknown, right: unknown, depth = 0): boolean {
  if (Object.is(left, right)) return true;
  if (depth > 2 || left === null || right === null || typeof left !== 'object' || typeof right !== 'object')
    return false;
  const keys = Object.keys(right);
  return (
    keys.length === Object.keys(left).length &&
    keys.every((key) => sameFields(left[key as never], right[key as never], depth + 1))
  );
}

/** The list builds its items anew with every read of a computer, most of them saying what they said before. */
export default memo(ChatRow, (before, after) =>
  (Object.keys(after) as (keyof ChatRowProps)[]).every((key) =>
    key === 'item'
      ? before.item.session === after.item.session &&
        sameFields({ ...before.item, session: 0 }, { ...after.item, session: 0 })
      : Object.is(before[key], after[key]),
  ),
);

const styles = StyleSheet.create({
  row: {
    minHeight: CHAT_ROW_HEIGHT.one,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIST_GAP,
    paddingRight: LIST_MARGIN,
    paddingVertical: 10,
  },
  rowTwo: { minHeight: CHAT_ROW_HEIGHT.two, paddingVertical: 7.5 },
  threadLine: { position: 'absolute', top: 0, bottom: 0, width: 1 },
  lead: { width: LIST_ICON, height: LIST_ICON, alignItems: 'center', justifyContent: 'center' },
  /** The user's 70% for an awake chat's icon and the 48% of a sleeping one (CDXC:Sidebar 2026-10-24, SessionRow.tsx). */
  leadAwake: { opacity: 0.7 },
  leadAsleep: { opacity: 0.48 },
  ring: { width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  noteDot: { position: 'absolute', left: -7, width: 5, height: 5, borderRadius: 3 },
  draftDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#B9D8FA',
  },
  words: { flex: 1, minWidth: 0, gap: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, minWidth: 0, fontSize: 17, lineHeight: 22, fontWeight: '400' },
  nameBold: { fontWeight: '600' },
  second: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 },
  small: { fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  /** The stack's dots carry a ring of 1, which stands outside the list's edge. */
  stack: { marginRight: -ds(1) },
  dot: { width: ds(STATUS_DOT_SIZE), height: ds(STATUS_DOT_SIZE), borderRadius: ds(STATUS_DOT_SIZE) },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  /** Taller than the line it stands in, without making it higher. */
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 22,
    marginVertical: -3,
    paddingHorizontal: 8,
    borderRadius: 11,
  },
  queue: {
    minWidth: 18,
    height: 18,
    marginVertical: -1,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueText: { fontSize: 12, lineHeight: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  end: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
});

const inkStyles = inkStyleSheets((ink) =>
  StyleSheet.create({
    active: { backgroundColor: ink.selected },
    pressed: { backgroundColor: inkWash(ink, 0.06) },
    threadLine: { backgroundColor: ink.threadLine },
  }),
);
