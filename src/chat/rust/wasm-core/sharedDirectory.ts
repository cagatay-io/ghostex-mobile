/**
 * The session list every chat's core is given (`sessionDirectoryChanged`), kept once in the page the cores run in.
 *
 * CDXC:SessionChat 2026-12-26 WHY: each chat was sent the whole list as it opened and again on every change to any
 * session, though only a few of it change at a time. With 3,500 sessions that was 1.5 MB written, carried over and read
 * back before a tapped chat could draw anything, and again for every open chat each time an agent somewhere started or
 * stopped. The page now holds the list, gets only the sessions that changed, and builds the event from its own copy.
 */

import type { ChatKnownSession } from '../core-types';
import { currentSessionDirectory, sameKnownSession } from '../sessionDirectory';
import { wasmCoreBridge } from './bridge';
import { SHARED_DIRECTORY, scriptLiteral } from './bridgeEncoding';

const INSTALL = `${SHARED_DIRECTORY.holder}={held:new Map(),text:null,set:function(changes){for(var i=0;i<changes.length;i++){var c=changes[i];if(c[1]===null)this.held.delete(c[0]);else this.held.set(c[0],c[1]);}this.text=null;},event:function(){if(this.text===null)this.text=JSON.stringify({type:'sessionDirectoryChanged',sessions:Array.from(this.held.values())});return this.text;}};`;
/** After the page started, once the start's own work is done, so the first chat finds the list there. */
const AHEAD_MS = 2_000;

type Posted = { id: number; session: ChatKnownSession };

let page: number | null = null;
let posted = new Map<string, Posted>();
let last: readonly ChatKnownSession[] | null = null;
let nextId = 1;

const keyOf = (session: ChatKnownSession): string =>
  `${session.globalRef}|${session.computer}|${session.projectId}|${session.sessionId}`;

/** Brings the page's copy up to date; nothing while no page is ready. */
export function postSessionDirectory(): void {
  const current = wasmCoreBridge.currentPage();
  if (current === null) return;
  const sessions = currentSessionDirectory();
  const fresh = current !== page;
  if (!fresh && sessions === last) return;
  if (fresh) posted = new Map();
  const next = new Map<string, Posted>();
  const changes: [number, ChatKnownSession | null][] = [];
  for (const session of sessions) {
    let key = keyOf(session);
    // Two computers of one name.
    while (next.has(key)) key += '+';
    const held = posted.get(key);
    if (held === undefined || !sameKnownSession(held.session, session)) {
      const id = held?.id ?? nextId++;
      changes.push([id, session]);
      next.set(key, { id, session });
    } else {
      next.set(key, held);
    }
  }
  for (const [key, { id }] of posted) if (!next.has(key)) changes.push([id, null]);
  if (fresh || changes.length > 0) {
    wasmCoreBridge.run(`${fresh ? INSTALL : ''}${SHARED_DIRECTORY.holder}.set(${scriptLiteral(changes)})`);
  }
  page = current;
  posted = next;
  last = sessions;
}

wasmCoreBridge.subscribeReady(() => {
  setTimeout(postSessionDirectory, AHEAD_MS);
});
