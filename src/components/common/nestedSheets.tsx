/**
 * A sheet opened inside another Modal (chat/native/composer/Sheet.tsx, components/sessions/SessionSearchSheet.tsx): the
 * outer one stays presented until the inner one has gone.
 */

import { createContext, useContext, useEffect, useId, useMemo, useState } from 'react';
import { Platform } from 'react-native';

/** What a sheet offers the sheets inside it: each holds it by a token while its own Modal host is rendered. */
type NestedSheets = { hold: (token: string) => void; release: (token: string) => void };

const NO_SHEETS: ReadonlySet<string> = new Set();

/**
 * iOS: a sheet keeps its Modal presented until the sheets opened inside it have gone.
 *
 * CDXC:SessionChat 2026-12-02 WHY: a sheet opened inside another sheet (an Inbox item's Choices sheet
 * or More actions menu in its Details sheet) presents its own Modal over the outer one, and one tap
 * can close both: an answer or a menu command closes the inner sheet and the Details sheet in the same
 * update. Both Modals then got `visible` false together, and an empty, invisible view controller stayed
 * presented, taking every later tap. A plain UIKit reproduction shows the order behind it: dismissing
 * the outer view controller while it still presents the inner one leaves the outer one presented, and
 * dismissing the inner one first, or the outer one after the inner one has gone, leaves nothing. So on
 * iOS a sheet keeps its Modal `visible` while a sheet inside it holds it. The inner sheet holds it from
 * `HoldOuterSheet`, a child of its own Modal: React Native renders a Modal's children only while it
 * renders the Modal's native host. After `visible` goes false it usually keeps the host until the host
 * reports `onDismiss`. It removes the host without waiting when the Modal leaves the tree, when an earlier
 * `onDismiss` arrived while the Modal was shown again, or in development under `StrictMode` for a Modal
 * mounted already visible; then the hold ends when React removes the host, possibly while UIKit is still
 * taking the inner view controller down. Android keeps today's behaviour: each Modal there is a dialog of
 * its own, and its `onDismiss` never fires.
 */
export const NestedSheetsContext = createContext<NestedSheets | null>(null);

/** Put inside a sheet's Modal: holds the sheet around it for as long as React Native renders that Modal's host. */
export function HoldOuterSheet() {
  const outer = useContext(NestedSheetsContext);
  const token = useId();
  useEffect(() => {
    if (Platform.OS !== 'ios' || outer === null) return undefined;
    outer.hold(token);
    return () => outer.release(token);
  }, [outer, token]);
  return null;
}

/** The sheets inside this one, for its `NestedSheetsContext`, and whether one of them still holds it (iOS only). */
export function useNestedSheets(): { sheets: NestedSheets; held: boolean } {
  const [tokens, setTokens] = useState(NO_SHEETS);
  const sheets = useMemo<NestedSheets>(
    () => ({
      hold: (token) => setTokens((held) => (held.has(token) ? held : new Set(held).add(token))),
      release: (token) =>
        setTokens((held) => {
          if (!held.has(token)) return held;
          const rest = new Set(held);
          rest.delete(token);
          return rest;
        }),
    }),
    [],
  );
  return { sheets, held: tokens.size > 0 };
}
