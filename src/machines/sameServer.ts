/**
 * Which saved entries lead to one and the same computer, told by the chats they list, and which of them to go by.
 *
 * CDXC:RemoteMachines 2026-12-28 WHY:
 * User: "I'm seeing sometimes doubling, like it's showing double". Their phone held one computer twice: an older entry
 * they had typed in, with a password, next to the one that came with "use all your computers". Both signed in over
 * Tailscale under different spellings of its address, so no address or Easy Connect key matched (computerIdentity.ts),
 * and the one list of every computer drew each chat once per entry. A chat's ref names its computer, project and chat,
 * so two lists that hold the same ref are one computer's. A computer's bare id is no proof: it is only two characters.
 *
 * No React Native imports: `bun test` runs this file directly.
 */

import type { GhostexMobileSummary } from '../contract/mobileSummary';
import type { MachineRecord } from './store';

/** What one entry's list says, as the inventory store holds it. */
export type EntryList = {
  summary: GhostexMobileSummary | null;
  lastError: string | null;
  fromCache?: boolean;
  /** When it was read from the computer, or saved on this phone. */
  loadedAt?: number | null;
  cachedAt?: number | null;
};

type OwnChats = { serverId: string; refs: ReadonlySet<string> };

const read = new WeakMap<GhostexMobileSummary, OwnChats>();
const serverOf = (ref: string): string => ref.slice(0, Math.max(0, ref.indexOf(':')));

function ownChats(summary: GhostexMobileSummary): OwnChats {
  let own = read.get(summary);
  if (own === undefined) {
    const refs = summary.sessions.map((session) => session.globalRef).filter((ref) => serverOf(ref).length > 0);
    const serverId = refs.length === 0 ? '' : serverOf(refs[0]!);
    own = { serverId, refs: new Set(refs.filter((ref) => serverOf(ref) === serverId)) };
    read.set(summary, own);
  }
  return own;
}

/** The id a computer's chats start with (`S1u`), or null while its list has none. */
export function serverIdOfList(summary: GhostexMobileSummary | null | undefined): string | null {
  return summary == null ? null : ownChats(summary).serverId || null;
}

/** Whether two lists are one computer's: they hold a chat in common. */
export function listsOfOneComputer(
  a: GhostexMobileSummary | null | undefined,
  b: GhostexMobileSummary | null | undefined,
): boolean {
  if (a == null || b == null) return false;
  if (a === b) return true;
  const [mine, theirs] = [ownChats(a), ownChats(b)];
  if (mine.serverId.length === 0 || mine.serverId !== theirs.serverId) return false;
  const [few, many] = mine.refs.size <= theirs.refs.size ? [mine.refs, theirs.refs] : [theirs.refs, mine.refs];
  for (const ref of few) if (many.has(ref)) return true;
  return false;
}

/** Whether the entry's list is there and its computer answers. */
export const answers = (list: EntryList | undefined): boolean =>
  list !== undefined && list.summary !== null && list.lastError === null && list.fromCache !== true;

/**
 * `machines` with one entry per computer, in their order: of several that lead to one, the one that answers; when more do,
 * the first of `prefer` (the open chat's, the selected one), then the first; when none does, the one read last. The same
 * array while there is nothing to leave out.
 */
export function oneEntryPerComputer(
  machines: readonly MachineRecord[],
  lists: Readonly<Record<string, EntryList>>,
  prefer: readonly (string | null | undefined)[] = [],
): MachineRecord[] {
  const place = (id: string): number => (prefer.includes(id) ? prefer.indexOf(id) : prefer.length);
  const readAt = (id: string): number => lists[id]?.loadedAt ?? lists[id]?.cachedAt ?? 0;
  const goesBefore = (a: string, b: string): boolean => {
    const [first, second] = [answers(lists[a]), answers(lists[b])];
    if (first !== second) return first;
    return first ? place(a) < place(b) : readAt(a) > readAt(b);
  };
  const shown: MachineRecord[] = [];
  for (const machine of machines) {
    const at = shown.findIndex(({ id }) => listsOfOneComputer(lists[id]?.summary, lists[machine.id]?.summary));
    if (at < 0) shown.push(machine);
    else if (goesBefore(machine.id, shown[at]!.id)) shown[at] = machine;
  }
  return shown.length === machines.length ? (machines as MachineRecord[]) : shown;
}

/** By the entry hidden at a start as another one's double, the one kept (sameServerHeal.ts). */
const kept = new Map<string, string>();

export function setHiddenDoubles(hidden: Readonly<Record<string, string>>): void {
  kept.clear();
  for (const [hide, keep] of Object.entries(hidden)) kept.set(hide, keep);
}

/** The entry kept in place of the hidden entry `id`, if it is one. */
export const keptEntryOf = (id: string): string | null => kept.get(id) ?? null;

/** The entries hidden in favour of `id`. */
export const hiddenDoublesOf = (id: string): string[] =>
  [...kept].flatMap(([hide, keep]) => (keep === id ? [hide] : []));

/**
 * Of two entries that both answer for one computer, the one to keep and the one to hide; null leaves both. `anywhere`:
 * whether an entry gets there from any network.
 *
 * An entry that only works on the home network is never the one kept. Two Easy Connect entries are told apart by their
 * keys (computerIdentity.ts), and of an SSH and an Easy Connect one the SSH one stays, which takes the other's way over.
 */
export function entryToHide(
  a: MachineRecord,
  b: MachineRecord,
  anywhere: (machine: MachineRecord) => boolean,
): { keep: MachineRecord; hide: MachineRecord } | null {
  const easy = [a, b].filter((machine) => machine.transport === 'tailcat').length;
  if (easy === 2) return null;
  if (easy === 1) return a.transport === 'tailcat' ? { keep: b, hide: a } : { keep: a, hide: b };
  const rank = (machine: MachineRecord): number =>
    (anywhere(machine) ? 2 : 0) + (machine.deviceId !== undefined ? 1 : 0);
  const keep = rank(b) > rank(a) ? b : a;
  return anywhere(keep) ? { keep, hide: keep === a ? b : a } : null;
}
