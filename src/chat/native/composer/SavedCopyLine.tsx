/**
 * The small line above the chat box while the chat shows its saved copy and Ghostex has not
 * answered yet (`saved_copy_line.rs` on desktop): "Updating" with a spinner, then "Ghostex is busy,
 * so this may be out of date." with Try now. gx-chat-core decides when it shows and what it says
 * (`savedCopy`, `extras/saved_copy.rs`, which holds the user's decision); this only lays it out.
 *
 * CDXC:SessionChat 2026-12-30 WHY: the line had a row of its own over the box, so the messages moved up when it came and
 * down again when Ghostex answered. Loading must not move the page: it floats over the transcript's bottom edge, in the
 * room under the last row (`ROW_GAP`), on the chat's background so rows scrolled behind it don't show through.
 */

import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { UserAction } from '../../rust/actions';
import type { SavedCopyNotice } from '../../rust/document';
import { columnPercentStyle, useTranscriptColumnPercent } from '../transcript/rowWidth';
import { themedStyles, useTranscriptTheme } from '../transcript/theme';

/** The transcript rows' column (`Transcript.tsx` `ROW_MAX_WIDTH`), widened like the rows by ../transcript/rowWidth.ts. */
const ROW_MAX_WIDTH = 768;

export function SavedCopyLine({
  notice,
  dispatch,
}: {
  notice: SavedCopyNotice;
  dispatch: (action: UserAction) => void;
}) {
  const styles = useStyles();
  const P = useTranscriptTheme();
  const columnWidth = columnPercentStyle(useTranscriptColumnPercent());
  return (
    <View pointerEvents="box-none" style={styles.edge}>
      <View style={[styles.column, columnWidth]} pointerEvents="box-none">
        <View style={styles.row} accessibilityRole="text" accessibilityLiveRegion="polite">
          {notice.stage === 'updating' ? (
            <ActivityIndicator size="small" color={P.muted} style={styles.spinner} />
          ) : null}
          <Text style={styles.title} numberOfLines={1}>
            {notice.title}
          </Text>
          {notice.action ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={notice.action}
              onPress={() => dispatch({ type: 'retry' })}
              hitSlop={12}
              style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
            >
              <Text style={styles.buttonText}>{notice.action}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const useStyles = themedStyles((P) => ({
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  column: { width: '100%', maxWidth: ROW_MAX_WIDTH, flexDirection: 'row', paddingHorizontal: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 20,
    flexShrink: 1,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: P.background,
  },
  spinner: { transform: [{ scale: 0.7 }] },
  title: { color: P.muted, fontSize: 12, flexShrink: 1 },
  button: {
    height: 20,
    paddingHorizontal: 8,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: P.border,
    justifyContent: 'center',
  },
  pressed: { backgroundColor: P.border },
  buttonText: { color: P.primary, fontSize: 12 },
}));
