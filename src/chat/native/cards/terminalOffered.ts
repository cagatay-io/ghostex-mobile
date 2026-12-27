import type { ChatDocument } from '../../rust/document';

/**
 * Whether a card may offer the chat's terminal (Show terminal, Terminal View, Copy Report). The core turns the terminal control off for
 * a Native chat of a computer that hides agents in the terminal (CDXC:Experience 2026-12-27 in
 * src/sessions/agentsInTerminalSwitch.ts); a chat that runs in a terminal always keeps it.
 */
export function terminalOffered(document: ChatDocument): boolean {
  return document.nonCliMode !== true || document.composerActions?.terminal !== false;
}
