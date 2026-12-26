/**
 * What this phone keeps of a computer's chats goes with the computer: the retained transcripts (`storage.ts`) and the
 * rows drawn first (`paintedChat.ts`), its Cloud Boxes' included.
 */

import { boxesOfHome, useCloudBoxesStore } from '../../cloudBoxes/store';
import { cloudBoxMachineId } from '../../cloudBoxes/types';
import { useMachinesStore } from '../../machines/store';
import { forgetPaintedChats } from './paintedChat';
import { forgetRetainedSnapshots } from './storage';

const forgotten = new Set<string>();

/** Whether this chat's computer was removed while the chat was still open: nothing more of it is kept. */
export function chatsForgotten(machineId: string): boolean {
  return forgotten.has(machineId) && !useMachinesStore.getState().machines.some((machine) => machine.id === machineId);
}

/** Called once the computer's record is gone (`removeComputer.ts`). */
export async function forgetStoredChats(machineId: string): Promise<void> {
  const boxes = boxesOfHome(useCloudBoxesStore.getState().entries, machineId);
  for (const id of [machineId, ...boxes.map((entry) => cloudBoxMachineId(entry.box.boxId))]) {
    forgotten.add(id);
    forgetPaintedChats(id);
    await forgetRetainedSnapshots(id).catch(() => undefined);
  }
}
