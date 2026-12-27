/** The words of the Sessions page's project list: its rows' second lines, its title and the Spaces sheet. */

import { localized, t } from '../i18n';

/** A sentence with its values filled in, so each language places them itself. */
const fill = (sentence: string, values: Readonly<Record<string, string | number>>): string =>
  t(sentence).replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));

export const SessionsPageCopy = localized({
  /** Under a chat's name: what started it. */
  automation: 'Automation',
  /** Under a chat's name, when it runs on another computer than its project's other chats. */
  onComputer: (computer: string) => fill('On {computer}', { computer }),
  justNow: 'Just now',
  minutesAgo: (count: number) => fill('{count} min ago', { count }),
  hoursAgo: (count: number) => fill('{count} h ago', { count }),
  daysAgo: (count: number) => fill('{count} d ago', { count }),
  /** A snoozed chat. */
  snoozed: 'Snoozed',
  snoozedMinutes: (count: number) => fill('Snoozed for {count} min', { count }),
  snoozedHours: (count: number) => fill('Snoozed for {count} h', { count }),
  snoozedDays: (count: number) => fill('Snoozed for {count} d', { count }),
  /** A Delayed Send and a Close After Done, in front of their countdown. */
  sendsIn: (time: string) => fill('Sends in {time}', { time }),
  closesIn: (time: string) => fill('Closes in {time}', { time }),
  /** A chat that waits for its account's limit, beside a clock. */
  resetsIn: (time: string) => fill('Limit resets in {time}', { time }),
  /** The bottom bar's words, short enough for five buttons side by side; Usage is `PanesCopy.usageType`. */
  barVoice: 'Voice',
  barSearch: 'Search',
  barWeb: 'Web',
  barDevices: 'Devices',
  /** The Devices button for screen readers. */
  computers: 'Computers',
  /** Under the page's title. */
  noChats: 'No chats',
  oneChat: '1 chat',
  chats: (count: number) => fill('{count} chats', { count }),
  oneChatOn: (computer: string) => fill('1 chat on {computer}', { computer }),
  chatsOn: (count: number, computer: string) => fill('{count} chats on {computer}', { count, computer }),
  chatsMostOn: (count: number, computer: string) => fill('{count} chats, most on {computer}', { count, computer }),
  /** The sheet the title opens, and what a tap on the title does, for screen readers. */
  spaces: 'Spaces',
  titleHint: 'Shows your other Spaces',
  spaceMenuHint: "Touch and hold for the Space's menu",
  /** A project header's +: the agents, a terminal and a coordinator to start in it. */
  startIn: (project: string) => fill('Start something in {project}', { project }),
  options: (project: string) => fill('{project} options', { project }),
  showThreads: (count: number) => fill('Show {count} threads', { count }),
  hideThreads: (count: number) => fill('Hide {count} threads', { count }),
});
