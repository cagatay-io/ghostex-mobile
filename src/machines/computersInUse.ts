/** The computers every list, count and notification goes by: the shown ones, each once (sameServer.ts). */

import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useInventoryStore } from '../inventory/store';
import { useTerminalStore } from '../terminal/sessions';
import { listsOfOneComputer, oneEntryPerComputer, type EntryList } from './sameServer';
import { enabledMachines, useMachinesStore, type MachineRecord } from './store';

/** Of a computer that is here twice, the open chat's entry stays, then the selected one. */
function preferred(openChat: string | null, selectedId: string | null): (string | null)[] {
  return [openChat === null ? null : openChat.slice(0, openChat.indexOf(':')), selectedId];
}

export function computersOnce(
  machines: readonly MachineRecord[],
  lists: Readonly<Record<string, EntryList>>,
): MachineRecord[] {
  const prefer = preferred(
    useTerminalStore.getState().selectedSessionKey,
    useMachinesStore.getState().selectedMachineId,
  );
  return oneEntryPerComputer(enabledMachines({ machines: [...machines] }), lists, prefer);
}

/** The same, as the stores hold them now. */
export function currentComputersOnce(): MachineRecord[] {
  return computersOnce(useMachinesStore.getState().machines, useInventoryStore.getState().inventoriesByMachineId);
}

/** The entries another one stands in for, hidden ones with a saved list too; empty nearly always. */
export function doubledEntries(): ReadonlySet<string> {
  const { inventoriesByMachineId: lists } = useInventoryStore.getState();
  const shown = currentComputersOnce();
  const doubles = useMachinesStore
    .getState()
    .machines.filter(
      ({ id }) =>
        !shown.some((machine) => machine.id === id) &&
        shown.some((machine) => listsOfOneComputer(lists[machine.id]?.summary, lists[id]?.summary)),
    );
  return new Set(doubles.map(({ id }) => id));
}

export function useComputersOnce(): MachineRecord[] {
  const machines = useMachinesStore((state) => state.machines);
  const selectedId = useMachinesStore((state) => state.selectedMachineId);
  const openChat = useTerminalStore((state) => state.selectedSessionKey);
  const enabled = useMemo(() => enabledMachines({ machines }), [machines]);
  // By id, so a list that came in without changing which entries show draws nothing again.
  const ids = useInventoryStore(
    useShallow((state) =>
      oneEntryPerComputer(enabled, state.inventoriesByMachineId, preferred(openChat, selectedId)).map(({ id }) => id),
    ),
  );
  return useMemo(() => {
    const shown = ids.flatMap((id) => enabled.find((machine) => machine.id === id) ?? []);
    return shown.length === enabled.length ? enabled : shown;
  }, [enabled, ids]);
}
