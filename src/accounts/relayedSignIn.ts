/**
 * Sign in again on a coordinator's card of a thread whose saved account is signed out: the Accounts screen of the
 * computer that keeps the account, with its sign-in started. That is another computer than the coordinator's
 * (`serverId`) or the coordinator's own; its browser is never in front of the person holding this phone. The chat asks
 * for it as the host action `openAccountsSettings` (chat/native/NativeChatScreen.tsx), an item of the Inbox of every
 * project carries it on its answer (`signIn`).
 *
 * SEE-ALSO: `sign_in_of` in packages/gx-chat-core/src/extras/relayed_approvals.rs in the Ghostex repo,
 * apps/desktop/src/app/gx_store/inbox/sign_in.rs (the desktop's Inbox).
 */

import { navigationRef } from '../app/deepLinks';
import { str } from '../chat/native/cards/json';
import { InboxCopy } from '../copy';
import type { InboxItem } from '../inbox/list';
import { noteOnInboxItem } from '../inbox/store';
import { machineIdOfServer } from '../machines/computerIcons';
import { machineDisplayLabel } from '../machines/store';
import { machineRecordFor } from '../screens/terminal-screen/session-lookups';

/** Opens the accounts `signIn` names, for a chat on `chatMachineId`; false when this phone can't. */
export function openAccountsOfThread(chatMachineId: string, signIn: unknown): boolean {
  const serverId = str(signIn, 'serverId');
  const machine = machineRecordFor(serverId.length > 0 ? machineIdOfServer(serverId) : chatMachineId);
  if (machine === null || machine.disabled === true || !navigationRef.isReady()) return false;
  const accountId = str(signIn, 'accountId');
  navigationRef.navigate('Accounts', {
    machineId: machine.id,
    ...(accountId.length > 0 ? { reconnectAccountId: accountId } : {}),
  });
  return true;
}

/**
 * Whether `command` is an item's Sign in again, which is opened here and never sent: the item stays in the Inbox until
 * its thread goes on, and says where to sign in when this phone can't open that computer's accounts.
 */
export function inboxAnswerSignsIn({ machineId }: { machineId: string }, item: InboxItem, command: unknown): boolean {
  const signIn = item.answers?.find((answer) => answer.command === command)?.signIn;
  if (signIn === undefined) return false;
  if (openAccountsOfThread(machineId, signIn)) {
    noteOnInboxItem(machineId, item, null);
    return true;
  }
  const own = str(signIn, 'serverId').length === 0 ? machineRecordFor(machineId) : null;
  const computer = own === null ? str(signIn, 'computer') : machineDisplayLabel(own);
  noteOnInboxItem(machineId, item, InboxCopy.signInThere(computer));
  return true;
}
