/**
 * A Claude account's one-year token for the user's computers without a screen: gxserver's `longToken…` operations of
 * `agentAccounts` on the computer that made it.
 *
 * SEE-ALSO: packages/gx-protocol/src/long_token.rs (the shapes),
 * apps/desktop/src/app/window/settings_modal/tabs/accounts/long_token.rs (the same section on the desktop).
 */

import { arr, isTrue, obj, str } from '../chat/native/composer/json';
import { sessionChatRpc } from '../chat/rust/transport';
import type { MachineConnectionTarget } from '../machines/credentials';

/** A change waits up to 12 seconds for the other computer's answer. */
const TIMEOUT_MS = 40_000;
/** The computer tries a pasted token with Claude, for at most 45 seconds. */
const PASTE_TIMEOUT_MS = 75_000;

export type LongTokenComputer = {
  readonly serverId: string;
  readonly name: string;
  readonly allowed: boolean;
  /** Something is still on its way to a computer that can be reached. */
  readonly pending: boolean;
  readonly removing: boolean;
  /** A sentence the user reads, or ''. */
  readonly detail: string;
};

export type LongToken = {
  /** `none`, `waiting`, `ready`, `ended` or `error`. */
  readonly state: string;
  /** RFC 3339, or '' for a pasted token whose day the user didn't know. So is `endsAt`. */
  readonly madeAt: string;
  /** RFC 3339: when it was pasted, or '' for a token Ghostex made. */
  readonly addedAt: string;
  readonly endsAt: string;
  readonly detail: string;
  readonly boxes: boolean;
  /** It may take over when the account's sign-in ends. `null`: the computer's Ghostex is too old for it. */
  readonly nightCover: boolean | null;
  readonly computers: readonly LongTokenComputer[];
};

export type LongTokenChange =
  | { operation: 'longTokens' }
  | { operation: 'longTokenCancel' | 'longTokenEnd'; id: string }
  /** A token the user already has; `madeOn` is "2026-05-03" or ''. */
  | { operation: 'longTokenPaste'; id: string; token: string; madeOn: string }
  | { operation: 'longTokenComputer'; id: string; serverId: string; allowed: boolean }
  | { operation: 'longTokenNightCover'; id: string; allowed: boolean };

function computer(row: unknown): LongTokenComputer {
  const state = str(row, 'state');
  return {
    serverId: str(row, 'serverId'),
    name: str(row, 'name'),
    allowed: isTrue(row, 'allowed'),
    pending: isTrue(row, 'connected') && (state === 'waiting' || state === 'removing'),
    removing: state === 'removing',
    detail: str(row, 'detail'),
  };
}

/** Runs `change` and answers the account's token. `null`: the computer is too old or doesn't know the account. */
export async function longToken(
  machine: MachineConnectionTarget,
  accountId: string,
  change: LongTokenChange,
): Promise<{ ok: true; token: LongToken | null } | { ok: false; message: string }> {
  const answer = await sessionChatRpc(
    machine,
    'agentAccounts',
    change,
    change.operation === 'longTokenPaste' ? PASTE_TIMEOUT_MS : TIMEOUT_MS,
  );
  if (answer.error !== null) return { ok: false, message: answer.error.message };
  const row = arr(obj(answer.result)?.longTokens).find((entry) => str(entry, 'accountId') === accountId);
  if (row === undefined) return { ok: true, token: null };
  return {
    ok: true,
    token: {
      state: str(row, 'state'),
      madeAt: str(row, 'madeAt'),
      addedAt: str(row, 'addedAt'),
      endsAt: str(row, 'endsAt'),
      detail: str(row, 'detail'),
      boxes: isTrue(row, 'boxes'),
      nightCover: typeof obj(row)?.nightCover === 'boolean' ? isTrue(row, 'nightCover') : null,
      computers: arr(obj(row)?.computers).map(computer),
    },
  };
}
