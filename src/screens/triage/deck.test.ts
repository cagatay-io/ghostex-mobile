/**
 * Run with `bun test src/screens/triage/deck.test.ts`: which card of the Inbox stack is in front after an answer, a swipe
 * and a refresh. A card swiped past never comes back on its own.
 */

import {
  EMPTY_DECK,
  isFolded,
  openDeck,
  settleDeck,
  swipeBack,
  swipeOn,
  withStoredPassed,
  type Deck,
  type DeckCard,
} from './deck';

// The globals `bun test` gives a test file, typed here for `bunx tsc --noEmit` (the repo has no test types).
type Matchers = { toBe(expected: unknown): void; toBeNull(): void };
declare const describe: (name: string, body: () => void) => void;
declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => Matchers;

const cards = (keys: string): DeckCard[] => [...keys].map((key) => ({ key, asks: `${key}1` }));
const now = { loaded: true, known: true, returned: null as string | null };
const listed = (deck: Deck, keys: string, more: Partial<typeof now> = {}): Deck =>
  settleDeck(deck, cards(keys), { ...now, ...more });
/** Swipes on `times` times over `keys`. */
const past = (deck: Deck, keys: string, times: number): Deck =>
  Array.from({ length: times }).reduce<Deck>((at) => listed(swipeOn(at, cards(keys)), keys), listed(deck, keys));

describe('after an answer', () => {
  test('the next card follows', () => {
    const deck = past(EMPTY_DECK, 'abc', 1);
    expect(deck.front).toBe('b');
    expect(listed(deck, 'ac').front).toBe('c');
  });

  test('the last one answered: the one swiped past just before does not come back, the stack folds', () => {
    const deck = listed(past(EMPTY_DECK, 'abc', 2), 'ab');
    expect(deck.front).toBeNull();
    expect(isFolded(deck)).toBe(true);
  });

  test('a card that was not swiped past yet comes before the fold, wherever it stands', () => {
    // `n` came in on top while `b` was in front.
    const deck = listed(past(EMPTY_DECK, 'ab', 1), 'nab');
    expect(deck.front).toBe('b');
    expect(listed(deck, 'na').front).toBe('n');
  });

  test('answered in its chat, while the stack was off the screen: the next one, not the last', () => {
    expect(listed(past(EMPTY_DECK, 'abcde', 1), 'acde').front).toBe('c');
  });

  test('looked at again and answered: goes on after the ones swiped past', () => {
    const keys = 'abcd';
    const back = swipeBack(swipeBack(past(EMPTY_DECK, keys, 2), cards(keys)), cards(keys));
    expect(back.front).toBe('a');
    expect(listed(back, 'bcd').front).toBe('c');
  });

  test('an Undo brings its card to the front', () => {
    const deck = listed(past(EMPTY_DECK, 'abc', 1), 'ac');
    expect(listed(deck, 'abc', { returned: 'b' }).front).toBe('b');
  });
});

describe('after a refresh', () => {
  test('the card in front stays, whatever comes and goes around it', () => {
    const deck = past(EMPTY_DECK, 'abc', 1);
    expect(listed(deck, 'abc').front).toBe('b');
    expect(listed(deck, 'xbyc').front).toBe('b');
  });

  test('a new item opens a stack that folded because everything was swiped past, on that item', () => {
    const deck = past(EMPTY_DECK, 'ab', 2);
    expect(isFolded(deck)).toBe(true);
    expect(isFolded(listed(deck, 'ab'))).toBe(true);
    expect(listed(deck, 'anb').front).toBe('n');
    expect(isFolded(listed(deck, 'anb'))).toBe(false);
  });

  test('a stack folded by hand stays folded when something new comes in', () => {
    const deck = { ...listed(EMPTY_DECK, 'ab'), tucked: true };
    expect(isFolded(listed(deck, 'nab'))).toBe(true);
  });

  test('the same item asking for something else is a new one', () => {
    const deck = past(EMPTY_DECK, 'ab', 2);
    const again = settleDeck(deck, [{ key: 'a', asks: 'a2' }, ...cards('b')], now);
    expect(again.front).toBe('a');
  });

  test('the computer out of reach and back: the same card, the same ones swiped past', () => {
    const deck = past(EMPTY_DECK, 'abcd', 2);
    const away = listed(deck, '', { loaded: false, known: false });
    expect(listed(away, 'abcd').front).toBe('c');
    expect(listed(listed(away, 'abcd'), 'abd').front).toBe('d');
  });

  test('nothing waits any more: the next wait starts open', () => {
    expect(isFolded(listed(listed({ ...listed(EMPTY_DECK, 'a'), tucked: true }, ''), 'b'))).toBe(false);
  });

  test('what stood here before the Inbox was read gives way to its first card', () => {
    expect(listed(listed(EMPTY_DECK, 'w', { loaded: false }), 'abw').front).toBe('a');
  });
});

describe('swiping', () => {
  test('one card: a swipe folds it, and the line opens it again', () => {
    const deck = past(EMPTY_DECK, 'a', 1);
    expect(isFolded(deck)).toBe(true);
    expect(openDeck(deck, cards('a')).front).toBe('a');
  });

  test('the line opened after everything was swiped past goes through all of it again', () => {
    const open = openDeck(past(EMPTY_DECK, 'abc', 3), cards('abc'));
    expect(open.front).toBe('a');
    expect(listed(open, 'bc').front).toBe('b');
  });

  test('back and on again passes over the same cards', () => {
    const deck = swipeBack(past(EMPTY_DECK, 'abc', 2), cards('abc'));
    expect(deck.front).toBe('b');
    expect(swipeOn(deck, cards('abc')).front).toBe('c');
  });

  test('from a new card on top, on goes past the ones already swiped past', () => {
    const deck = listed(past(EMPTY_DECK, 'ab', 2), 'nabc');
    expect(deck.front).toBe('n');
    expect(swipeOn(deck, cards('nabc')).front).toBe('c');
  });
});

test('the app closed and opened again: the cards swiped past stay away', () => {
  const { passed } = past(EMPTY_DECK, 'abc', 2);
  expect(listed(withStoredPassed(EMPTY_DECK, passed), 'abc').front).toBe('c');
  // Also when the list was there first.
  expect(listed(withStoredPassed(listed(EMPTY_DECK, 'abc'), passed), 'abc').front).toBe('c');
});
