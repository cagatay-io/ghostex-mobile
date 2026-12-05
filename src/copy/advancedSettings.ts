/**
 * Settings › Advanced. Kept apart from src/copy.ts so that file stays under the size limit; the same rules apply (no
 * em dashes).
 */

import { localized } from '../i18n';
export const AdvancedSettingsCopy = localized({
  /** Under the Terminal section's "Soft keyboard" row, on iOS only. */
  softKeyboardIosNote:
    'Android only: lets a tap on the terminal bring up the keyboard. On iPhone a keyboard button brings it up.',
} as const);
