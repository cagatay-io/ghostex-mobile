/**
 * One chat's core in the hidden WebView: a handle the page answered `new` with, and the calls the
 * host makes on it, all through {@link wasmCoreBridge}. The answers are the core's own JSON, parsed
 * once by the bridge.
 */

import type { ChatCoreBackend, HandledEvent } from '../core-backend';
import { ChatCoreError, type ChatCoreEffect } from '../core-types';
import type { ChatFrame } from '../document';
import { wasmCoreBridge } from './bridge';
import { SHARED_DIRECTORY } from './bridgeEncoding';
import { postSessionDirectory } from './sharedDirectory';

/** How long after a chat opened, or the page came up, the next chat's core is made: out of the way of what is drawn. */
const SPARE_DELAY_MS = 1_500;

/**
 * The next chat's core, made ahead.
 *
 * CDXC:SessionChat 2026-12-27 WHY: a tap's first question to the page goes through Android's main thread, which is busy
 * mounting the chat's screen just then: `new` alone was answered 0.4 to 1.3 s after it was asked, and everything a chat
 * shows waits for that answer. An empty core costs next to nothing to keep.
 */
let spare: Promise<number> | null = null;
let spareTimer: ReturnType<typeof setTimeout> | null = null;

async function newHandle(): Promise<number> {
  const value = await wasmCoreBridge.call({ op: 'new' });
  if (typeof value !== 'number') throw new ChatCoreError('unknown', 'The chat core answered no handle.');
  return value;
}

function makeSpareSoon(): void {
  if (spareTimer !== null) clearTimeout(spareTimer);
  spareTimer = setTimeout(() => {
    spareTimer = null;
    if (spare !== null || wasmCoreBridge.currentPage() === null) return;
    const made = newHandle();
    spare = made;
    made.catch(() => {
      if (spare === made) spare = null;
    });
  }, SPARE_DELAY_MS);
}

function takeHandle(): Promise<number> {
  const handle = spare ?? newHandle();
  spare = null;
  makeSpareSoon();
  return handle;
}

wasmCoreBridge.onLost(() => {
  spare = null;
});
wasmCoreBridge.subscribeReady(makeSpareSoon);

export function createWasmChatCore(): ChatCoreBackend {
  let disposed = false;
  let lost = false;
  const handle = takeHandle().then((value) => {
    wasmCoreBridge.coreCreated();
    return value;
  });
  // Keeps an unawaited rejection from surfacing; every caller awaits `handle` itself.
  handle.catch(() => undefined);
  const lostListeners = new Set<() => void>();
  const unsubscribe = wasmCoreBridge.onLost(() => {
    lost = true;
    for (const listener of [...lostListeners]) listener();
  });

  const live = async (): Promise<number> => {
    if (disposed) throw new ChatCoreError('disposed', 'This chat core was disposed.');
    if (lost) throw new ChatCoreError('lost', 'The chat core page was reloaded.');
    return handle;
  };

  return {
    async handleBatch(events) {
      const id = await live();
      if (events.some((event) => event.eventJson === SHARED_DIRECTORY.event)) postSessionDirectory();
      const answers = await wasmCoreBridge.batch(
        events.map((event) => ({ op: 'handle', handle: id, args: [event.eventJson, event.contextJson] })),
      );
      return answers.map((answer): HandledEvent =>
        answer.ok ? { ok: true, effects: answer.value as ChatCoreEffect[] } : { ok: false, error: answer.error },
      );
    },
    async frame(lastRevision, nowMs) {
      const id = await live();
      return (await wasmCoreBridge.call({ op: 'frameAt', handle: id, args: [lastRevision, nowMs] })) as ChatFrame;
    },
    async query(name, args) {
      const id = await live();
      return wasmCoreBridge.call({ op: 'query', handle: id, args: [name, JSON.stringify(args)] });
    },
    onLost(listener) {
      lostListeners.add(listener);
      return () => {
        lostListeners.delete(listener);
      };
    },
    stalled() {
      if (!disposed && !lost) wasmCoreBridge.stalled();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      lostListeners.clear();
      if (lost) return;
      void handle
        .then((id) => wasmCoreBridge.call({ op: 'dispose', handle: id }))
        .then(() => wasmCoreBridge.coreDisposed())
        .catch(() => undefined);
    },
  };
}
