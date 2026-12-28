/**
 * Send Bug / Feedback in the search: one command, found however someone says it.
 *
 * CDXC:Sessions 2026-12-28 DECISION:
 * User: "also pelase add Send Bug / Feedback with AI to the actions in cmd + k. add it in multiple ways (like report a bug with ai also)". It is one row that goes by the name closest to what is typed, never two rows for the same screen. Words that ask for it (`asksForFeedback`) put it on top, above chats, Live pages and files.
 * SEE-ALSO: packages/gx-core/src/quick_access/feedback_command.rs in the main repo (the same words), src/screens/FeedbackScreen.tsx.
 */

import { FeedbackCopy } from '../copy';
import { searchTerms } from './match';

/** What finds the row beside its name. */
export const FEEDBACK_SEARCH_TEXT =
  'send bug / feedback with ai report a bug with ai bug report problem issue something is broken not working support contact suggest a feature request idea';

/** One of these alone asks for the command. */
const ASKING = [
  'broken',
  'bug',
  'bugs',
  'contact',
  'feedback',
  'issue',
  'issues',
  'problem',
  'problems',
  'report',
  'suggest',
  'suggestion',
  'suggestions',
  'support',
];
/** Both of these together do too. */
const ASKING_TOGETHER = [
  ['feature', 'idea'],
  ['feature', 'request'],
  ['not', 'working'],
];
/** May stand beside them. Any other word means something else is looked for ("fix login bug"). */
const BESIDE = [
  'a',
  'ai',
  'an',
  'developer',
  'developers',
  'feature',
  'ghostex',
  'give',
  'idea',
  'is',
  'my',
  'new',
  'not',
  'request',
  'send',
  'something',
  'team',
  'the',
  'to',
  'with',
  'working',
];
const KNOWN = [...ASKING, ...BESIDE];
/** What the two names are picked by. */
const SEND_WORDS = ['send', 'bug', 'feedback', 'with', 'ai'];
const REPORT_WORDS = [
  'report',
  'a',
  'bug',
  'with',
  'ai',
  'broken',
  'issue',
  'issues',
  'problem',
  'problems',
  'not',
  'working',
];

function wordsOf(query: string): string[] {
  return searchTerms(query)
    .flatMap((term) => term.split(/[^\p{L}\p{N}]+/u))
    .filter((word) => word.length > 0);
}

function asked(words: readonly string[]): boolean {
  return (
    ASKING.some((word) => words.includes(word)) ||
    ASKING_TOGETHER.some((pair) => pair.every((word) => words.includes(word)))
  );
}

/** Whether the typed words ask for this command and for nothing else. */
export function asksForFeedback(query: string): boolean {
  const words = wordsOf(query);
  const last = words[words.length - 1];
  if (last === undefined) return false;
  const before = words.slice(0, -1);
  if (!before.every((word) => KNOWN.includes(word))) return false;
  if (KNOWN.includes(last)) return asked(words);
  // The word still being typed: any start of a known one once they asked, and from its third letter the start of one
  // that asks, with another word before it.
  const starts = (list: readonly string[]): boolean => list.some((word) => word.startsWith(last));
  return (before.length > 0 && last.length >= 3 && starts(ASKING)) || (asked(before) && starts(KNOWN));
}

/** The name that holds more of the typed words. */
export function feedbackTitle(query: string): string {
  const words = wordsOf(query);
  const held = (name: readonly string[]): number =>
    words.filter((typed) => name.some((word) => word.startsWith(typed))).length;
  return held(REPORT_WORDS) > held(SEND_WORDS) ? FeedbackCopy.reportLabel : FeedbackCopy.menuLabel;
}
