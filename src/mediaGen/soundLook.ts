import type { SoundLook } from '../components/sound/SoundPlayer';
import type { Appearance } from '../theme/useAppearance';

/** The sound player's colours on Media Gen's sheets. */
export function mediaSoundLook(appearance: Appearance): SoundLook {
  return {
    fill: appearance.neutralFill,
    border: 'transparent',
    foreground: appearance.foreground,
    muted: appearance.muted,
    accent: appearance.foreground,
    onAccent: appearance.page,
    error: appearance.muted,
  };
}
