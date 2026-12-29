/**
 * How long ago a Chat Resources row was asked: "now" under a minute, "4m", "23h", "6d",
 * "7w", then "1y", never more than three characters. Elapsed time like the core's `age_label`
 * (packages/gx-chat-core/src/transcript/message_time.rs; the user's words are there), so the list can
 * recompute it as the clock moves. A row with no stamp keeps the core's own `age`.
 */
import type { QuestionListRow } from '../../rust/document';

export function ageLabel(nowMs: number, atMs: number): string {
  const minutes = Math.floor(Math.max(0, nowMs - atMs) / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)}d`;
  if (minutes < 525_600) return `${Math.floor(minutes / 10_080)}w`;
  return `${Math.floor(minutes / 525_600)}y`;
}

export function rowAge(row: Pick<QuestionListRow, 'atMs' | 'age'>, nowMs: number): string {
  return typeof row.atMs === 'number' ? ageLabel(nowMs, row.atMs) : (row.age ?? '');
}

/**
 * The time of an Inbox row from the chat core (`at`, `age`, `sent`), worked out here from `at`: the core inside an
 * installed app stays until the next store build, and one from before 15.1 says "30h" or "2 times" there.
 */
export function noteAge(row: Readonly<Record<string, unknown>> | null | undefined, nowMs: number = Date.now()): string {
  const own = typeof row?.age === 'string' ? row.age : '';
  if (own.length > 0 && typeof row?.at === 'number') return ageLabel(nowMs, row.at);
  return own || (typeof row?.sent === 'string' ? row.sent : '');
}

/**
 * The statuses of a form or page that can be put off: one waiting for an answer, and a page that asks
 * nothing (`unread` until it is opened, then `opened`: gx-chat-core `UNREAD_STATUS`, `OPENED_STATUS`).
 */
export const OPEN_STATUSES: ReadonlySet<string> = new Set(['waiting', 'unread', 'opened']);

/**
 * The action a row's For later button sends (the question cards' own `questionForLater`, so cards
 * and list agree): "For later" on an open form or page (`OPEN_STATUSES`), "Not for later" on one put off (the row's
 * `status`, gx-chat-core `QuestionListRow`); none for any other row. Desktop: `questions_list.rs` `later_action`.
 */
export function laterAction(
  status: string | undefined,
  kind: string,
  id: string,
): { label: string; glyph: 'clock' | 'arrow-back-up'; action: { type: 'questionForLater'; id: string; later: boolean } } | null {
  if (kind === 'chart') return null;
  if (status !== undefined && OPEN_STATUSES.has(status)) {
    return { label: 'For later', glyph: 'clock', action: { type: 'questionForLater', id, later: true } };
  }
  if (status === 'later') {
    return { label: 'Not for later', glyph: 'arrow-back-up', action: { type: 'questionForLater', id, later: false } };
  }
  return null;
}

/**
 * The X a For later row offers beside Not for later: removes the question without answering it
 * (`questionRemove`, gx-chat-core `questions/later.rs`). Only a put-off form or page gets it.
 * Desktop: `questions_list.rs` `remove_action`.
 */
export function removeAction(
  status: string | undefined,
  kind: string,
  id: string,
): { label: string; glyph: 'x'; action: { type: 'questionRemove'; id: string } } | null {
  if (status !== 'later' || kind === 'chart') return null;
  return { label: 'Remove without answering', glyph: 'x', action: { type: 'questionRemove', id } };
}

/** The word a row carries before its age: "For later", "Seen" (a page that only waited to be seen,
 * done with: gx-chat-core `SEEN_STATUS`) or "Canceled" (desktop `status_label`). */
export function statusLabel(status: string | undefined): string | null {
  if (status === 'later') return 'For later';
  if (status === 'seen') return 'Seen';
  if (status === 'canceled') return 'Canceled';
  return null;
}
