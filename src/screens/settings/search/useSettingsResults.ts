/** The settings some words find, for the Settings list's search and for the search over everything. */

import { useMemo } from 'react';

import { useInventoryStore } from '../../../inventory/store';
import { useMachinesStore } from '../../../machines/store';
import {
  agentsInTerminalShownIn,
  asksAgentsInTerminal,
  useAgentsInTerminalShownAnywhere,
} from '../../../sessions/agentsInTerminalSwitch';
import { useSettingsComputer } from '../../../settings/settingsComputer';
import { useSettingsStore } from '../../../settings/store';
import { useSidebarOrganization } from '../../../settingsSync/sidebarOrganization';
import type { SettingsPageId } from '../pages';
import { searchSettings, type SettingsSearchResult } from './settingsSearchIndex';

export function useSettingsResults(query: string, pages: readonly SettingsPageId[]): SettingsSearchResult[] {
  // The sidebar chosen in Sessions, read as that page reads it: a Unified-only row leads elsewhere without it.
  const selectedSummary = useInventoryStore((state) => {
    const machineId = useMachinesStore.getState().selectedMachineId;
    return machineId === null ? null : (state.inventoriesByMachineId[machineId]?.serverSummary ?? null);
  });
  const sidebarView = useSidebarOrganization(selectedSummary).sidebarView;
  // The rows about agents in a terminal, as the pages show them: some follow every computer, some the one Settings changes.
  const terminalAgents = useAgentsInTerminalShownAnywhere();
  const computerId = useSettingsComputer().machine?.id ?? '';
  const sessionMode = useInventoryStore((state) =>
    agentsInTerminalShownIn(state.inventoriesByMachineId[computerId]?.summary),
  );
  const agentsInTerminal = useInventoryStore((state) =>
    asksAgentsInTerminal(state.inventoriesByMachineId[computerId]?.summary),
  );
  const terminalView = useSettingsStore((store) => store.settings.preferredAgentInterface === 'terminal');
  return useMemo(
    () =>
      searchSettings(query, pages, sidebarView, {
        defaultAgentView: terminalView && terminalAgents,
        terminalButton: terminalAgents,
        sessionMode,
        agentsInTerminal,
      }),
    [query, pages, sidebarView, terminalView, terminalAgents, sessionMode, agentsInTerminal],
  );
}
