/**
 * A Session Tags row's drag in Settings (SessionTagsSection.tsx): where a drop lands and whether it writes. The finger's
 * position and the list's frame are both window coordinates measured at the drop, so the page's scroll is in them; a
 * drop outside the list on either axis, a cancelled drag, or a drag started on a list that has changed since (an edit
 * synced in) writes nothing. The list's frame is its rows and nothing else (the page lays them out one after another,
 * without padding), so it ends at the last row's lower edge. A drop inside writes the whole held list with the entry
 * moved (`moveHeldTagItem`): just before the row it lands on, in that row's section; on the lower half of the last row
 * (or its lower edge), after the last listed entry instead. That is the only drop that lands after a row: nothing else
 * would reach the end of the list. A drop on the dragged row itself, on either half, writes nothing, as every drop that
 * moves nothing, so a hold let go without moving never changes the list, also on the last row with only a separator
 * below it. Every other held entry keeps its order, also one the selected computer's catalog lacks.
 */

import type { GhostexCustomSessionTags } from '../../contract/mobileSummary/model';
import {
  listedPosition,
  listedTagItems,
  moveHeldTagItem,
  normalizeTagListItems,
  type TagListItem,
  type TagListMove,
} from '../../contract/sessionTagList';

/** A frame in window coordinates (`measureInWindow`). */
export type WindowFrame = { x: number; y: number; width: number; height: number };

/** A listed row's place inside the list (its `onLayout`). */
export type RowFrame = { y: number; height: number };

/** The drag under way: the entry and the stored list it started on. Held by the screen, changed only by events. */
export type TagDragState = { lifted: { id: string; from: string } | null };

export type TagDragDeps = {
  /** The stored list as the stores hold it now (not as a render last drew it); `null` when the phone holds none. */
  readHeld: () => unknown[] | null;
  /** The selected computer's custom tags the list is read with; `null` without a computer. */
  catalog: GhostexCustomSessionTags | null;
  grouping: boolean;
  /** Saves the whole list. */
  write: (next: unknown[]) => void;
  /** VoiceOver's word on the move: the entry and its new 0-based place among the listed entries. */
  announce: (item: TagListItem, position: number) => void;
};

const signature = (held: readonly unknown[] | null): string => JSON.stringify(held);

/**
 * The listed position under the finger: the index of the row it is on, or `listed.length` on the lower half of the last
 * row or its lower edge; `null` when the finger is outside the list on either axis or on no row.
 */
export function dropPosition(
  listed: readonly TagListItem[],
  rows: ReadonlyMap<string, RowFrame>,
  list: WindowFrame,
  finger: { x: number; y: number },
): number | null {
  if (finger.x < list.x || finger.x > list.x + list.width) return null;
  if (finger.y < list.y || finger.y > list.y + list.height) return null;
  const y = finger.y - list.y;
  const lastIndex = listed.length - 1;
  for (const [index, item] of listed.entries()) {
    const row = rows.get(item.id);
    if (row === undefined || y < row.y || y >= row.y + row.height) continue;
    return index === lastIndex && y > row.y + row.height / 2 ? listed.length : index;
  }
  const last = listed.at(-1);
  const lastRow = last === undefined ? undefined : rows.get(last.id);
  return lastRow !== undefined && y >= lastRow.y + lastRow.height ? listed.length : null;
}

export function liftTag(state: TagDragState, deps: TagDragDeps, id: string): void {
  state.lifted = { id, from: signature(deps.readHeld()) };
}

export function cancelTagDrag(state: TagDragState): void {
  state.lifted = null;
}

/** Ends the drag of `id` at `finger`; true when it wrote a new order. */
export function dropTag(
  state: TagDragState,
  deps: TagDragDeps,
  id: string,
  finger: { x: number; y: number },
  list: WindowFrame,
  rows: ReadonlyMap<string, RowFrame>,
): boolean {
  const started = state.lifted;
  state.lifted = null;
  if (started === null || started.id !== id) return false;
  const held = deps.readHeld();
  if (signature(held) !== started.from) return false;
  const listed = listedTagItems(normalizeTagListItems(held, deps.catalog), deps.grouping);
  const position = dropPosition(listed, rows, list, finger);
  const item = listed.find((entry) => entry.id === id);
  if (position === null || item === undefined) return false;
  // A drop on its own row moves nothing, on either half: for the last row's own entry, its lower half (and the list's
  // lower edge) gives `listed.length`, which is still that row, not the move past it into a section beyond.
  const own = listed.indexOf(item);
  if (position === own || (position === listed.length && own === listed.length - 1)) return false;
  const row = listed[position];
  const move: TagListMove = row === undefined ? 'end' : { before: row.id };
  const next = moveHeldTagItem(held, deps.catalog, id, move, deps.grouping);
  if (next === null) return false;
  deps.write(next);
  deps.announce(item, listedPosition(next, deps.catalog, id, deps.grouping));
  return true;
}
