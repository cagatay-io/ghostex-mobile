/**
 * The twenty named theme presets Ghostex no longer has (Catppuccin, Dracula, Solarized, Tokyo Night, Nord, Kanagawa,
 * Everforest and Gruvbox Material). Picking one wrote plain colour settings, so a phone that picked one still holds
 * them. This file recognises those colours once, when the saved settings load, so the phone goes back to the default
 * look instead of keeping a look Settings can no longer name or show.
 *
 * CDXC:Theming DECISION: the presets were removed from Ghostex. A phone whose saved light or dark colour plus accent
 * still match a removed preset's goes back to the default colours for that appearance. Only the keys a preset wrote
 * are reset; the appearance mode, artwork and everything else stay. The terminal palettes the presets used (the
 * `Ghostex …` names) stay in the app, see ./terminalPalettes.ts.
 */

import type { GhostexSettings } from '../settings/store';
import { DEFAULT_DARK_THEME_ROLES, DEFAULT_LIGHT_THEME_ROLES } from './themeRoles';

/** Each removed preset: its appearance, the tint it wrote, the later subtle tint it wrote instead, and its accent. */
const REMOVED_PRESETS: ReadonlyArray<readonly ['dark' | 'light', string, string, string]> = [
  ['dark', '#1c1c2c', '#181921', '#cba6f7'], // Catppuccin Mocha
  ['dark', '#222538', '#181a23', '#c6a0f6'], // Catppuccin Macchiato
  ['dark', '#2e3244', '#1a1b22', '#ca9ee6'], // Catppuccin Frappe
  ['light', '#eaecf2', '#eaecf2', '#8839ef'], // Catppuccin Latte
  ['dark', '#262834', '#191a22', '#bd93f9'], // Dracula
  ['light', '#fffae4', '#fdfaeb', '#644ac9'], // Alucard
  ['dark', '#002934', '#121d20', '#268bd2'], // Solarized Dark
  ['light', '#fcf3da', '#f8f3e5', '#268bd2'], // Solarized Light
  ['dark', '#181924', '#171820', '#7aa2f7'], // Tokyo Night Night
  ['dark', '#222639', '#171a23', '#7aa2f7'], // Tokyo Night Storm
  ['dark', '#202234', '#181a22', '#82aaff'], // Tokyo Night Moon
  ['light', '#d7d8df', '#d7d8df', '#2e7de9'], // Tokyo Night Day
  ['dark', '#2c323e', '#171b23', '#88c0d0'], // Nord
  ['dark', '#1d1d26', '#1a1a22', '#7e9cd8'], // Kanagawa Wave
  ['dark', '#161414', '#161414', '#8ba4b0'], // Kanagawa Dragon
  ['light', '#eee6a6', '#e6e4d6', '#4d699b'], // Kanagawa Lotus
  ['dark', '#2b3339', '#141c21', '#a7c080'], // Everforest Dark
  ['light', '#fcf3da', '#f8f3e5', '#8da101'], // Everforest Light
  ['dark', '#262626', '#1a1a1a', '#d8a657'], // Gruvbox Material Dark
  ['light', '#faecb4', '#efecde', '#b47109'], // Gruvbox Material Light
];

/** The settings a preset wrote, which the reset puts back. */
export type RemovedThemePresetKey =
  | 'darkThemePreset'
  | 'lightThemePreset'
  | 'customSidebarTitlebarBackgroundTintColor'
  | 'customSidebarTitlebarLightBackgroundTintColor'
  | 'customSidebarTitlebarBackgroundDarknessPercent'
  | 'customSidebarTitlebarLightBackgroundLightnessPercent'
  | 'themeSidebarContrast'
  | 'themeSidebarContrastLight'
  | 'themeWorkAreaContrast'
  | 'themeWorkAreaContrastLight'
  | 'themeRoles'
  | 'terminalGhosttyTheme'
  | 'terminalGhosttyLightTheme'
  | 'terminalBackgroundMode'
  | 'terminalBackgroundModeLight';

type Colours = Pick<GhostexSettings, RemovedThemePresetKey>;

function matchesRemovedPreset(mode: 'dark' | 'light', square: string, tint: string, accent: string | undefined): boolean {
  if (square !== 'custom' || accent === undefined) return false;
  const savedTint = tint.trim().toLowerCase();
  const savedAccent = accent.trim().toLowerCase();
  return REMOVED_PRESETS.some(
    ([presetMode, own, subtle, presetAccent]) =>
      presetMode === mode && (savedTint === own || savedTint === subtle) && savedAccent === presetAccent,
  );
}

/**
 * The settings that put `colours` back on the default look where they still hold a removed preset, per appearance;
 * an empty patch when neither appearance does. Colourfulness and the terminal background, which every preset wrote
 * when they were one value for both, go back in both setups with either (theme/setups.ts).
 */
export function removedThemePresetReset(colours: Colours, defaults: Colours): Partial<Colours> {
  const dark = matchesRemovedPreset(
    'dark',
    colours.darkThemePreset,
    colours.customSidebarTitlebarBackgroundTintColor,
    colours.themeRoles.dark?.accent,
  );
  const light = matchesRemovedPreset(
    'light',
    colours.lightThemePreset,
    colours.customSidebarTitlebarLightBackgroundTintColor,
    colours.themeRoles.light?.accent,
  );
  if (!dark && !light) return {};
  return {
    ...(dark
      ? {
          customSidebarTitlebarBackgroundTintColor: defaults.customSidebarTitlebarBackgroundTintColor,
          customSidebarTitlebarBackgroundDarknessPercent: defaults.customSidebarTitlebarBackgroundDarknessPercent,
          terminalGhosttyTheme: defaults.terminalGhosttyTheme,
        }
      : {}),
    ...(light
      ? {
          customSidebarTitlebarLightBackgroundTintColor: defaults.customSidebarTitlebarLightBackgroundTintColor,
          customSidebarTitlebarLightBackgroundLightnessPercent:
            defaults.customSidebarTitlebarLightBackgroundLightnessPercent,
          terminalGhosttyLightTheme: defaults.terminalGhosttyLightTheme,
        }
      : {}),
    themeSidebarContrast: defaults.themeSidebarContrast,
    themeSidebarContrastLight: defaults.themeSidebarContrastLight,
    themeWorkAreaContrast: defaults.themeWorkAreaContrast,
    themeWorkAreaContrastLight: defaults.themeWorkAreaContrastLight,
    terminalBackgroundMode: defaults.terminalBackgroundMode,
    terminalBackgroundModeLight: defaults.terminalBackgroundModeLight,
    themeRoles: {
      ...colours.themeRoles,
      ...(dark ? { dark: { ...DEFAULT_DARK_THEME_ROLES } } : {}),
      ...(light ? { light: { ...DEFAULT_LIGHT_THEME_ROLES } } : {}),
    },
  };
}
