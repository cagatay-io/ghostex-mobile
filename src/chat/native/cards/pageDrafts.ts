/**
 * What a page in the page sheet had typed but not yet saved on its computer when it had to go: the
 * sheet closed, the page moved to a new phone port, or the app went to the background. The phone keeps
 * it in its own storage, so it outlasts the app being closed, and posts it to the page's
 * `/visual/<id>/draft` route as soon as it can (right away, when the link to that computer comes back,
 * or when that page opens again, before it loads), so the page opens with it.
 *
 * CDXC:SessionChat 2026-10-26 WHY:
 * The user typed answers to every question of a page on the phone over Tailscale while the link
 * reconnected; the page's drafts could not land, Send said "Failed to fetch", and closing the page
 * lost the text. The page keeps retrying its drafts and send itself (server/src/visual_pages/theme.rs)
 * and the forward keeps its phone port (GhostexPortForward.kt), but a page that is closed while the
 * link is down takes its unsaved text with it, since its WebView goes and a page has no storage of its
 * own; this is where that text waits.
 *
 * CDXC:SessionChat 2026-12-05 DECISION:
 * User approved Q549 A: the phone keeps a page's unsaved notes after the app closes. Each kept draft
 * is saved in the phone's storage (one key per page) with the time of its last edit (`__pendingAt()`),
 * read back when the app starts, and sent when the link to its computer is back or the page opens
 * again; the edit time lets gxserver keep a later edit made elsewhere instead of this older copy
 * (store.rs `store_draft`). A page from a gxserver without `__pendingAt` gets the time it was read,
 * which is never earlier than its edit. JavaScript only, so it ships over the air.
 * SEE-ALSO: apps/desktop/src/app/window/visual_page_modal/kept_draft.rs (the desktop keeps the same
 * draft on its disk).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { GhostexNative } from '../../../../modules/ghostex-native/src';
import type { MachineConnectionTarget } from '../../../machines/credentials';
import { openComputerForward, type ComputerAddress } from '../../../webPreview/machineLinks';
import { localPreviewUrl } from '../../../webPreview/urls';

type UnsavedDraft = {
  machine: MachineConnectionTarget;
  page: ComputerAddress;
  pageId: string;
  draft: Record<string, unknown>;
  /** Milliseconds since the epoch of the edit the draft ends with. */
  editedAt: number;
};

/** One storage key per page, so a long draft never shares a value with another page's. */
const STORAGE_PREFIX = 'ghostex.pageDrafts.unsaved.';

const unsavedDrafts = new Map<string, UnsavedDraft>();

const draftKey = (machineId: string, pageId: string): string => `${machineId}\u0000${pageId}`;
const storageKey = (machineId: string, pageId: string): string =>
  `${STORAGE_PREFIX}${encodeURIComponent(machineId)}.${pageId}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function draftFromValue(value: unknown): UnsavedDraft | null {
  if (!isRecord(value) || !isRecord(value.machine) || !isRecord(value.page) || !isRecord(value.draft)) return null;
  const { machine, page } = value;
  if (typeof machine.id !== 'string' || typeof machine.host !== 'string' || typeof machine.username !== 'string')
    return null;
  if (typeof machine.port !== 'number' || typeof page.remotePort !== 'number') return null;
  if ((page.scheme !== 'http' && page.scheme !== 'https') || typeof page.host !== 'string') return null;
  if (typeof page.path !== 'string' || typeof value.pageId !== 'string') return null;
  return {
    machine: machine as MachineConnectionTarget,
    page: page as ComputerAddress,
    pageId: value.pageId,
    draft: value.draft,
    editedAt: typeof value.editedAt === 'number' ? value.editedAt : Date.now(),
  };
}

/** The drafts kept before this app run, read once; a draft kept since then is newer and stays. */
const loaded: Promise<void> = (async () => {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(STORAGE_PREFIX));
    for (const [, raw] of await AsyncStorage.multiGet(keys)) {
      if (raw === null) continue;
      const entry = draftFromValue(JSON.parse(raw));
      if (entry === null) continue;
      const key = draftKey(entry.machine.id, entry.pageId);
      if (!unsavedDrafts.has(key)) unsavedDrafts.set(key, entry);
    }
  } catch {
    // Unreadable storage has no drafts to give back.
  }
})();

function store(entry: UnsavedDraft): void {
  void AsyncStorage.setItem(storageKey(entry.machine.id, entry.pageId), JSON.stringify(entry)).catch(() => undefined);
}

function forget(machineId: string, pageId: string): void {
  void AsyncStorage.removeItem(storageKey(machineId, pageId)).catch(() => undefined);
}

/**
 * Keeps the draft a page could not save, replacing an older one for the same page. `editedAt` is the
 * page's own edit time (`ghostex.__pendingAt()`), or `null` from a page whose gxserver has none.
 */
export function keepUnsavedDraft(
  machine: MachineConnectionTarget,
  page: ComputerAddress,
  pageId: string,
  draft: Record<string, unknown>,
  editedAt: number | null,
): void {
  const entry = { machine, page, pageId, draft, editedAt: editedAt ?? Date.now() };
  unsavedDrafts.set(draftKey(machine.id, pageId), entry);
  store(entry);
}

/**
 * Posts the kept draft of one page, if there is one. It is let go once gxserver answers anything but
 * a 5xx (stored, a later edit kept, or refused because the page was answered or is gone); a link that
 * is still down keeps it for the next try.
 */
export async function sendUnsavedDraft(machineId: string, pageId: string): Promise<void> {
  await loaded;
  const key = draftKey(machineId, pageId);
  const entry = unsavedDrafts.get(key);
  if (entry === undefined) return;
  try {
    const { localPort } = await openComputerForward(entry.machine, entry.page);
    const response = await fetch(localPreviewUrl(entry.page.scheme, localPort, `/visual/${entry.pageId}/draft`), {
      method: 'POST',
      body: JSON.stringify({ draft: entry.draft, editedAt: entry.editedAt }),
    });
    if (response.status >= 500) return;
    if (unsavedDrafts.get(key) === entry) {
      unsavedDrafts.delete(key);
      forget(machineId, pageId);
    }
  } catch {
    // The link is still down: the next connection, or opening the page again, sends it.
  }
}

GhostexNative.addListener('onConnectionState', (event) => {
  if (event.state !== 'connected') return;
  void loaded.then(() => {
    for (const entry of [...unsavedDrafts.values()]) {
      if (entry.machine.id === event.machineId) void sendUnsavedDraft(entry.machine.id, entry.pageId);
    }
  });
});
