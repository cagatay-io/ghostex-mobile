/**
 * Sends an Approve or Deny tapped on a widget or the Live Activity (`GhostexAnswerIntent`, handed over by the native
 * module's `onAnswer` event) through the session's chat, as the app's own approval card does, and says whether
 * gxserver took it.
 *
 * - Nothing is sent from a locked phone, nor to a computer whose gxserver does not refuse an answer naming a card it
 *   no longer shows (`gxserverBindsNamedAnswers`).
 * - The chat must show exactly the tapped request: the hook's approval with the tapped `toolUseId` and the command the
 *   tapped card showed, not sending an answer of its own, on its own card or on Claude Code's screen card that stands
 *   in for it while asking that same command (`shownApproval`), read again at the moment of sending. Any other card,
 *   also one that replaced it between the tap and now or that asks another command under the same id, is left
 *   unanswered.
 * - The answer is the one the shown card sends. The hook's card names itself (`toolUseId`, tool and command), on
 *   Approve and on Deny, so gxserver refuses it when the session asks something else by the time it arrives. The
 *   screen card picks its Yes or No row (`terminalChoice`, `choiceIndex`) and names its notice (`noticeDetectedAt`),
 *   so gxserver answers only while that prompt still shows, from a fresh read of the screen, and refuses it otherwise
 *   instead of typing a key.
 * - It counts as sent only on gxserver's successful reply to that answer call. The chat hides its card the moment
 *   the answer goes out and brings it back on a refusal, so a hidden card proves nothing. A refusal, no reply within
 *   the time, or a chat that cannot be reached is "not sent". A call gxserver never answered (a restart, a dropped
 *   connection) is sent again by the chat core under the same `sendRequestId`; its reply within the time still counts.
 *
 * - A tap can start the app. Then the answer waits until the computer's version and session list are known, which it
 *   asks for itself: in the background nothing else reads the list. A "no" ends it at once, "not known yet" does not.
 *
 * The time: the intent that waits for this runs under iOS's limit for an App Intent (about 30 s), and the native side
 * gives up 20 s after it took the tap (`GhostexAnswerRelay.timeout`); all of this counts from that moment on and stays
 * below it (`SEND_WITHIN_MS`, `ANSWER_WITHIN_MS`).
 *
 * Kept free of React Native so the rules are testable under `bun test`; `widgets.ts` wires it to the native module.
 */

import type { WidgetAnswerEvent } from '../../modules/ghostex-widgets/src/GhostexWidgets';
import type { UserAction } from '../chat/rust/actions';
import type { RpcAnswer } from '../chat/rust/transport';
import {
  answersExactly,
  awaitsScreenCard,
  shownApproval,
  type ApprovalChat,
  type ApprovalWait,
  type ShownApproval,
} from './approvalSource';

/** How long the chat may take to show its card, from a chat started just now (its first read). */
export const CARD_WAIT_MS = 6_000;
/** How long gxserver may take to reply to the answer. */
export const REPLY_WAIT_MS = 12_000;
/** From the hand-over on: after this nothing goes out any more, whatever the answer still waited for. */
export const SEND_WITHIN_MS = 15_000;
/** From the hand-over on: the word on the answer comes by then, before the native side gives up. */
export const ANSWER_WITHIN_MS = 18_000;
/** How often an answer looks again for what the app has not read yet since its start. */
const LOOK_EVERY_MS = 100;

/** One tap, as the native module hands it over (`onAnswer`). */
export type WidgetAnswer = Omit<WidgetAnswerEvent, 'id'>;

export type NotSentReason =
  | 'locked'
  | 'notAnswerable'
  | 'noChat'
  | 'noCard'
  | 'changed'
  | 'refused'
  | 'noReply'
  /** The time to send was up before the app knew enough to send it. */
  | 'tooLate';

export type AnswerOutcome = { sent: true } | { sent: false; reason: NotSentReason };

/** A session's chat as the transport drives it (`RustChatHost`). */
export type AnswerChat = ApprovalChat & {
  dispatch(action: UserAction): void;
  /** Every gxserver reply to a call the chat's core made, with the call's method and fields. */
  onRpcAnswer(
    listener: (method: string, params: Readonly<Record<string, unknown>>, answer: RpcAnswer) => void,
  ): () => void;
};

/** Runs `run` after `ms` unless the returned cancel was called first. */
export type After = (ms: number, run: () => void) => () => void;

export type AnswerTransportDeps = {
  /**
   * The session's wait for an approval; null when it waits for none, `unread` while its computer's session list was not
   * read since the app started.
   */
  waitFor(machineId: string, sessionId: string): ApprovalWait | null | 'unread';
  /** Null while the computer's gxserver has not told its version since the app started. */
  bindsNamedAnswers(machineId: string): boolean | null;
  /** Reads the computer's session list now; false when the app does not know its computers yet. */
  readList(machineId: string): boolean;
  /** Holds the session's chat until `release` (the one the approval source holds, or a new one). */
  chatFor(wait: ApprovalWait): { host: AnswerChat; release: () => void };
  after: After;
  /** Epoch ms, the clock of `handedOverAt`. */
  now(): number;
};

const notSent = (reason: NotSentReason): AnswerOutcome => ({ sent: false, reason });

/** The chat's approval card once it shows one, or null when none shows within `ms`. */
function shownCard(chat: AnswerChat, after: After, ms: number): Promise<ShownApproval | null> {
  const now = shownApproval(chat.getState().document);
  if (now !== null) return Promise.resolve(now);
  const { promise, resolve } = Promise.withResolvers<ShownApproval | null>();
  const finish = (card: ShownApproval | null): void => {
    unsubscribe();
    cancel();
    resolve(card);
  };
  const unsubscribe = chat.subscribe(() => {
    const card = shownApproval(chat.getState().document);
    if (card !== null) finish(card);
  });
  const cancel = after(ms, () => finish(null));
  return promise;
}

/** Whether a call gxserver never answered (no code, or `unreachable`): the chat core sends it again. */
function unanswered(answer: RpcAnswer): boolean {
  const code = answer.error?.code;
  return answer.error !== null && (code === undefined || code === null || code === 'unreachable');
}

/** The answer the shown card sends for the tap, and how gxserver's reply to exactly that call is told. */
function answerFor(
  shown: ShownApproval,
  decision: WidgetAnswer['decision'],
): { answer: Record<string, string | number>; isCall: (params: Readonly<Record<string, unknown>>) => boolean } {
  if (shown.screen !== null) {
    const choiceIndex = decision === 'approve' ? shown.screen.approve : shown.screen.deny;
    const noticeDetectedAt = shown.screen.noticeDetectedAt;
    return {
      answer: { kind: 'terminalChoice', choiceIndex, noticeDetectedAt },
      isCall: (params) =>
        params.kind === 'terminalChoice' &&
        params.choiceIndex === choiceIndex &&
        params.noticeDetectedAt === noticeDetectedAt,
    };
  }
  const approvalSend = decision === 'approve' ? '1' : '';
  return {
    answer: {
      kind: 'approval',
      approvalSend,
      toolUseId: shown.requestId,
      promptTool: shown.tool,
      promptSummary: shown.command,
    },
    isCall: (params) =>
      params.kind === 'approval' && params.toolUseId === shown.requestId && params.approvalSend === approvalSend,
  };
}

/** gxserver's reply to the answer call `isCall` tells, for up to `ms`; listens from now on. */
function reply(
  chat: AnswerChat,
  after: After,
  ms: number,
  isCall: (params: Readonly<Record<string, unknown>>) => boolean,
): Promise<AnswerOutcome> {
  const { promise, resolve } = Promise.withResolvers<AnswerOutcome>();
  const finish = (result: AnswerOutcome): void => {
    unsubscribe();
    cancel();
    resolve(result);
  };
  const unsubscribe = chat.onRpcAnswer((method, params, answer) => {
    if (method !== 'answerSessionChatPrompt' || !isCall(params)) return;
    if (answer.error === null) finish({ sent: true });
    else if (!unanswered(answer)) finish(notSent('refused'));
  });
  const cancel = after(ms, () => finish(notSent('noReply')));
  return promise;
}

/**
 * The tapped session's wait for an approval once the app knows the computer's version and has read its session list, or
 * why nothing is sent.
 */
async function waitWhenKnown(
  deps: AnswerTransportDeps,
  tap: WidgetAnswer,
  sendBy: number,
): Promise<ApprovalWait | NotSentReason> {
  let asked = false;
  while (deps.now() < sendBy) {
    const binds = deps.bindsNamedAnswers(tap.machineId);
    if (binds === false) return 'notAnswerable';
    const wait = deps.waitFor(tap.machineId, tap.sessionId);
    if (wait === null) return 'noChat';
    if (wait === 'unread') asked ||= deps.readList(tap.machineId);
    else if (binds === true) return wait;
    await new Promise<void>((resolve) => void deps.after(LOOK_EVERY_MS, resolve));
  }
  return 'tooLate';
}

export function createAnswerTransport(deps: AnswerTransportDeps) {
  /** By request: the last tap. An earlier one still waiting for its card then sends nothing. */
  const lastTaps = new Map<string, WidgetAnswer>();
  return {
    /** `onWaiting`: the app knows that the session waits for an approval. */
    async answer(tap: WidgetAnswer, onWaiting?: () => void): Promise<AnswerOutcome> {
      if (!tap.unlocked) return notSent('locked');
      const sendBy = tap.handedOverAt + SEND_WITHIN_MS;
      const request = [tap.machineId, tap.sessionId, tap.requestId].join('\n');
      lastTaps.set(request, tap);
      let chat: ReturnType<AnswerTransportDeps['chatFor']> | null = null;
      try {
        const wait = await waitWhenKnown(deps, tap, sendBy);
        if (typeof wait === 'string') return notSent(wait);
        onWaiting?.();
        chat = deps.chatFor(wait);
        const shown = await shownCard(chat.host, deps.after, Math.min(CARD_WAIT_MS, sendBy - deps.now()));
        if (shown === null) return notSent('noCard');
        if (lastTaps.get(request) !== tap) return notSent('changed');
        // By the clock, not by a timer: iOS may have held the app back meanwhile.
        if (deps.now() >= sendBy) return notSent('tooLate');
        // Read at the moment of sending: the card may have changed since it first showed.
        const now = shownApproval(chat.host.getState().document);
        if (now === null || now.requestId !== tap.requestId || now.command !== tap.command || !answersExactly(now)) {
          return notSent('changed');
        }
        if (awaitsScreenCard(now)) return notSent('noCard');
        const { answer, isCall } = answerFor(now, tap.decision);
        const answerBy = tap.handedOverAt + ANSWER_WITHIN_MS;
        const outcome = reply(chat.host, deps.after, Math.min(REPLY_WAIT_MS, answerBy - deps.now()), isCall);
        chat.host.dispatch({ type: 'answer', answer });
        return await outcome;
      } finally {
        chat?.release();
        if (lastTaps.get(request) === tap) lastTaps.delete(request);
      }
    },
  };
}
