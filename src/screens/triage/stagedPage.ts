/**
 * The one Live page of the card above the Sessions screen's bottom bar (`TriageDock.tsx`), which `PageStage.tsx` draws
 * over the screens: held ready out of sight while its card is in front, then grown out of that card and back into it.
 */

import type { TextInstance, TextStyle } from 'react-native';
import type { DerivedValue, SharedValue } from 'react-native-reanimated';
import { create } from 'zustand';

import type { TriageTarget } from './useTriageData';
import type { OpenedPage } from './WaitingPage';

/** Where the card stands in the window, read on every frame: another card can take its place while the page is open. */
export type StageCard = {
  x: SharedValue<number>;
  width: SharedValue<number>;
  foot: SharedValue<number>;
  height: DerivedValue<number>;
};

/** The card's own title as it stands in the window, which the page's bar takes over. */
export type StageTitle = {
  text: string;
  x: number;
  y: number;
  width: number;
  lines: number;
  style: { color: string; fontSize: number; lineHeight: number; fontWeight?: TextStyle['fontWeight'] };
};

/** Reads where a card's title stands as its page is asked for. */
export function withTitle(
  view: TextInstance | null,
  text: string,
  style: StageTitle['style'],
  then: (title: StageTitle | null) => void,
): void {
  if (view === null) then(null);
  else
    view.measureInWindow((x, y, width, height) =>
      then(width > 0 ? { text, x, y, width, lines: Math.round(height / style.lineHeight), style } : null),
    );
}

export type StagedPage = {
  /** The card it belongs to and what that asks. */
  key: string;
  target: TriageTarget;
  page: OpenedPage;
  card: StageCard;
  /** `held`: loaded out of sight. `wanted`: it opens as soon as it is drawn. `open`: from its first move to its last. */
  phase: 'held' | 'wanted' | 'open';
  title: StageTitle | null;
  /** How often it was loaded anew while held. */
  load?: number;
  /** Once it covers the screen, or left before it did. */
  onOpened: () => void;
};

export const usePageStage = create<{
  staged: StagedPage | null;
  /** The card in front now, whose page goes back to it with its title. */
  front: string | null;
  /** The open page is on its way back. */
  leaving: boolean;
}>(() => ({ staged: null, front: null, leaving: false }));

const put = (staged: StagedPage | null): void => usePageStage.setState({ staged });

/** Loads the front card's page out of sight. */
export function holdPage(page: Pick<StagedPage, 'key' | 'target' | 'page' | 'card'>): void {
  const { staged } = usePageStage.getState();
  if (staged !== null && (staged.phase !== 'held' || staged.key === page.key)) return;
  put({ ...page, phase: 'held', title: null, onOpened: () => undefined });
}

/** Loads the held page anew. */
export function reloadHeld(): void {
  const { staged } = usePageStage.getState();
  if (staged?.phase === 'held') put({ ...staged, load: (staged.load ?? 0) + 1 });
}

/** How long a page may take before its button says so. */
export const SAYS_OPENING_MS = 250;
const DOUBLE_TAP_MS = 150;
let wantedAt = 0;

export function openPage(page: Omit<StagedPage, 'phase'>): void {
  const { staged } = usePageStage.getState();
  if (staged?.phase === 'open') return;
  if (staged?.phase === 'wanted' && staged.key === page.key) {
    // A double tap opens it; once the button says it is opening, another press leaves it with its card after all.
    if (Date.now() - wantedAt < SAYS_OPENING_MS + DOUBLE_TAP_MS) return;
    put({ ...staged, phase: 'held', title: null });
    return;
  }
  wantedAt = Date.now();
  // The one held for this card goes on; its target and page stay the ones it was loaded with.
  put(
    staged?.key === page.key
      ? { ...page, target: staged.target, page: staged.page, load: staged.load, phase: 'wanted' }
      : { ...page, phase: 'wanted' },
  );
}

export function pageStarts(): void {
  const { staged } = usePageStage.getState();
  if (staged?.phase === 'wanted') put({ ...staged, phase: 'open' });
}

/** Back in its card, the page stays loaded there for another look. */
export function keepPage(): void {
  const { staged } = usePageStage.getState();
  if (staged !== null) usePageStage.setState({ staged: { ...staged, phase: 'held', title: null }, leaving: false });
}

/** Lets go of a page that is not on screen yet, or with `any` of whichever there is. */
export function dropPage(any = false): void {
  const { staged } = usePageStage.getState();
  if (staged !== null && (any || staged.phase !== 'open')) usePageStage.setState({ staged: null, leaving: false });
}
