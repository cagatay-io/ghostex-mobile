/**
 * The bead screen's Start work: send the bead to the project's coordinator or start a new session
 * for it, through the computer that owns the project. That computer keeps each project's last pick
 * (`boardStartWorkTarget`), so the phone, the desktop Board and the web page share one default.
 *
 * Only a computer whose Ghostex has `boardStartWorkTarget` gets the button: an older one answers
 * it with an error, and the screen then shows no Start work at all, as before.
 *
 * SEE-ALSO: server/src/board_start_work_target.rs (the rules, CDXC:ProjectBoard 2026-12-05),
 * apps/desktop/src/app/native_kanban/panel.rs (`render_native_kanban_start_button`, the desktop's
 * split button), server/src/ghostex_cli/session_chat_rpc.rs (the SSH bridge lets these through).
 */

import { sessionChatRpc } from '../chat/rust/transport';
import { findMachineRecord } from '../cloudBoxes/store';
import { beadsOnFor } from './featureSwitch';

export type StartTarget = 'coordinator' | 'newSession';

export type StartWorkState = {
  /** Where the button sends the bead; always `newSession` without a coordinator. */
  target: StartTarget;
  /** The project's main coordinator's name, or null when the project has none. */
  coordinator: string | null;
};

export type StartWorkResult =
  | { ok: true; kind: 'sent'; coordinator: string }
  | { ok: true; kind: 'started'; created: boolean; sessionId: string }
  | { ok: true; kind: 'alreadyLinked' }
  | { ok: false; message: string };

const TIMEOUT_MS = 60_000;

function machineFor(machineId: string) {
  return findMachineRecord(machineId) ?? undefined;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** The project's default and coordinator; null when the computer can't say (older Ghostex, offline, Beads off). */
export async function readStartWork(machineId: string, projectId: string): Promise<StartWorkState | null> {
  const machine = machineFor(machineId);
  if (machine === undefined || !beadsOnFor(machineId)) return null;
  const answer = await sessionChatRpc(machine, 'boardStartWorkTarget', { projectId }, TIMEOUT_MS);
  if (answer.error !== null) return null;
  return stateFrom(answer.result);
}

function stateFrom(result: unknown): StartWorkState | null {
  if (result === null || typeof result !== 'object') return null;
  const value = result as Record<string, unknown>;
  const coordinatorValue = value.coordinator;
  const coordinator =
    coordinatorValue !== null && typeof coordinatorValue === 'object'
      ? text((coordinatorValue as Record<string, unknown>).title)
      : null;
  const target: StartTarget = value.target === 'coordinator' && coordinator !== null ? 'coordinator' : 'newSession';
  return { target, coordinator };
}

/** Makes `target` the project's default on its computer; answers the new state, or null when it didn't take. */
export async function saveStartTarget(
  machineId: string,
  projectId: string,
  target: StartTarget,
): Promise<StartWorkState | null> {
  const machine = machineFor(machineId);
  if (machine === undefined) return null;
  const answer = await sessionChatRpc(machine, 'boardStartWorkTarget', { projectId, target }, TIMEOUT_MS);
  return answer.error !== null ? null : stateFrom(answer.result);
}

/** Sends the bead to the project's main coordinator; `remember` also makes that the project's default. */
export async function sendToCoordinator(
  machineId: string,
  projectId: string,
  beadId: string,
  remember: boolean,
): Promise<StartWorkResult> {
  const machine = machineFor(machineId);
  if (machine === undefined) return { ok: false, message: 'This computer is no longer saved on this phone.' };
  const answer = await sessionChatRpc(
    machine,
    'sendBoardWorkToCoordinator',
    { projectId, beadId, rememberTarget: remember },
    TIMEOUT_MS,
  );
  if (answer.error !== null) return { ok: false, message: answer.error.message };
  const result = (answer.result ?? {}) as Record<string, unknown>;
  if (result.alreadyLinked === true) return { ok: true, kind: 'alreadyLinked' };
  const coordinator = (result.coordinator ?? {}) as Record<string, unknown>;
  return { ok: true, kind: 'sent', coordinator: text(coordinator.title) };
}

/**
 * Starts a new session for the bead on its computer (`ghostex board start-work`), linked to the
 * card. A bead that already has a session answers that one (`created: false`).
 */
export async function startNewSession(machineId: string, projectId: string, beadId: string): Promise<StartWorkResult> {
  const machine = machineFor(machineId);
  if (machine === undefined) return { ok: false, message: 'This computer is no longer saved on this phone.' };
  const answer = await sessionChatRpc(machine, 'startBoardWork', { projectId, beadId }, TIMEOUT_MS);
  if (answer.error !== null) return { ok: false, message: answer.error.message };
  const result = (answer.result ?? {}) as Record<string, unknown>;
  return { ok: true, kind: 'started', created: result.created === true, sessionId: text(result.sessionId) };
}
