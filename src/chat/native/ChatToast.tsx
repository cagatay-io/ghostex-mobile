/**
 * The chat's notices ("Copied", a link's error, the Inbox's Undo) on the app's shared toast (`appToast.tsx`), and where they
 * stand: at the bottom of the transcript, over the cards and the chat box (`NativeChatScreen.tsx`), as the desktop puts a
 * chat's toast above its Inbox bar or chat box (CDXC:AppModal 2026-12-22 in apps/desktop/src/app/window/toast/placement.rs).
 */

import { useEffect, useEffectEvent } from 'react';

import { ToastPlace } from '../../components/common/appToast';
import { showToast, type Notice } from '../../components/common/toastStore';
import type { ToastKind } from '../../components/common/toastLook';

/** One toast; a new `id` shows it again even with the same words. */
export type Toast = Pick<Notice, 'id' | 'title' | 'message' | 'error' | 'kind' | 'action' | 'durationMs'> | null;

/** The dot's kind for a chat toast request's `level`. */
export function toastKindOfLevel(level: string | undefined): ToastKind | undefined {
  return level === 'info' || level === 'success' || level === 'warning' || level === 'error' ? level : undefined;
}

/** `active` while the chat is the one in view: one loaded ahead or parked says nothing. */
export function ChatToast({ toast, active }: { toast: Toast; active: boolean }) {
  const inView = useEffectEvent(() => active);
  useEffect(() => {
    if (toast === null || !inView()) return;
    const { id: _, message, ...options } = toast;
    showToast(message, options);
  }, [toast]);
  return <ToastPlace active={active} bottom={4} />;
}
