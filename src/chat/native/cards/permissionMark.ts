import { SidebarPalette } from '../../../theme/palette';
import { isTrue, str } from './json';
import type { JsonRecord } from './json';

/**
 * The red mark of a row that asks for permission: a lock for a secret, the shield for everything an agent wants to be
 * allowed (its own approval, a thread's, and what only the user may allow, such as a step Autopilot held); null for
 * every other row. The rows and the cards they open share it, so both say the same (desktop
 * native_chat/work_cards/look.rs `row_mark`).
 */
export function permissionMark(row: JsonRecord): { name: 'lock' | 'shield-alert'; color: string } | null {
  const color = SidebarPalette.ROW_APPROVAL;
  const kind = str(row, 'kind');
  if (kind === 'secret') return { name: 'lock', color };
  if (kind === 'approval' || kind === 'ownerAsk') return { name: 'shield-alert', color };
  if (kind !== 'threadWait') return null;
  const wait = str(row, 'waitKind');
  if (wait === 'secret') return { name: 'lock', color };
  if (wait === 'approval') return { name: 'shield-alert', color };
  return wait !== 'signIn' && wait !== 'usageLimit' && isTrue(row, 'needsApproval') ? { name: 'shield-alert', color } : null;
}
