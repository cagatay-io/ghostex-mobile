/**
 * The phone's Session Chat plumbing that sits outside the Rust chat core: which agents have a chat
 * view and the upload route for chat attachments. Every call goes to the machine over its SSH channel; the phone has no
 * HTTP path to gxserver.
 */

import {
  localPathFromUri,
  logUploadFailure,
  makeRemoteUploadPath,
  remoteSessionChatUploadPathScript,
  sanitizeSessionChatAttachmentName,
  sendUploadBytes,
  sessionChatImageExtension,
  UploadStepError,
  type UploadOrigin,
} from '../components/terminal/uploads';
import { ensureConnected } from '../inventory/client';
import type { MachineConnectionTarget } from '../machines/credentials';
import { windowsChatUploadPath } from '../remote/files';
import { SESSION_CHAT_SUPPORTED_AGENT_IDS } from './session-chat-agents.generated';

/**
 * Agent icon ids whose sessions have a chat projection. Generated from
 * SESSION_CHAT_SUPPORTED_AGENTS in the main repo's packages/shared/session-chat.ts by
 * `bun run generate:chat-agents` (scripts/generate-chat-agents.mjs; the shared module
 * itself is outside this submodule's compile scope).
 */
const SESSION_CHAT_AGENT_IDS = new Set(SESSION_CHAT_SUPPORTED_AGENT_IDS);

export function isSessionChatSupportedAgent(agentId: string): boolean {
  const normalized = agentId.trim().toLowerCase();
  // A saved Any ACP agent runs as `acp-<id>` and reads the `acp` mirror, as the desktop's
  // `session_chat_transcript_family` matches it by prefix.
  const transcriptAgentId =
    normalized === 'cursor-cli' || normalized === 'cursor-agent' || normalized === 'cursor cli'
      ? 'cursor'
      : normalized.startsWith('acp-') && normalized.length > 4
        ? 'acp'
        : normalized;
  return SESSION_CHAT_AGENT_IDS.has(transcriptAgentId);
}

/** Filename used when a non-image attachment arrives without one. */
const ATTACHMENT_FALLBACK_NAME = 'attachment.bin';

/**
 * Stages a machine-side path in the Ghostex `i` or `f` folder and SFTPs a local file into it. Connecting first is part
 * of the path step; a failed step throws an `UploadStepError`. The staged path joins `fileNames` once known.
 */
async function uploadStagedChatFile(
  machine: MachineConnectionTarget,
  localUri: string,
  kind: 'image' | 'file',
  prefix: string,
  tail: string,
  fileNames: string[],
): Promise<string> {
  try {
    await ensureConnected(machine, { dialNow: true, reason: 'sending a file' });
  } catch (error) {
    throw new UploadStepError('path', error);
  }
  const remotePath = await makeRemoteUploadPath(machine.id, {
    posix: remoteSessionChatUploadPathScript(kind === 'image' ? 'i' : 'f', prefix, tail),
    powershell: windowsChatUploadPath(kind === 'image' ? 'i' : 'f', prefix, tail),
  });
  fileNames.push(remotePath);
  await sendUploadBytes(machine.id, localUri, remotePath);
  return remotePath;
}

/**
 * A file already on the phone (a picker or camera result) uploaded as a chat attachment; answers the
 * machine path. gxserver's image and attachment save endpoints have no CLI verb (base64 bytes on an
 * SSH command line would blow past ARG_MAX), so the file takes the terminal attach flow's route: stage
 * a path in the machine's Ghostex data directory (`i` for images, `f` for everything else, the
 * folders those endpoints use) and SFTP the file there. Used by the Rust chat host for the core's
 * `importNativeAttachments` request, which carries local paths. A failed attempt is logged once (`log`:
 * where it started, and whether it is tried again or was the retry) and thrown as an `UploadStepError`.
 */
export async function uploadSessionChatLocalFile(
  machine: MachineConnectionTarget,
  localUri: string,
  suggestedName: string | undefined,
  kind: 'image' | 'file',
  log: { origin: UploadOrigin; retry?: 'retried' | 'retry' } = { origin: 'chat' },
): Promise<string> {
  const prefix = String(Date.now());
  const tail =
    kind === 'image'
      ? `.${sessionChatImageExtension('', suggestedName)}`
      : `-${sanitizeSessionChatAttachmentName(suggestedName ?? '') ?? ATTACHMENT_FALLBACK_NAME}`;
  // This upload's own names, kept out of its log entry (`logUploadFailure`).
  const fileNames = [
    suggestedName ?? '',
    sanitizeSessionChatAttachmentName(suggestedName ?? '') ?? '',
    `${prefix}${tail}`,
    localUri,
    localPathFromUri(localUri),
  ];
  try {
    return await uploadStagedChatFile(machine, localUri, kind, prefix, tail, fileNames);
  } catch (error) {
    if (error instanceof UploadStepError) logUploadFailure(machine.id, log.origin, error, fileNames, log.retry);
    throw error;
  }
}

