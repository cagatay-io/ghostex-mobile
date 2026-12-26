/**
 * The inventories the session lists draw: every saved computer's, with its Cloud Boxes' sessions
 * inside their home project (./boxSessions.ts `withBoxSessions`). The boxes' own inventories stay
 * in the inventory store for the chat and every request to a box, but are not listed on their own:
 * a box is never a computer of its own in the lists (Q1015).
 */

import { useMemo, useRef } from 'react';

import type { GhostexMobileSummary } from '../contract/mobileSummary';
import { useInventoryStore, type MachineInventory } from '../inventory/store';
import { withBoxSessions } from './boxSessions';
import { boxesOfHome, useCloudBoxesStore, type CloudBoxEntry } from './store';
import { cloudBoxMachineId, isCloudBoxMachineId } from './types';

export function listInventories(
  inventories: Record<string, MachineInventory>,
  entries: Record<string, CloudBoxEntry>,
): Record<string, MachineInventory> {
  const boxSummaries: Record<string, MachineInventory['summary']> = {};
  for (const [machineId, inventory] of Object.entries(inventories)) {
    if (isCloudBoxMachineId(machineId)) boxSummaries[machineId] = inventory.summary;
  }
  const out: Record<string, MachineInventory> = {};
  for (const [machineId, inventory] of Object.entries(inventories)) {
    if (isCloudBoxMachineId(machineId)) continue;
    const boxes = boxesOfHome(entries, machineId);
    out[machineId] =
      boxes.length === 0 || inventory.summary === null
        ? inventory
        : { ...inventory, summary: joined(inventory.summary, boxes, boxSummaries) };
  }
  return out;
}

type Joined = { from: readonly unknown[]; summary: GhostexMobileSummary };
const joinedSummaries = new WeakMap<GhostexMobileSummary, Joined>();

/** `withBoxSessions`, the same object while the computer's list, its boxes and theirs are. */
function joined(
  summary: GhostexMobileSummary,
  boxes: CloudBoxEntry[],
  boxSummaries: Record<string, MachineInventory['summary']>,
): GhostexMobileSummary {
  const from = boxes.flatMap((entry) => [entry, boxSummaries[cloudBoxMachineId(entry.box.boxId)]]);
  const held = joinedSummaries.get(summary);
  if (held !== undefined && held.from.length === from.length && held.from.every((part, index) => part === from[index]))
    return held.summary;
  const next = withBoxSessions(summary, boxes, boxSummaries);
  joinedSummaries.set(summary, { from, summary: next });
  return next;
}

/** Whether the lists draw both alike: only the store's own notes about its reads differ (when, how, still reading). */
function drawnAlike(before: MachineInventory, after: MachineInventory): boolean {
  return (
    before === after ||
    (before.summary === after.summary &&
      before.lastError === after.lastError &&
      before.lastErrorCode === after.lastErrorCode &&
      before.hasLoaded === after.hasLoaded &&
      before.fromCache === after.fromCache &&
      before.retrying === after.retrying &&
      // While nothing is known of a computer, a read under way shows as connecting (machines/linkStatus.ts).
      (after.summary !== null || before.refreshing === after.refreshing) &&
      // While it can't be reached, how old its list is shows (components/sessions/machineNotice.ts).
      (after.lastError === null || (before.loadedAt === after.loadedAt && before.cachedAt === after.cachedAt)))
  );
}

/**
 * `useInventoryStore(state => state.inventoriesByMachineId)` for the lists: the same object, and each computer's the
 * same, until something the lists draw changed. Every list is built from it, so a new one builds them all again.
 */
export function useListInventories(): Record<string, MachineInventory> {
  const inventories = useInventoryStore((state) => state.inventoriesByMachineId);
  const entries = useCloudBoxesStore((state) => state.entries);
  const last = useRef<Record<string, MachineInventory>>({});
  return useMemo(() => {
    const before = last.current;
    const next = listInventories(inventories, entries);
    const ids = Object.keys(next);
    let same = ids.length === Object.keys(before).length;
    for (const id of ids) {
      const held = before[id];
      if (held !== undefined && drawnAlike(held, next[id]!)) next[id] = held;
      else same = false;
    }
    if (!same) last.current = next;
    return last.current;
  }, [inventories, entries]);
}

const bare = new WeakMap<GhostexMobileSummary, GhostexMobileSummary>();

/** The same computers with their projects and Spaces, but no session. */
export function withoutSessions(inventories: Record<string, MachineInventory>): Record<string, MachineInventory> {
  return Object.fromEntries(
    Object.entries(inventories).map(([machineId, inventory]) => {
      const { summary } = inventory;
      if (summary === null) return [machineId, inventory];
      let without = bare.get(summary);
      if (without === undefined) bare.set(summary, (without = { ...summary, sessions: [] }));
      return [machineId, { ...inventory, summary: without }];
    }),
  );
}
