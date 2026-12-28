/**
 * The Sessions screen's list: the Unified list when the computer's sidebar setting asks for it, else the classic
 * project list. A switch between them mounts the other list, as it always has (each has its own key). Half folded
 * like a laptop (`components/common/foldGap.tsx`) both end above the fold: the Unified list because each of its cards
 * keeps its own swipe-open state, which a copy below the band would keep separately, the classic list because the
 * frame continues only React Native's own `FlatList` below the band and this is Gesture Handler's.
 *
 * Closing something near the end of either list leaves its rows where they are (`useSteadyEnd`).
 */

import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactElement } from 'react';
import type { FlatListProps, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { FlatList as GestureFlatList } from 'react-native-gesture-handler';

import { useHorizontalSwipeGesture } from '../../components/common/HorizontalSwipe';
import { FoldListFrame } from '../../components/common/foldGap';
import { useLaptopFold } from '../../components/common/verticalBar/laptopFold';

export type SessionListProps<ItemT> = Omit<FlatListProps<ItemT>, 'renderScrollComponent' | 'ref'>;

/**
 * Keeps the rows on screen still when the list gets shorter: a list scrolled to its end would otherwise slide down to
 * fill the screen, and the project just closed with it. The content stays as high as what the screen shows reaches, so
 * the room is left empty below the last row, and scrolling up takes that room away again.
 */
function useSteadyEnd(data: unknown, shows: string) {
  const at = useRef({ offset: 0, height: 0, content: 0 });
  const [, redraw] = useState(0);
  const end = useRef(0);
  const shown = useRef(shows);
  const seen = useRef<unknown>(null);
  // Worked out with the rows it belongs to, so both reach the screen together.
  if (seen.current !== data || shown.current !== shows) {
    seen.current = data;
    const { offset, height, content } = at.current;
    end.current = shown.current === shows ? Math.max(0, Math.min(offset, content - height)) + height : 0;
    // Another list starts at its top.
    if (shown.current !== shows) at.current.offset = 0;
    shown.current = shows;
  }
  const note = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    at.current.offset = nativeEvent.contentOffset.y;
  }, []);
  const settle = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    at.current.offset = nativeEvent.contentOffset.y;
    const { offset, height, content } = at.current;
    // Only while the empty room is what makes the list this high.
    if (content > end.current + 1 || offset + height > end.current - 1) return;
    end.current = Math.max(0, offset) + height;
    redraw((count) => count + 1);
  }, []);
  const events = useMemo(
    () => ({
      onScroll: note,
      onScrollEndDrag: settle,
      onMomentumScrollEnd: settle,
      onLayout: (event: LayoutChangeEvent) => void (at.current.height = event.nativeEvent.layout.height),
      onContentSizeChange: (_: number, height: number) => void (at.current.content = height),
    }),
    [note, settle],
  );
  return { events, room: { minHeight: end.current } };
}

export function SessionList<U, C>({
  unified,
  classic,
  classicShows,
}: {
  /** The Unified list's props while it is on, else null. */
  unified: SessionListProps<U> | null;
  classic: SessionListProps<C>;
  /** What the classic list is of (the open Space); another one starts at its top. */
  classicShows: string;
}): ReactElement {
  const swipePan = useHorizontalSwipeGesture();
  const classicList = useRef<ComponentRef<typeof GestureFlatList<C>>>(null);
  const shown = useRef(classicShows);
  useLayoutEffect(() => {
    if (shown.current === classicShows) return;
    shown.current = classicShows;
    classicList.current?.scrollToOffset({ offset: 0, animated: false });
  }, [classicShows]);
  const steady = useSteadyEnd(unified?.data ?? classic.data, unified === null ? classicShows : 'unified');
  return (
    <FoldListFrame fold={useLaptopFold()} endAboveFold={unified !== null}>
      {unified !== null ? (
        <GestureFlatList
          key="unified"
          {...unified}
          {...steady.events}
          contentContainerStyle={[unified.contentContainerStyle, steady.room]}
          requireToFail={swipePan ?? undefined}
        />
      ) : (
        <GestureFlatList
          key="classic"
          ref={classicList}
          {...classic}
          {...steady.events}
          contentContainerStyle={[classic.contentContainerStyle, steady.room]}
          requireToFail={swipePan ?? undefined}
        />
      )}
    </FoldListFrame>
  );
}
