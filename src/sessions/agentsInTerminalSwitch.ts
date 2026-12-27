/**
 * Whether a computer shows agents that run in a terminal: its answer to "How often do you use agents in the terminal?"
 * (Settings > General there, Settings › Agents here). Only Daily shows them. While they are hidden, a Native chat of that
 * computer offers no way to its terminal on this phone: no Switch to Terminal-based, no Terminal View, no Terminal View
 * or Copy Report on its cards, and its agents have no Session mode. A chat that still runs in a terminal there keeps all of it,
 * and terminals themselves (New Terminal, the Terminal screen) stay everywhere.
 *
 * CDXC:Experience 2026-12-27 DECISION:
 * The user put the question on the phone too, and "the phone follows the answer on each computer" (the question itself,
 * and the levels Chill, Regular and Advanced it replaced, are in packages/settings-catalog/src/agents_in_terminal.rs).
 * The computer lists `agentsInTerminal` in `builtInFeatures` while it shows them and in `builtInFeaturesOff` while it hides
 * them. One built before the question is in neither: everything stays as it was there, and Settings leaves it out.
 * SEE-ALSO: server/src/ghostex_cli/sessions/mobile_summary.rs (`insert_built_in_features`), src/chat/composerRowSettings.ts
 * (what the chat core is told), src/terminal/terminalHold.ts (which view a session shows), src/settings/agentSettings.ts
 * (the answer as Settings reads and saves it).
 */

import type { GhostexMobileSummary } from '../contract/mobileSummary';
import { useInventoryStore } from '../inventory/store';
import { isMachineEnabled, useMachinesStore } from '../machines/store';

/** The setting's key on the computer, which is also its id in the two lists. */
export const AGENTS_IN_TERMINAL = 'agentsInTerminal';

type SummaryWithFeatures =
  | { builtInFeatures?: readonly string[]; builtInFeaturesOff?: readonly string[] }
  | null
  | undefined;
type Inventories = Readonly<Record<string, { summary: GhostexMobileSummary | null } | undefined>>;

/** Whether agents in the terminal are shown for a computer whose session summary is `summary` (none yet: shown). */
export function agentsInTerminalShownIn(summary: SummaryWithFeatures): boolean {
  return summary?.builtInFeaturesOff?.includes(AGENTS_IN_TERMINAL) !== true;
}

/** Whether the computer whose session summary is `summary` is new enough to ask the question. */
export function asksAgentsInTerminal(summary: SummaryWithFeatures): boolean {
  return summary?.builtInFeatures?.includes(AGENTS_IN_TERMINAL) === true || !agentsInTerminalShownIn(summary);
}

/** Whether computer `machineId` shows agents in the terminal, from the summary the phone holds now. */
export function agentsInTerminalShownFor(machineId: string): boolean {
  return agentsInTerminalShownIn(useInventoryStore.getState().inventoriesByMachineId[machineId]?.summary);
}

export function useAgentsInTerminalShown(machineId: string | null): boolean {
  return useInventoryStore((state) =>
    agentsInTerminalShownIn(machineId === null ? null : state.inventoriesByMachineId[machineId]?.summary),
  );
}

/** Whether any computer in use shows agents in the terminal: this phone's own settings about them only matter then. */
export function useAgentsInTerminalShownAnywhere(): boolean {
  const machines = useMachinesStore((state) => state.machines);
  return useInventoryStore((state) => {
    const used = machines.filter(isMachineEnabled);
    return (
      used.length === 0 ||
      used.some((machine) => agentsInTerminalShownIn(state.inventoriesByMachineId[machine.id]?.summary))
    );
  });
}

/** Calls `onChange` with the new answer each time computer `machineId`'s flips. */
export function subscribeAgentsInTerminal(machineId: string, onChange: (shown: boolean) => void): () => void {
  let shown = agentsInTerminalShownFor(machineId);
  return useInventoryStore.subscribe((state) => {
    const next = agentsInTerminalShownIn(state.inventoriesByMachineId[machineId]?.summary);
    if (next === shown) return;
    shown = next;
    onChange(next);
  });
}

/** Whether `sessionKey` (`attachSessionKey`) is a Native chat of a computer that hides agents in the terminal: it only has its Chat View. */
export function onlyChatViewIn(inventories: Inventories, sessionKey: string): boolean {
  // A computer's id can hold a ':' of its own, so the key is matched against the known ids instead of split.
  for (const [machineId, inventory] of Object.entries(inventories)) {
    if (!sessionKey.startsWith(`${machineId}:`)) continue;
    const summary = inventory?.summary;
    if (agentsInTerminalShownIn(summary)) continue;
    const sessionId = sessionKey.slice(machineId.length + 1);
    if (summary?.sessions.some((session) => session.sessionId === sessionId && session.nonCliMode === true)) return true;
  }
  return false;
}

/** `onlyChatViewIn` from the summaries the phone holds now. */
export function onlyChatView(sessionKey: string): boolean {
  return onlyChatViewIn(useInventoryStore.getState().inventoriesByMachineId, sessionKey);
}

export function useOnlyChatView(sessionKey: string | null): boolean {
  return useInventoryStore((state) => sessionKey !== null && onlyChatViewIn(state.inventoriesByMachineId, sessionKey));
}
