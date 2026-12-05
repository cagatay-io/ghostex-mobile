/**
 * The Usage tab (Limits, Cost or Tokens) each usage pane last showed, kept across launches. A pane is known by its
 * pane key (`usage:<origin>`); full screen opened from a pane uses that pane's key, so folding keeps the tab. A pane
 * never opened starts on Limits.
 *
 * CDXC:AgentProviders 2026-12-04 DECISION: User, picking the phone design with three tabs and asking that each pane
 * remember its last tab: "Limits should be first tab cuz ppl care about this most". The strip is Limits | Cost |
 * Tokens and a new pane opens on Limits.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

export type UsageTab = 'limits' | 'cost' | 'tokens';

const STORAGE_KEY = 'usage.tabs.v1';
/** Old panes' entries are dropped past this many. */
const KEEP = 40;

type UsageTabState = {
  tabs: Record<string, UsageTab>;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setTab: (paneKey: string, tab: UsageTab) => void;
};

function isTab(value: unknown): value is UsageTab {
  return value === 'limits' || value === 'cost' || value === 'tokens';
}

export const useUsageTabStore = create<UsageTabState>((set, get) => ({
  tabs: {},
  hydrated: false,
  hydrate: async () => {
    if (get().hydrated) return;
    let saved: Record<string, UsageTab> = {};
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        saved = Object.fromEntries(
          Object.entries(parsed).filter((entry): entry is [string, UsageTab] => isTab(entry[1])),
        );
      }
    } catch {
      saved = {};
    }
    // A pick made before the saved ones arrived wins.
    set((state) => ({ tabs: { ...saved, ...state.tabs }, hydrated: true }));
  },
  setTab: (paneKey, tab) => {
    const rest = Object.entries(get().tabs).filter(([key]) => key !== paneKey);
    const tabs = Object.fromEntries([...rest.slice(-(KEEP - 1)), [paneKey, tab]]);
    set({ tabs });
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(tabs)).catch(() => undefined);
  },
}));

/** This pane's tab: Limits until it is changed. */
export function useUsageTab(paneKey: string): [UsageTab, (tab: UsageTab) => void] {
  const tab = useUsageTabStore((state) => state.tabs[paneKey] ?? 'limits');
  const setTab = useUsageTabStore((state) => state.setTab);
  const hydrate = useUsageTabStore((state) => state.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);
  return [tab, (next: UsageTab) => setTab(paneKey, next)];
}
