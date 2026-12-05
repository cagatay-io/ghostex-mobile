/**
 * Import from computer: the computer's own Import Chats (gxserver `/api/scanImportableChats`,
 * `/api/startChatImport`, `/api/readChatImportProgress`), run from the phone with the import's defaults
 * (last 30 days, folders that still exist, new chats only): the phone sends no filters, so it brings in
 * exactly what the computer's Import Chats would with its defaults.
 *
 * Over the computer's warm link first; a computer reached only over SSH runs the same import through
 * `ghostex import-chats` there. A computer whose Ghostex has no Import Chats answers `notFound` (the link)
 * or an unknown command (SSH), which the screen shows as "update Ghostex on the computer".
 *
 * CDXC:ChatImport 2026-12-04 DECISION: the user picked "phone screen" for Import from computer (Q6016): the
 * phone shows the computer's counts per app, Import, progress and done, and the import runs on the computer.
 * SEE-ALSO: server/src/server/chat_import_http.rs in the Ghostex repo.
 */

import { chatMachineLink } from '../chat/rust/machine-link';
import { runGhostexCli } from '../components/sessions/cli';
import { ImportChatsCopy } from '../copy';
import type { MachineConnectionTarget } from '../machines/credentials';

const READ_TIMEOUT_MS = 45_000;
/** `ghostex import-chats run` waits on the computer until the import is done. */
const RUN_TIMEOUT_MS = 30 * 60_000;

export type ImportSource = { id: string; name: string; detected: boolean; new: number };

export type ImportProgress = {
  jobId: number;
  state: 'idle' | 'running' | 'done' | 'failed';
  total: number;
  done: number;
  imported: number;
  readOnly: number;
  failed: number;
};

export type ImportScan = {
  allowed: boolean;
  /** Read over the computer's warm link, so Turn it on can reach its settings (not over SSH). */
  linked: boolean;
  sources: ImportSource[];
  /** The chats an import with the defaults brings in. */
  chats: number;
  progress: ImportProgress;
};

/** The computer's Ghostex has no Import Chats yet. */
export class ImportTooOldError extends Error {}

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

function readProgress(raw: unknown): ImportProgress {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const state = value.state;
  return {
    jobId: num(value.jobId),
    state: state === 'running' || state === 'done' || state === 'failed' ? state : 'idle',
    total: num(value.total),
    done: num(value.done),
    imported: num(value.imported),
    readOnly: num(value.readOnly),
    failed: num(value.failed),
  };
}

function readScan(raw: unknown, linked: boolean): ImportScan {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const sources = Array.isArray(value.sources) ? value.sources : [];
  return {
    allowed: value.allowed !== false,
    linked,
    sources: sources.flatMap((source): ImportSource[] => {
      if (typeof source !== 'object' || source === null) return [];
      const entry = source as Record<string, unknown>;
      if (typeof entry.id !== 'string') return [];
      return [
        {
          id: entry.id,
          name: typeof entry.name === 'string' ? entry.name : entry.id,
          detected: entry.detected === true,
          new: num(entry.new),
        },
      ];
    }),
    chats: num(value.chats),
    progress: readProgress(value.progress),
  };
}

/** One call over the warm link: its result, or `null` when the computer has no warm link (SSH only). */
async function overLink(machine: MachineConnectionTarget, method: string, timeoutMs: number): Promise<unknown> {
  const link = chatMachineLink(machine);
  if ((await link.route()) !== 'socket') return null;
  const sent = await link.request(method, {}, timeoutMs);
  if (sent.kind !== 'answered') return null;
  if (sent.answer.error !== null) {
    if (sent.answer.error.code === 'notFound') throw new ImportTooOldError();
    throw new Error(sent.answer.error.message);
  }
  return answerObject(sent.answer.result);
}

/** An answer that is no object (nothing usable came back) is an error, not "nothing to import". */
function answerObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(ImportChatsCopy.noAnswer);
  return value as Record<string, unknown>;
}

/** `ghostex import-chats <action> --json` over SSH. */
async function overSsh(machine: MachineConnectionTarget, action: string, timeoutMs: number): Promise<unknown> {
  try {
    const reply = await runGhostexCli(machine, `ghostex import-chats ${action} --json`, { timeoutMs });
    return answerObject(reply.json);
  } catch (error) {
    const raw = (error as { raw?: string }).raw ?? (error instanceof Error ? error.message : String(error));
    if (/Unknown command: import-chats/u.test(raw)) throw new ImportTooOldError();
    throw error;
  }
}

export async function scanImportableChats(machine: MachineConnectionTarget): Promise<ImportScan> {
  const answer = await overLink(machine, 'scanImportableChats', READ_TIMEOUT_MS);
  return answer !== null ? readScan(answer, true) : readScan(await overSsh(machine, 'scan', READ_TIMEOUT_MS), false);
}

export async function readImportProgress(machine: MachineConnectionTarget): Promise<ImportProgress> {
  const answer = await overLink(machine, 'readChatImportProgress', READ_TIMEOUT_MS);
  return readProgress(answer ?? (await overSsh(machine, 'progress', READ_TIMEOUT_MS)));
}

/**
 * Turns Read chats from outside Ghostex on, on that computer: the same `updateSettingsPatch` the phone's
 * Accounts › What Ghostex reads switch saves (src/accounts/AgentReadsSection.tsx). Answers null when it
 * was saved, else why not.
 */
export async function turnOnOutsideChats(machine: MachineConnectionTarget): Promise<string | null> {
  const answer = await chatMachineLink(machine).rpc(
    'dispatchRendererCommand',
    { action: 'updateSettingsPatch', payload: { patch: { readChatsOutsideGhostex: true } } },
    READ_TIMEOUT_MS,
  );
  return answer.error === null ? null : answer.error.message;
}

export type StartedImport = {
  /**
   * The import's job: progress with this job id (or a later one) is this import's. Over SSH it is a guess
   * (the last job's id + 1); `sinceJobId` tells a restarted computer's jobs apart.
   */
  jobId: number;
  /** The job the computer had before this import (the scan's): progress still on it is not this import's. */
  sinceJobId: number;
  /** How many chats it brings in. */
  total: number;
  /** Over SSH, settles with the error when `ghostex import-chats run` fails; never settles over the link. */
  failure: Promise<Error>;
};

/**
 * Starts the import with the defaults. Over the link it returns at once (follow it with
 * `readImportProgress`); over SSH `ghostex import-chats run` waits until it is done, so it is left
 * running while the screen reads the progress. `scan`: the counts the screen showed.
 */
export async function startChatImport(machine: MachineConnectionTarget, scan: ImportScan): Promise<StartedImport> {
  const lastJobId = scan.progress.jobId;
  const never = new Promise<Error>(() => undefined);
  const answer = await overLink(machine, 'startChatImport', READ_TIMEOUT_MS);
  if (answer !== null) {
    const started = answer as Record<string, unknown>;
    const jobId = num(started.jobId);
    return {
      jobId: jobId > 0 ? jobId : lastJobId + 1,
      sinceJobId: lastJobId,
      total: typeof started.total === 'number' ? started.total : scan.chats,
      failure: never,
    };
  }
  const failure = overSsh(machine, 'run', RUN_TIMEOUT_MS).then(
    () => never,
    (error: unknown) => (error instanceof Error ? error : new Error(String(error))),
  );
  return { jobId: lastJobId + 1, sinceJobId: lastJobId, total: scan.chats, failure };
}
