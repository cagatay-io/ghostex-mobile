/**
 * Run with `bun test src/screens/settings/search/settingsSearch.test.ts`. The Settings search result for Group sessions
 * by tags in both sidebars, through the real search (`searchSettings`) and the real landing choice of the opened page
 * (`focusedAnchor`), over the rows Sidebar & Sessions' Layout section draws in each sidebar (SessionsListPage.tsx).
 * Expectations come from the requirements: in the Project sidebar the result says where
 * the switch is and leads to the Sidebar choice without changing it; once Unified is chosen there, the switch's row is
 * on the page and the landing moves to it; in the Unified sidebar the result opens the switch.
 */

// A `!` or an `as` in these cases reads a value the case has just made (a move that moves, a group its sessions fill, a
// written list of stored entries, a result with its landing place); were it missing, the case fails at that line.

// The globals `bun test` gives a test file, typed here for `bunx tsc --noEmit` (the repo has no test types). The
// mocks stand in for the modules that only tell the Settings list which other pages this phone has (notifications,
// Live Activities, crash reports, voice, updates, the Android self-update flag); the modules under test are imported
// after them. Nothing here loads React Native: the landing choice lives in settingsSearchFocus.ts.
type Matchers = { toBe(expected: unknown): void; toEqual(expected: unknown): void; toBeNull(): void; not: Matchers };
declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => Matchers;
declare const jest: { mock(specifier: string, factory: () => unknown): void };

jest.mock('../../../config/featureFlags', () => ({ ANDROID_SELF_UPDATE_ENABLED: false }));
jest.mock('../../../feedback/crashReports', () => ({ CRASH_REPORTS_IN_SETTINGS: true }));
jest.mock('../../../notifications/liveActivityPushStore', () => ({ LIVE_ACTIVITY_PUSH_SUPPORTED: true }));
jest.mock('../../../notifications/notificationCentre', () => ({ NOTIFICATIONS_SUPPORTED: true }));
jest.mock('../../../notifications/liveActivity', () => ({ LIVE_ACTIVITY_SUPPORTED: true }));
jest.mock('../../../updates/overTheAir', () => ({ OTA_ENABLED: true }));
jest.mock('../../../voice/conversation', () => ({ VOICE_SUPPORTED: true }));

const { searchSettings } = await import('./settingsSearchIndex');
const { focusedAnchor } = await import('./settingsSearchFocus');
const { SessionGroupsCopy } = await import('../../../copy');

const SECTION = 'settings:sessions-list:sidebar';
const SWITCH = 'Group sessions by tags';
const row = (label: string) => ({ section: SECTION, kind: 'row' as const, label });

/** The Layout section's anchors as SessionsListPage draws them in each sidebar, in order. */
const PROJECT_ROWS = [
  { section: SECTION, kind: 'header' as const, label: 'Layout' },
  row('Sidebar'),
  row('Separate by machine'),
  row('Merge copies of the same repository'),
  row('Hide projects without sessions'),
  row('Worktree sessions show in their project'),
  row("Hide sessions and projects from computers that aren't connected"),
  row('Group working sessions'),
  row('Pinned order'),
  row('Enable session parking'),
];
const UNIFIED_ROWS = [
  ...PROJECT_ROWS.slice(0, 4),
  row(SWITCH),
  row('Moving section'),
  row('Group by project'),
  row('Session order'),
  ...PROJECT_ROWS.slice(8),
];

const resultFor = (query: string, title: string, sidebar: 'project' | 'unified') => {
  const found = searchSettings(query, ['sessionsList'], sidebar).find((result) => result.title === title);
  if (found === undefined) throw new Error(`no result ${title} for ${query}`);
  return found;
};

test('in the Unified sidebar the result opens the switch, as before', () => {
  const result = resultFor(SWITCH, SWITCH, 'unified');
  expect(result.description).toBe('Group Unified by the Session Tags order. Change the order in Session Tags.');
  expect(result.focus).toEqual({ section: SECTION, target: { kind: 'row', label: SWITCH } });
  expect(focusedAnchor(UNIFIED_ROWS, result.focus!)).toEqual({ anchor: row(SWITCH), exact: true });
});

test('in the Project sidebar the result names the Unified sidebar and leads to the Sidebar choice', () => {
  const result = resultFor(SWITCH, SWITCH, 'project');
  expect(result.description).toBe(SessionGroupsCopy.searchInProjectSidebar);
  expect(result.focus).toEqual({
    section: SECTION,
    target: { kind: 'row', label: SWITCH },
    standIn: { kind: 'row', label: 'Sidebar' },
  });
  // The Project sidebar's page has no switch row: the landing takes the Sidebar choice, not the section's top.
  expect(focusedAnchor(PROJECT_ROWS, result.focus!)).toEqual({ anchor: row('Sidebar'), exact: false });
  // Unified chosen there: the switch's row is on the page, in the same section, and the landing moves to it.
  expect(focusedAnchor(UNIFIED_ROWS, result.focus!)).toEqual({ anchor: row(SWITCH), exact: true });
});

test('the other Unified-only results stay as they were in both sidebars', () => {
  for (const title of ['Moving section', 'Group by project']) {
    const project = resultFor(title, title, 'project');
    const unified = resultFor(title, title, 'unified');
    expect(project).toEqual(unified);
    expect(project.focus).toEqual({ section: SECTION, target: { kind: 'row', label: title } });
  }
});
