/**
 * What this phone keeps of a computer's chats goes with the computer: the retained transcripts (`storage.ts`) and the
 * rows drawn first (`paintedChat.ts`), its Cloud Boxes' included.
 */

import { boxesOfHome, useCloudBoxesStore } from '../../cloudBoxes/store';
import { cloudBoxMachineId } from '../../cloudBoxes/types';
import { onPairingChanged } from '../../machines/pairingEpoch';
import { useMachinesStore } from '../../machines/store';
import { forgetPaintedChats } from './paintedChat';
import { forgetRetainedSnapshots } from './storage';

/** Each removed computer, and its Cloud Boxes under it. */
const forgotten = new Map<string, string>();

/** Whether this chat's computer was removed while the chat was still open: nothing more of it is kept. */
export function chatsForgotten(machineId: string): boolean {
  const home = forgotten.get(machineId);
  return home !== undefined && !useMachinesStore.getState().machines.some((machine) => machine.id === home);
}

/** Called once the computer's record is gone (`removeComputer.ts`). */
export async function forgetStoredChats(machineId: string): Promise<void> {
  const boxes = boxesOfHome(useCloudBoxesStore.getState().entries, machineId);
  for (const id of [machineId, ...boxes.map((entry) => cloudBoxMachineId(entry.box.boxId))]) {
    forgotten.set(id, machineId);
    forgetPaintedChats(id);
    await forgetRetainedSnapshots(id).catch(() => undefined);
  }
}

// The entry may be another computer now, as for its stored list (inventory/store.ts).
onPairingChanged((machineId) => {
  forgetPaintedChats(machineId);
  void forgetRetainedSnapshots(machineId).catch(() => undefined);
});
