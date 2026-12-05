/**
 * The computer whose Ghostex decides whether the phone offers the Project sidebar's Session order: the primary
 * computer when one is picked and this phone has its summary, else the computer the phone has open. Its own module
 * because it reads the inventory store, which itself reads sidebarOrganization.ts.
 *
 * CDXC:Sidebar 2026-12-05 DECISION:
 * User (Q507): "That computer" is the main (primary) computer when one is picked, else the computer the phone has open. The phone knows which saved computer is the primary by the `serverId` each computer answers a settings exchange with (settingsSync.ts `serverIds`); a primary the phone has not exchanged with, or holds no summary of, falls back to the open computer.
 * SEE-ALSO: settingsSync/primary.ts (`primaryOf`), settingsSync/sidebarOrganization.ts (`takesProjectSessionOrder`).
 */

import type { GhostexMobileSummary } from '../contract/mobileSummary';
import { useInventoryStore, type MachineInventory } from '../inventory/store';
import { useSettingsStore } from '../settings/store';
import { primaryOf } from './primary';
import { useSyncedEntriesStore } from './syncedEntries';

export type SessionOrderComputer = { machineId: string; summary: GhostexMobileSummary | null };

export function sessionOrderComputerOf(
  openMachineId: string | null,
  values: Record<string, unknown>,
  serverIdByMachine: Record<string, string>,
  inventories: Record<string, MachineInventory | undefined>,
  carrying: boolean,
): SessionOrderComputer | null {
  const primary = carrying ? primaryOf(values) : null;
  if (primary !== null) {
    // Only a computer the phone holds a summary of: a computer removed and paired again keeps its old id here
    // until the next exchange drops it.
    const machineId = Object.keys(serverIdByMachine).find(
      (id) => serverIdByMachine[id] === primary.serverId && (inventories[id]?.serverSummary ?? null) !== null,
    );
    const summary = machineId === undefined ? null : (inventories[machineId]?.serverSummary ?? null);
    if (machineId !== undefined && summary !== null) return { machineId, summary };
  }
  if (openMachineId === null) return null;
  return { machineId: openMachineId, summary: inventories[openMachineId]?.serverSummary ?? null };
}

/** The computer asked, as the stores say now (for a menu built when it opens). */
export function currentSessionOrderComputer(openMachineId: string | null): SessionOrderComputer | null {
  const { values, serverIdByMachine } = useSyncedEntriesStore.getState();
  return sessionOrderComputerOf(
    openMachineId,
    values,
    serverIdByMachine,
    useInventoryStore.getState().inventoriesByMachineId,
    useSettingsStore.getState().settings.settingsSyncThroughPhone,
  );
}

/** The computer asked, re-rendering when it changes. */
export function useSessionOrderComputer(openMachineId: string | null): SessionOrderComputer | null {
  const values = useSyncedEntriesStore((state) => state.values);
  const serverIdByMachine = useSyncedEntriesStore((state) => state.serverIdByMachine);
  const inventories = useInventoryStore((state) => state.inventoriesByMachineId);
  const carrying = useSettingsStore((state) => state.settings.settingsSyncThroughPhone);
  return sessionOrderComputerOf(openMachineId, values, serverIdByMachine, inventories, carrying);
}
