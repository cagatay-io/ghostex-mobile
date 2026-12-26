import { useRef } from 'react';

/**
 * Whether a sheet has been open since its screen appeared. A shared sheet draws nothing until then.
 *
 * CDXC:SessionChat 2026-12-27 WHY: screens keep their sheets mounted, closed, so that they can slide away when they
 * close. A chat has about twenty, and every one worked out its styles, insets, animation and rows as the chat opened:
 * a third of the script time between a tap on a session and its messages, for things nobody had asked to see. Once
 * opened a sheet stays, as before, so closing it still animates.
 */
export function useOpenedOnce(open: boolean): boolean {
  const opened = useRef(open);
  if (open) opened.current = true;
  return opened.current;
}
