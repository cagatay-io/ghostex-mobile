/**
 * Settings › Permissions and the level sheet after pairing: the same three levels and notice as the
 * computer's Settings > Permissions and its onboarding step (apps/desktop/src/app/window/onboarding/permissions_step.rs
 * in the Ghostex repo), in the phone's words.
 */

import { localized } from '../i18n';
import type { PermissionLevel } from '../settings/permissionLevel';

export const PermissionsCopy = localized({
  title: 'Permissions',
  pageDetail: 'How agents ask before acting on each computer',
  computerLabel: 'Computer',
  levelSection: 'Level',
  levelCaption: (computer: string) => `How every agent on ${computer} asks before acting.`,
  recommended: 'Recommended',
  custom: 'Custom',
  customNote: (computer: string) =>
    `Some switches on ${computer} no longer match this level. Pick a level to set them all again.`,
  footer:
    'Pairing and Collab approvals always ask. Delete checks, folder trust and project levels are on the computer, in Settings > Permissions.',
  noComputers: 'Pair a computer to set how its agents ask.',
  saving: 'Saving…',
  failed: 'Level not changed',
  savedTitle: 'Permission level set',
  levels: {
    'ask-everything': {
      label: 'Ask for everything',
      detail: 'Asks before edits, file copies, shell commands, trusting a new folder, and leaving plan mode.',
    },
    'ask-risky': {
      label: 'Ask for risky things',
      detail:
        'Allows reads, edits, builds, and tests inside your project. Asks before risky commands, deletes, or changing files outside your project.',
    },
    'skip-permissions': {
      label: 'Skip permissions',
      detail:
        'Allows edits, commands, file copies, folder trust, and plan-to-edit switches automatically. Delete commands are checked by the supervisor model first.',
    },
  } satisfies Record<PermissionLevel, { label: string; detail: string }>,
  notice: {
    title: 'Turn on Skip permissions?',
    body: 'Agents will edit and copy files, trust your project folders, leave plan mode, and run commands without asking you first.',
    responsibilityLabel: 'Your responsibility',
    responsibility: 'Back up your data and run agents in a sandbox or Cloud Box when working with untrusted code.',
    checkedLabel: 'Still checked',
    checked:
      'Delete commands go to the supervisor model first. Removing your home, system, or project folder is always blocked.',
    asksLabel: 'Still asks you',
    asks: 'Pairing a phone or computer, Easy Connect, Collab shares, and private secret cards.',
    presence: (ios: boolean) => `Turning this on asks for ${ios ? 'Face ID' : 'your fingerprint'} first.`,
    cancel: 'Cancel',
    confirm: 'Use Skip permissions',
    reason: 'Turn on Skip permissions',
  },
  sheet: {
    title: (computer: string) => `How should agents on ${computer} ask?`,
    body: 'Pick a level. You can change it anytime in Settings › Permissions.',
    continue: 'Continue',
  },
});
