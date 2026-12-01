/**
 * Sends an Approve or Deny tapped on a widget or the Live Activity (`GhostexAnswerIntent`, handed over by the native
 * module's `onAnswer` event) through the session's chat, as the app's own approval card does, and says whether
 * gxserver took it.
 *
 * - Nothing is sent from a locked phone, nor to a computer whose gxserver does not refuse an answer naming a card it
 *   no longer shows (`gxserverBindsNamedAnswers`).
 * - The chat must show exactly the tapped request: the hook's approval card with the tapped `toolUseId`, not sending
 *   an answer of its own, with its command text. Any other card, also one that replaced it between the tap and now,
 *   is left unanswered.
 * - The answer names its card (`toolUseId`, tool and command), on Approve and on Deny, so gxserver refuses it when the
 *   session asks something else by the time it arrives.
 * - It counts as sent only on gxserver's successful reply to that answer call. The chat hides its card the moment
 *   the answer goes out and brings it back on a refusal, so a hidden card proves nothing. A refusal, no reply within
 *   the time, or a chat that cannot be reached is "not sent". A call gxserver never answered (a restart, a dropped
 *   connection) is sent again by the chat core under the same `sendRequestId`; its reply within the time still counts.
 *
 * The time: the intent that waits for this runs under iOS's limit for an App Intent (about 30 s), and the native side
 * gives up after 20 s (`GhostexAnswerRelay.timeout`); the chat's card and gxserver's reply together stay below it.
 *
 * Kept free of React Native so the rules are testable under `bun test`; `widgets.ts` wires it to the native module.
 */

import type { WidgetAnswerEvent } from '../../modules/ghostex-widgets/src/GhostexWidgets';
import type { UserAction } from '../chat/rust/actions';
import type { RpcAnswer } from '../chat/rust/transport';
import { shownApproval, type ApprovalChat, type ShownApproval } from './approvalSource';

/** How long the chat may take to show its card, from a chat started just now (its first read). */
export const CARD_WAIT_MS = 6_000;
/** How long gxserver may take to reply to the answer. */
export const REPLY_WAIT_MS = 12_000;

/** One tap, as the native module hands it over (`onAnswer`). */
export type WidgetAnswer = Omit<WidgetAnswerEvent, 'id'>;

export type NotSentReason = 'locked' | 'notAnswerable' | 'noChat' | 'noCard' | 'changed' | 'refused' | 'noReply';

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
  /** Holds the session's chat until `release` (the one the approval source holds, or a new one); null without one. */
  chatFor(machineId: string, sessionId: string): { host: AnswerChat; release: () => void } | null;
  bindsNamedAnswers(machineId: string): boolean;
  after: After;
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

/** gxserver's reply to the answer call naming `requestId` with `approvalSend`; listens from now on. */
function reply(chat: AnswerChat, after: After, requestId: string, approvalSend: string): Promise<AnswerOutcome> {
  const { promise, resolve } = Promise.withResolvers<AnswerOutcome>();
  const finish = (result: AnswerOutcome): void => {
    unsubscribe();
    cancel();
    resolve(result);
  };
  const unsubscribe = chat.onRpcAnswer((method, params, answer) => {
    if (
      method !== 'answerSessionChatPrompt' ||
      params.kind !== 'approval' ||
      params.toolUseId !== requestId ||
      params.approvalSend !== approvalSend
    ) {
      return;
    }
    if (answer.error === null) finish({ sent: true });
    else if (!unanswered(answer)) finish(notSent('refused'));
  });
  const cancel = after(REPLY_WAIT_MS, () => finish(notSent('noReply')));
  return promise;
}

export function createAnswerTransport(deps: AnswerTransportDeps) {
  return {
    async answer(tap: WidgetAnswer): Promise<AnswerOutcome> {
      if (!tap.unlocked) return notSent('locked');
      if (!deps.bindsNamedAnswers(tap.machineId)) return notSent('notAnswerable');
      const chat = deps.chatFor(tap.machineId, tap.sessionId);
      if (chat === null) return notSent('noChat');
      try {
        if ((await shownCard(chat.host, deps.after, CARD_WAIT_MS)) === null) return notSent('noCard');
        // Read at the moment of sending: the card may have changed since it first showed.
        const now = shownApproval(chat.host.getState().document);
        if (now === null || now.requestId !== tap.requestId || now.busy || now.command.length === 0) {
          return notSent('changed');
        }
        const approvalSend = tap.decision === 'approve' ? '1' : '';
        const outcome = reply(chat.host, deps.after, tap.requestId, approvalSend);
        chat.host.dispatch({
          type: 'answer',
          answer: {
            kind: 'approval',
            approvalSend,
            toolUseId: now.requestId,
            promptTool: now.tool,
            promptSummary: now.command,
          },
        });
        return await outcome;
      } finally {
        chat.release();
      }
    },
  };
}
