/**
 * The line under the project list that says a long press has more ("Long-press any item for more options.").
 *
 * CDXC:Sessions 2026-12-27 DECISION: The user picked that the line goes away once the reader has used a long press in
 * the list for the first time.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

const STORAGE_KEY = 'sessions.longPressUsed.v1';

/** `unknown` until the phone's storage has answered, so the line never flashes up for someone who knows it. */
const useHintStore = create<{ used: 'unknown' | 'yes' | 'no' }>(() => ({ used: 'unknown' }));
let reading = false;

function read(): void {
  if (reading) return;
  reading = true;
  void AsyncStorage.getItem(STORAGE_KEY)
    .then((value) => {
      if (useHintStore.getState().used === 'unknown') useHintStore.setState({ used: value === null ? 'no' : 'yes' });
    })
    .catch(() => undefined);
}

export function noteLongPress(): void {
  if (useHintStore.getState().used === 'yes') return;
  useHintStore.setState({ used: 'yes' });
  void AsyncStorage.setItem(STORAGE_KEY, '1').catch(() => undefined);
}

export function useLongPressHint(): boolean {
  useEffect(read, []);
  return useHintStore((state) => state.used === 'no');
}
