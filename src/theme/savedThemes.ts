/**
 * Your themes on the phone: looks the user saved here, to switch between with one tap in the Themes library's third
 * tab. A saved theme keeps every theme setting the look on screen is made of (`lookSnapshot`, the settings the look
 * from before trying keeps), in the desktop's schema `{ id, name, savedAt, settings }`.
 *
 * CDXC:Theming 2026-12-06 WHY: The desktop's Your themes are its `savedThemes` setting, which the phone's settings
 * store does not hold (it drops keys it doesn't know) and whose looks carry desktop-only settings (window
 * transparency, the computer's own pictures). So the phone keeps its own saved looks on the phone (AsyncStorage),
 * like the look from before trying (./lookBeforeTrying.ts); the same schema lets them be joined later.
 * SEE-ALSO: apps/desktop/src/app/window/settings_modal/tabs/theme/user_themes.rs (the desktop's Your themes),
 * ../screens/settings/ThemeLibrary.tsx (the tab, its cards and their ⋯ menu).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import type { GhostexSettings } from '../settings/store';
import { forgetLookBeforeTrying, isLookOnScreen, lookSnapshot, type Kept } from './lookBeforeTrying';

const STORAGE_KEY = 'ghostex.savedThemes.v1';

export type SavedTheme = {
  readonly id: string;
  readonly name: string;
  /** When it was saved or last updated (ISO 8601). */
  readonly savedAt: string;
  readonly settings: Kept;
};

type SavedThemesState = {
  hydrated: boolean;
  themes: readonly SavedTheme[];
  hydrate: () => Promise<void>;
};

/** An entry that reads as a saved theme, or null. */
function readTheme(entry: unknown): SavedTheme | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const fields = entry as Record<string, unknown>;
  const settings = fields.settings;
  if (typeof fields.id !== 'string' || fields.id === '') return null;
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) return null;
  return {
    id: fields.id,
    name: typeof fields.name === 'string' ? fields.name : '',
    savedAt: typeof fields.savedAt === 'string' ? fields.savedAt : '',
    settings: settings as Kept,
  };
}

const useStore = create<SavedThemesState>()((set, get) => ({
  hydrated: false,
  themes: [],
  hydrate: async () => {
    if (get().hydrated) return;
    let themes: SavedTheme[] = [];
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (Array.isArray(parsed)) themes = parsed.map(readTheme).filter((theme) => theme !== null);
    } catch {
      // A broken entry is as good as none.
    }
    set({ hydrated: true, themes });
  },
}));

function store(themes: readonly SavedTheme[]): void {
  useStore.setState({ themes });
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(themes)).catch(() => undefined);
}

/** The saved themes, newest first. */
export function useSavedThemes(): readonly SavedTheme[] {
  const hydrated = useStore((state) => state.hydrated);
  const themes = useStore((state) => state.themes);
  useEffect(() => {
    if (!hydrated) void useStore.getState().hydrate();
  }, [hydrated]);
  return themes;
}

/** Whether saved theme `theme` is the look on screen. */
export function isSavedThemeOnScreen(theme: SavedTheme, settings: GhostexSettings): boolean {
  return isLookOnScreen(theme.settings, settings);
}

/** Save this look: the look on screen as a new saved theme, first in the list; the look is the user's now. */
export function saveLook(name: string, settings: GhostexSettings): void {
  const theme: SavedTheme = {
    id: `phone-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    savedAt: new Date().toISOString(),
    settings: lookSnapshot(settings),
  };
  store([theme, ...useStore.getState().themes]);
  forgetLookBeforeTrying();
}

export function renameSavedTheme(id: string, name: string): void {
  store(useStore.getState().themes.map((theme) => (theme.id === id ? { ...theme, name } : theme)));
}

/** Update to current look: the theme keeps the look on screen from now on. */
export function updateSavedTheme(id: string, settings: GhostexSettings): void {
  const savedAt = new Date().toISOString();
  store(
    useStore
      .getState()
      .themes.map((theme) => (theme.id === id ? { ...theme, savedAt, settings: lookSnapshot(settings) } : theme)),
  );
  forgetLookBeforeTrying();
}

export function deleteSavedTheme(id: string): void {
  store(useStore.getState().themes.filter((theme) => theme.id !== id));
}
