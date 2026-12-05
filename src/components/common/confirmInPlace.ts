/**
 * `useConfirmInPlace()`: the one way the phone asks "Are you sure?" before an action. The control the user pressed
 * stays where it is and only its label changes; the second press acts.
 *
 * CDXC:ContextMenus 2026-12-06 DECISION:
 * User: "when I click to close the session, it shows me a bottom sheet that I need to click Close on again. No,
 * please make the button itself need clicking twice. I click on Close the Session, it shows me "Are you sure?", I
 * click again, and it will close, but it shows it in the same spot. Let's do this for all of the places that need
 * confirmation in the mobile app." And: "If I click twice very fast, it shouldn't register it. I need to click, wait a
 * bit, and click again, so I don't click it randomly. Let's say a 200 ms wait between clicking twice." So the first
 * press arms the control (its label becomes "Are you sure?", its icon and place stay, a menu stays open), a second
 * press counts only 200 ms or more after the first (a quicker one is ignored and the control stays armed), and the
 * armed state ends after 4 s, when its menu or screen closes, or when another control of the same menu (or another
 * confirm control anywhere) is pressed. Confirm-only sheets, alerts and dialogs were replaced by this; a question
 * that offers a choice, typed text or a checkbox, or that says what else is lost (a GBot's folder, unpushed work,
 * this phone's own access, reports that can't come back), keeps its sheet. This supersedes the phone's Close dialog
 * that named a coordinator's open threads or a busy agent's turn (CDXC:Sessions 2026-11-02): Close now asks in place
 * like every other close, and those threads still come back when the coordinator is restored.
 *
 * SEE-ALSO: the desktop's menu rows do the same (apps/desktop/src/app/native_sidebar/menus.rs in the main repo).
 */

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

/** What an armed control says instead of its label. */
export const CONFIRM_ARMED_LABEL = 'Are you sure?';
/** A second press sooner than this after the first is ignored. */
export const CONFIRM_MIN_GAP_MS = 200;
/** An armed control goes back to its label after this long. */
export const CONFIRM_RESET_MS = 4000;

type Armed = { readonly owner: number; readonly key: string; readonly at: number };

// One control is armed at a time in the whole app: arming another one disarms the last.
let armed: Armed | null = null;
let resetTimer: ReturnType<typeof setTimeout> | null = null;
let nextOwner = 1;
const listeners = new Set<() => void>();

function setArmed(next: Armed | null): void {
  if (resetTimer !== null) {
    clearTimeout(resetTimer);
    resetTimer = null;
  }
  armed = next;
  if (next !== null) {
    resetTimer = setTimeout(() => {
      resetTimer = null;
      if (armed === next) setArmed(null);
    }, CONFIRM_RESET_MS);
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot(): Armed | null {
  return armed;
}

export type ConfirmInPlace = {
  /** True while the control `key` waits for its second press. */
  isArmed: (key: string) => boolean;
  /** `label`, or "Are you sure?" while `key` is armed. */
  label: (key: string, label: string) => string;
  /**
   * A press on the confirm control `key`: the first arms it, a second one at least 200 ms later disarms it and runs
   * `run`, a quicker one does nothing.
   */
  press: (key: string, run: () => void) => void;
  /** Ends this hook's armed control, if any: call it when another control of the same menu or screen is pressed. */
  disarm: () => void;
};

/**
 * The confirm state of one menu or screen. `active` false (a menu that closed) disarms it; so does unmounting.
 */
export function useConfirmInPlace(active = true): ConfirmInPlace {
  const owner = useRef(0);
  if (owner.current === 0) owner.current = nextOwner++;
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  const mine = current !== null && current.owner === owner.current ? current : null;

  const disarm = useCallback(() => {
    if (armed !== null && armed.owner === owner.current) setArmed(null);
  }, []);

  useEffect(() => {
    if (!active) disarm();
  }, [active, disarm]);
  useEffect(() => disarm, [disarm]);

  const press = useCallback((key: string, run: () => void) => {
    const now = Date.now();
    if (armed !== null && armed.owner === owner.current && armed.key === key) {
      if (now - armed.at < CONFIRM_MIN_GAP_MS) return;
      setArmed(null);
      run();
      return;
    }
    setArmed({ owner: owner.current, key, at: now });
  }, []);

  const isArmed = useCallback((key: string) => mine !== null && mine.key === key, [mine]);
  const label = useCallback(
    (key: string, text: string) => (mine !== null && mine.key === key ? CONFIRM_ARMED_LABEL : text),
    [mine],
  );

  return { isArmed, label, press, disarm };
}
