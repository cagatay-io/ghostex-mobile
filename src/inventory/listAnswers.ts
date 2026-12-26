/**
 * What an empty sessions list may say about itself, from what each computer has answered in this run of the app.
 *
 * CDXC:Sidebar 2026-12-26 DECISION:
 * User, on a first start with several computers: "it takes long time to show me sessions and says no sessions for a while which is wrong at the start". "No sessions" and "No projects" are said only once every listed computer that can be reached has answered; while one is still being read the list shows its loading look instead. A computer that failed says so on the line above the list (sessions-screen/MachineNotice.tsx), so it neither holds the list in its loading look nor counts as an empty answer.
 */

import type { MachineInventory } from './store';

type ReadState = Pick<MachineInventory, 'summary' | 'hasLoaded' | 'fromCache' | 'lastError'>;

/**
 * - `loading`: a computer has not answered yet, so nothing is known about what it holds.
 * - `noneAnswered`: every computer failed; the line above the list says it.
 * - `answered`: at least one computer answered and none is still being read.
 */
export type ListAnswers = 'loading' | 'noneAnswered' | 'answered';

/** Whether this run has yet to hear from the computer; a list kept from an earlier run is not an answer. */
export function isUnread(inventory: ReadState | undefined): boolean {
  if (inventory === undefined) return true;
  if (inventory.lastError !== null) return false;
  return inventory.summary === null || !inventory.hasLoaded || inventory.fromCache;
}

export function listAnswers(
  machines: readonly { id: string }[],
  inventoriesByMachineId: Readonly<Record<string, ReadState | undefined>>,
): ListAnswers {
  let answered = machines.length === 0;
  for (const machine of machines) {
    const inventory = inventoriesByMachineId[machine.id];
    if (isUnread(inventory)) return 'loading';
    if (inventory !== undefined && inventory.lastError === null) answered = true;
  }
  return answered ? 'answered' : 'noneAnswered';
}
