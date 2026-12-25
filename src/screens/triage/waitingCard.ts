/**
 * The Inbox stack's position (`deck.ts`), kept outside the dock, which leaves the screen whenever another one is in front.
 * The cards swiped past are also kept on the phone, so they stay away after the app was closed.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { EMPTY_DECK, withStoredPassed, type Deck } from './deck';

const STORAGE_KEY = 'inbox.card.passed.v1';

export const useWaitingCard = create<Deck>(() => EMPTY_DECK);

function parsed(text: string | null): Record<string, string> {
  try {
    const value: unknown = JSON.parse(text ?? '{}');
    if (typeof value !== 'object' || value === null) return {};
    return Object.fromEntries(Object.entries(value).filter(([, asks]) => typeof asks === 'string'));
  } catch {
    return {};
  }
}

useWaitingCard.subscribe(({ passed }, before) => {
  if (passed !== before.passed) void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(passed)).catch(() => undefined);
});

void AsyncStorage.getItem(STORAGE_KEY)
  .then((text) => useWaitingCard.setState((deck) => withStoredPassed(deck, parsed(text))))
  .catch(() => undefined);
