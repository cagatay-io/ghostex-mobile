/**
 * Snooze all in the Inbox of every project: a clock on Urgent, and on each project for the pings and the review items
 * under it, with the same in the project's ⋯. Every item's own Snooze, for the length picked.
 *
 * SEE-ALSO: the user's decision in the main repo's packages/gx-chat-core/src/extras/inbox_snooze_all.rs; the desktop's
 * twin is apps/desktop/src/app/gx_store/inbox/snooze_all.rs. It goes out at the tap, so the dots are gone at once, and
 * its Undo opens the items again.
 */

import { InboxCopy } from '../copy';
import type { InboxEntry, InboxItem } from './list';
import { takeMany } from './takeMany';

type Command = Record<string, unknown>;

/** The fields of a Snooze that say for how long (main repo packages/gx-protocol/src/snooze.rs). */
const LENGTH = ['hours', 'snoozeIndefinite', 'snoozeUntil'] as const;

/** The item's own Snooze; null for one that has none, or whose answer is on its way. */
function snoozeOf({ busy, snooze }: InboxItem): Command | null {
  const command = busy ? undefined : snooze.find((choice) => typeof choice.command === 'object')?.command;
  return command === undefined || command === null ? null : (command as Command);
}

export const snoozable = (entries: readonly InboxEntry[]): InboxEntry[] =>
  entries.filter(({ item }) => snoozeOf(item) !== null);

/** The rows of its sheet: any item's own lengths, whose picked one goes for all of them (`snoozeAll`). */
export const snoozeAllRows = (entries: readonly InboxEntry[]): Record<string, unknown>[] =>
  snoozable(entries)[0]?.item.snooze ?? [];

/** Snoozes `entries` for the length in `picked`, a command of `snoozeAllRows`. */
export function snoozeAll(entries: readonly InboxEntry[], picked: Command): void {
  const length = Object.fromEntries(LENGTH.filter((name) => picked[name] !== undefined).map((name) => [name, picked[name]]));
  const going = snoozable(entries);
  // An answer that was never sent waits for nobody.
  const stayed = entries.filter(({ item }) => !item.busy && item.kind !== 'savedAnswer').length - going.length;
  takeMany(going, {
    now: true,
    command: (item) => {
      const own = snoozeOf(item);
      if (own === null) return null;
      const kept = Object.entries(own).filter(([name]) => !(LENGTH as readonly string[]).includes(name));
      return { ...Object.fromEntries(kept), ...length };
    },
    words: InboxCopy.allSnoozed(going.length, stayed),
    failed: InboxCopy.notSnoozed,
  });
}
