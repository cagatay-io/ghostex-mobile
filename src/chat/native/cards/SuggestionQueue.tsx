/**
 * What keeps the next suggestion under the finger once Queue it was pressed on one, in the Inbox's list and in the
 * card. What was queued waits in the queue above the chat box (`../composer/QueueList.tsx`, gx-chat-core
 * `extras::suggestion_queue`).
 *
 * CDXC:Coordinators 2026-12-27 SEE-ALSO: the user's decision lives in the main repo's
 * server/src/session_needs_you/suggestion_queue.rs; the desktop's half is
 * apps/desktop/src/app/native_chat/suggestion_queue.rs. Queue it itself is in InboxStatuses.tsx.
 */
import { useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { animateNextFold } from '../transcript/foldMotion';
import { obj, str, type JsonRecord } from './json';

/** Long enough to read the next one. */
const KEEP_HEIGHT_MS = 8000;

/** Whether any of the dock's `rows` can be queued. */
export function queuesAny(rows: readonly unknown[]): boolean {
  return rows.some((row) => obj(obj(obj(row)?.suggestion)?.doIt)?.queues === true);
}

/**
 * The list's height, kept for a moment after each Queue it: the Inbox stands on the chat box, so a row that leaves
 * would bring the ones above it down. Kept, the next suggestion comes up under the finger. The queue under the list,
 * now `queue` tall, grows by what was queued, and the list gives that up for the same reason. `wanted` is false with
 * none left to queue. The desktop keeps it while the pointer is over the list (`keep_inbox_height`).
 */
export function useKeptListHeight(wanted: boolean, queue: number) {
  const [kept, setKept] = useState<{ list: number; queue: number } | null>(null);
  const now = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  return {
    height: wanted && kept !== null ? Math.max(0, kept.list - Math.max(0, queue - kept.queue)) : null,
    onLayout: (event: LayoutChangeEvent) => {
      now.current = event.nativeEvent.layout.height;
    },
    keep: () => {
      setKept((was) => was ?? { list: now.current, queue });
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        animateNextFold();
        setKept(null);
      }, KEEP_HEIGHT_MS);
    },
  };
}

/** The suggestion after `key` among the rows Queue it was pressed on, or null with none left. */
export function nextSuggestion(rows: readonly JsonRecord[], key: string): string | null {
  const open = rows.filter((row) => obj(obj(row.suggestion)?.doIt) !== null);
  const at = open.findIndex((row) => str(row, 'key') === key);
  const next = open[at + 1] ?? open[0];
  return next === undefined || str(next, 'key') === key ? null : str(next, 'key');
}
