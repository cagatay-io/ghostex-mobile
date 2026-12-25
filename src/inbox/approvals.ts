/**
 * The items a computer takes an answer for only from its owner's own devices (a higher daily limit of the cloud
 * boxes): their answers go the way of the Approvals screen's buttons, at once and without an Undo.
 *
 * SEE-ALSO: in the main repo, server/src/inbox_list/approvals.rs (the rows, with the user's decision) and
 * apps/desktop/src/app/gx_store/inbox/approvals.rs (the desktop's copy).
 */

import type { MachineConnectionTarget } from '../machines/credentials';
import type { ApprovalRequest } from '../security/approvalPayload';
import { approveRequest, denyRequest } from '../security/approvals';

type OwnerAnswer = { approve: boolean; choice?: string };

/** What `command` answers, when it is one of these. */
export function ownerAnswer(command: unknown): OwnerAnswer | null {
  if (typeof command !== 'object' || command === null) return null;
  const { type, approve, choice } = command as Record<string, unknown>;
  if (type !== 'approvalRequest') return null;
  return { approve: approve === true, ...(typeof choice === 'string' ? { choice } : {}) };
}

/** Throws with why it was not taken. */
export async function giveOwnerAnswer(
  machine: MachineConnectionTarget,
  request: ApprovalRequest,
  { approve, choice }: OwnerAnswer,
): Promise<void> {
  if (approve) await approveRequest(machine, request, undefined, choice);
  else await denyRequest(machine, request.id);
}
