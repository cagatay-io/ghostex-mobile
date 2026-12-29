/**
 * What the Ghostex AI of another computer wants the user for: the dot of Ghostex AI's one row, of the pill above the chat
 * box and of that computer in the pill's sheet.
 *
 * CDXC:Chief 2026-12-29 DECISION:
 * User (Q3581, picked "Also when it's finished", Ghostex issue #3225): the one row shows the most urgent dot of the
 * Ghostex AIs on the other computers: red, pink, and blue when it has finished. The pill and that computer in its list
 * show the same dot, and opening the chat clears it.
 * SEE-ALSO: packages/gx-core/src/sidebar_view/machines.rs `ghostex_ai_status` (the desktop's).
 */

import { chiefSessionIn } from './chief';
import { countTileStatus } from './grouping';
import type { GhostexMobileSummary, GhostexSession, GhostexSummaryCapabilities } from './mobileSummary';

/** The most urgent first. */
const ORDER = ['approval', 'failed', 'question', 'attention', 'working', 'backgroundWork'] as const;
type Status = (typeof ORDER)[number];
export type GhostexAiStatus = Exclude<Status, 'working' | 'backgroundWork'>;

/** What a screen reader says of the dot. */
export const GHOSTEX_AI_STATUS_WORDS: Record<GhostexAiStatus, string> = {
  approval: 'waiting for approval',
  failed: 'blocked or failed',
  question: 'needs an answer',
  attention: 'finished',
};

function statusOf(session: GhostexSession, capabilities: GhostexSummaryCapabilities): Status | null {
  const counts = countTileStatus([session], capabilities);
  return ORDER.find((status) => counts[`${status}Count`] > 0) ?? null;
}

/** One computer's; `null` while its Ghostex AI wants nothing or works, and while the computer isn't connected. */
export function ghostexAiStatus(
  inventory: { summary: GhostexMobileSummary | null; lastError: string | null } | undefined,
): GhostexAiStatus | null {
  if (inventory === undefined || inventory.summary === null || inventory.lastError !== null) return null;
  const session = chiefSessionIn(inventory.summary);
  const status = session === null ? null : statusOf(session, inventory.summary.capabilities);
  return status === 'working' || status === 'backgroundWork' ? null : status;
}

export function mostUrgent(statuses: readonly (GhostexAiStatus | null)[]): GhostexAiStatus | null {
  return ORDER.find((status): status is GhostexAiStatus => (statuses as readonly unknown[]).includes(status)) ?? null;
}

/** The dot the row draws in place of its own chat's: `elsewhere` while that is more urgent. A muted row draws none. */
export function elsewhereDot(
  elsewhere: GhostexAiStatus | null,
  own: GhostexSession | null,
  capabilities: GhostexSummaryCapabilities | null,
): GhostexAiStatus | null {
  if (elsewhere === null || own === null || capabilities === null) return elsewhere;
  if (own.muted) return null;
  const status = statusOf(own, capabilities);
  return status !== null && ORDER.indexOf(status) <= ORDER.indexOf(elsewhere) ? null : elsewhere;
}
