/**
 * A pinned session's Move to Top, Move Up, Move Down and Move to Bottom: the pinned rows drawn with it take
 * gxserver's `sidebarOrder` 1000, 2000, ... in their new order, written through `ghostex pin-session --sidebar-order`
 * on each row's own computer. It is the desktop's pinned drag (gx-core sidebar_drag/pinned_order.rs
 * `plan_pinned_reorder`), so a move here shows on the desktop and a drag there shows here.
 *
 * CDXC:Sidebar 2026-11-29 SEE-ALSO: the user's decision on `spot_rows` in packages/gx-core/src/sidebar_menu/layout.rs
 * (where the rows sit), server/src/ghostex_cli/actions/dispatch.rs `pinned_sidebar_order` (the flag).
 */

import type { GhostexMobileSummary } from '../../contract/mobileSummary';
import type { UnifiedRow, UnifiedSettings, UnifiedView } from '../../contract/unified/build';
import { groupUnifiedList } from '../../contract/unified/grouping';

export type PinnedMove = 'top' | 'up' | 'down' | 'bottom';

/** One pinned row as drawn, with the place gxserver has saved for it (`null` when it has none). */
export type PinnedPeer = { machineId: string; sessionId: string; sidebarOrder: number | null };

/** A pinned row whose saved place changes. */
export type PinnedOrderWrite = { machineId: string; sessionId: string; sidebarOrder: number };

const same = (peer: { machineId: string; sessionId: string }, machineId: string, sessionId: string): boolean =>
  peer.machineId === machineId && peer.sessionId === sessionId;

/** The computer's `ghostex` reads `pin-session --sidebar-order` (its summary's `capabilities.pinnedSidebarOrder`). */
export function writesPinnedOrder(summary: GhostexMobileSummary | null | undefined): boolean {
  return summary?.pinnedSidebarOrderSupported === true;
}

/** What a pinned Unified card's peers depend on besides the list itself. */
export type UnifiedPinnedLayout = {
  pinnedOrder: UnifiedSettings['pinnedOrder'];
  /** `unifiedGroupByProject`. */
  groupByProject: boolean;
  /** `unifiedProjectOrder`. */
  projectOrder: readonly string[];
  /** `groupSessionsByTags`. */
  grouping: boolean;
};

/**
 * The pinned cards drawn with a pinned Unified card (its project's group with Group by Project on and Group sessions
 * by tags off, else the whole list), in order, which its Move rows place it among, as the desktop's pinned drag does
 * (native_sidebar/unified/pinned_drag.rs `unified_pinned_cards`). None while Pinned order is Most recently updated or
 * a computer can't write the order. Group sessions by tags draws Pinned as one shelf; with it on, the whole shelf is
 * used regardless of Group by project.
 */
export function unifiedPinnedPeersOf<S>(
  row: UnifiedRow<S>,
  view: UnifiedView<S>,
  layout: UnifiedPinnedLayout,
  summaryOf: (machineId: string) => GhostexMobileSummary | null,
): PinnedPeer[] {
  if (row.shelf !== 'pinned' || layout.pinnedOrder !== 'manual') return [];
  const rows =
    layout.groupByProject && !layout.grouping
      ? (groupUnifiedList(view, layout.projectOrder).find((group) => group.repoKey === row.repo.key)?.pinned ?? [])
      : view.pinned;
  if (!rows.every((peer) => writesPinnedOrder(summaryOf(peer.machine)))) return [];
  return rows.map((peer) => ({
    machineId: peer.machine,
    sessionId: peer.session.sessionId,
    sidebarOrder: peer.session.sidebarOrder ?? null,
  }));
}

/**
 * The moves a pinned row's place allows among `peers` (its pinned neighbours in drawn order): none when it is not one
 * of them or is alone, no Move to Top or Move Up on the first, no Move Down or Move to Bottom on the last.
 */
export function pinnedMovesOf(peers: readonly PinnedPeer[], machineId: string, sessionId: string): PinnedMove[] {
  const at = peers.findIndex((peer) => same(peer, machineId, sessionId));
  if (at < 0 || peers.length < 2) return [];
  const moves: PinnedMove[] = [];
  if (at > 0) moves.push('top', 'up');
  if (at < peers.length - 1) moves.push('down', 'bottom');
  return moves;
}

/** The writes that make `move` happen (only rows whose number changes); empty when nothing moves. */
export function planPinnedMove(
  peers: readonly PinnedPeer[],
  machineId: string,
  sessionId: string,
  move: PinnedMove,
): PinnedOrderWrite[] {
  const at = peers.findIndex((peer) => same(peer, machineId, sessionId));
  if (at < 0) return [];
  const moved = peers[at];
  const order = peers.filter((_, index) => index !== at);
  const index = move === 'top' ? 0 : move === 'bottom' ? order.length : move === 'up' ? Math.max(at - 1, 0) : at + 1;
  if (index === at) return [];
  order.splice(Math.min(index, order.length), 0, moved);
  return order.flatMap((peer, place) => {
    const sidebarOrder = (place + 1) * 1000;
    return peer.sidebarOrder === sidebarOrder
      ? []
      : [{ machineId: peer.machineId, sessionId: peer.sessionId, sidebarOrder }];
  });
}
