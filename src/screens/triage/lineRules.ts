/**
 * What the Inbox line above the Sessions screen's bottom bar (`InboxLine.tsx`) counts, and whether a swipe hid it. Free
 * of React Native, so it loads in a plain `bun test`.
 */

import type { InboxEntry } from '../../inbox/list';

/** How much of each kind the main Catch up goes through: `blocked` is what an agent has stopped for. */
export type LineCounts = { blocked: number; pings: number; review: number; suggestions: number };

export function lineCounts(entries: readonly InboxEntry[]): LineCounts {
  const counts = { blocked: 0, pings: 0, review: 0, suggestions: 0 };
  for (const { item } of entries) {
    if (item.kind === 'suggestion') counts.suggestions += 1;
    else if (item.review !== null) counts.review += 1;
    else if (item.urgent) counts.blocked += 1;
    else counts.pings += 1;
  }
  return counts;
}

const NOW: readonly LineKind[] = ['blocked', 'pings'];
const LATER: readonly LineKind[] = ['review', 'suggestions'];
export type LineKind = keyof LineCounts;

/** What the line says in words: what waits now, or the first of the rest while nothing does. The rest is one number. */
export function lineParts(counts: LineCounts): { said: LineKind[]; rest: LineKind[]; restCount: number } {
  const there = (kinds: readonly LineKind[]): LineKind[] => kinds.filter((kind) => counts[kind] > 0);
  const [now, later] = [there(NOW), there(LATER)];
  const said = now.length > 0 ? now : later.slice(0, 1);
  const rest = now.length > 0 ? later : later.slice(1);
  return { said, rest, restCount: rest.reduce((sum, kind) => sum + counts[kind], 0) };
}

/** What waited as the line was swiped down, each with a print of what it asked. */
export type HiddenLine = Readonly<Record<string, string>>;

/** The line stays away until something else waits, or one of these asks something else. */
export const isHidden = (hidden: HiddenLine, waits: HiddenLine): boolean =>
  Object.entries(waits).every(([key, asks]) => hidden[key] === asks);
