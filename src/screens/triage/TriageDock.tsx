/**
 * The Inbox on a card right above the Sessions screen's bottom bar, one item at a time: everything the Inbox of every
 * project shows, in Catch up's order (`inbox/list.ts` `inboxInOrder`, `InboxItemCard.tsx`), then the sessions that wait
 * without anything in it (`model.ts`, `TriageCard.tsx`). A swipe sideways brings the next or the one before (`deck.ts`),
 * which stands behind the front one as it goes (`DeckSlot.tsx`), and See all opens the Inbox. The list runs behind it and
 * scrolls clear of it. What is finished never comes as a card: once nothing else waits, one quiet line offers its own
 * Catch up. Nothing shows while nothing waits and nothing is finished.
 *
 * Dragged down, the whole stack folds into one line right above the bar: its top follows the finger while its foot stays
 * where it is, so nothing goes behind the bar. A tap on the line or a drag up opens it again. However a drag ends, the
 * stack goes on to one of the two.
 *
 * CDXC:Inbox 2026-12-24 DECISION: User, of the Inbox row at the top of the Sessions list above the "Waiting for you"
 * card: "they need to be at the bottom of the screen ... so I can swipe and do all of this from the bottom of the
 * screen", "the order of the cards at the bottom needs to be the same as the order that we have for Catch Up", "At the
 * bottom, it's for quick actions, or you can click to go to the actual full thing". Both are the Inbox now: the card
 * takes finished work too, over only what needs the user, and the row at the top is gone (the Inbox is also in the ☰
 * menu, for when no card shows). It supersedes the phone's half of "Sidebar row" (2026-12-23); the desktop keeps its row.
 *
 * CDXC:Sessions 2026-12-23 DECISION: User, of the row of cards that stood above the Sessions list: "i really don't like
 * the waiting on you ui"; then, of one tidy card in its place: "allow swiping between them and let's show them at the
 * bottom above the bar at the bottom". They picked a stack of cards ("2 of 4") over dots, swiping down to tuck the card
 * away over a card that always stays full size, and an "Open Live page" button on a card a Live page waits behind.
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { GestureDetector, GestureStateManager, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  runOnUI,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { FoldDivision } from '../../../modules/ghostex-native/src/GhostexNative.types';
import type * as DeepLinksModule from '../../app/deepLinks';
import { sessionDeepLink } from '../../app/deepLinkHandler';
import {
  SWIPE_ACTIVATE_SLOP,
  SWIPE_FLICK_MIN_DISTANCE,
  SWIPE_FLICK_VELOCITY,
} from '../../components/common/HorizontalSwipe';
import { Glyph } from '../../chat/native/cards/icons';
import type { Notice } from '../../components/common/NoticeToast';
import { ChevronDownGlyph, ChevronRightGlyph } from '../../components/sessions/icons';
import { elapsedLabel } from '../../components/sessions/sessionStatus';
import { hasQuestion, type GhostexSession } from '../../contract/mobileSummary';
import { InboxCopy, TriageCopy } from '../../copy';
import { inboxInOrder, inboxItemKey, type InboxItem, type InboxProject } from '../../inbox/list';
import '../../inbox/chatAnswers';
import { useInbox, useInboxStore } from '../../inbox/store';
import { machineDisplayLabel, useMachinesStore, type MachineRecord } from '../../machines/store';
import { attachSessionKey } from '../../terminal/sessions';
import { useScreenGlassFills } from '../../chat/native/transcript/glassFills';
import type { SidebarAppearance } from '../../theme/sidebarAppearance';
import { useAppearanceIsLight } from '../../theme/useAppearance';
import { FloatingGlass, SIDE_GAP, useAboveBottomBar, useFloatingFrame } from '../sessions-screen/BottomBar';
import { sessionTitle } from '../sessions-screen/session-actions';
import { sessionHasChatView } from '../terminal-screen/session-lookups';
import { cardAfter, cardBefore, isFolded, isPassed, openDeck, settleDeck, swipeBack, swipeOn, type DeckCard } from './deck';
import DeckSlot, { DECK_RADIUS as RADIUS, madeWay, type DeckMotion } from './DeckSlot';
import { cardPlace, foldInSection } from './layout';
import { triageEntry, waitSignature, withoutInbox, type TriageEntry, type TriageWait } from './model';
import InboxItemCard from './InboxItemCard';
import TriageCard from './TriageCard';
import { useTriageChats, type TriageChat } from './useTriageData';
import { useWaitingCard } from './waitingCard';
import {
  dropPage,
  holdPage,
  openPage,
  SAYS_OPENING_MS,
  type StageCard,
  type StagedPage,
  usePageStage,
} from './stagedPage';

/** How often the cards' "waiting 5m" moves on while the triage is shown. */
const CLOCK_TICK_MS = 30_000;
/** How far each card behind the front one shows above it, and how many show. */
const STACK_STEP = 7;
const STACK_INSET = 12;
const STACK_SHOWN = 2;
/** The most of the screen's height a card takes; a longer one scrolls. */
const MAX_HEIGHT_SHARE = 0.6;
/** How strong the fill of each card behind is: the farther back, the fainter. */
const BEHIND_STRENGTH = [0.62, 0.34];
/** The height of the line and of a card before they were measured, and the border around both: none. */
const LINE_HEIGHT = 48;
const BORDERS = 0;
/** How far a slow drag folds or opens the stack, and how far sideways one changes the card, as a share of its width. */
const TUCK_DISTANCE = 40;
const STEP_SHARE = 0.3;
const SLIDE_MS = 180;
const EASE = Easing.out(Easing.cubic);
/** How long a card stands in front before its Live page is loaded. */
const HOLD_AFTER_MS = 400;
const SETTLE = { damping: 24, stiffness: 280, mass: 0.8 };

export type TriageDockProps = {
  /**
   * The list's waiting sessions with their computers, the one waiting longest first (`model.ts`): every computer's over
   * the one Project list and the Unified list, the selected computer's with a tab each, as the list's own filter leaves
   * them.
   */
  waiting: readonly TriageWait<MachineRecord>[];
  appearance: SidebarAppearance;
  /** The fold's divisions in window points (`useFoldDivisions`): half folded as a book the card keeps off the fold. */
  divisions?: readonly FoldDivision[];
  /** A card's head: the list row's own open. */
  onOpen: (machine: MachineRecord, session: GhostexSession) => void;
  /** The message at the bottom of the screen after a send. */
  onNotice: (notice: Omit<Notice, 'id'>) => void;
  /** Opens the whole Inbox. */
  onSeeAll: () => void;
  /** Opens the Catch up over what is finished. */
  onFinished: () => void;
  /** The room the dock takes above the bar, which the list and the message leave free; 0 once nothing shows. */
  onHeight: (height: number) => void;
};

type DockCard =
  | (DeckCard & { kind: 'item'; project: InboxProject; item: InboxItem })
  | (DeckCard & { kind: 'wait'; wait: WaitCard });
type WaitCard = TriageWait<MachineRecord> & {
  key: string;
  signature: string;
  chat: TriageChat | undefined;
  entry: TriageEntry;
  request: string;
};

export default function TriageDock({
  waiting: listed,
  appearance,
  divisions,
  onOpen,
  onNotice,
  onSeeAll,
  onFinished,
  onHeight,
}: TriageDockProps) {
  const inbox = useInbox();
  const items = useMemo(() => inboxInOrder(inbox), [inbox]);
  // What the Inbox holds, put off or leaves out has its card there or none.
  const waiting = useMemo(() => withoutInbox(listed, inbox), [listed, inbox]);
  const [nowMs, setNowMs] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const severalComputers = useMachinesStore((state) => state.machines.length > 1);

  const chatTargets = useMemo(
    () =>
      waiting
        .filter(
          ({ session, capabilities }) =>
            sessionHasChatView(session) &&
            (session.awaitingApproval ||
              hasQuestion(session.pendingQuestionCount, capabilities.awaitingAnswer && session.awaitingAnswer)),
        )
        .map(({ machine, session }) => ({
          key: attachSessionKey(machine.id, session.sessionId),
          machine,
          projectId: session.projectId,
          sessionId: session.sessionId,
        })),
    [waiting],
  );
  const chats = useTriageChats(chatTargets);

  /** Sessions answered here, by key, with the wait they were answered in: hidden until the computer's list moves on. */
  const [answered, setAnswered] = useState<Readonly<Record<string, string>>>({});
  const cards = waiting.map(({ machine, session, capabilities }) => {
    const key = attachSessionKey(machine.id, session.sessionId);
    const signature = waitSignature(session, capabilities);
    const chat = chats[key];
    const entry = triageEntry(session, capabilities, chat?.document ?? null);
    const request = entry.kind === 'approval' || entry.kind === 'question' ? `${chat?.asked}` : signature;
    return { key, machine, capabilities, session, signature, chat, entry, request };
  });
  // A card the chat still shows (a new approval, question or Live page) comes back even in the same wait.
  const shown = cards.filter(
    ({ key, signature, entry }) =>
      answered[key] !== signature ||
      entry.kind === 'approval' ||
      entry.kind === 'question' ||
      (entry.kind === 'openQuestion' && entry.page !== null),
  );
  const waits = cards.map(({ key, signature }) => `${key}\t${signature}`).join('\n');
  useEffect(() => {
    const now = new Set(waits.split('\n'));
    setAnswered((current) => {
      const kept = Object.entries(current).filter(([key, signature]) => now.has(`${key}\t${signature}`));
      return kept.length === Object.keys(current).length ? current : Object.fromEntries(kept);
    });
  }, [waits]);

  const cardsShown: DockCard[] = [
    ...items.map(({ project, item }): DockCard => {
      return { kind: 'item', key: inboxItemKey(project.machineId, item), asks: item.offer, project, item };
    }),
    ...shown.map((wait): DockCard => ({ kind: 'wait', key: wait.key, asks: wait.signature, wait })),
  ];
  const kept = useWaitingCard();
  // An answer taken back brings its card to the front again.
  const returned = useInboxStore((state) => state.returned);
  const deck = settleDeck(kept, cardsShown, {
    loaded: inbox.loaded,
    known: inbox.loaded && inbox.offline.length === 0,
    returned,
  });
  const order = cardsShown.map(({ key }) => key);
  const folded = isFolded(deck);
  const next = folded ? null : cardAfter(deck, cardsShown);
  const previous = folded ? null : cardBefore(deck, cardsShown);
  // While every card was swiped past, the first one stands behind the line: opening it starts there.
  const shownKey = deck.front ?? order[0] ?? null;
  const index = shownKey === null ? 0 : order.indexOf(shownKey);
  const settled = JSON.stringify(deck);
  const latest = useRef({ deck, cards: cardsShown as readonly DeckCard[] });
  latest.current = { deck, cards: cardsShown };
  useLayoutEffect(() => {
    // No visible jump: it only keeps what this frame already shows.
    useWaitingCard.setState(latest.current.deck);
  }, [settled]);

  const sentTo = useCallback(
    (key: string, signature: string, session: GhostexSession, title: string): void => {
      setAnswered((current) => ({ ...current, [key]: signature }));
      onNotice({ title, message: TriageCopy.sessionLine(sessionTitle(session), session.projectName), error: false });
    },
    [onNotice],
  );
  const openQuestion = useCallback((machine: MachineRecord, session: GhostexSession): void => {
    // The app's link module (with its navigation container) loads on the first question opened here, as on the
    // terminal screen's attention pane: the Sessions screen loads without it, as before.
    const { openDeepLink } = require('../../app/deepLinks') as typeof DeepLinksModule;
    openDeepLink(sessionDeepLink({ machineId: machine.id, sessionId: session.sessionId, view: 'question' }));
  }, []);

  const bottom = useAboveBottomBar();
  // Under the glass, and all there is without an artwork.
  const solid = useScreenGlassFills(useAppearanceIsLight()).solid.userBubble;
  const windowSize = useWindowDimensions();
  const foot = useRef<ViewInstance>(null);
  const [left, setLeft] = useState(SIDE_GAP);
  const [width, setWidth] = useState(windowSize.width - 2 * SIDE_GAP);
  const place = cardPlace(width, foldInSection(divisions, left, width));
  const count = order.length;
  const toCome = cardsShown.filter((card) => card.key !== shownKey && !isPassed(deck, card)).length;
  const behind = Math.min(toCome, STACK_SHOWN);

  const front = folded ? undefined : cardsShown[index];
  const frontKey = front === undefined ? null : stageKey(front);
  const opening = useOpening();
  const stageBusy = usePageStage(({ staged }) => staged !== null && staged.phase !== 'held');
  const active = useAppActive();
  const heldPage = front?.kind === 'item' && front.item.page?.url !== undefined ? front.item.page : null;
  const holds = useRef<(() => void) | null>(null);
  // The front card's page loads out of sight once the card has settled, so it is there when it is asked for.
  useEffect(() => {
    usePageStage.setState({ front: frontKey });
    const { staged } = usePageStage.getState();
    if (staged !== null && staged.key !== frontKey) dropPage();
  }, [frontKey]);
  const pageHeld = heldPage !== null && active && !stageBusy;
  useEffect(() => {
    if (!pageHeld) return undefined;
    const timer = setTimeout(() => holds.current?.(), HOLD_AFTER_MS);
    return () => clearTimeout(timer);
  }, [frontKey, pageHeld]);
  useEffect(() => {
    if (!active && usePageStage.getState().staged?.phase === 'held') dropPage();
  }, [active]);
  useEffect(
    () => () => {
      usePageStage.setState({ front: null });
      // The last card goes as its page closes: that ends its way back first.
      if (!usePageStage.getState().leaving) dropPage(true);
    },
    [],
  );

  const reduceMotion = useReducedMotion();
  const dragged = useSharedValue<string | null>(null);
  const dragX = useSharedValue(0);
  const toLeft = useSharedValue<string | null>(null);
  const toRight = useSharedValue<string | null>(null);
  const sent = useSharedValue<string | null>(null);
  /** A finger is moving a card sideways. */
  const held = useSharedValue(false);
  const arrive = useSharedValue(1);
  /** The drawn tops of the pile come back once the card swiped out is gone. */
  const pile = useSharedValue(1);
  /** 0 for the whole card, 1 for the line; between them while a finger or the way there moves it. */
  const fold = useSharedValue(folded ? 1 : 0);
  /** Where `fold` is going, and where it was going and stood as the finger took it. */
  const foldsTo = useSharedValue(folded ? 1 : 0);
  const foldFrom = useSharedValue(0);
  const foldStart = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const decided = useSharedValue(false);
  const sideways = useSharedValue(false);
  const overBody = useSharedValue(false);
  const headHeight = useSharedValue(0);
  const bodyScrolls = useSharedValue(false);
  const bodyAtTop = useSharedValue(true);
  // The heights of the cards by key and of the line, borders included; the stack's own moves there when another card comes.
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const measured = shownKey === null ? undefined : heights[shownKey];
  const lastHeight = useRef(0);
  if (measured !== undefined) lastHeight.current = measured;
  const cardHeight = lastHeight.current;
  const nextHeight = next === null ? undefined : heights[next];
  const previousHeight = previous === null ? undefined : heights[previous];
  const heads = useRef<Record<string, number>>({});
  const [lineHeight, setLineHeight] = useState(LINE_HEIGHT + BORDERS);
  const tall = useSharedValue(0);
  /** The card a swipe sent out, kept until it is out of sight. */
  const [leaving, setLeaving] = useState<string | null>(null);
  const motion = useMemo<DeckMotion>(
    () => ({ dragged, dragX, toLeft, toRight, sent, tall, fold, arrive }),
    [arrive, dragX, dragged, fold, sent, tall, toLeft, toRight],
  );
  // Where the card stands in the window, for the page that grows out of it.
  const cardX = useSharedValue(0);
  const cardWidthNow = useSharedValue(0);
  const cardFoot = useSharedValue(0);
  const cardHeightNow = useDerivedValue(() => tall.value + (lineHeight - tall.value) * fold.value);
  const stageCard = useMemo<StageCard>(
    () => ({ x: cardX, width: cardWidthNow, foot: cardFoot, height: cardHeightNow }),
    [cardFoot, cardHeightNow, cardWidthNow, cardX],
  );
  useEffect(() => {
    foot.current?.measureInWindow((x, y) => {
      cardX.value = x + place.left;
      cardWidthNow.value = place.width;
      cardFoot.value = y;
    });
  }, [bottom, cardFoot, cardWidthNow, cardX, place.left, place.width, windowSize.height, windowSize.width]);
  holds.current = () => {
    if (front?.kind !== 'item' || heldPage === null) return;
    const machine = useMachinesStore.getState().machines.find((entry) => entry.id === front.project.machineId);
    if (machine === undefined) return;
    const { sessionId } = front.item;
    const target = { key: attachSessionKey(machine.id, sessionId), machine, projectId: front.project.projectId, sessionId };
    holdPage({ key: stageKey(front), target, page: heldPage, card: stageCard });
  };
  const stage = (page: Pick<StagedPage, 'target' | 'page' | 'title' | 'onOpened'>): void => {
    if (frontKey !== null) openPage({ ...page, key: frontKey, card: stageCard });
  };

  /**
   * A card that is gone from its place can stand there again, unless it was taken or sent out anew since: this comes
   * from the render of an earlier swipe, which quick fingers are ahead of. `was` is the card whose way out that render took in.
   */
  const land = useCallback(
    (was: string | null, key: string | null): void =>
      runOnUI((taken: string | null, back: string | null) => {
        'worklet';
        if (sent.value === taken) sent.value = null;
        if (held.value || dragged.value !== back || sent.value === back) return;
        dragged.value = null;
        dragX.value = 0;
      })(was, key),
    [dragX, dragged, held, sent],
  );
  /** Brings the next card (1), swiping past the one in front, or the one before (-1). `flies` when a swipe sends it out. */
  const step = useCallback(
    (delta: -1 | 1, flies = false): void => {
      const { deck: now, cards: all } = latest.current;
      const then = delta === 1 ? swipeOn(now, all) : swipeBack(now, all);
      // What an Undo brought back was seen by now: the list read again no longer brings it to the front.
      useInboxStore.setState({ returned: null });
      useWaitingCard.setState(then);
      if (!flies) return;
      // The list changed as it left: with nothing to bring it stands there again.
      if (then.front === now.front) land(now.front, now.front);
      else setLeaving(now.front);
    },
    [land],
  );
  /** The last card is out and the line stands in its place, or the one that came just then opens from it. */
  const stepToLine = useCallback((): void => {
    step(1);
    // It shows once it stands at its own height, which the phone draws a frame later than how clear it is.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        arrive.value = reduceMotion ? 1 : withTiming(1, { duration: SLIDE_MS });
      }),
    );
    if (useWaitingCard.getState().front === null) return;
    foldsTo.value = 0;
    fold.value = reduceMotion ? 0 : withTiming(0, { duration: SLIDE_MS, easing: EASE });
  }, [arrive, fold, foldsTo, reduceMotion, step]);
  useEffect(() => {
    if (leaving === null) return undefined;
    const timer = setTimeout(() => {
      land(leaving, leaving);
      setLeaving(null);
    }, SLIDE_MS + 60);
    return () => clearTimeout(timer);
  }, [land, leaving]);
  const stood = useRef<string | null>(shownKey);
  useLayoutEffect(() => {
    // No visible jump: what a swipe sent out is not this card, or the line stands in its place.
    runOnUI((key: string | null) => {
      'worklet';
      // The card under the finger left the front some other way: that drag has nothing to move.
      if (dragged.value === key || dragged.value === sent.value) return;
      held.value = false;
      dragged.value = null;
    })(shownKey);
    land(stood.current, shownKey);
    stood.current = shownKey;
  }, [dragged, folded, held, land, sent, shownKey]);
  const tuck = useCallback((next: boolean): void => {
    const { deck: now, cards: all } = latest.current;
    useWaitingCard.setState(next ? { ...now, tucked: true } : openDeck(now, all));
  }, []);
  // A tap, the last card swiped past or something new folds or opens it here; a drag already sent it on its way.
  useEffect(() => {
    const to = folded ? 1 : 0;
    if (foldsTo.value === to) return;
    foldsTo.value = to;
    fold.value = reduceMotion ? to : withTiming(to, { duration: SLIDE_MS, easing: EASE });
  }, [fold, folded, foldsTo, reduceMotion]);
  const gone = count === 0;
  useEffect(() => {
    // The last card can go under a finger, whose drag then never ends.
    if (!gone) return;
    dragged.value = null;
    dragX.value = 0;
    sent.value = null;
    held.value = false;
    arrive.value = 1;
    pile.value = 1;
    fold.value = foldsTo.value;
    tall.value = 0;
    setHeights({});
  }, [arrive, dragX, dragged, fold, foldsTo, gone, held, pile, sent, tall]);
  const onCardHeight = useCallback(
    (key: string, height: number): void =>
      setHeights((current) => (current[key] === height ? current : { ...current, [key]: height })),
    [],
  );
  // A swipe already gave the stack this height as it let go, or gives it now to a card that was not measured by then.
  useLayoutEffect(() => {
    if (measured === undefined) return;
    runOnUI((height: number, still: boolean) => {
      'worklet';
      if (tall.value === height) return;
      tall.value = still || tall.value === 0 ? height : withTiming(height, { duration: SLIDE_MS, easing: EASE });
    })(measured, reduceMotion || leaving !== null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `leaving` only says whether this card came by a swipe.
  }, [measured, reduceMotion, shownKey, tall]);
  const onScrolls = useCallback((scrolls: boolean) => (bodyScrolls.value = scrolls), [bodyScrolls]);
  const onAtTop = useCallback((atTop: boolean) => (bodyAtTop.value = atTop), [bodyAtTop]);
  const onHeadHeight = (key: string, height: number): void => {
    if (height <= 0) return;
    heads.current[key] = height;
    if (key === shownKey) headHeight.value = height;
  };
  useEffect(() => {
    const height = shownKey === null ? undefined : heads.current[shownKey];
    if (height !== undefined) headHeight.value = height;
  }, [headHeight, shownKey]);

  const canPrev = previous !== null;
  const cardWidth = place.width;
  const wayOut = windowSize.width;
  // It decides by the first few points of travel: sideways and up or down are the dock's, except where a body that
  // scrolls has a way to go under the finger. A drag it takes cancels the press on the button under the finger.
  const pan = usePanGesture({
    manualActivation: true,
    maxPointers: 1,
    onTouchesDown: (event) => {
      'worklet';
      const touch = event.changedTouches[0] ?? event.allTouches[0];
      if (touch === undefined) return;
      decided.value = event.numberOfTouches > 1;
      if (event.numberOfTouches > 1) {
        GestureStateManager.fail(event.handlerTag);
        return;
      }
      startX.value = touch.absoluteX;
      startY.value = touch.absoluteY;
      overBody.value = bodyScrolls.value && foldsTo.value === 0 && touch.y > headHeight.value;
    },
    onTouchesMove: (event) => {
      'worklet';
      const touch = event.changedTouches[0] ?? event.allTouches[0];
      // The card a swipe just sent out no longer takes the finger; the next one does as soon as it is in front.
      if (touch === undefined || decided.value || sent.value === shownKey) return;
      const dx = touch.absoluteX - startX.value;
      const dy = touch.absoluteY - startY.value;
      if (dx * dx + dy * dy < SWIPE_ACTIVATE_SLOP * SWIPE_ACTIVATE_SLOP) return;
      decided.value = true;
      const across = Math.abs(dx) > Math.abs(dy);
      sideways.value = across;
      foldStart.value = fold.value;
      foldFrom.value = foldsTo.value;
      if (across ? foldsTo.value === 0 : !overBody.value || (dy > 0 && bodyAtTop.value)) {
        if (across) {
          dragged.value = shownKey;
          dragX.value = 0;
          toLeft.value = next;
          toRight.value = previous;
          held.value = true;
        }
        GestureStateManager.activate(event.handlerTag);
      } else GestureStateManager.fail(event.handlerTag);
    },
    onUpdate: (event) => {
      'worklet';
      if (sideways.value) {
        // Another card took its place under the finger.
        if (dragged.value !== shownKey) return;
        const free = event.translationX < 0 || canPrev;
        dragX.value = free ? event.translationX : event.translationX * 0.2;
        return;
      }
      const way = Math.max(1, tall.value - lineHeight);
      fold.value = Math.min(1, Math.max(0, foldStart.value + event.translationY / way));
    },
    onDeactivate: (event) => {
      'worklet';
      held.value = false;
      const flick = (speed: number, travel: number): boolean =>
        Math.abs(speed) >= SWIPE_FLICK_VELOCITY &&
        Math.abs(travel) >= SWIPE_FLICK_MIN_DISTANCE &&
        Math.sign(speed) === Math.sign(travel);
      if (sideways.value) {
        if (dragged.value !== shownKey) return;
        const dx = event.translationX;
        const free = dx < 0 || canPrev;
        if (!event.canceled && free && (Math.abs(dx) >= cardWidth * STEP_SHARE || flick(event.velocityX, dx))) {
          const delta = dx < 0 ? 1 : -1;
          const out = -delta * wayOut;
          const slide = { duration: SLIDE_MS, easing: EASE };
          sent.value = shownKey;
          pile.value = 0;
          pile.value = withDelay(reduceMotion ? 0 : SLIDE_MS + 60, withTiming(1, { duration: reduceMotion ? 0 : SLIDE_MS }));
          if (delta === -1 || next !== null) {
            const height = delta === 1 ? nextHeight : previousHeight;
            if (height !== undefined) tall.value = height;
            dragX.value = reduceMotion ? out : withTiming(out, slide);
            runOnJS(step)(delta, true);
            return;
          }
          // The last one: once it is out, the line comes in its place.
          const toLine = (): void => {
            'worklet';
            dragged.value = null;
            dragX.value = 0;
            foldsTo.value = 1;
            fold.value = 1;
            arrive.value = 0;
            runOnJS(stepToLine)();
          };
          if (reduceMotion) toLine();
          else dragX.value = withTiming(out, slide, () => toLine());
          return;
        }
        dragX.value = withSpring(0, SETTLE);
        return;
      }
      const dy = event.translationY;
      const wasFolded = foldFrom.value === 1;
      const onward = wasFolded ? dy < 0 : dy > 0;
      // Thrown back the other way, it goes back however far it was.
      const thrownBack = Math.abs(event.velocityY) >= SWIPE_FLICK_VELOCITY && event.velocityY > 0 === wasFolded;
      const far = Math.abs(dy) >= TUCK_DISTANCE || flick(event.velocityY, dy);
      const changes = !event.canceled && onward && far && !thrownBack;
      const to = wasFolded === changes ? 0 : 1;
      foldsTo.value = to;
      fold.value = reduceMotion ? to : withTiming(to, { duration: SLIDE_MS, easing: EASE });
      if (changes) runOnJS(tuck)(to === 1);
    },
  });
  /** The box of the card in front, which takes the finger. */
  const box = useAnimatedStyle(() => ({ height: tall.value + (lineHeight - tall.value) * fold.value }));
  const behindSlide = useAnimatedStyle(() => ({
    transform: [{ translateY: tall.value + (lineHeight - tall.value) * fold.value - cardHeight }],
  }));
  // The pile's tops go before the line stands alone and as soon as the front card makes way.
  const behindFade = useAnimatedStyle(() => {
    const away = dragged.value === null ? 0 : madeWay(dragX.value);
    return { opacity: tall.value === 0 ? 0 : Math.max(0, 1 - fold.value * 1.25) * (1 - away) * pile.value };
  });

  // The frame of the stack's foot, right above the bar, and from it those of the card and of the cards behind it.
  const { frame, onLayout } = useFloatingFrame(bottom);
  const cardTop = (frame?.y ?? 0) - cardHeight;
  const footFrame = frame === null ? null : { ...frame, x: frame.x + place.left };
  const report = useRef(onHeight);
  report.current = onHeight;
  const onlyFinished = gone && inbox.loaded && inbox.finished > 0;
  const room = onlyFinished ? LINE_HEIGHT + BORDERS + 8 : gone ? 0 : folded ? lineHeight + 8 : cardHeight + behind * STACK_STEP + 8;
  useEffect(() => report.current(room), [room]);
  useEffect(() => () => report.current(0), []);

  const actions = [
    ...(next !== null ? [{ name: 'next', label: TriageCopy.next }] : []),
    ...(canPrev ? [{ name: 'previous', label: TriageCopy.previous }] : []),
    { name: 'tuck', label: TriageCopy.tuck },
  ];
  const act = (name: string): void => (name === 'tuck' ? tuck(true) : step(name === 'next' ? 1 : -1));
  const summary = [
    InboxCopy.summary(inbox.pings, inbox.review, inbox.suggestions),
    shown.length > 0 ? TriageCopy.more(shown.length, items.length > 0) : '',
  ]
    .filter((part) => part.length > 0)
    .join(', ');
  const heading = (at: number): ReactNode => (
    <View style={styles.heading}>
      <Glyph name="inbox" size={15} color={appearance.foreground} />
      <Text accessibilityRole="header" style={[styles.headingText, { color: appearance.foreground }]}>
        {inbox.loaded ? InboxCopy.title : TriageCopy.section}
      </Text>
      {count > 1 ? (
        <Text style={[styles.place, { color: appearance.muted }]}>{TriageCopy.place(at + 1, count)}</Text>
      ) : null}
      {inbox.loaded ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={InboxCopy.seeAllLabel}
          testID="inbox-card-see-all"
          hitSlop={{ left: 12, right: 12 }}
          onPress={onSeeAll}
          style={({ pressed }) => [styles.seeAll, pressed ? { opacity: 0.6 } : null]}
        >
          <Text style={[styles.seeAllText, { color: appearance.foreground }]}>{InboxCopy.seeAll}</Text>
          <ChevronRightGlyph size={14} color={appearance.foreground} />
        </Pressable>
      ) : null}
    </View>
  );
  const shell = {
    appearance,
    actions,
    onAction: act,
    maxHeight: windowSize.height * MAX_HEIGHT_SHARE,
    onScrolls,
    onAtTop,
  };
  const surface = { backgroundColor: solid };

  // The one in front and the ones a swipe brings. A session's card always stays mounted, so an answer on its way from one
  // is followed while another is in front.
  const slots = cardsShown.filter(
    ({ kind, key }) => kind === 'wait' || key === shownKey || key === next || key === previous || key === leaving,
  );
  const cardOf = (slot: DockCard): ReactNode => {
    const { key } = slot;
    const stands = key === shownKey;
    const own = {
      ...shell,
      heading: heading(order.indexOf(key)),
      onHeadHeight: (height: number) => onHeadHeight(key, height),
      front: stands && !folded,
      opening: stands && opening === frontKey,
    };
    if (slot.kind === 'item')
      return (
        <InboxItemCard
          project={slot.project}
          item={slot.item}
          nowMs={nowMs}
          onOpenPage={(target, page, title, onOpened) => stage({ target, page, title, onOpened })}
          {...own}
        />
      );
    const { machine, session, capabilities, signature, chat, entry, request } = slot.wait;
    return (
      <TriageCard
        computer={severalComputers ? machineDisplayLabel(machine) : ''}
        session={session}
        capabilities={capabilities}
        request={request}
        entry={entry}
        chat={chat}
        waited={elapsedLabel(session.attentionEnteredAt, nowMs)}
        onOpen={() => onOpen(machine, session)}
        onAnswered={(title) => sentTo(key, signature, session, title)}
        onOpenQuestion={() => openQuestion(machine, session)}
        onOpenPage={(page, title) => {
          const { projectId, sessionId } = session;
          stage({
            target: { key, machine, projectId, sessionId },
            page: { id: page },
            title,
            // Once its answers are out the card goes, before the computer's list follows.
            onOpened: () => setAnswered((current) => ({ ...current, [key]: signature })),
          });
        }}
        {...own}
      />
    );
  };
  const line = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${inbox.loaded ? InboxCopy.title : TriageCopy.section}, ${summary}`}
      accessibilityState={{ expanded: false }}
      testID="inbox-card-line"
      onPress={() => tuck(false)}
      onLayout={(event) => setLineHeight(event.nativeEvent.layout.height + BORDERS)}
      style={({ pressed }) => [styles.line, pressed ? { backgroundColor: appearance.cardActive } : null]}
    >
      <Glyph name="inbox" size={18} color={appearance.foreground} />
      <Text numberOfLines={1} style={[styles.lineText, { color: appearance.foreground }]}>
        {inbox.loaded ? InboxCopy.title : TriageCopy.section}
      </Text>
      <Text numberOfLines={1} style={[styles.lineCount, { color: appearance.muted }]}>
        {summary}
      </Text>
      <ChevronDownGlyph size={16} color={appearance.mutedGlyph} rotated />
    </Pressable>
  );
  const card = (): ReactNode => (
    <View pointerEvents="box-none" testID="waiting-for-you" style={[styles.dock, { bottom }]}>
      {Array.from({ length: behind }, (_, layer) => {
        // The farthest one first, narrower and higher than the one before it.
        const depth = behind - layer;
        const edge = place.left + depth * STACK_INSET;
        return (
          <Animated.View
            key={depth}
            pointerEvents="none"
            style={[
              styles.behind,
              surface,
              { borderColor: appearance.border },
              { top: layer * STACK_STEP, left: edge, width: place.width - 2 * depth * STACK_INSET },
              behindFade,
            ]}
          >
            <FloatingGlass
              frame={frame === null ? null : { ...frame, x: frame.x + edge, y: cardTop - depth * STACK_STEP }}
              slide={behindSlide}
              strength={BEHIND_STRENGTH[depth - 1] ?? 1}
              border={1}
            />
          </Animated.View>
        );
      })}
      <GestureDetector gesture={pan}>
        <Animated.View style={[{ marginLeft: place.left, width: place.width, marginTop: behind * STACK_STEP }, box]}>
          {slots.map((slot) => {
            const { key } = slot;
            return (
              <DeckSlot
                key={key}
                id={key}
                front={shownKey ?? ''}
                left={key === next}
                right={key === previous}
                leaving={key === leaving && key !== shownKey}
                folded={folded}
                motion={motion}
                lineHeight={lineHeight}
                frame={footFrame}
                surface={surface}
                borderColor={appearance.border}
                line={line}
                onHeight={onCardHeight}
              >
                {cardOf(slot)}
              </DeckSlot>
            );
          })}
        </Animated.View>
      </GestureDetector>
    </View>
  );
  return (
    <>
      <View
        ref={foot}
        pointerEvents="none"
        collapsable={false}
        style={[styles.dock, { bottom }]}
        onLayout={(event) => {
          onLayout(event);
          setWidth(event.nativeEvent.layout.width);
          foot.current?.measureInWindow((x) => setLeft(x));
        }}
      />
      {gone ? null : card()}
      {onlyFinished ? (
        <Pressable
          accessibilityRole="button"
          testID="inbox-only-finished-line"
          onPress={onFinished}
          style={({ pressed }) => [styles.dock, styles.finishedDock, surface, { bottom }, pressed ? { opacity: 0.8 } : null]}
        >
          <FloatingGlass
            frame={frame === null ? null : { ...frame, y: frame.y - LINE_HEIGHT - BORDERS }}
          />
          <View style={styles.line}>
            <Glyph name="inbox" size={18} color={appearance.muted} />
            <Text numberOfLines={1} style={[styles.lineText, { color: appearance.foreground }]}>
              {InboxCopy.emptyTitle}
            </Text>
            <Text numberOfLines={1} style={[styles.lineCount, { color: appearance.muted }]}>
              {InboxCopy.finishedToSee(inbox.finished)}
            </Text>
            <ChevronRightGlyph size={14} color={appearance.mutedGlyph} />
          </View>
        </Pressable>
      ) : null}
    </>
  );
}

/** A page that takes a moment says so on its card's button; one that is ready opens without a word. */
function useOpening(): string | null {
  const wanted = usePageStage(({ staged, leaving }) =>
    staged?.phase === 'wanted' || (staged?.phase === 'open' && !leaving) ? staged.key : null,
  );
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (wanted === null) return undefined;
    const timer = setTimeout(() => {
      if (usePageStage.getState().staged?.phase === 'wanted') setSaid(wanted);
    }, SAYS_OPENING_MS);
    return () => {
      clearTimeout(timer);
      setSaid(null);
    };
  }, [wanted]);
  return said;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(() => AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  return active;
}

/** What the page of a card is kept under: the card and what that asks, so a page published anew is loaded anew. */
const stageKey = ({ key, asks }: DeckCard): string => `${key}\t${asks}`;

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: SIDE_GAP, right: SIDE_GAP },
  behind: { position: 'absolute', height: 2 * RADIUS, borderRadius: RADIUS, borderWidth: 1, overflow: 'hidden' },
  finishedDock: { borderRadius: RADIUS, borderWidth: 1, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: LINE_HEIGHT, paddingHorizontal: 14 },
  lineText: { marginLeft: 4, fontSize: 15, fontWeight: '500' },
  lineCount: { flex: 1, minWidth: 0, fontSize: 13, textAlign: 'right' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, paddingHorizontal: 14 },
  headingText: { fontSize: 13, fontWeight: '600' },
  place: { fontSize: 13, fontVariant: ['tabular-nums'] },
  seeAll: { marginLeft: 'auto', minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontSize: 13, fontWeight: '500' },
});
