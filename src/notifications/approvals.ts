/**
 * Runs the app's approval source (`approvalSource.ts`) for the app's lifetime, for the widgets and the Live Activity:
 * every change of the inventory (each summary refresh) or of the machines holds the chats of the sessions waiting for
 * an approval and lets the others go; a change of the requests tells the widgets and the Live Activity to write again.
 * Installed by `initWidgets` and `initLiveActivity` (iOS only), once. An answer from a widget or the Live Activity
 * takes its session's chat from here (`approvalChatFor`), the same chat while the source holds it. A request whose
 * command must not be drawn yet (Broadcast mode, `MaskState`) can still be answered: the answer reads the chat itself.
 */

import { isWasmScreenMaskUnsupported, wasmMaskGeneration } from '../broadcast/wasmMask';
import { acquireRustChatHost, type RustChatHost } from '../chat/rust/host';
import { useInventoryStore } from '../inventory/store';
import { useMachinesStore } from '../machines/store';
import { connectionTrace } from '../remote/connectionTrace';
import { machineTargetFor } from '../screens/terminal-screen/session-lookups';
import { broadcastModeForOutsideText, isBroadcastModeOn } from '../settingsSync/broadcastMode';
import { useSyncedEntriesStore } from '../settingsSync/syncedEntries';
import {
  approvalWaits,
  createApprovalHolder,
  gxserverBindsNamedAnswers,
  type ApprovalHolder,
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
  const sync = (): void => installed.sync(approvalWaits(sources(), machineTargetFor));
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
