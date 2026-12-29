import { localized } from '../i18n';
import { fill } from '../i18n/fill';

/** Download: a file of the computer saved on the phone (`files/savePhoneFile.ts`). */
export const SaveFileCopy = localized({
  download: 'Download',
  /** The button's name for a screen reader. */
  downloadNamed: (name: string) => fill('Download {name}', { name }),
  downloading: (name: string) => fill('Downloading {name}…', { name }),
  cancel: 'Cancel',
  saved: (name: string) => fill('{name} is saved on this phone.', { name }),
  open: 'Open',
  noApp: 'No app on this phone opens this file.',
  failed: (name: string) => fill("Couldn't download {name}", { name }),
  computerMissing: 'This computer is not on the phone any more.',
  noFile: 'The computer did not send the file.',
} as const);
