/**
 * The app's approval requests for the widgets and the Live Activity (`ApprovalSource` in `contentState.ts`): for every
 * session whose row says "Needs you" the app holds that session's chat, the same chat core and link the session's
 * Chat View and the folded triage use, and reads the approval card from it, as the triage does (`triageEntry` in
 * `screens/triage/model.ts`). The chat is let go as soon as the session no longer waits for an approval or its
 * computer is gone.
 *
 * - The request id is the approval's `toolUseId`, the id of the tool call that asked. An approval whose card carries
 *   none has no request here (its row stays "Needs you" without Approve or Deny): an answer could not name which
 *   approval it meant.
 * - The hook's approval card counts (the card the chat draws with Allow and Deny), and so does Claude Code's own
 *   permission prompt on its screen (`terminalNotice` of kind `permissionPrompt` with rows) where it stands in for that
 *   card: the chat core hides the hook's card while a screen card with rows owns the agent's input (gx-chat-core
 *   `questions/gates.rs`, `question_card_visible`), so the screen card is the one the chat shows. Such an approval
 *   has a request only while the hook's approval with its `toolUseId` stands beside the screen card and the screen
 *   card's Yes row and No row are each exactly one row whose answer is the screen choice naming that notice; Approve
 *   and Deny then answer those rows (`answerTransport.ts`). Any other notice has no request here.
 * - Answerable with exact buttons only where the computer's gxserver refuses an answer that names a card no longer
 *   shown, on Allow and on Deny (`gxserverBindsNamedAnswers`). The command is the text the app's card shows (the
 *   prompt's `summary`), carried only for an answerable request; nothing else of the card travels.
 * - At most `MAX_HELD_APPROVAL_CHATS` chats are held, the approvals waiting longest first; the others stay
 *   "Needs you" rows until one of the held ones is answered.
 *
 * CDXC:Notifications 2026-12-04 WHY: Claude Code's screen card hides the hook's card, so without it here its approvals
 * would show "Needs you" without Approve or Deny. The widget and Live Activity buttons send what the shown screen card
 * would send (`terminalChoice` with `noticeDetectedAt`); when the choice is no longer on the screen, the answer fails
 * instead of typing a key.
 *
 * Kept free of React Native so the rules are testable under `bun test`; `approvals.ts` wires it to the stores.
 */

import { arr, num, obj, str } from '../chat/native/cards/json';
import type { ChatDocument } from '../chat/rust/document';
import type { MachineConnectionTarget } from '../machines/credentials';
import {
  approvalKey,
  boardStatusOf,
  type ActivitySource,
  type ApprovalSource,
  type LiveActivityApproval,
} from './contentState';

/**
 * Chats held at once for approvals. Each one is a chat core in the app's chat page and a chat subscription on the
 * computer, kept while the approval waits, also with the app in the background; four cover the approvals a person
 * works through at a time, and every further one is still counted and shown as "Needs you".
 */
export const MAX_HELD_APPROVAL_CHATS = 4;

/**
 * The first gxserver release that checks an answer naming its card against the card shown now, on Allow and on Deny
 * (Ghostex 12.6.0, GitHub #806). An older one applies a Deny to whatever approval shows, and an Allow that names a
 * `toolUseId` to an approval stored without one, so an answer from a widget could land on another approval there.
 */
const NAMED_ANSWER_GXSERVER: readonly number[] = [12, 6, 0];

/** Whether a gxserver answering `GET /api/health` with `version` refuses an answer meant for another card. */
export function gxserverBindsNamedAnswers(version: string | null): boolean {
  const match = version === null ? null : /^(\d+)\.(\d+)\.(\d+)/u.exec(version.trim());
  if (match === null) return false;
  const parts = match.slice(1, 4).map(Number);
  for (let index = 0; index < NAMED_ANSWER_GXSERVER.length; index += 1) {
    if (parts[index] !== NAMED_ANSWER_GXSERVER[index]) return parts[index] > NAMED_ANSWER_GXSERVER[index];
  }
  return true;
}

/** The fields of the chat document the approval card and the screen's card beside it are drawn from. */
export type ApprovalDocument = Pick<ChatDocument, 'prompt' | 'questionCard'> &
  Partial<Pick<ChatDocument, 'terminalNotice' | 'noticeVisible' | 'approvalPending'>>;

/**
 * The rows of the screen's permission card that Approve and Deny pick (their `choiceIndex`), and the `detectedAt` of
 * the notice they were read off, which the answer names (`noticeDetectedAt`).
 */
export type ScreenRows = { noticeDetectedAt: string; approve: number; deny: number };

/**
 * The approval the chat shows now: the hook's request id, tool and the command its card shows, and `screen` when
 * Claude Code's screen card is the card shown for it (null on the hook's own card); null when none shows.
 */
export type ShownApproval = {
  requestId: string;
  tool: string;
  command: string;
  busy: boolean;
  screen: ScreenRows | null;
};

/** The row Approve picks: Claude Code's Yes for this one call, not a Yes that also allows later calls. */
const APPROVE_ROW = 'Yes';
/** How a row that refuses the call begins, as gxserver tells one (`permission_prompt_row_denies`). */
const DENY_ROW_PREFIX = 'No';

/** The row's index when the answer the screen card sends for it is the screen choice naming this notice; else null. */
function screenChoice(row: unknown, detectedAt: string): number | null {
  const index = num(row, 'index');
  const answer = obj(obj(row)?.answer);
  const named =
    str(answer, 'kind') === 'terminalChoice' &&
    num(answer, 'choiceIndex') === index &&
    str(answer, 'noticeDetectedAt') === detectedAt;
  return index !== null && named ? index : null;
}

/** The screen card's Yes and No rows, when it is Claude Code's permission prompt and each is exactly one row. */
function screenRows(document: ApprovalDocument): ScreenRows | null {
  const notice = obj(document.terminalNotice);
  if (document.noticeVisible !== true || str(notice, 'kind') !== 'permissionPrompt') return null;
  const detectedAt = str(notice, 'detectedAt');
  if (detectedAt.length === 0) return null;
  const rows = arr(notice?.choices);
  const approve = rows.filter((row) => str(row, 'label') === APPROVE_ROW);
  const deny = rows.filter((row) => str(row, 'label').startsWith(DENY_ROW_PREFIX));
  if (approve.length !== 1 || deny.length !== 1) return null;
  const approveIndex = screenChoice(approve[0], detectedAt);
  const denyIndex = screenChoice(deny[0], detectedAt);
  if (approveIndex === null || denyIndex === null) return null;
  return { noticeDetectedAt: detectedAt, approve: approveIndex, deny: denyIndex };
}

/**
 * The hook's approval as the chat shows it (not restoring an answer), with the id of the call that asked: on its own
 * card, or on Claude Code's screen card that hides it (`screenRows`); null for anything else.
 */
export function shownApproval(document: ApprovalDocument | null): ShownApproval | null {
  if (document === null) return null;
  const card = document.questionCard;
  const prompt = obj(document.prompt);
  if (card === undefined || card.loading === true || str(prompt, 'kind') !== 'approval') return null;
  const requestId = str(prompt, 'toolUseId');
  if (requestId.length === 0) return null;
  const hook = { requestId, tool: str(prompt, 'tool'), command: str(prompt, 'summary') };
  if (card.visible === true) return { ...hook, busy: card.busy, screen: null };
  const screen = screenRows(document);
  if (screen === null) return null;
  // Held as the screen card itself is held (the chat's notice card): while an answer to it is on its way.
  return { ...hook, busy: card.busy || document.approvalPending?.card === 'notice', screen };
}

/**
 * Whether Approve and Deny may answer the shown approval with exact buttons (the computer's gxserver binding named
 * answers aside): not while an answer is on its way, only with the command the card shows, and on the screen card only
 * with the hook's tool beside it.
 */
export function answersExactly(shown: ShownApproval): boolean {
  return !shown.busy && shown.command.length > 0 && (shown.screen === null || shown.tool.length > 0);
}

/** The request the widgets and the Live Activity get for a chat's document; null when it has none. */
export function approvalFromDocument(
  document: ApprovalDocument | null,
  bindsNamedAnswers: boolean,
): LiveActivityApproval | null {
  const shown = shownApproval(document);
  if (shown === null) return null;
  const answerable = bindsNamedAnswers && answersExactly(shown);
  return answerable
    ? { requestId: shown.requestId, command: shown.command, answerable }
    : { requestId: shown.requestId, answerable };
}

/** A session that waits for an approval, on the computer it runs on. */
export type ApprovalWait = {
  machine: MachineConnectionTarget;
  projectId: string;
  sessionId: string;
  /** Since when it waits (epoch ms); null when its computer sends no time. */
  since: number | null;
};

/**
 * The sessions whose row says "Needs you" (`boardStatusOf`), on computers the app can reach (`machineTarget`), the
 * one waiting longest first and those without a time last.
 */
export function approvalWaits(
  sources: readonly ActivitySource[],
  machineTarget: (machineId: string) => MachineConnectionTarget | null,
): ApprovalWait[] {
  const waits: ApprovalWait[] = [];
  for (const source of sources) {
    const machine = machineTarget(source.machineId);
    if (machine === null) continue;
    for (const session of source.summary.sessions) {
      if (boardStatusOf(session, source.summary.capabilities) !== 'approval') continue;
      const since = Date.parse(session.attentionEnteredAt);
      waits.push({
        machine,
        projectId: session.projectId,
        sessionId: session.sessionId,
        since: Number.isNaN(since) ? null : since,
      });
    }
  }
  return waits
    .map((wait, index) => ({ wait, index }))
    .sort((a, b) => {
      const left = a.wait.since ?? Number.POSITIVE_INFINITY;
      const right = b.wait.since ?? Number.POSITIVE_INFINITY;
      return left === right ? a.index - b.index : left - right;
    })
    .map(({ wait }) => wait);
}

/** A held chat as the source reads it (`RustChatHost`). */
export type ApprovalChat = {
  getState(): { document: ApprovalDocument | null };
  subscribe(listener: () => void): () => void;
};

export type ApprovalHolderDeps = {
  /** Holds a session's chat until `release` (`acquireRustChatHost`). */
  acquire(wait: ApprovalWait): { host: ApprovalChat; release: () => void };
  /** Whether the computer's gxserver refuses an answer meant for another card (`gxserverBindsNamedAnswers`). */
  bindsNamedAnswers(machineId: string): boolean;
  /** The requests changed. */
  onChange(): void;
};

export type ApprovalHolder = {
  /** Holds the chats of the first `MAX_HELD_APPROVAL_CHATS` of `waits` and lets every other one go. */
  sync(waits: readonly ApprovalWait[]): void;
  /** The requests by `approvalKey`; a new map only when they changed. */
  approvals(): ApprovalSource;
};

export function createApprovalHolder(deps: ApprovalHolderDeps): ApprovalHolder {
  /** By `approvalKey`: the chat held, which project it is of, and how to let it go. */
  const chats = new Map<string, { machineId: string; projectId: string; host: ApprovalChat; drop: () => void }>();
  let current: ApprovalSource = new Map();
  let shown = '[]';

  const recompute = (): void => {
    const next = new Map<string, LiveActivityApproval>();
    for (const [key, chat] of chats) {
      const approval = approvalFromDocument(chat.host.getState().document, deps.bindsNamedAnswers(chat.machineId));
      if (approval !== null) next.set(key, approval);
    }
    const text = JSON.stringify([...next]);
    if (text === shown) return;
    shown = text;
    current = next;
    deps.onChange();
  };

  const drop = (key: string): void => {
    chats.get(key)?.drop();
    chats.delete(key);
  };

  return {
    sync(waits) {
      const wanted = new Map(
        waits
          .slice(0, MAX_HELD_APPROVAL_CHATS)
          .map((wait) => [approvalKey(wait.machine.id, wait.sessionId), wait] as const),
      );
      for (const [key, chat] of [...chats]) {
        const wait = wanted.get(key);
        if (wait === undefined || wait.projectId !== chat.projectId) drop(key);
      }
      for (const [key, wait] of wanted) {
        if (chats.has(key)) continue;
        const { host, release } = deps.acquire(wait);
        const unsubscribe = host.subscribe(recompute);
        chats.set(key, {
          machineId: wait.machine.id,
          projectId: wait.projectId,
          host,
          drop: () => {
            unsubscribe();
            release();
          },
        });
      }
      recompute();
    },
    approvals: () => current,
  };
}
