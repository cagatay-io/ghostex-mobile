/**
 * The small line above the chat box while the chat shows its saved copy and Ghostex has not
 * answered yet (`saved_copy_line.rs` on desktop): "Updating" with a spinner, then "Ghostex is busy,
 * so this may be out of date." with Try now. gx-chat-core decides when it shows and what it says
 * (`savedCopy`, `extras/saved_copy.rs`, which holds the user's decision); this only lays it out.
 *
 * CDXC:SessionChat 2026-12-30 WHY: the line had a row of its own over the box, so the messages moved up when it came
 * and down again when Ghostex answered. Loading must not move the page: it floats over the transcript's bottom edge, in
 * the room under the last row and, with nothing between them, over the box (16 + 6, or 8 + 6 at Compact). It is on the
 * chat's background, so rows scrolled behind it don't show through, and only Try now takes touches.
 */

import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { UserAction } from '../../rust/actions';
import type { SavedCopyNotice } from '../../rust/document';
import { columnPercentStyle, useTranscriptColumnPercent } from '../transcript/rowWidth';
import { themedStyles, useTranscriptTheme } from '../transcript/theme';

/** The transcript rows' column (`Transcript.tsx` `ROW_MAX_WIDTH`), widened like the rows by ../transcript/rowWidth.ts. */
const ROW_MAX_WIDTH = 768;
const MAX_HEIGHT = 16;
/** What the words need. */
const MIN_HEIGHT = 14;
/** Left free at the right end for the ↓ button (`LoneScrollBottom`: 28 wide in the same column). */
const SCROLL_BOTTOM_ROOM = 28 + 8;
/** The words keep to the line's height when the system's text size is large. */
const MAX_TEXT_GROWTH = 1.1;

export function SavedCopyLine({
  notice,
  rowGap,
  roomBelow,
  dispatch,
}: {
  notice: SavedCopyNotice;
  /** The space the last row ends with. */
  rowGap: number;
  /** The free space between the transcript's bottom edge and what stands under it. */
  roomBelow: number;
  dispatch: (action: UserAction) => void;
}) {
  const styles = useStyles();
  const P = useTranscriptTheme();
  const columnWidth = columnPercentStyle(useTranscriptColumnPercent());
  const height = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, rowGap + roomBelow));
  return (
    <View pointerEvents="box-none" style={[styles.edge, { bottom: -roomBelow }]}>
      <View style={[styles.column, columnWidth]} pointerEvents="box-none">
        <View
          pointerEvents="box-none"
          style={[styles.row, { height }]}
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
        >
          <View pointerEvents="none" style={styles.words}>
            {notice.stage === 'updating' ? (
              <ActivityIndicator size="small" color={P.muted} style={styles.spinner} />
            ) : null}
            <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={MAX_TEXT_GROWTH}>
              {notice.title}
            </Text>
          </View>
          {notice.action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={notice.action}
              onPress={() => dispatch({ type: 'retry' })}
              // The box under the line, drawn later, takes the taps on its lower end.
              hitSlop={{ top: 18, bottom: 12, left: 8, right: 6 }}
              style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
            >
              <Text style={styles.buttonText} maxFontSizeMultiplier={MAX_TEXT_GROWTH}>{notice.action}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const useStyles = themedStyles((P) => ({
  edge: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  column: {
    width: '100%',
    maxWidth: ROW_MAX_WIDTH,
    flexDirection: 'row',
    paddingLeft: 12,
    paddingRight: 12 + SCROLL_BOTTOM_ROOM,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: P.background,
  },
  words: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  spinner: { transform: [{ scale: 0.7 }] },
  title: { color: P.muted, fontSize: 12, lineHeight: MIN_HEIGHT, flexShrink: 1 },
  button: {
    height: '100%',
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: P.border,
    justifyContent: 'center',
  },
  pressed: { backgroundColor: P.border },
  buttonText: { color: P.primary, fontSize: 11, lineHeight: 12 },
}));
