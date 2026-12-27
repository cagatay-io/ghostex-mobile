/**
 * The rest of a suggestion's card when more than one agent came across it (gx-chat-core
 * `suggestion_reports`): "Came up 3 times", which folds open to each one's own words, and what
 * belongs with it. "Not the same" and Take out make one a suggestion of its own again; Undo puts it
 * back. The user's decision is in the main repo's server/src/session_needs_you/suggestion_cards.rs;
 * the desktop draws the same card (apps/desktop/src/app/native_chat/suggestion_reports.rs).
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { coreText } from '../../../i18n/coreText';
import { animateNextFold } from '../transcript/foldMotion';
import { PROSE_LINE, PROSE_SIZE, themedStyles, useTranscriptTheme } from '../transcript/theme';
import { Glyph } from './icons';
import { suggestionIcon } from './InboxStatuses';
import { arr, obj, str, type JsonRecord } from './json';
import { WorkDescription } from './workItemParts';

const records = (value: unknown): JsonRecord[] =>
  arr(value)
    .map(obj)
    .filter((one): one is JsonRecord => one !== null);

type Dispatch = (action: never) => void;

export function SuggestionReports({ row, dispatch }: { row: JsonRecord; dispatch: Dispatch }) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const reports = obj(row.reports);
  if (reports === null) return null;
  const same = records(reports.same);
  const related = records(reports.related);
  const undo = records(reports.undo);
  if (same.length + related.length + undo.length === 0) return null;
  return (
    <View style={styles.reports}>
      {same.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          hitSlop={{ top: 8, bottom: 8 }}
          onPress={() => {
            animateNextFold();
            setOpen(!open);
          }}
          style={styles.fold}
        >
          <Text style={styles.quiet}>{str(reports, 'label')}</Text>
          <Glyph name={open ? 'chevron-down' : 'chevron-right'} size={14} color={P.cardMuted} />
        </Pressable>
      ) : null}
      {open ? same.map((report, index) => <Report key={`s${index}`} report={report} dispatch={dispatch} />) : null}
      {related.length > 0 ? <Text style={styles.heading}>{str(reports, 'relatedLabel')}</Text> : null}
      {related.map((report, index) => (
        <Report key={`b${index}`} report={report} related dispatch={dispatch} />
      ))}
      {undo.map((one, index) => (
        <View key={`u${index}`} style={styles.line}>
          <Text style={[styles.quiet, styles.words]}>{`${str(one, 'title')}: ${str(one, 'text')}`}</Text>
          <ReportButton action={one} dispatch={dispatch} />
        </View>
      ))}
    </View>
  );
}

/** One agent's report: when and in which chat, its words, and the way out of the card. */
function Report({ report, related = false, dispatch }: { report: JsonRecord; related?: boolean; dispatch: Dispatch }) {
  const P = useTranscriptTheme();
  const styles = useStyles();
  const title = str(report, 'title');
  const body = str(report, 'body');
  const word = related ? coreText(str(report, 'word')) : '';
  const apart = obj(report.apart);
  return (
    <View style={[styles.line, styles.report]}>
      <View style={styles.words}>
        <View style={styles.from}>
          {word.length > 0 ? <Glyph name={suggestionIcon(report)} size={13} color={P.cardMuted} /> : null}
          {word.length > 0 ? <Text style={styles.meta}>{word}</Text> : null}
          <Text style={[styles.meta, styles.shrink]} numberOfLines={1}>
            {str(report, 'from')}
          </Text>
        </View>
        {title.length > 0 ? <Text style={styles.title}>{title}</Text> : null}
        {body.length > 0 ? (
          <WorkDescription
            text={body}
            realText={str(report, 'realBody') || undefined}
            color={P.cardMuted}
            title={title}
            dispatch={dispatch}
          />
        ) : null}
      </View>
      {apart !== null ? <ReportButton action={apart} dispatch={dispatch} /> : null}
    </View>
  );
}

function ReportButton({ action, dispatch }: { action: JsonRecord; dispatch: Dispatch }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
      onPress={() => {
        animateNextFold();
        dispatch(action.command as never);
      }}
    >
      <Text style={styles.quiet}>{coreText(str(action, 'label'))}</Text>
    </Pressable>
  );
}

const useStyles = themedStyles((P) => ({
  reports: { marginTop: 10, gap: 8 },
  fold: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4 },
  quiet: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.cardMuted },
  heading: { marginTop: 6, fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.foreground, fontWeight: '500' },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  report: { paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: P.light ? '#00000018' : '#ffffff1a' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  from: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 12, lineHeight: 17, color: P.cardMuted },
  shrink: { flexShrink: 1 },
  title: { fontSize: PROSE_SIZE, lineHeight: PROSE_LINE, color: P.foreground },
}));
