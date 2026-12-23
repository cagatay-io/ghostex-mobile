/**
 * The Settings pages, and the two lists of the Settings home: the pages that change this phone, and the ones that change
 * a computer. Names follow the desktop Settings where one exists (Themes, Chat, Terminal, Notifications: the desktop
 * files its sounds under Notifications).
 *
 * CDXC:Settings 2026-12-24 DECISION: User (phone Settings pages, Q2450) picked "This phone and your computer": "A switch at the top splits everything in two: what changes this phone, and what changes the computer." Rows are an icon, a name and what it is set to, in cards of related pages, with no description line. A page never mixes the two, so the computer's half of Chat is Agents, the phone's half of Voice is Voice on this phone, and Connection's Memory section is a page of the computer's.
 */

import { localized } from '../../i18n';
import { ANDROID_SELF_UPDATE_ENABLED } from '../../config/featureFlags';
import { DemoCopy } from '../../demo/copy';
import {
  LicencesCopy,
  LiveActivityCopy,
  NotificationSoundsCopy,
  NotificationsCopy,
  ShortRepliesCopy,
} from '../../copy';
import { CrashReportsSettingsCopy } from '../../copy/crashReports';
import { CRASH_REPORTS_IN_SETTINGS } from '../../feedback/crashReports';
import { OTA_ENABLED } from '../../updates/overTheAir';
import { LIVE_ACTIVITY_SUPPORTED } from '../../notifications/liveActivity';
import { VOICE_SUPPORTED } from '../../voice/conversation';
import type { SettingsIconName } from './settingsIcons';

export type SettingsPageId =
  | 'updates'
  | 'experience'
  | 'theme'
  | 'sessionsList'
  | 'chat'
  | 'agents'
  | 'voice'
  | 'phoneVoice'
  | 'terminal'
  | 'keyboard'
  | 'shortReplies'
  | 'notifications'
  | 'liveActivity'
  | 'connection'
  | 'memory'
  | 'sync'
  | 'backgroundModel'
  | 'mediaGen'
  | 'coordinators'
  | 'permissions'
  | 'autopilot'
  | 'agentsHub'
  | 'connectors'
  | 'collab'
  | 'advanced'
  | 'privacy'
  | 'demo'
  | 'readAloudVoice'
  | 'dictateLanguage'
  | 'allowedFolders'
  | 'finishedSound'
  | 'needsYouSound'
  | 'terminalPaletteDark'
  | 'terminalPaletteLight'
  | 'licences'
  | 'crashReports';

/**
 * `badge`: a product-state label drawn beside the page's title in the list and on its page ("Beta").
 *
 * CDXC:Connectors 2026-12-11 DECISION: the user asked to mark the Connectors page and the Connectors Hub as Beta for now: a Beta badge beside its title in Settings, its Settings search row and the phone's Connectors screen.
 */
export const SETTINGS_PAGES: Readonly<Record<SettingsPageId, { title: string; description: string; badge?: string }>> =
  localized({
    updates: { title: 'Updates', description: 'The app, the update it runs, and what is waiting.' },
    experience: {
      title: 'Experience',
      description: 'Pick how much the chat box, chat and sidebar show.',
    },
    theme: { title: 'Themes', description: 'Looks, subtle colours, fine-tune roles, and copying from a computer.' },
    sessionsList: {
      title: 'Sessions',
      description: 'How the sessions list is organized, synced with your computers.',
    },
    chat: { title: 'Chat', description: 'How chats look and read on this phone.' },
    agents: { title: 'Agents', description: 'How agents run, and when their long chats are compacted.' },
    voice: { title: 'Voice', description: 'Dictation and the voice agent on the computer.' },
    phoneVoice: {
      title: 'Voice on this phone',
      description: 'Dictation on this phone, its microphone, and music in calls.',
    },
    terminal: { title: 'Terminal', description: 'Font size, background, screen and tab behavior.' },
    keyboard: { title: 'Keyboard', description: 'Command pad, its keys and agent hotkeys.' },
    shortReplies: { title: ShortRepliesCopy.pageTitle, description: ShortRepliesCopy.pageDescription },
    notifications: { title: NotificationsCopy.title, description: NotificationsCopy.settings.pageDescription },
    liveActivity: { title: LiveActivityCopy.pageTitle, description: LiveActivityCopy.pageDescription },
    connection: {
      title: 'Connection',
      description: CRASH_REPORTS_IN_SETTINGS
        ? CrashReportsSettingsCopy.connectionIntro
        : 'Your computers, their routes, reconnecting and logs.',
    },
    memory: { title: 'Memory', description: 'What Ghostex does when the computer runs out of memory.' },
    sync: { title: 'Sync', description: 'Carrying Spaces and settings between your computers.' },
    backgroundModel: {
      title: 'Background model',
      description: "Small, fast model for Ghostex's automatic and on-demand jobs.",
    },
    mediaGen: {
      title: 'Media Gen',
      description: 'Image, image-edit, and video models, API keys, spending caps, and main computer gallery.',
    },
    coordinators: {
      title: 'Coordinators',
      description: 'What threads start on, when usage runs low, and the playbook.',
    },
    permissions: { title: 'Permissions', description: 'How agents ask before acting on each computer.' },
    autopilot: { title: 'Autopilot', description: 'Keep sessions going while you are away, and what it did.' },
    // Settings › Agents Hub (AgentsHubPage.tsx); the chat's Manage skills opens it too.
    agentsHub: {
      title: 'Agents Hub',
      description: 'Skills and instructions for every agent. Ghostex keeps them all in step.',
    },
    // Listed only while a computer has Connectors on (settings/connectors.ts `useConnectorsListed`).
    connectors: {
      title: 'Connectors',
      description: 'What each agent reaches, and connecting apps once for all of them.',
      badge: 'Beta',
    },
    collab: {
      title: 'Shared Chats',
      description: 'An extension: share a chat through a link that opens it in a browser.',
    },
    advanced: { title: 'Advanced', description: 'Older settings most people never change.' },
    privacy: {
      title: 'Privacy & Analytics',
      description: 'Broadcast mode, anonymous usage analytics, and what Ghostex sends.',
    },
    demo: { title: DemoCopy.settingsTitle, description: DemoCopy.settingsDescription },
    licences: { title: LicencesCopy.pageTitle, description: LicencesCopy.pageDescription },
    // Opened from Settings › Chat's Read aloud rows, not listed on the Settings home.
    readAloudVoice: { title: 'Read aloud voice', description: "Which of this phone's voices reads replies aloud." },
    // Opened from Settings › Voice, for the computer picked there; not listed on the Settings home.
    dictateLanguage: { title: 'Language', description: 'The language Dictate listens for.' },
    // Opened from Settings › Permissions, for the computer picked there; not listed on the Settings home.
    allowedFolders: {
      title: 'Allowed folders',
      description: 'Folders outside the project where Autopilot may change and delete files.',
    },
    // Opened from Settings › Notifications' Sound rows, not listed on the Settings home.
    finishedSound: { title: NotificationSoundsCopy.finished, description: NotificationSoundsCopy.finishedDescription },
    needsYouSound: { title: NotificationSoundsCopy.needsYou, description: NotificationSoundsCopy.needsYouDescription },
    // Opened from Settings › Themes' Terminal palettes rows, not listed on the Settings home.
    terminalPaletteDark: { title: 'Terminal palette in dark mode', description: 'The terminal colours in dark mode.' },
    terminalPaletteLight: {
      title: 'Terminal palette in light mode',
      description: 'The terminal colours in light mode.',
    },
    // Opened from Settings › Connection's Troubleshooting rows (iOS), not listed on the Settings home.
    crashReports: { title: CrashReportsSettingsCopy.title, description: CrashReportsSettingsCopy.pageIntro },
  });

/** What a Settings page changes: this phone, or a computer. */
export type SettingsSide = 'phone' | 'computer';

/** The Settings home's lists: one card per group of pages. */
export const SETTINGS_PAGE_GROUPS: Readonly<Record<SettingsSide, readonly (readonly SettingsPageId[])[]>> = {
  phone: [
    ['experience', 'theme', 'sessionsList', 'chat', 'shortReplies'],
    ['terminal', 'keyboard', ...(VOICE_SUPPORTED ? (['phoneVoice'] as const) : [])],
    ['notifications', ...(LIVE_ACTIVITY_SUPPORTED ? (['liveActivity'] as const) : [])],
    [
      'connection',
      ...(ANDROID_SELF_UPDATE_ENABLED || OTA_ENABLED ? (['updates'] as const) : []),
      'privacy',
      'advanced',
      'demo',
      'licences',
    ],
  ],
  computer: [
    ['agents', 'agentsHub', 'coordinators', 'backgroundModel', 'mediaGen', 'connectors'],
    ['permissions', 'autopilot'],
    ...(VOICE_SUPPORTED ? [['voice'] as const] : []),
    ['collab', 'sync', 'memory'],
  ],
};

/** Every listed page in the home's order; `demo` and `connectors` are listed only while their feature is there. */
export const SETTINGS_PAGE_ORDER: readonly SettingsPageId[] = [
  ...SETTINGS_PAGE_GROUPS.phone,
  ...SETTINGS_PAGE_GROUPS.computer,
].flat();

const COMPUTER_PAGES: ReadonlySet<SettingsPageId> = new Set([
  ...SETTINGS_PAGE_GROUPS.computer.flat(),
  'dictateLanguage',
  'allowedFolders',
]);

export function settingsPageSide(page: SettingsPageId): SettingsSide {
  return COMPUTER_PAGES.has(page) ? 'computer' : 'phone';
}

/**
 * Whether a page saves on the computer picked at its top (`SettingsComputerButton`). Sync is about all of them at once,
 * and usage analytics is one switch for this phone and that computer.
 */
export function settingsPageUsesComputer(page: SettingsPageId): boolean {
  return page === 'privacy' || (page !== 'sync' && COMPUTER_PAGES.has(page));
}

export const SETTINGS_PAGE_ICONS: Readonly<Partial<Record<SettingsPageId, SettingsIconName>>> = {
  experience: 'sparkles',
  theme: 'palette',
  sessionsList: 'layout-sidebar',
  chat: 'message-circle',
  shortReplies: 'send',
  terminal: 'terminal-2',
  keyboard: 'keyboard',
  phoneVoice: 'microphone',
  notifications: 'bell',
  liveActivity: 'device-mobile',
  connection: 'cloud',
  updates: 'circle-arrow-up',
  privacy: 'shield',
  advanced: 'adjustments-horizontal',
  demo: 'test-pipe',
  licences: 'file-text',
  agents: 'code-dots',
  agentsHub: 'book',
  coordinators: 'sitemap',
  backgroundModel: 'bolt',
  mediaGen: 'photo',
  connectors: 'plug-connected',
  permissions: 'barrier-block',
  autopilot: 'plane',
  voice: 'headset',
  collab: 'users-group',
  sync: 'refresh',
  memory: 'cpu',
};
