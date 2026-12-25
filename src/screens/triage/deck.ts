/**
 * Which card of the Inbox stack above the bottom bar is in front (`TriageDock.tsx`), and which ones the user swiped past.
 * Free of React Native, so it loads in a plain `bun test`; `waitingCard.ts` keeps it while the app runs and after.
 *
 * CDXC:Inbox 2026-12-25 DECISION: User: "I'm not able to get rid of this message right here ... in any way. I swipe it
 * away, then I go to the next one and it answer the next one and this one comes back." A card swiped away stays away: an
 * answer brings the next one they did not swipe past, never one they did, also after the list was read again, a
 * connection dropped or the app was closed. A swipe only skips: the item stays in See all and on the computer, and one
 * that asks for something else is a new one. With every card swiped past, the stack folds into its line, and opening the
 * line goes through them again. Dismiss (the ✕ on a card) is what takes an item off every device.
 */

/** A card and a print of what it asks: the same item asking for something else counts as a new one. */
export type DeckCard = { readonly key: string; readonly asks: string };

export type Deck = {
  /** The card in front; null before one was shown, and once every card was swiped past. */
  readonly front: string | null;
  /** The user folded the stack into its line. */
  readonly tucked: boolean;
  /** What each card asked as it was swiped past, the oldest first. */
  readonly passed: Readonly<Record<string, string>>;
  /** The cards as last shown: where the one in front stood once it is gone. */
  readonly order: readonly string[];
  /** Whether an Inbox was read yet: what stood here before gives way to its first card. */
  readonly read: boolean;
};

export const EMPTY_DECK: Deck = { front: null, tucked: false, passed: {}, order: [], read: false };

/** The most swiped-past cards remembered; the oldest go first. */
const PASSED_KEPT = 500;

export function isPassed(deck: Pick<Deck, 'passed'>, { key, asks }: DeckCard): boolean {
  return deck.passed[key] === asks;
}

/**
 * The deck over the cards as they are now. The card in front stays there whatever comes or goes around it. Once it is
 * gone the next one after it follows, else the nearest before it, else the first; a card swiped past never does.
 * `returned` is a card an Undo just brought back. Without `known` the list is empty only because its computers cannot be
 * reached: nothing is forgotten.
 */
export function settleDeck(
  deck: Deck,
  cards: readonly DeckCard[],
  { loaded, known, returned }: { loaded: boolean; known: boolean; returned: string | null },
): Deck {
  const read = deck.read || loaded;
  if (cards.length === 0) {
    // Once nothing waits, the next wait starts with its whole card again.
    return known ? { ...deck, read, front: null, tucked: false, order: [] } : deck;
  }
  const order = cards.map(({ key }) => key);
  const next = (front: string | null): Deck => ({ ...deck, read, front, order });
  if (returned !== null && order.includes(returned) && !deck.order.includes(returned)) return next(returned);
  const front = deck.read === read ? deck.front : null;
  if (front !== null && order.includes(front)) return next(front);
  const left = cards.filter((card) => !isPassed(deck, card)).map(({ key }) => key);
  const at = front === null ? -1 : deck.order.indexOf(front);
  const heirs = at < 0 ? [] : [...deck.order.slice(at + 1), ...deck.order.slice(0, at).reverse()];
  return next(heirs.find((key) => left.includes(key)) ?? left[0] ?? null);
}

/**
 * The card a swipe on brings: the next one not swiped past, or the very next one while the user looks through those they
 * did swipe past. Null when that was the last: the stack folds.
 */
export function cardAfter(deck: Deck, cards: readonly DeckCard[]): string | null {
  const at = cards.findIndex(({ key }) => key === deck.front);
  const front = cards[at];
  if (front === undefined) return null;
  const following = cards.slice(at + 1);
  if (isPassed(deck, front) && following[0] !== undefined) return following[0].key;
  return [...following, ...cards.slice(0, at)].find((card) => !isPassed(deck, card))?.key ?? null;
}

/** The card a swipe back brings. */
export function cardBefore(deck: Deck, cards: readonly DeckCard[]): string | null {
  return cards[cards.findIndex(({ key }) => key === deck.front) - 1]?.key ?? null;
}

/** Swiped on: the card in front was swiped past, and the next one is in front. */
export function swipeOn(deck: Deck, cards: readonly DeckCard[]): Deck {
  const front = cards.find(({ key }) => key === deck.front);
  if (front === undefined) return deck;
  const { [front.key]: _, ...others } = deck.passed;
  const passed = Object.entries({ ...others, [front.key]: front.asks }).slice(-PASSED_KEPT);
  return { ...deck, passed: Object.fromEntries(passed), front: cardAfter(deck, cards) };
}

/** Swiped back: a look at the one before, which stays swiped past if it was. */
export function swipeBack(deck: Deck, cards: readonly DeckCard[]): Deck {
  const before = cardBefore(deck, cards);
  return before === null ? deck : { ...deck, front: before };
}

/** Whether the stack stands as its line: folded by hand, or nothing is left that was not swiped past. */
export const isFolded = (deck: Deck): boolean => deck.tucked || deck.front === null;

/** The line opened: the card that was in front, or every card once more when all of them were swiped past. */
export function openDeck(deck: Deck, cards: readonly DeckCard[]): Deck {
  const first = cards[0];
  if (deck.front !== null || first === undefined) return { ...deck, tucked: false };
  const keys = new Set(cards.map(({ key }) => key));
  const passed = Object.fromEntries(Object.entries(deck.passed).filter(([key]) => !keys.has(key)));
  return { ...deck, tucked: false, passed, front: first.key };
}

/** The swiped-past cards from an earlier run of the app, under the ones of this run. */
export function withStoredPassed(deck: Deck, stored: Readonly<Record<string, string>>): Deck {
  const { front } = deck;
  const passed = { ...stored, ...deck.passed };
  // A card that came to the front before they were read gives way.
  return { ...deck, passed, front: front !== null && stored[front] !== undefined ? null : front };
}
