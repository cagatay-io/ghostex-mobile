import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

import type { TerminalColors } from '../../modules/ghostex-native/src/GhostexNative.types';
import { useSettingsStore } from '../settings/store';
import { useSystemIsLight } from './setupPreview';
import { terminalChrome, terminalColours, type TerminalChrome, type TerminalColourSettings } from './terminalColours';

/**
 * The terminal's colours (`terminalColours`) and the chrome over its background, for the React surfaces around the
 * native terminal; they change together with the colours `nativeSync` sends the terminal.
 */
export function useTerminalColours(): { colors: TerminalColors; chrome: TerminalChrome } {
  const settings = useSettingsStore(
    useShallow(({ settings }): TerminalColourSettings => ({
      darkThemePreset: settings.darkThemePreset,
      lightThemePreset: settings.lightThemePreset,
      customSidebarTitlebarBackgroundTintColor: settings.customSidebarTitlebarBackgroundTintColor,
      customSidebarTitlebarLightBackgroundTintColor: settings.customSidebarTitlebarLightBackgroundTintColor,
      customSidebarTitlebarBackgroundDarknessPercent: settings.customSidebarTitlebarBackgroundDarknessPercent,
      customSidebarTitlebarLightBackgroundLightnessPercent:
        settings.customSidebarTitlebarLightBackgroundLightnessPercent,
      themeSidebarContrast: settings.themeSidebarContrast,
      themeWorkAreaContrast: settings.themeWorkAreaContrast,
      themeSidebarContrastLight: settings.themeSidebarContrastLight,
      themeWorkAreaContrastLight: settings.themeWorkAreaContrastLight,
      sidebarTheme: settings.sidebarTheme,
      terminalColorScheme: settings.terminalColorScheme,
      terminalGhosttyTheme: settings.terminalGhosttyTheme,
      terminalGhosttyLightTheme: settings.terminalGhosttyLightTheme,
      importedTerminalPalettes: settings.importedTerminalPalettes,
      terminalBackgroundMode: settings.terminalBackgroundMode,
      terminalBackgroundModeLight: settings.terminalBackgroundModeLight,
      workspaceBackgroundColor: settings.workspaceBackgroundColor,
      workspaceBackgroundColorLight: settings.workspaceBackgroundColorLight,
    })),
  );
  const systemIsLight = useSystemIsLight();
  return useMemo(() => {
    const colors = terminalColours(settings, systemIsLight);
    return { colors, chrome: terminalChrome(colors.background) };
  }, [settings, systemIsLight]);
}
