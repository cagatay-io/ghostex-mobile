/** What the chat core is told about the chat box's row (`composerRow`, gx-chat-core `composer/row.rs`). */

import { agentsInTerminalShownFor } from '../sessions/agentsInTerminalSwitch';
import type { GhostexSettings } from '../settings/store';

/**
 * This phone's chat box switches, and whether computer `machineId` shows agents in the terminal: while it hides them, the
 * core drops a Native chat's Switch to Terminal-based and its cards' Terminal View buttons. The phone has no Maximize.
 */
export function composerRowSettings(settings: GhostexSettings, machineId: string) {
  return {
    terminalButton: settings.chatComposerTerminalButton,
    contextRing: settings.chatComposerContextRing,
    maximize: true,
    switchToTerminalBased: agentsInTerminalShownFor(machineId),
  };
}
