import { mergeComputers } from '../contract/mergedComputers';
import { buildDrawerItems } from '../contract/grouping';
import { normalizeMobileSummary } from '../contract/mobileSummary/parseSummary';
import { activeProjectIds, filterSummaryForActiveProjects } from './activeProjects';
import { HOME_SPACE_ID, rowSpaces } from './homeSpace';
import { OTHER_SIDEBAR_SPACE_ID } from './otherSpace';
import { filterSummaryForSpace, resolveSelectedSpaceId } from './spaceFilter';

declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => { toBe(expected: unknown): void; toEqual(expected: unknown): void };

const NOW = Date.parse('2026-12-30T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(NOW - hours * HOUR).toISOString();

type Row = Record<string, unknown>;

const project = (projectId: string, extra: Row = {}): Row => ({
  projectId,
  name: projectId,
  path: `/home/me/${projectId}`,
  ...extra,
});
const bot = (projectId: string, made: number, look: Row = {}): Row =>
  project(projectId, {
    gbotsProject: true,
    createdAt: ago(made),
    gbotsBot: { id: `b_${projectId}`, name: projectId, ...look },
  });
const home = project('ai', { isHome: true });
const chats = project('chats', { isNoProject: true });

function computer(projects: Row[], extra: Row = {}, sessions: Row[] = []) {
  const summary = normalizeMobileSummary({
    projects,
    sessions: sessions.map((session) => ({
      provider: 'zmx',
      kind: 'agent',
      activity: 'idle',
      title: session.sessionId,
      lastInteractionAt: ago(1),
      ...session,
    })),
    ...extra,
  });
  if (summary === null) throw new Error('the made-up summary does not parse');
  return summary;
}

const space = (spaceId: string, memberProjectIds: string[]): Row => ({
  spaceId,
  name: spaceId,
  icon: 'stack',
  color: '#3aa675',
  memberCollectionIds: [],
  memberProjectIds,
});
const spacesOf = (...all: Row[]): Row => ({
  sidebarSpaces: {
    order: all.map((one) => one.spaceId),
    spaces: Object.fromEntries(all.map((one) => [one.spaceId, one])),
  },
});
const ordered = (...projectOrder: string[]): Row => ({ workspaceGroups: { projectOrder, projects: {} } });

const listed = (summary: ReturnType<typeof computer>) =>
  buildDrawerItems({
    machineId: 'm',
    summary,
    nowMs: NOW,
    expandedProjectKeys: new Set(),
    expandedCollectionIds: new Set(),
    expandedGroupKeys: new Set(),
    collapsedSessionKindKeys: new Set(),
  }).flatMap((item) => (item.type === 'PROJECT_HEADER' ? [item.projectId] : []));

test('A bot is at Home until a Space names it, and in no other Space', () => {
  const summary = computer(
    [home, chats, project('shop'), project('loose'), bot('ada', 5), bot('bo', 3)],
    spacesOf(space('work', ['shop', 'bo'])),
  );
  const inSpace = (id: string) => listed(filterSummaryForSpace(summary, id)).filter((shown) => shown !== 'chats');
  expect(inSpace(HOME_SPACE_ID)).toEqual(['ai', 'ada']);
  expect(inSpace('work')).toEqual(['bo', 'shop']);
  expect(inSpace(OTHER_SIDEBAR_SPACE_ID)).toEqual(['loose']);
});

test('Bots stand where they were dropped, new ones on top, and an old order says nothing about them', () => {
  const projects = [
    project('shop'),
    project('site'),
    bot('ada', 9),
    bot('bo', 5),
    bot('cy', 2),
    bot('pin', 20, { pinned: true }),
  ];
  const dropped = computer(projects, ordered('site', 'gbot:ada', 'shop', 'bo'));
  expect(listed(dropped)).toEqual(['pin', 'cy', 'bo', 'site', 'ada', 'shop']);
});

test('The one list of two computers keeps each bot in its place there', () => {
  const here = computer([project('shop'), bot('ada', 9)], ordered('shop', 'gbot:ada'));
  const there = computer([project('site'), bot('bo', 5), bot('cy', 2)], ordered('gbot:bo', 'site'));
  const merged = mergeComputers([
    { machineId: 'm1', summary: here },
    { machineId: 'm2', summary: there },
  ]).summary;
  expect(listed(merged)).toEqual(['cy', 'shop', 'ada', 'bo', 'site']);
});

test('The star lists a bot the user wrote to and a pinned one, never one that only worked by itself', () => {
  const chat = (projectId: string, extra: Row): Row => ({
    projectId,
    sessionId: `${projectId}-main`,
    gbotsChat: { botId: `b_${projectId}`, openedBy: 'user', main: true },
    ...extra,
  });
  const summary = computer(
    [
      project('shop'),
      bot('ada', 9),
      bot('bo', 9),
      bot('cy', 9),
      bot('left', 9, { leftActiveAt: ago(1) }),
      bot('back', 9, { leftActiveAt: ago(3) }),
      bot('pin', 9, { pinned: true }),
    ],
    { ...spacesOf(space('work', ['shop', 'ada'])), ...ordered('shop', 'gbot:ada') },
    [
      { projectId: 'shop', sessionId: 'mine', lastUserMessageAt: ago(1) },
      chat('ada', { lastUserMessageAt: ago(2) }),
      chat('bo', { activity: 'working' }),
      chat('cy', { lastUserMessageAt: ago(9) }),
      chat('left', { lastUserMessageAt: ago(2) }),
      chat('back', { lastUserMessageAt: ago(2) }),
      chat('pin', {}),
    ],
  );
  const context = { nowMs: NOW, focusedSessionId: null };
  expect([...activeProjectIds(summary, context)].sort()).toEqual(['ada', 'back', 'pin', 'shop']);
  // Each Space's in its own order, then those at Home.
  const star = filterSummaryForActiveProjects(summary, context, () => undefined);
  expect(listed(star)).toEqual(['shop', 'ada', 'pin', 'back']);
});

test('A Space with nothing but what Home has leaves the row, and one with a bot stays', () => {
  const summary = computer(
    [home, project('shop'), bot('ada', 2)],
    spacesOf(space('old', ['ai']), space('bots', ['ai', 'ada']), space('empty', []), space('work', ['shop'])),
  );
  const shown = rowSpaces(summary);
  expect(shown.order).toEqual(['bots', 'empty', 'work']);
  expect(resolveSelectedSpaceId(shown, 'old')).toBe(HOME_SPACE_ID);
  expect(resolveSelectedSpaceId(shown, HOME_SPACE_ID)).toBe(HOME_SPACE_ID);
  expect(resolveSelectedSpaceId(shown, 'gone')).toBe('bots');
});

test('While GBots are off none of their folders is in the list', () => {
  const summary = computer([project('shop'), project('ada', { gbotsProject: true })]);
  expect(listed(summary)).toEqual(['shop']);
});
