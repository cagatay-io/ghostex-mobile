import { localized } from '../i18n';

/** Gx Air (beta), the much simpler look (src/gxAir/). Its own name and Gx Max stay as they are in every language. */
export const GxAirCopy = localized({
  settingHelp:
    'A second, much simpler look for this phone: your projects, and one chat at a time. The same chats and Inbox, and you can switch back at any time. Adds Switch to Gx Air to the ☰ menu.',
  switchToAir: 'Switch to Gx Air',
  switchToMax: 'Switch to Gx Max',
  menu: 'Settings and more',
  search: 'Search',
  newProject: 'New project',
  inbox: 'Inbox',
  askAnything: 'Ask anything about your projects',
  projects: 'Projects',
  noProjects: 'No projects yet. Tap + to add one.',
  archived: 'Archived',
  fold: 'Coordinators and sessions',
  coordinators: 'Coordinators',
  addCoordinator: 'Add a coordinator',
  sessions: 'Sessions',
  showMore: (count: number) => `Show ${count} more`,
  notConnected: (computer: string) => `${computer} is not connected`,
  yesterday: 'Yesterday',
  needsYou: 'needs you',
  new: 'new',
  working: 'working',
  message: 'Message',
  details: 'Details',
  detailsHint: 'Opens the details of this chat',
  helpers: 'Helpers',
  model: 'Model',
  sentMessages: 'Messages you sent',
  moreActions: 'More actions',
} as const);
