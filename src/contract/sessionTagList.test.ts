/**
 * Run with `bun test src/contract/sessionTagList.test.ts`. The Session Tags list with its six status entries: how a
 * stored list is read and written back, what Tag As and the tag filter offer, and every move the phone's Settings make
 * (drop, Move Up, Move Down, Move to top) through the one reorder function. Expectations come from the requirements.
 */

// A `!` in these cases marks a move the case expects to happen (`moveListedTagItem` and `moveHeldTagItem` give null
// when nothing moves) or an entry the listed list has, and an `as const` keeps literal types; neither checks anything
// at run time. Were such a move null or such an entry missing, the case fails at the latest where it is next read (a
// TypeError), on that line or a later one.

// The globals `bun test` gives a test file, typed here for `bunx tsc --noEmit` (the repo has no test types). The
// mocks stand in for React Native's icon components, which the tag catalog reaches and Bun cannot load; the module
// under test is imported after them.
type Matchers = {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toBeNull(): void;
  not: Matchers;
};
declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => Matchers;
declare const jest: { mock(specifier: string, factory: () => unknown): void };

const noop = () => null;
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, StyleSheet: { create: (styles: unknown) => styles } }));
jest.mock('react-native-svg', () => ({
  default: noop,
  Svg: noop,
  Path: noop,
  Circle: noop,
  Rect: noop,
  G: noop,
  Line: noop,
}));

const {
  defaultTagListItems,
  enabledVisibleTagFilters,
  enabledVisibleTagIds,
  listedTagItems,
  moveHeldTagItem,
  moveListedTagItem,
  normalizeTagListItems,
  storedTagListItems,
  switchHeldTagItem,
} = await import('./sessionTagList');

const CATALOG = { tags: {}, order: [] };
/** The six status entries' stored ids in their default order, as the shared contract fixes them. */
const STATUSES = [
  'status-needs-you',
  'status-question',
  'status-error',
  'status-finished',
  'status-working',
  'status-idle',
];
const status = (id: string, enabled = true, visible = true) => ({ id, type: 'status', enabled, visible });
const tag = (id: string, enabled = true, visible = true) => ({ id, type: 'tag', tag: id, enabled, visible });
const separator = (id: string) => ({ id, type: 'separator', enabled: true, visible: true });
const ids = (items: ReadonlyArray<{ id: string }>) => items.map((item) => item.id);

test('the first-run list starts with the six status entries in the default order, the old defaults after', () => {
  const items = normalizeTagListItems(null, null);
  expect(ids(items).slice(0, 6)).toEqual([
    'status-needs-you',
    'status-question',
    'status-error',
    'status-finished',
    'status-working',
    'status-idle',
  ]);
  expect(items.slice(0, 6).every((item) => item.kind === 'status' && item.enabled && item.visible)).toBe(true);
  // Bug stays off by default, as before.
  expect(items.find((item) => item.id === 'bug')).toEqual({ id: 'bug', kind: 'tag', enabled: false, visible: false });
});

test('status entries in the middle keep their places and flags through a write-back; Tag As offers none', () => {
  const stored = [
    tag('favorite'),
    status('status-working', false, false),
    tag('bug', true, true),
    status('status-needs-you'),
    separator('separator-priority-progress'),
    status('status-question'),
    status('status-error'),
    status('status-finished', true, false),
    status('status-idle'),
    tag('todo', false, false),
  ];
  const once = normalizeTagListItems(stored, CATALOG);
  const again = normalizeTagListItems(storedTagListItems(once), CATALOG);
  expect(again).toEqual(once);
  expect(ids(once).slice(0, 10)).toEqual(ids(stored));
  expect(once[1]).toEqual({ id: 'status-working', kind: 'status', enabled: false, visible: false });
  expect(once[7]).toEqual({ id: 'status-finished', kind: 'status', enabled: true, visible: false });
  expect(storedTagListItems(once)[1]).toEqual({ id: 'status-working', type: 'status', enabled: false, visible: false });
  const offered = enabledVisibleTagIds(stored, CATALOG, []);
  const all = [...offered.builtins.flat(), ...offered.custom];
  for (const id of STATUSES) expect(all.includes(id)).toBe(false);
  expect(all.includes('bug')).toBe(true);
});

test('the tag filter never offers a status entry', () => {
  const filters = enabledVisibleTagFilters(normalizeTagListItems(null, null), null);
  for (const id of STATUSES) expect(filters.includes(id)).toBe(false);
  expect(filters.includes('untagged')).toBe(true);
});

test('a stored list without status entries keeps every entry, its relative place and its flags', () => {
  const stored = [
    tag('bug', true, true),
    tag('favorite', false, true),
    separator('separator-type-untagged'),
    { id: 'untagged', type: 'untagged', enabled: false, visible: false },
    tag('design'),
  ];
  const items = normalizeTagListItems(stored, CATALOG);
  expect(ids(items).slice(0, 6)).toEqual(STATUSES);
  expect(items.slice(6, 11)).toEqual([
    { id: 'bug', kind: 'tag', enabled: true, visible: true },
    { id: 'favorite', kind: 'tag', enabled: false, visible: true },
    { id: 'separator-type-untagged', kind: 'separator', enabled: true, visible: true },
    { id: 'untagged', kind: 'untagged', enabled: false, visible: false },
    { id: 'design', kind: 'tag', enabled: true, visible: true },
  ]);
  expect(normalizeTagListItems(storedTagListItems(items), CATALOG)).toEqual(items);
});

test('a partial status list keeps the entries it has and gets the missing ones at its top', () => {
  const items = normalizeTagListItems([tag('bug'), status('status-error', false, false)], CATALOG);
  expect(ids(items).slice(0, 7)).toEqual([
    'status-needs-you',
    'status-question',
    'status-finished',
    'status-working',
    'status-idle',
    'bug',
    'status-error',
  ]);
  expect(items[6]).toEqual({ id: 'status-error', kind: 'status', enabled: false, visible: false });
});

test('duplicates and unknown entries are dropped as before', () => {
  const items = normalizeTagListItems(
    [status('status-idle'), status('status-idle', false, false), { id: 'status-unknown', type: 'status' }, 7],
    CATALOG,
  );
  expect(items.filter((item) => item.id === 'status-idle')).toEqual([
    { id: 'status-idle', kind: 'status', enabled: true, visible: true },
  ]);
  expect(items.some((item) => item.id === 'status-unknown')).toBe(false);
});

const LIST = normalizeTagListItems(
  [
    status('status-needs-you'),
    status('status-question', false, false),
    separator('separator-priority-progress'),
    status('status-error'),
    tag('bug', true, false),
    status('status-finished'),
    separator('separator-progress-type'),
    status('status-working'),
    status('status-idle'),
  ],
  CATALOG,
);
const separatorPlaces = (items: ReadonlyArray<{ id: string; kind: string }>) =>
  items
    .map((item, index) => (item.kind === 'separator' ? `${index}:${item.id}` : null))
    .filter((place) => place !== null);
const flagsById = (items: ReadonlyArray<{ id: string; enabled: boolean; visible: boolean }>) =>
  Object.fromEntries(items.map((item) => [item.id, [item.enabled, item.visible]]));

test('a drop, Move Up, Move Down and Move to top keep the same entries and flags in the new order', () => {
  const listed = ids(listedTagItems(LIST, true));
  const at = (id: string) => listed.indexOf(id);
  const drop = moveListedTagItem(LIST, 'status-working', at('status-finished'), true)!;
  const up = moveListedTagItem(LIST, 'bug', at('bug') - 1, true)!;
  const down = moveListedTagItem(LIST, 'status-question', at('status-question') + 1, true)!;
  const top = moveListedTagItem(LIST, 'status-idle', 0, true)!;
  for (const next of [drop, up, down, top]) {
    expect(ids(next).slice().sort()).toEqual(ids(LIST).slice().sort());
    expect(flagsById(next)).toEqual(flagsById(LIST));
  }
  const listedOf = (items: typeof LIST) => ids(listedTagItems(items, true)).slice(0, 7);
  expect(listedOf(drop)).toEqual([
    'status-needs-you',
    'status-question',
    'status-error',
    'bug',
    'status-working',
    'status-finished',
    'status-idle',
  ]);
  expect(listedOf(up)).toEqual([
    'status-needs-you',
    'status-question',
    'bug',
    'status-error',
    'status-finished',
    'status-working',
    'status-idle',
  ]);
  expect(listedOf(down)).toEqual([
    'status-needs-you',
    'status-error',
    'status-question',
    'bug',
    'status-finished',
    'status-working',
    'status-idle',
  ]);
  expect(listedOf(top)[0]).toBe('status-idle');
});

test('every separator keeps its place in the stored list; the others change places around them', () => {
  for (const [id, position] of [
    ['status-working', 0],
    ['status-needs-you', 5],
    ['bug', 1],
  ] as const) {
    const next = moveListedTagItem(LIST, id, position, true)!;
    expect(separatorPlaces(next)).toEqual(separatorPlaces(LIST));
    expect(ids(listedTagItems(next, true))[position]).toBe(id);
  }
});

test('with grouping off the hidden status entries keep their places while hand tags move', () => {
  const statusPlaces = (items: typeof LIST) =>
    items
      .map((item, index) => (item.kind === 'status' ? `${index}:${item.id}` : null))
      .filter((place) => place !== null);
  const listed = ids(listedTagItems(LIST, false));
  expect(listed.some((id) => id.startsWith('status-'))).toBe(false);
  const next = moveListedTagItem(LIST, 'design', 0, false)!;
  expect(statusPlaces(next)).toEqual(statusPlaces(LIST));
  expect(separatorPlaces(next)).toEqual(separatorPlaces(LIST));
  expect(ids(listedTagItems(next, false))[0]).toBe('design');
});

test('a move past either end, to its own place or of an unlisted entry writes nothing', () => {
  const listed = listedTagItems(LIST, true);
  expect(moveListedTagItem(LIST, listed[0]!.id, -1, true)).toBeNull();
  expect(moveListedTagItem(LIST, listed[listed.length - 1]!.id, listed.length, true)).toBeNull();
  expect(moveListedTagItem(LIST, 'bug', ids(listed).indexOf('bug'), true)).toBeNull();
  expect(moveListedTagItem(LIST, 'separator-priority-progress', 0, true)).toBeNull();
  expect(moveListedTagItem(LIST, 'status-idle', 0, false)).toBeNull();
});

test('The default list round-trips unchanged', () => {
  expect(normalizeTagListItems(storedTagListItems(defaultTagListItems()), CATALOG)).toEqual(defaultTagListItems());
});

test('a move keeps held entries the selected computer does not know, in place and as held', () => {
  // A custom tag from another computer, held first and switched off, that this computer's (empty) catalog lacks, and a
  // separator this app does not know, after the eighth entry.
  const custom = { id: 'custom-release', type: 'tag', tag: 'custom-release', enabled: false, visible: false };
  const separator = { id: 'separator-from-a-newer-app', type: 'separator', enabled: true, visible: true };
  const known = storedTagListItems(defaultTagListItems());
  const held = [custom, ...known.slice(0, 8), separator, ...known.slice(8)];
  const read = normalizeTagListItems(held, CATALOG);
  expect(ids(read).includes('custom-release')).toBe(false);
  const next = moveHeldTagItem(held, CATALOG, 'status-working', 0, true)!;
  expect(next.length).toBe(held.length);
  expect(next[0]).toEqual(custom);
  expect(next[9]).toEqual(separator);
  const after = normalizeTagListItems(next, CATALOG);
  expect(ids(listedTagItems(after, true))[0]).toBe('status-working');
  expect(flagsById(after)).toEqual(flagsById(read));
  // Nothing moves: nothing to save. Without a held list, the move saves the list as read.
  expect(moveHeldTagItem(held, CATALOG, 'status-needs-you', 0, true)).toBeNull();
  expect(moveHeldTagItem(null, CATALOG, 'status-working', 0, true)).toEqual(
    storedTagListItems(moveListedTagItem(defaultTagListItems(), 'status-working', 0, true)!),
  );
});

/**
 * A held list with a custom tag this computer's (empty) catalog lacks, first and switched off, and a separator this app
 * does not know after the eighth entry: both are entries another computer may still know.
 */
function heldWithUnknownEntries() {
  const custom = { id: 'custom-release', type: 'tag', tag: 'custom-release', enabled: false, visible: false };
  const separator = { id: 'separator-from-a-newer-app', type: 'separator', enabled: true, visible: true };
  const known = storedTagListItems(defaultTagListItems());
  return [custom, ...known.slice(0, 8), separator, ...known.slice(8)];
}
/** `held` (stored entries) with only entry `id`'s two switches set to `shown`. */
const switched = (held: readonly unknown[], id: string, shown: boolean) =>
  held.map((entry) =>
    typeof entry === 'object' && entry !== null && 'id' in entry && entry.id === id
      ? { ...entry, enabled: shown, visible: shown }
      : entry,
  );

test("a tag's switch saves the held list with only that entry changed, keeping entries the computer does not know", () => {
  const held = heldWithUnknownEntries();
  expect(switchHeldTagItem(held, CATALOG, 'bug', true)).toEqual(switched(held, 'bug', true));
  expect(switchHeldTagItem(held, CATALOG, 'favorite', false)).toEqual(switched(held, 'favorite', false));
});

test("a status entry's switch saves the held list the same way", () => {
  const held = heldWithUnknownEntries();
  expect(switchHeldTagItem(held, CATALOG, 'status-error', false)).toEqual(switched(held, 'status-error', false));
});

test("a custom tag's switch saves the held list the same way when the selected computer knows the tag", () => {
  const review = { id: 'custom-review', type: 'tag', tag: 'custom-review', enabled: false, visible: false };
  const catalog = {
    order: ['custom-review'],
    tags: { 'custom-review': { tagId: 'custom-review', name: 'Review', icon: 'server', color: '#3366cc' } },
  };
  // Held among the hand tags, not last, so that a switch which also moved it would be seen.
  const base = heldWithUnknownEntries();
  const held = [...base.slice(0, 12), review, ...base.slice(12)];
  const next = switchHeldTagItem(held, catalog, 'custom-review', true);
  expect(next.length).toBe(held.length);
  expect(next[12]).toEqual({ ...review, enabled: true, visible: true });
  expect(next).toEqual(switched(held, 'custom-review', true));
});

test("No tag's switch saves the held list the same way", () => {
  const held = heldWithUnknownEntries();
  expect(switchHeldTagItem(held, CATALOG, 'untagged', false)).toEqual(switched(held, 'untagged', false));
});

test('without a held list, a switch saves the list as read with that entry changed', () => {
  expect(switchHeldTagItem(null, CATALOG, 'bug', true)).toEqual(
    switched(storedTagListItems(defaultTagListItems()), 'bug', true),
  );
});
