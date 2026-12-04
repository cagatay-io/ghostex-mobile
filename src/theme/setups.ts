/**
 * The Dark setup and the Light setup: every look setting is kept once for dark mode and once for light mode, and
 * which one shows is the Appearance choice (`sidebarTheme`: Dark, Light or Auto). The phone's copy of the desktop's
 * list (packages/settings-catalog/src/setups.rs); keep the names exactly.
 *
 * CDXC:Theming 2026-12-03 DECISION:
 * User: "let's completely separate this into 2. light mode and dark mode ... basically i wanna work just on light and
 * just on dark fully separate. some things shared between the 2 like font for ex but colors art and stuff like that
 * need to be separate ... i dont wanna show light mode themes when i'm in dark mode configuration ... user can pick
 * either to use dark or light mode (or auto) also separately from configuring these 2." `SETUP_SPLIT_KEYS` are the
 * settings that were one value for both and now have a light-mode twin, the dark key keeping its old name. Existing
 * users see nothing change (Q5959 "Nothing changes on screen"): `splitSetups` copies every old single value into the
 * light twin once, when the twin is not saved yet. Fonts, sizes, text strength and the chat and terminal theme
 * override (Follow app, Light, Dark) stay shared.
 * SEE-ALSO: packages/settings-catalog/src/setups.rs (the desktop's list), src/settings/store.ts (the one-time copy on
 * this phone), src/screens/settings/ThemePage.tsx (the page), src/settingsSync/appearanceSync.ts (the twins sync).
 */

/**
 * Look settings that were one value for both appearances and are now one per setup: the dark key (its old name) and
 * its light-mode twin. The phone keeps only some of them (`PHONE_SETUP_SPLIT_KEYS`); the rest are the desktop's.
 */
export const SETUP_SPLIT_KEYS = [
  ['themeSidebarContrast', 'themeSidebarContrastLight'],
  ['themeWorkAreaContrast', 'themeWorkAreaContrastLight'],
  ['windowArtDim', 'windowArtDimLight'],
  ['windowArtBlur', 'windowArtBlurLight'],
  ['windowArtStyle', 'windowArtStyleLight'],
  ['windowArtMonochrome', 'windowArtMonochromeLight'],
  ['windowGlassBlurRadius', 'windowGlassBlurRadiusLight'],
  ['windowGlassMenuBlurRadius', 'windowGlassMenuBlurRadiusLight'],
  ['windowGlassLiveSpeed', 'windowGlassLiveSpeedLight'],
  ['windowGlassLiveBrightness', 'windowGlassLiveBrightnessLight'],
  ['workspaceActivePaneBorderColor', 'workspaceActivePaneBorderColorLight'],
  ['terminalBackgroundMode', 'terminalBackgroundModeLight'],
  ['workspaceBackgroundColor', 'workspaceBackgroundColorLight'],
] as const;

/** Look settings that were already kept apart for dark and light mode before the setups: the dark and light key. */
export const SETUP_PAIRED_KEYS = [
  ['darkThemePreset', 'lightThemePreset'],
  ['customSidebarTitlebarBackgroundTintColor', 'customSidebarTitlebarLightBackgroundTintColor'],
  ['customSidebarTitlebarBackgroundDarknessPercent', 'customSidebarTitlebarLightBackgroundLightnessPercent'],
  ['windowArt', 'windowArtLight'],
  ['windowArtImage', 'windowArtImageLight'],
  ['windowGlassImageDark', 'windowGlassImageLight'],
  ['windowGlassVideoDark', 'windowGlassVideoLight'],
  ['windowGlassLiveStyleDark', 'windowGlassLiveStyleLight'],
  ['windowGlassSidebarOpacityDark', 'windowGlassSidebarOpacityLight'],
  ['windowGlassWorkAreaTintDark', 'windowGlassWorkAreaTintLight'],
  ['terminalGhosttyTheme', 'terminalGhosttyLightTheme'],
] as const;

export type SetupSplitDarkKey = (typeof SETUP_SPLIT_KEYS)[number][0];
export type SetupSplitLightKey = (typeof SETUP_SPLIT_KEYS)[number][1];

/** The split settings this phone keeps (it has no glass, artwork style or pane outline). */
export const PHONE_SETUP_SPLIT_KEYS = [
  ['themeSidebarContrast', 'themeSidebarContrastLight'],
  ['themeWorkAreaContrast', 'themeWorkAreaContrastLight'],
  ['windowArtDim', 'windowArtDimLight'],
  ['terminalBackgroundMode', 'terminalBackgroundModeLight'],
  ['workspaceBackgroundColor', 'workspaceBackgroundColorLight'],
] as const satisfies ReadonlyArray<readonly [SetupSplitDarkKey, SetupSplitLightKey]>;

export type PhoneSetupDarkKey = (typeof PHONE_SETUP_SPLIT_KEYS)[number][0];
export type PhoneSetupLightKey = (typeof PHONE_SETUP_SPLIT_KEYS)[number][1];

/** Transparency on in dark mode only (the old Automatic, labelled Dark only). */
export const WINDOW_GLASS_DARK_ONLY = 'auto';
/** Transparency on in both setups. */
export const WINDOW_GLASS_BOTH = 'frosted';
/** Transparency off in both setups. */
export const WINDOW_GLASS_OFF = 'opaque';
/** Transparency on in light mode only (new with the setups). */
export const WINDOW_GLASS_LIGHT_ONLY = 'lightOnly';

/** The key `key` (a dark key of `SETUP_SPLIT_KEYS`) is saved under in the `light` setup; any other key is shared. */
export function setupKey(key: string, light: boolean): string {
  if (!light) return key;
  return SETUP_SPLIT_KEYS.find(([dark]) => dark === key)?.[1] ?? key;
}

/** The dark key whose light-mode twin is `key`, when it is one. */
export function splitDarkKey(key: string): SetupSplitDarkKey | null {
  return SETUP_SPLIT_KEYS.find(([, twin]) => twin === key)?.[0] ?? null;
}

/**
 * Whether `key` belongs to one setup only (a dark or light key of either list), and which: `true` for light mode,
 * `false` for dark mode, `null` for a shared setting.
 */
export function setupOfKey(key: string): boolean | null {
  for (const [dark, light] of [...SETUP_SPLIT_KEYS, ...SETUP_PAIRED_KEYS]) {
    if (key === dark) return false;
    if (key === light) return true;
  }
  return null;
}

/** Whether Transparency `value` (a `windowGlass` value, or undefined for the default) is on in the `light` setup. */
export function windowGlassOn(value: string | undefined, light: boolean): boolean {
  if (value === WINDOW_GLASS_BOTH) return true;
  if (value === WINDOW_GLASS_OFF) return false;
  if (value === WINDOW_GLASS_LIGHT_ONLY) return light;
  return !light;
}

/** The `windowGlass` value for Transparency on in dark mode (`dark`) and in light mode (`light`). */
export function windowGlassValue(dark: boolean, light: boolean): string {
  if (dark && light) return WINDOW_GLASS_BOTH;
  if (dark) return WINDOW_GLASS_DARK_ONLY;
  if (light) return WINDOW_GLASS_LIGHT_ONLY;
  return WINDOW_GLASS_OFF;
}

/** `windowGlass` after turning Transparency `on` or off in the `light` setup only. */
export function windowGlassWith(saved: string | undefined, light: boolean, on: boolean): string {
  const darkOn = windowGlassOn(saved, false);
  const lightOn = windowGlassOn(saved, true);
  return light ? windowGlassValue(darkOn, on) : windowGlassValue(on, lightOn);
}

/**
 * What a theme made for the `light` setup changes, in that setup's keys: a split setting goes to its light-mode twin
 * and Transparency turns on or off in that setup only. `currentGlass` is the saved `windowGlass`, which the other
 * setup's Transparency is read from. The Appearance choice (`sidebarTheme`) is left out: applying a theme from
 * Settings never changes it.
 */
export function setupChanges(
  changes: Readonly<Record<string, unknown>>,
  light: boolean,
  currentGlass?: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === 'sidebarTheme') continue;
    if (key === 'windowGlass') {
      const on = windowGlassOn(typeof value === 'string' ? value : undefined, light);
      out[key] = windowGlassWith(currentGlass, light, on);
      continue;
    }
    out[setupKey(key, light)] = value;
  }
  return out;
}

/**
 * Gives the settings of someone who had Ghostex before the setups the same look in both: every split setting they
 * saved is copied into its light-mode twin, unless the twin is saved already, so it runs safely again. Returns whether
 * it changed anything.
 */
export function splitSetups(settings: Record<string, unknown>): boolean {
  let changed = false;
  for (const [dark, twin] of SETUP_SPLIT_KEYS) {
    if (Object.hasOwn(settings, twin) || !Object.hasOwn(settings, dark)) continue;
    settings[twin] = settings[dark];
    changed = true;
  }
  return changed;
}
