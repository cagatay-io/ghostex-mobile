/**
 * Runs the app's approval source (`approvalSource.ts`) for the app's lifetime, for the widgets and the Live Activity:
 * every change of the inventory (each summary refresh) or of the machines holds the chats of the sessions waiting for
 * an approval and lets the others go; a change of the requests tells the widgets and the Live Activity to write again.
 * Installed by `initWidgets` and `initLiveActivity` (iOS only), once. An answer from a widget or the Live Activity
 * takes its session's chat from here (`approvalChatFor`), the same chat while the source holds it. A request whose
 * command must not be drawn yet (Broadcast mode, `MaskState`) can still be answered: the answer reads the chat itself.
 */

import { logAppEvent } from '../app/appLog';
import { isWasmScreenMaskUnsupported, wasmMaskGeneration } from '../broadcast/wasmMask';
import { acquireRustChatHost, type RustChatHost } from '../chat/rust/host';
import { chatMachineLink } from '../chat/rust/machine-link';
import { isCloudBoxMachineId } from '../cloudBoxes/types';
import { useInventoryStore } from '../inventory/store';
import { useMachinesStore } from '../machines/store';
import { connectionTrace, readGxserverVersion } from '../remote/connectionTrace';
import { machineTargetFor } from '../screens/terminal-screen/session-lookups';
import { broadcastModeForOutsideText, isBroadcastModeOn } from '../settingsSync/broadcastMode';
import { useSyncedEntriesStore } from '../settingsSync/syncedEntries';
import {
  approvalWaits,
  createApprovalHolder,
  gxserverBindsNamedAnswers,
  type ApprovalHolder,
  type ApprovalWait,
  type TappedApproval,
} from './approvalSource';
import type { ActivitySource, ApprovalSource } from './contentState';

let holder: ApprovalHolder | null = null;
let shownSources: () => readonly ActivitySource[] = () => [];
const listeners = new Set<() => void>();
const NO_APPROVALS: ApprovalSource = new Map();

/** Whether the computer's gxserver, by the version it last answered with, refuses an answer meant for another card. */
export function computerBindsNamedAnswers(machineId: string): boolean {
  return gxserverBindsNamedAnswers(connectionTrace(machineId)?.gxserverVersion ?? null);
}

/** How often a computer with a waiting approval is asked for its gxserver's version until it has told it. */
const VERSION_ASK_EVERY_MS = 5_000;
/** The connected computers that gave no answer, each logged once until its connection ends. */
const withoutVersion = new Set<string>();
let nextVersionAsk: ReturnType<typeof setTimeout> | null = null;

/**
 * Asks the computers of `waits` that have not told their gxserver's version for it, and runs `sync` after each answer
 * and before each repeat. The chat link's handshake asks only once: without a repeat, one lost answer would leave
 * every approval of that computer without Approve and Deny until the next handshake. Only over a connection that is
 * up, so a computer that is off is not dialled for it, and never a Cloud Box.
 */
function askForVersions(waits: readonly ApprovalWait[], sync: () => void): void {
  if (nextVersionAsk !== null) return;
  const unknown = (machineId: string): boolean => (connectionTrace(machineId)?.gxserverVersion ?? null) === null;
  const ask = async (machine: ApprovalWait['machine']): Promise<void> => {
    const localPort = await chatMachineLink(machine).healthLocalPort(VERSION_ASK_EVERY_MS);
    if (localPort !== null && unknown(machine.id)) await readGxserverVersion(machine.id, localPort);
    if (localPort === null || !unknown(machine.id)) withoutVersion.delete(machine.id);
    else if (!withoutVersion.has(machine.id)) {
      withoutVersion.add(machine.id);
      logAppEvent(`Approvals: ${machine.id} did not tell its gxserver version, no Approve and Deny until it does`);
    }
    sync();
  };
  const machines = new Map(waits.map(({ machine }) => [machine.id, machine]));
  for (const machine of machines.values()) {
    if (isCloudBoxMachineId(machine.id) || !unknown(machine.id)) continue;
    nextVersionAsk ??= setTimeout(() => {
      nextVersionAsk = null;
      sync();
    }, VERSION_ASK_EVERY_MS);
    void ask(machine);
  }
}

/** Install once; `sources` are the enabled computers' summaries the widgets and the Live Activity show. */
export function initApprovals(sources: () => readonly ActivitySource[]): void {
  if (holder !== null) return;
  shownSources = sources;
  const installed = createApprovalHolder({
    acquire: (wait) =>
      acquireRustChatHost({ machine: wait.machine, projectId: wait.projectId, sessionId: wait.sessionId }),
    bindsNamedAnswers: computerBindsNamedAnswers,
    maskState: () => ({
      outsideText: broadcastModeForOutsideText(),
      inChat: isBroadcastModeOn() && !isWasmScreenMaskUnsupported(),
      generation: wasmMaskGeneration(),
    }),
    after: (ms, run) => {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
    onChange: () => {
      for (const listener of [...listeners]) listener();
    },
  });
  holder = installed;
  const sync = (): void => {
    const waits = approvalWaits(sources(), machineTargetFor);
    installed.sync(waits);
    askForVersions(waits, sync);
  };
  useInventoryStore.subscribe(sync);
  useMachinesStore.subscribe(sync);
  // The setting becoming known to be off changes no chat, but a request kept without its command gets it back.
  useSyncedEntriesStore.subscribe(sync);
  sync();
}

/**
 * Holds the chat of a session that waits for an approval now, for an answer to it, until `release`; null when the
 * session does not wait for one (or its computer is not known).
 */
export function approvalChatFor(
  machineId: string,
  sessionId: string,
): { host: RustChatHost; release: () => void } | null {
  const wait = approvalWaits(shownSources(), machineTargetFor).find(
    (entry) => entry.machine.id === machineId && entry.sessionId === sessionId,
  );
  return wait === undefined
    ? null
    : acquireRustChatHost({ machine: wait.machine, projectId: wait.projectId, sessionId: wait.sessionId });
}

/** Keeps the tapped approval on the widgets and the Live Activity until the returned call (`ApprovalHolder.hold`). */
export function holdApproval(tapped: TappedApproval): () => void {
  return holder?.hold(tapped) ?? (() => undefined);
}

/** The requests by `approvalKey`; the same map until they change. */
export function currentApprovals(): ApprovalSource {
  return holder?.approvals() ?? NO_APPROVALS;
}

/** Called after the requests changed. */
export function onApprovalsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
