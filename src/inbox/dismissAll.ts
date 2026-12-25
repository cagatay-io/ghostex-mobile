/**
 * Dismiss all pings in the Inbox of every project: of one project, or of all the projects shown. Each ping's own
 * Dismiss, behind one Undo; permissions and secrets stay, and the notice says how many and why.
 *
 * CDXC:Inbox 2026-12-25 WHY: unlike one answer, whose wait its computer keeps (`store.ts`), this waits here and nothing
 * is sent before its Undo is over: closing the app inside it dismisses nothing. It then goes out as single answers with
 * no wait, which every Ghostex with an Inbox takes.
 * SEE-ALSO: the user's decision and the same rules in the main repo's
 * apps/desktop/src/app/gx_store/inbox/dismiss_all.rs and packages/gx-chat-core/src/extras/inbox_dismiss_all.rs.
 */

import { clearToast, showToast } from '../components/common/appToast';
import { InboxCopy } from '../copy';
import { inboxItemKey, needsReply, type InboxEntry, type InboxItem, type InboxProject } from './list';
import { ALREADY_ANSWERED, comesBack, keepChanging, leaves, refreshInbox, UNDO_MS, useInboxStore, wasTaken } from './store';

type Stays = 'permission' | 'secret' | 'other';

/** Why a ping stays, by what it asks for; null for one that is dismissed. */
function stays({ kind, allows, dismiss }: InboxItem): Stays | null {
  if (kind === 'approval' || allows !== null) return 'permission';
  if (kind === 'secret') return 'secret';
  return dismiss === null ? 'other' : null;
}

export const canDismissAll = (projects: readonly InboxProject[]): boolean =>
  projects.some((project) => project.pings.some((item) => needsReply(item) && stays(item) === null));

type Copy = { project: InboxProject; key: string };

/** The projects' pings leave the list now, and are dismissed once the Undo is over. */
export function dismissAllPings(projects: readonly InboxProject[]): void {
  const pings = projects.flatMap((project) => project.pings.filter(needsReply).map((item) => ({ project, item })));
  const going = pings.filter(({ item }) => stays(item) === null);
  if (going.length === 0) return;
  const count = (why: Stays): number => pings.filter(({ item }) => stays(item) === why).length;
  // A row folded into a ping is one of its own once that ping is gone, and leaves with it.
  const copies: Copy[] = going.flatMap(({ project, item }) =>
    item.copyIds.map((id) => ({ project, key: inboxItemKey(project.machineId, { sessionId: item.sessionId, id }) })),
  );
  for (const { project, item } of going) {
    const { sessionId, offer, refused } = item;
    leaves(keyOf({ project, item }), {
      machineId: project.machineId,
      sessionId,
      asked: { offer, refused },
      taken: null,
      inChat: false,
    });
  }
  for (const { project, key } of copies) {
    leaves(key, { machineId: project.machineId, sessionId: '', asked: null, taken: null, inChat: false });
  }
  const timer = setTimeout(() => {
    for (const machineId of new Set(going.map(({ project }) => project.machineId))) {
      const here = ({ project }: { project: InboxProject }): boolean => project.machineId === machineId;
      void dismissOn(machineId, going.filter(here), copies.filter(here));
    }
  }, UNDO_MS);
  const toast = showToast(
    InboxCopy.pingsDismissed(going.length, count('permission'), count('secret'), count('other')),
    {
      durationMs: UNDO_MS,
      action: {
        label: InboxCopy.undo,
        onPress: () => {
          clearTimeout(timer);
          clearToast(toast);
          for (const entry of going) comesBack(keyOf(entry));
          for (const { key } of copies) comesBack(key);
        },
      },
    },
  );
}

const keyOf = ({ project, item }: InboxEntry): string => inboxItemKey(project.machineId, item);

/** The ping `key` as its computer lists it now, also while it is gone from the list here. */
function listed(machineId: string, key: string): InboxEntry | null {
  for (const project of useInboxStore.getState().projects[machineId] ?? []) {
    const item = project.pings.find((ping) => inboxItemKey(machineId, ping) === key);
    if (item !== undefined) return { project, item };
  }
  return null;
}

/**
 * Dismisses the pings on their computer, one after the other. One answered or changed meanwhile is refused there and is
 * simply what the list says it is now; only one that is still there as it was did not go.
 */
async function dismissOn(machineId: string, going: readonly InboxEntry[], copies: readonly Copy[]): Promise<void> {
  const queue = [...going];
  const folded = new Set(copies.map(({ key }) => key));
  const refused: InboxEntry[] = [];
  let why = '';
  for (;;) {
    let entry = queue.shift();
    if (entry === undefined) {
      const key = [...folded].find((copy) => listed(machineId, copy) !== null);
      const row = key === undefined ? null : listed(machineId, key);
      if (key === undefined || row === null || stays(row.item) !== null) break;
      folded.delete(key);
      entry = row;
    }
    const { project, item } = entry;
    const answer = await keepChanging(
      machineId,
      {
        op: 'answer',
        projectId: project.projectId,
        sessionId: item.sessionId,
        item: item.id,
        offer: item.offer,
        command: item.dismiss?.command,
        unlessAnswered: item.id,
        answerId: '',
        waitMs: 0,
      },
      () => true,
    );
    if (answer.ok || answer.message === ALREADY_ANSWERED) {
      wasTaken(keyOf(entry));
      continue;
    }
    if (answer.code === 'answeredElsewhere') {
      // The user's answer from another device waits out its Undo (server/src/server/held_answers.rs).
      comesBack(keyOf(entry));
      continue;
    }
    refused.push(entry);
    why = answer.message || InboxCopy.notReached;
    if (answer.code === 'unreachable') {
      why = InboxCopy.notReached;
      refused.push(...queue.splice(0));
      break;
    }
  }
  for (const key of folded) comesBack(key);
  if (refused.length === 0) return;
  for (const entry of refused) comesBack(keyOf(entry));
  await refreshInbox(machineId, true);
  const left = refused.filter((entry) => listed(machineId, keyOf(entry))?.item.offer === entry.item.offer);
  if (left.length > 0) showToast(why, { error: true, title: InboxCopy.pingsNotDismissed(left.length) });
}
