import { useHasScreenArtBackdrop } from '../../../theme/ScreenArtBackdrop';
import type { TranscriptTheme } from './theme';

/**
 * The fills your bubble and the chat box are drawn with: see-through while the theme's artwork shows behind the chat,
 * so the artwork shows through them as it does on the computer, else the opaque ones (the same colour over the plain
 * chat background).
 *
 * CDXC:Theming 2026-12-05 SEE-ALSO: packages/settings-catalog/src/data/themes.rs (`CLEAN_THEME_FILLS`) and
 * defaults.rs (`themeRoles`) in the Ghostex repository hold the built-in see-through values and the user's words.
 */
export function useChatGlassFills(theme: TranscriptTheme): { userBubble: string; composerBackground: string } {
  const art = useHasScreenArtBackdrop(theme.light);
  return art
    ? { userBubble: theme.userBubbleGlass, composerBackground: theme.composerGlass }
    : { userBubble: theme.userBubble, composerBackground: theme.composerBackground };
}
