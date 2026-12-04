/**
 * The phone's look from before the user tried themes in the Themes library: every theme setting a
 * library card can change, kept on the first tap and left alone by later ones, so the Your theme
 * card always puts back the look the user had. Kept on the phone (AsyncStorage), apart from the
 * settings, which drop keys they don't know.
 *
 * CDXC:Theming 2026-11-30 DECISION: User, on the Community themes Ship-it page (Q5542 note): "I don't
 * like apply button on every theme there, make clicking once apply a theme but we need to save the
 * user's theme fully first so he can go back to it". One tap on a card applies it; the Your theme card,
 * first in the grid, puts the kept look back; Keep this theme forgets it.
 * SEE-ALSO: apps/desktop/src/app/window/settings_modal/tabs/theme/user_themes.rs (`BEFORE_TRYING_KEY`, the
 * desktop's own).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';

import type { GhostexSettings } from '../settings/store';
import { patchThemeSettings } from '../settingsSync/settingsSync';
import { ALL_THEME_LOOKS, resetThemeToDefaultPatch } from './themeLooks';
import { PHONE_SETUP_SPLIT_KEYS } from './setups';

const STORAGE_KEY = 'ghostex.themeBeforeTrying.v1';

type Kept = Partial<Record<keyof GhostexSettings, unknown>>;

/**
 * Every setting a built-in or community theme can set on the phone. Which appearance Ghostex uses (`sidebarTheme`) is
 * not one: a theme never changes it (CDXC:Theming 2026-12-03 in ./setups.ts), so it is neither kept nor put back.
 */
const THEME_KEYS: readonly (keyof GhostexSettings)[] = Array.from(
  new Set<keyof GhostexSettings>([
    'darkThemePreset',
    'lightThemePreset',
    'customSidebarTitlebarBackgroundTintColor',
    'customSidebarTitlebarLightBackgroundTintColor',
    'customSidebarTitlebarBackgroundDarknessPercent',
    'customSidebarTitlebarLightBackgroundLightnessPercent',
    'themeSidebarContrast',
    'themeWorkAreaContrast',
    'themeRoles',
    'windowArt',
    'windowArtLight',
    'windowArtDim',
    'windowLiveStyle',
    'sessionChatTheme',
    'terminalColorScheme',
    'terminalBackgroundMode',
    'workspaceBackgroundColor',
    'terminalGhosttyTheme',
    'terminalGhosttyLightTheme',
    // The Light setup's twins (./setups.ts): a light theme sets them.
    ...PHONE_SETUP_SPLIT_KEYS.map(([, twin]) => twin),
    ...ALL_THEME_LOOKS.flatMap((look) => Object.keys(look.patch) as (keyof GhostexSettings)[]),
    ...(Object.keys(resetThemeToDefaultPatch(false, {})) as (keyof GhostexSettings)[]),
    ...(Object.keys(resetThemeToDefaultPatch(true, {})) as (keyof GhostexSettings)[]),
  ]),
).filter((key) => key !== 'sidebarTheme');

/** A kept look without the appearance an older build kept with it. */
function lookOnly(kept: Kept): Kept {
  const { sidebarTheme: _appearance, ...look } = kept;
  return look;
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Whether `kept` is the look on screen. */
function isCurrent(kept: Kept, settings: GhostexSettings): boolean {
  return Object.entries(lookOnly(kept)).every(([key, value]) => same(value, settings[key as keyof GhostexSettings]));
}

type LookBeforeTryingState = {
  hydrated: boolean;
  kept: Kept | null;
  hydrate: () => Promise<void>;
};

const useStore = create<LookBeforeTryingState>()((set, get) => ({
  hydrated: false,
  kept: null,
  hydrate: async () => {
    if (get().hydrated) return;
    let kept: Kept | null = null;
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw === null ? null : JSON.parse(raw);
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) kept = parsed as Kept;
    } catch {
      // A broken entry is as good as none.
    }
    set({ hydrated: true, kept });
  },
}));

function store(kept: Kept | null): void {
  useStore.setState({ kept });
  void (
    kept === null ? AsyncStorage.removeItem(STORAGE_KEY) : AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
  ).catch(() => undefined);
}

/** The kept look while it is not the look on screen (the Your theme card shows only then). */
export function useLookBeforeTrying(settings: GhostexSettings): Kept | null {
  const hydrated = useStore((state) => state.hydrated);
  const kept = useStore((state) => state.kept);
  useEffect(() => {
    if (!hydrated) void useStore.getState().hydrate();
  }, [hydrated]);
  return kept !== null && !isCurrent(kept, settings) ? kept : null;
}

/** Before a card applies a theme: keeps the look on screen, unless the look from before trying is kept. */
export function keepLookBeforeTrying(settings: GhostexSettings): void {
  const { kept } = useStore.getState();
  if (kept !== null && !isCurrent(kept, settings)) return;
  const next: Kept = {};
  for (const key of THEME_KEYS) {
    if (settings[key] !== undefined) next[key] = settings[key];
  }
  store(next);
}

/** The Your theme card: the kept look comes back and is forgotten. */
export function backToLookBeforeTrying(): void {
  const { kept } = useStore.getState();
  if (kept === null) return;
  patchThemeSettings(lookOnly(kept) as Partial<GhostexSettings>);
  store(null);
}

/** Keep this theme: the look on screen is the user's now. */
export function forgetLookBeforeTrying(): void {
  store(null);
}
