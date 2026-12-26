/**
 * One card of the stack above the Sessions screen's bottom bar (`TriageDock.tsx`): the one in front, or the one a swipe
 * brings, which stands behind it with its own words and comes to light as the front one leaves. Each card keeps its own
 * view while it goes from behind to the front, so nothing jumps between the finger's last move and the next render.
 *
 * CDXC:Inbox 2026-12-26 DECISION: User, of the pile's empty tops that stood alone over the list while a card was swiped
 * away: "its broken here when im swiping away showing fake tops of cards". Behind a card on its way out stands the real
 * card the swipe brings, or nothing when none is left; the drawn tops only show while the stack rests.
 */

import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';

import { SWIPE_FLICK_MIN_DISTANCE } from '../../components/common/HorizontalSwipe';
import { GhostexUiScale } from '../../theme/palette';
import { FloatingGlass, type FloatingFrame } from '../sessions-screen/BottomBar';

/** The corners of your sent messages, whose look the cards take. */
export const DECK_RADIUS = GhostexUiScale.chat;

export type DeckMotion = {
  /** The card under the finger or on its way out, and how far it is from its place. */
  dragged: SharedValue<string | null>;
  dragX: SharedValue<number>;
  /**
   * The cards this drag brings, to the left and to the right. The finger's own word for what stands behind it: quick
   * swipes are ahead of the render that gives the cards their new roles.
   */
  toLeft: SharedValue<string | null>;
  toRight: SharedValue<string | null>;
  /** The card a swipe just sent out, until the next one is in front. */
  sent: SharedValue<string | null>;
  /** The height of the whole card in front, 0 before it was measured, and 0 to 1 from the card to the line. */
  tall: SharedValue<number>;
  fold: SharedValue<number>;
  /** 0 to 1 as the line comes after the last card was swiped away. */
  arrive: SharedValue<number>;
};

/** How far a card has made way for what is behind it: all of it once a flick can take it. */
export function madeWay(x: number): number {
  'worklet';
  return Math.min(1, Math.abs(x) / SWIPE_FLICK_MIN_DISTANCE);
}

/**
 * How tall a card stands now. On its way out it keeps its own height, for the stack already has the next card's; the last
 * one ends as the line. Read in each style, not from a derived value, which knows a new front card one frame too late.
 */
function heightNow(motion: DeckMotion, stands: boolean, id: string, own: number, line: number): number {
  'worklet';
  const { sent, tall, fold } = motion;
  if (!stands || (sent.value === id && fold.value !== 1)) return own;
  return tall.value + (line - tall.value) * fold.value;
}

export default function DeckSlot({
  id,
  front,
  left,
  right,
  leaving,
  folded,
  motion,
  lineHeight,
  frame,
  surface,
  borderColor,
  line,
  onHeight,
  children,
}: {
  id: string;
  /** The card in front; the slot is it when both are the same. */
  front: string;
  /** Whether a swipe to the left or to the right brings this card. */
  left: boolean;
  right: boolean;
  /** Swiped out just now. */
  leaving: boolean;
  folded: boolean;
  motion: DeckMotion;
  lineHeight: number;
  /** The frame of the stack's foot, as wide as the card. */
  frame: FloatingFrame | null;
  surface: { backgroundColor: ColorValue };
  borderColor: ColorValue;
  /** What the front card folds into. */
  line: ReactNode;
  onHeight: (key: string, height: number) => void;
  children: ReactNode;
}) {
  const { dragged, dragX, toLeft, toRight, fold, arrive } = motion;
  const stands = id === front;
  const seen = stands || left || right || leaving;
  const [height, setHeight] = useState(0);
  const own = useSharedValue(0);
  const place = useAnimatedStyle(() => {
    const moves = dragged.value === id;
    const known = own.value > 0;
    let opacity = 0;
    if (moves || (dragged.value === null && stands)) opacity = known || fold.value === 1 ? arrive.value : 0;
    else if (known && dragged.value !== null && (dragX.value < 0 ? toLeft : toRight).value === id)
      opacity = madeWay(dragX.value);
    return {
      opacity,
      zIndex: moves ? 3 : stands ? 2 : 1,
      height: heightNow(motion, stands, id, own.value, lineHeight),
      transform: [{ translateX: moves ? dragX.value : 0 }],
    };
  });
  /** The artwork stays with the screen's while the card moves over it. */
  const slide = useAnimatedStyle(() => {
    const now = heightNow(motion, stands, id, own.value, lineHeight);
    return { transform: [{ translateX: dragged.value === id ? -dragX.value : 0 }, { translateY: now - height }] };
  });
  // The card's words give way to the line's.
  const words = useAnimatedStyle(() => ({ opacity: stands ? Math.max(0, 1 - fold.value * 1.5) : 1 }));
  // See-through, a card on the move would run into the one behind it: it has an edge while it is away from its place.
  const edge = useAnimatedStyle(() => ({ opacity: dragged.value === id ? madeWay(dragX.value) : 0 }));
  const lineFade = useAnimatedStyle(() => ({ opacity: Math.max(0, fold.value * 3 - 2) }));
  const inUse = stands && !folded;
  return (
    <Animated.View
      pointerEvents={stands ? 'auto' : 'none'}
      style={[styles.card, surface, seen ? null : styles.hidden, place]}
    >
      <View style={styles.clip}>
        <FloatingGlass frame={frame === null ? null : { ...frame, y: frame.y - height }} slide={slide} />
        <Animated.View
          pointerEvents={inUse ? 'auto' : 'none'}
          accessibilityElementsHidden={!inUse}
          importantForAccessibility={inUse ? 'auto' : 'no-hide-descendants'}
          style={[styles.layer, words]}
          onLayout={(event) => {
            const next = event.nativeEvent.layout.height;
            if (next <= 0) return;
            own.value = next;
            setHeight(next);
            onHeight(id, next);
          }}
        >
          {children}
        </Animated.View>
        {stands ? (
          <Animated.View
            pointerEvents={folded ? 'auto' : 'none'}
            accessibilityElementsHidden={!folded}
            importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}
            style={[styles.layer, lineFade]}
          >
            {line}
          </Animated.View>
        ) : null}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.edge, { borderColor }, edge]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: DECK_RADIUS,
    shadowColor: '#000000',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  hidden: { display: 'none' },
  clip: { flex: 1, borderRadius: DECK_RADIUS, overflow: 'hidden' },
  edge: { borderRadius: DECK_RADIUS, borderWidth: 1 },
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
});
