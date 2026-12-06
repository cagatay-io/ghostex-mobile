/**
 * The Connections sheet's problem groups: computers with the same problem share one box that names the problem and
 * its fix once. No React Native imports.
 *
 * CDXC:RemoteMachines 2026-12-06 DECISION:
 * User (Q616, "Grouped by problem" picked over calmer cards and a one-row-open list): the sheet groups computers by
 * problem, says each problem in a few words and one sentence on what to do (the same problem always reads the same),
 * with one Retry all per group, a slim row per computer and the computers that are fine in a quiet list below.
 */

import { FailureCopy } from '../../copy';
import type { ConnectionEntry } from './useConnectionEntries';

export type ProblemKind =
  | 'tailscaleOff'
  | 'busy'
  | 'notAnswering'
  | 'dropped'
  | 'sshOff'
  | 'password'
  | 'needsPassword'
  | 'hostKey'
  | 'ghostexNotRunning'
  | 'other'
  | 'slow';

export type ProblemGroup = {
  kind: ProblemKind;
  entries: ConnectionEntry[];
  /** For `other`: the computer's own message, which every computer in the group shares. */
  reason: string | null;
};

/**
 * What a computer's problem is, from the message its list read left (the same `FailureCopy` text the read chose), or
 * null when it has none. Out of channels wins over a slow or failed link (its button is Reset connection), except when
 * Tailscale is off on this phone.
 */
export function problemKind(entry: ConnectionEntry): ProblemKind | null {
  if (entry.status === 'failed' && entry.tailscaleOff) return 'tailscaleOff';
  if (entry.busy) return 'busy';
  if (entry.status === 'slow') return 'slow';
  if (entry.status !== 'failed') return null;
  switch (entry.reason) {
    case FailureCopy.timedOut:
    case FailureCopy.unreachable:
      return 'notAnswering';
    case FailureCopy.tailscaleOff:
      return 'tailscaleOff';
    case FailureCopy.connectionDropped:
      return 'dropped';
    case FailureCopy.refused:
      return 'sshOff';
    case FailureCopy.permissionDeniedWithPassword:
      return 'password';
    case FailureCopy.permissionDeniedWithoutPassword:
      return 'needsPassword';
    case FailureCopy.hostKey:
      return 'hostKey';
    case FailureCopy.ghostexNotRunning:
    case FailureCopy.ghostexNotAnswering:
      return 'ghostexNotRunning';
    default:
      return 'other';
  }
}

/** The problem groups in the order their first computer comes (`entries` sorted problems first), and the rest. */
export function groupConnectionEntries(entries: readonly ConnectionEntry[]): {
  groups: ProblemGroup[];
  fine: ConnectionEntry[];
} {
  const groups = new Map<string, ProblemGroup>();
  const fine: ConnectionEntry[] = [];
  for (const entry of entries) {
    const kind = problemKind(entry);
    if (kind === null) {
      fine.push(entry);
      continue;
    }
    const reason = kind === 'other' ? (entry.reason ?? '') : null;
    const key = kind === 'other' ? `other:${reason}` : kind;
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { kind, entries: [entry], reason });
    else group.entries.push(entry);
  }
  return { groups: [...groups.values()], fine };
}
