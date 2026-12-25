/**
 * Draws the card's Live page (`stagedPage.ts`) over the screens, in their own window, so the card and the page move as
 * one: the card's frame grows into the screen with the page in it, laid out once at its full size and only moved, clipped
 * and faded on the way. The card's title travels to the page's bar. Everything follows `way` on the UI thread, on the
 * spring the desktop's Inbox opens an item with, so a turn on the way goes on from what is on screen.
 *
 * CDXC:Inbox 2026-12-25 DECISION: User, of the way from the Inbox card to its Live page: "the opening animation of the
 * live page to go between the card and the live page is not smooth please make it animate vrey smoothly". The page is
 * loaded while its card is in front, and the card stays as it is until the page is drawn: never an empty sheet.
 * SEE-ALSO: apps/desktop/src/app/native_inbox/motion.rs and packages/islands-core/src/spring.rs (`GEOM`) in the Ghostex repo.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, GestureStateManager, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { SHEET_BAR_MIN_HEIGHT, SHEET_BAR_PADDING_LEFT, SHEET_TITLE_SIZE } from '../../chat/native/cards/pageSheetSize';
import type { PageStagePlace } from '../../chat/native/cards';
import { chatMachineLink } from '../../chat/rust/machine-link';
import {
  SWIPE_ACTIVATE_SLOP,
  SWIPE_FLICK_MIN_DISTANCE,
  SWIPE_FLICK_VELOCITY,
} from '../../components/common/HorizontalSwipe';
import { useModalSafeArea } from '../../components/common/modalSafeArea';
import { dictationSupported } from '../../voice/dictation';
import { GhostexUiScale } from '../../theme/palette';
import { dropPage, keepPage, pageStarts, reloadHeld, usePageStage, type StagedPage } from './stagedPage';
import type * as WaitingPageModule from './WaitingPage';

/** The desktop's panels: one swing in 0.36 s, damped to 0.94. */
const SWING = (2 * Math.PI) / 0.36;
const SPRING = { mass: 1, stiffness: SWING * SWING, damping: 2 * 0.94 * SWING, reduceMotion: ReduceMotion.Never };
/** The parts of the way over which the frame comes in over the card, the page in the frame, and the card's title goes. */
const OVER_CARD = [0, 0.012];
const PAGE_COMES = [0.3, 0.65];
/** Its letters are not as heavy as the bar's: a fade shows both beside each other, so they swap from one frame to the next. */
const TITLE_GOES = [0.97, 0.97001];
/** One of several lines, or in other words than the bar's, goes on the way. */
const LONG_TITLE_GOES = [0.35, 0.6];
/** A page that could not be opened has none: the card's stays in its place. */
const TITLE_STAYS = [2, 3];
/** Reduce motion: the page fades in where it is. */
const FADE = { duration: 160, reduceMotion: ReduceMotion.Never };
/**
 * A drag from the left edge, or down from the page's bar, takes the page back to its card; this far, it goes. Android
 * keeps the very edge for its own back gesture, so there it starts beside that.
 */
const EDGE = Platform.OS === 'android' ? 56 : 24;
const GOES_FROM = 0.3;
/** Out of sight, but drawn, so the page is painted by the time it moves. */
const UNSEEN = 0.01;

const HELD = 0;
const PAINTS = 1;
const MOVES = 2;

export default function PageStage() {
  const staged = usePageStage((state) => state.staged);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((prev) => (prev?.width === width && prev.height === height ? prev : { width, height }));
      }}
    >
      {staged !== null && size !== null ? (
        <Stage key={`${staged.key}\t${staged.load ?? 0}`} staged={staged} size={size} />
      ) : null}
    </View>
  );
}

function Stage({ staged, size }: { staged: StagedPage; size: { width: number; height: number } }) {
  const { card, phase, title } = staged;
  const safe = useModalSafeArea().page;
  const still = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [inBar, setInBar] = useState('');
  const [settled, setSettled] = useState(false);
  const latest = useRef(staged);
  latest.current = staged;

  const stands = useSharedValue(HELD);
  const way = useSharedValue(0);
  const fade = useSharedValue(1);
  const leaving = useSharedValue(false);
  /** Set by the page: goes back to the card once it handed over what it has not saved. */
  const close = useRef<(() => void) | null>(null);
  /** Its card still stands in front, with its title. */
  const homes = useSharedValue(true);
  const home = usePageStage(({ front }) => front === staged.key);
  useEffect(() => {
    homes.value = home;
  }, [home, homes]);
  const left = useRef({ leaves: false, motion: false, page: false });
  /** Closed by the reader, not by its answers: it can be opened again as it is. */
  const stays = useRef(false);
  const spent = useRef(false);

  const opened = useCallback((): void => {
    setSettled(true);
    latest.current.onOpened();
    latest.current = { ...latest.current, onOpened: () => undefined };
  }, []);
  const gone = useCallback(
    (part: 'motion' | 'page'): void => {
      left.current[part] = true;
      if (!left.current.motion || !left.current.page) return;
      opened();
      if (!stays.current || spent.current || usePageStage.getState().front !== latest.current.key) {
        dropPage(true);
        return;
      }
      left.current = { leaves: false, motion: false, page: false };
      stays.current = false;
      stands.value = HELD;
      way.value = 0;
      fade.value = 1;
      leaving.value = false;
      setSettled(false);
      keepPage();
    },
    [fade, leaving, opened, stands, way],
  );
  const motionEnded = useCallback(() => gone('motion'), [gone]);
  const leave = useCallback((): void => {
    if (left.current.leaves) return;
    left.current.leaves = true;
    usePageStage.setState({ leaving: true });
    leaving.value = true;
    const ended = (finished?: boolean): void => {
      'worklet';
      if (finished === true) runOnJS(motionEnded)();
    };
    if (still) fade.value = withTiming(0, FADE, ended);
    else way.value = withSpring(0, SPRING, ended);
  }, [fade, leaving, motionEnded, still, way]);
  const onClose = useCallback((): void => {
    // Not on screen yet: there is nothing to take back.
    if (latest.current.phase !== 'open') {
      dropPage();
      return;
    }
    leave();
    gone('page');
  }, [gone, leave]);

  /** The page's X, Back and a drag start the way back here; answers that were handed over only end in `onClose`. */
  const leaves = useCallback((): void => {
    if (!left.current.leaves) stays.current = true;
    leave();
  }, [leave]);
  const onSpent = useCallback(() => {
    spent.current = true;
  }, []);

  // A page asks for its microphones once, as it starts. Loaded this early it can be ahead of the connection's answer
  // that the computer dictates, so it loads again with that, as long as nobody has asked for it.
  const { machine } = staged.target;
  const [dictates] = useState(() => dictationSupported(machine));
  useEffect(() => {
    if (dictates || phase !== 'held') return undefined;
    const learns = (): void => {
      if (dictationSupported(machine)) reloadHeld();
    };
    learns();
    return chatMachineLink(machine).onRouteChange(learns);
  }, [dictates, machine, phase]);

  const onReady = useCallback(() => setReady(true), []);
  const starts = useCallback((): void => {
    if (latest.current.phase !== 'wanted') return;
    pageStarts();
    stands.value = MOVES;
    const ended = (finished?: boolean): void => {
      'worklet';
      if (finished === true && !leaving.value) runOnJS(opened)();
    };
    if (still) {
      way.value = 1;
      fade.value = 0;
      fade.value = withTiming(1, FADE, ended);
    } else way.value = withSpring(1, SPRING, ended);
  }, [fade, leaving, opened, stands, still, way]);
  const paints = phase === 'wanted' && ready;
  useEffect(() => {
    if (paints) stands.value = PAINTS;
  }, [paints, stands]);

  const { width, height } = size;
  /** The frame this moment: the card's, the screen's, or between them. */
  const clip = useAnimatedStyle(() => {
    if (stands.value === HELD)
      return { left: 0, top: height - 1, width: 1, height: 1, borderRadius: 0, opacity: UNSEEN };
    if (stands.value === PAINTS) return { left: 0, top: 0, width, height, borderRadius: 0, opacity: UNSEEN };
    const at = Math.min(1, Math.max(0, way.value));
    const top = (card.foot.value - card.height.value) * (1 - at);
    return {
      left: card.x.value * (1 - at),
      top,
      width: interpolate(at, [0, 1], [card.width.value, width]),
      height: interpolate(at, [0, 1], [card.foot.value, height]) - top,
      borderRadius: GhostexUiScale.chat * (1 - at),
      opacity: interpolate(at, OVER_CARD, [0, 1], 'clamp') * fade.value,
    };
  });
  /** The artwork keeps its place on the screen while the frame moves over it. */
  const art = useAnimatedStyle(() => {
    const at = stands.value === MOVES ? Math.min(1, Math.max(0, way.value)) : 1;
    return {
      transform: [
        { translateX: -card.x.value * (1 - at) },
        { translateY: -(card.foot.value - card.height.value) * (1 - at) },
      ],
    };
  });
  const comes = useAnimatedStyle(() => ({
    opacity: stands.value === MOVES ? interpolate(way.value, PAGE_COMES, [0, 1], 'clamp') : 1,
  }));

  // From the card's title, first line on first line, to the one in the page's bar.
  const from = title === null ? null : { x: title.x, y: title.y, line: title.style.lineHeight };
  const barX = safe.paddingLeft + SHEET_BAR_PADDING_LEFT;
  const barMiddle = safe.paddingTop + SHEET_BAR_MIN_HEIGHT / 2;
  const scale = title === null ? 1 : SHEET_TITLE_SIZE / title.style.fontSize;
  /** Where the card's title stood in the card when the page left it. */
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  useEffect(() => {
    if (from === null) return;
    startX.value = from.x - card.x.value;
    startY.value = from.y + from.line / 2 - (card.foot.value - card.height.value);
    // Only as the page is asked for: another card may stand there by the time it goes back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);
  const travels = title !== null;
  const long = title !== null && title.lines > 1;
  const goes = inBar === '' && !long ? TITLE_STAYS : long || title?.text !== inBar ? LONG_TITLE_GOES : TITLE_GOES;
  const barTitle = useAnimatedStyle(() => {
    const rest = travels ? 1 - Math.min(1, Math.max(0, way.value)) : 0;
    return {
      opacity: travels && homes.value ? interpolate(way.value, goes, [0, 1], 'clamp') : 1,
      transform: [{ translateX: (startX.value - barX) * rest }, { translateY: (startY.value - barMiddle) * rest }],
    };
  });
  const line = from?.line ?? 0;
  const cardTitle = useAnimatedStyle(() => {
    // It lies on the card's own by the time that shows through again.
    const at = interpolate(way.value, [OVER_CARD[1], 1], [0, 1], 'clamp');
    const size = interpolate(at, [0, 1], [1, scale]);
    return {
      // Once another card stands there the page goes back without it.
      opacity: !homes.value ? 0 : interpolate(at, goes, [1, 0], 'clamp'),
      transform: [
        { translateX: interpolate(at, [0, 1], [startX.value, barX]) },
        { translateY: interpolate(at, [0, 1], [startY.value, barMiddle]) - (line * size) / 2 },
        { scale: size },
      ],
    };
  });

  const goBack = useCallback((): void => {
    if (close.current !== null) close.current();
    else onClose();
  }, [onClose]);
  const downX = useSharedValue(0);
  const downY = useSharedValue(0);
  const decided = useSharedValue(true);
  const sideways = useSharedValue(false);
  const barEnds = safe.paddingTop + SHEET_BAR_MIN_HEIGHT;
  const drag = usePanGesture({
    enabled: phase === 'open' && !still,
    manualActivation: true,
    maxPointers: 1,
    onTouchesDown: (event) => {
      'worklet';
      const touch = event.changedTouches[0] ?? event.allTouches[0];
      if (touch === undefined) return;
      decided.value =
        event.numberOfTouches > 1 || leaving.value || (touch.absoluteX > EDGE && touch.absoluteY > barEnds);
      if (decided.value) {
        GestureStateManager.fail(event.handlerTag);
        return;
      }
      downX.value = touch.absoluteX;
      downY.value = touch.absoluteY;
    },
    onTouchesMove: (event) => {
      'worklet';
      const touch = event.changedTouches[0] ?? event.allTouches[0];
      if (touch === undefined || decided.value) return;
      const dx = touch.absoluteX - downX.value;
      const dy = touch.absoluteY - downY.value;
      if (dx * dx + dy * dy < SWIPE_ACTIVATE_SLOP * SWIPE_ACTIVATE_SLOP) return;
      decided.value = true;
      sideways.value = dx > Math.abs(dy);
      const takes = sideways.value ? downX.value <= EDGE : downY.value <= barEnds && dy > Math.abs(dx);
      if (takes) GestureStateManager.activate(event.handlerTag);
      else GestureStateManager.fail(event.handlerTag);
    },
    onUpdate: (event) => {
      'worklet';
      if (leaving.value) return;
      // Downwards the frame's top stays under the finger.
      const all = sideways.value ? width : Math.max(1, card.foot.value - card.height.value);
      way.value = 1 - Math.min(1, Math.max(0, (sideways.value ? event.translationX : event.translationY) / all));
    },
    onDeactivate: (event) => {
      'worklet';
      if (leaving.value) return;
      const speed = sideways.value ? event.velocityX : event.velocityY;
      const travel = sideways.value ? event.translationX : event.translationY;
      const thrown = Math.abs(speed) >= SWIPE_FLICK_VELOCITY && travel >= SWIPE_FLICK_MIN_DISTANCE;
      const goes = !event.canceled && (thrown ? speed > 0 : 1 - way.value >= GOES_FROM);
      if (goes) runOnJS(goBack)();
      else way.value = withSpring(1, SPRING);
    },
  });

  const place = useMemo<PageStagePlace>(
    () => ({
      held: phase === 'held',
      settled,
      shown: phase === 'open',
      onReady,
      paints,
      onPainted: starts,
      leave: leaves,
      onTitle: setInBar,
      onSpent,
      close,
      art,
      comes,
      title: barTitle,
    }),
    [phase, settled, onReady, paints, starts, leaves, onSpent, art, comes, barTitle],
  );
  const { default: WaitingPage } = require('./WaitingPage') as typeof WaitingPageModule;
  return (
    <View
      pointerEvents={phase === 'open' ? 'box-none' : 'none'}
      accessibilityViewIsModal={phase === 'open'}
      accessibilityElementsHidden={phase !== 'open'}
      importantForAccessibility={phase === 'open' ? 'auto' : 'no-hide-descendants'}
      style={StyleSheet.absoluteFill}
    >
      <GestureDetector gesture={drag}>
        {/* Android's web view takes a parent's opacity only when that fades as one layer. */}
        <Animated.View needsOffscreenAlphaCompositing style={[styles.clip, clip]}>
          <View style={{ position: 'absolute', width, height }}>
            <WaitingPage target={staged.target} page={staged.page} stage={place} onClose={onClose} />
            {title !== null ? (
              <Animated.View pointerEvents="none" style={[styles.title, { width: title.width }, cardTitle]}>
                <Text style={title.style}>{title.text}</Text>
              </Animated.View>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

/** The screens are out of reach for a screen reader while the page covers them. */
export function usePageCovers(): boolean {
  return usePageStage(({ staged }) => staged?.phase === 'open');
}

const styles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  title: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top' },
});
