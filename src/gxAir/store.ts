/** What is folded out in Gx Air's list, kept on this phone; and whether Gx Air is the look that shows. */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { useSettingsStore } from '../settings/store';

const STORAGE_KEY = 'gxAir.folds';

type AirFolds = {
  /** The projects that are folded out (`AirProject.key`). */
  open: readonly string[];
  archivedOpen: boolean;
  hydrate: () => Promise<void>;
  foldProject: (key: string) => void;
  foldArchived: () => void;
};

export const useAirFolds = create<AirFolds>()((set, get) => {
  const save = (next: Partial<Pick<AirFolds, 'open' | 'archivedOpen'>>): void => {
    set(next);
    const { open, archivedOpen } = get();
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ open, archivedOpen })).catch(() => undefined);
  };
  return {
    open: [],
    archivedOpen: false,
    hydrate: async () => {
      try {
        const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? '{}') as Record<string, unknown>;
        const open = Array.isArray(saved.open) ? saved.open : [];
        set({
          open: open.filter((key): key is string => typeof key === 'string'),
          archivedOpen: saved.archivedOpen === true,
        });
      } catch {
        // Nothing saved: every project is folded.
      }
    },
    foldProject: (key) => {
      const { open } = get();
      save({ open: open.includes(key) ? open.filter((entry) => entry !== key) : [...open, key] });
    },
    foldArchived: () => save({ archivedOpen: !get().archivedOpen }),
  };
});

/** Gx Air shows, not Gx Max: turned on in Settings > Experience, and switched to. */
export function useGxAirShown(): boolean {
  return useSettingsStore((state) => state.settings.gxAirEnabled && state.settings.gxAirShown);
}
