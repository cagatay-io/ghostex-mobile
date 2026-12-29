import { expect, test } from 'bun:test';
import layout from '../../../session-menu/layout.generated.json';
import { normalizeMobileSummary } from '../../../contract/mobileSummary';
import { sessionMenuInputFromSummary, sessionMenuPlaces } from '../../../screens/sessions-screen/sidebar-menus';
import { moreActionsRows, sessionMenuRows } from './menus';

const defaults = [
  'rename',
  'filesLinks',
  'sideChat',
  'attach',
  'files',
  'changes',
  'newTerminal',
  'searchConversation',
];
const blank = defaults.map((_, i) => 'retired' + i);
const doc = {
  composerActions: {},
  composerChrome: { stashBadge: '3', notePresence: true },
  note: { open: false },
  hostActions: ['rename', 'switchAccount', 'sleep', 'fork', 'fullReload', 'delayedActions'].map((id) => ({ id })),
  sideChat: '/btw ',
  viewLevel: 'detailed',
  nativeSwitch: { showMenuItem: true, family: 'example', agentName: 'Example', nativeDefault: false },
  catchUp: { button: true },
  forkBranches: { menu: [{ label: 'Branch', command: { type: 'selectForkBranch' } }], count: 1 },
  switchableAgents: [{ agentId: 'other', name: 'Other' }],
  readAloud: { available: true, speaking: true },
  composerRow: { folded: ['terminal'], terminalIssue: 'Not ready' },
};
const menu = (input = {}) =>
  moreActionsRows({
    document: doc,
    layout,
    available: () => true,
    serves: () => true,
    draft: '/side question',
    expanded: false,
    ...input,
  });
const label = (item) => item?.tileLabel ?? item?.label;
const labels = (rows) => rows.map(label);
const more = (rows) => rows.find((row) => row.label === 'More').children;
const grids = (rows) => rows.filter((row) => row.tiles).map((row) => labels(row.tiles));
const all = (rows) => [...rows, ...more(rows)].flatMap((row) => row.tiles ?? row.grid ?? [row]);

function sessionRows(fields = {}) {
  const summary = normalizeMobileSummary({
    projects: [{ projectId: 'P1', name: 'Example', workMode: true }],
    sessions: [
      {
        sessionId: 'S1',
        projectId: 'P1',
        provider: 'zmx',
        kind: 'agent',
        agent: 'claude',
        agentIcon: 'claude',
        agentName: 'Claude',
        title: 'Chat',
        globalRef: 'S1',
        isLive: true,
        ...fields,
      },
    ],
  });
  const places = sessionMenuPlaces(sessionMenuInputFromSummary(summary, summary.sessions[0]), layout);
  return (id) => sessionMenuRows(places(id), { machineId: 'm', sessionId: 'S1' });
}

test('the original two rows stay compact and Customize Menu is a separate row before Kill', () => {
  const rows = menu({ document: { ...doc, sideChat: null } });
  expect(grids(rows)).toEqual([
    ['Rename', 'Files & Links', 'Attach'],
    ['Files', 'Changes', 'New Terminal', 'Find'],
  ]);
  expect(
    more(rows)
      .slice(-4)
      .map((item) => (item.separator ? '-' : item.label)),
  ).toEqual(['-', 'Customize Menu', '-', 'Kill Session']);
  expect(more(rows).at(-1).confirm).toBe(true);
  const pane = menu({ serves: () => false, document: { ...doc, composerActions: { files: false }, sideChat: null } });
  expect(grids(pane)).toEqual([['Attach']]);
  expect(pane[pane.findIndex((row) => row.separator) - 1].label).toBe('Find');
  expect(more(pane).at(-1).label).toBe('Customize Menu');
});

test('each combination of gaps keeps columns or puts single choices before the line in reading order', () => {
  const ids = [...defaults.slice(0, 7), 'stopReading'];
  const names = ['Rename', 'Files & Links', 'Side Chat', 'Attach', 'Files', 'Changes', 'New Terminal', 'Stop Reading'];
  const host = { rename: 0, docs: 4, changes: 5, newTerminal: 6 };
  const chatMenuTiles = ids;
  for (let mask = 0; mask < 256; mask++) {
    const has = (bit) => (mask & (1 << bit)) !== 0;
    const rows = menu({
      chatMenuTiles,
      document: {
        ...doc,
        sideChat: has(2) ? '/btw ' : null,
        composerActions: { files: has(1) },
        readAloud: { available: true, speaking: has(7) },
      },
      serves: (action) => !Object.hasOwn(host, action) || has(host[action]),
      available: (id) => id !== 'attach' || has(3),
    });
    const expected = names.map((name, bit) => (has(bit) ? name : undefined));
    const pairs = [expected.slice(0, 4), expected.slice(4)];
    expect(grids(rows)).toEqual(pairs.filter((part) => part.filter(Boolean).length > 1));
    const singles = pairs.flatMap((part) => (part.filter(Boolean).length === 1 ? part.filter(Boolean) : []));
    const line = rows.findIndex((row) => row.separator);
    expect(labels(rows.slice(line - singles.length, line))).toEqual(singles);
    expect(
      labels(all(rows))
        .filter((name) => names.includes(name))
        .sort(),
    ).toEqual(expected.filter(Boolean).sort());
  }
});

test('a toolbar choice moves independently of its report, siblings and option rows', () => {
  const rows = menu({
    chatMenuTiles: ['terminalView', 'switchToNative', 'expand', 'view', 'voiceCall', 'branches', 'skills', 'note'],
    document: { ...doc, contextMeter: { percentage: '50%' }, optionLabels: { showOptions: true, options: 'Fast' } },
    allFolded: true,
  });
  const [first, second] = rows;
  expect(labels(first.tiles)).toEqual(['Terminal View', 'Switch to Native', 'Expand', 'View']);
  expect(first.tiles[0].description).toBe('Not ready');
  expect(first.tiles[1].info).toBeTruthy();
  expect(first.tiles[3].detail).toBe('Detailed');
  expect(second.tiles[1].detail).toBe('1');
  expect(second.tiles[3].badge).toBe('1');
  expect(labels(rows).filter(Boolean)).toEqual(['Copy Report', 'Stop Reading', 'More']);
  const [write, chat] = more(rows);
  expect(labels(write.grid)).toEqual(['Attach', 'Stash Prompt', 'Catch Me Up', 'Delayed Send']);
  expect(labels(chat.grid)).toEqual([
    'Rename',
    'Files & Links',
    'Side Chat',
    'Files',
    'Changes',
    'New Terminal',
    'Find',
    'Fork',
    'Switch Account',
    'Export',
    'Full Reload',
    'Sleep',
    'Context window',
    'Options',
    'Beads',
  ]);
});

test('a former core retains its long Attach and flat More only until a custom choice', () => {
  const phoneChat = [
    { tiles: ['rename', 'filesLinks', 'sideChat'] },
    { row: 'chatToolbar' },
    { row: 'searchConversation' },
    { separator: true },
    { more: [{ row: 'skills' }, { separator: true }, { row: 'killSession' }] },
  ];
  const old = { ...layout, spots: { ...layout.spots, phoneChat } };
  const before = menu({ layout: old });
  expect(grids(before)).toEqual([['Rename', 'Files & Links', 'Side Chat']]);
  expect(before[1].label).toBe('Attach a file or folder');
  expect(labels(more(before)).filter(Boolean)).toEqual(['Skills', 'Customize Menu', 'Kill Session']);
  const after = menu({ layout: old, chatMenuTiles: defaults });
  expect(grids(after)).toEqual([
    ['Rename', 'Files & Links', 'Side Chat', 'Attach'],
    ['Files', 'Changes', 'New Terminal', 'Find'],
  ]);
  expect(all(after).filter((row) => row.command?.action === 'attachPath')).toHaveLength(1);
});

test('a missing coordinator submenu never takes Keep or Unlink with it', () => {
  for (const [fields, name] of [
    [{ isSubworker: true }, 'Keep as a Normal Session'],
    [{ leadSessionId: 'Lead' }, 'Unlink from Lead'],
  ]) {
    const rows = menu({ sessionRows: sessionRows(fields), chatMenuTiles: ['coordinator', ...defaults.slice(1)] });
    expect(labels(rows)).toContain(name);
    expect(grids(rows)[0][0]).toBeUndefined();
    expect(rows.at(-1).confirm).toBe(true);
  }
});

test('only an assigned project shortcut opens the list, even as the last choice in its row', () => {
  const projectActions = {
    label: 'Actions…',
    children: [{ label: 'Run', command: { type: 'startProjectAction' } }],
  };
  expect(labels(all(menu({ projectActions })))).not.toContain('Actions…');
  const chatMenuTiles = ['projectActions', ...blank.slice(1)];
  const rows = menu({ projectActions, chatMenuTiles });
  expect(rows[rows.findIndex((row) => row.separator) - 1].children).toEqual(projectActions.children);
  expect(labels(all(rows)).filter((name) => name === 'Actions…')).toHaveLength(1);
  expect(labels(all(menu({ chatMenuTiles })))).not.toContain('Actions…');
});

test('moving the last chat row keeps single choices above the first separator', () => {
  const rows = menu({
    chatMenuTiles: ['view', ...blank.slice(1)],
    document: { ...doc, composerRow: {}, nativeSwitch: null, readAloud: null },
    expanded: undefined,
    sessionRows: sessionRows(),
  });
  expect(rows[0].label).toBe('View');
  expect(rows[1].separator).toBe(true);
  expect(rows[2].label).toBe('Copy');

  // With the header still present, all available original tiles can have moved to the new rows.
  const pane = menu({
    chatMenuTiles: ['rename', 'filesLinks', 'expand', 'attach', 'view', 'files', 'newTerminal', 'searchConversation'],
    document: { ...doc, composerRow: {}, nativeSwitch: null, readAloud: null, sideChat: null },
    serves: (action) => !['docs', 'changes', 'newTerminal', 'killSession', 'beads'].includes(action),
    sessionRows: sessionRows(),
  });
  expect(pane[2].separator).toBe(true);
  expect(pane[3].label).toBe('Copy');
});

test('each function keeps its command or submenu at each of the eight positions and as a lone row', () => {
  const functions = {
    rename: 'Rename',
    filesLinks: 'Files & Links',
    sideChat: 'Side Chat',
    attach: 'Attach',
    files: 'Files',
    changes: 'Changes',
    newTerminal: 'New Terminal',
    searchConversation: 'Find',
    expand: 'Expand',
    terminalView: 'Terminal View',
    switchToNative: 'Switch to Native',
    view: 'View',
    stopReading: 'Stop Reading',
    coordinator: 'Coordinator',
    markThreadDone: 'Mark Thread Done',
    copy: 'Copy',
    tagAs: 'Tag As',
    stashPrompt: 'Stash Prompt',
    skills: 'Skills',
    voiceCall: 'Voice Call',
    catchUp: 'Catch Me Up',
    delayedSend: 'Delayed Send',
    note: 'Note',
    fork: 'Fork',
    branches: 'Branches',
    switchAccount: 'Switch Account',
    linkTo: 'Link to',
    export: 'Export',
    fullReload: 'Full Reload',
    sleep: 'Sleep',
    bringBackToParent: 'Bring Back to Parent',
    closeAfterDone: 'Close After Done',
    makeCoordinator: 'Make Coordinator',
    postponeBy: 'Postpone By',
    beads: 'Beads',
    projectActions: 'Actions…',
  };
  const projectActions = {
    label: 'Actions…',
    children: [{ label: 'Run', command: { type: 'startProjectAction' } }],
  };
  for (const [id, name] of Object.entries(functions)) {
    const fields = {
      coordinator: { coordinatorRole: 'coordinator' },
      markThreadDone: { coordinatorSessionId: 'parent', coordinatorThreadState: 'working' },
      bringBackToParent: { forkedFromSessionId: 'parent' },
      postponeBy: { delayedSendDeadlineAt: '2027-01-03T10:00:00Z' },
    };
    const source = { sessionRows: sessionRows(fields[id]), projectActions };
    const original = id === 'projectActions' ? projectActions : all(menu(source)).find((item) => label(item) === name);
    if (!original?.command && !original?.children) throw new Error('No action at origin: ' + name);
    if (id === 'makeCoordinator') expect(original.confirm).toBe(true);
    if (id === 'markThreadDone') expect(original.disabled).toBe(true);
    for (let position = 0; position < 8; position++) {
      const tiles = defaults.slice();
      const previous = tiles.indexOf(id);
      if (previous !== -1) tiles[previous] = tiles[position];
      tiles[position] = id;
      const alone = blank.slice();
      alone[position] = id;
      for (const chatMenuTiles of [tiles, alone]) {
        const rows = menu({ ...source, chatMenuTiles });
        const row =
          chatMenuTiles === alone ? rows.find((item) => label(item) === name) : rows[position >> 2].tiles[position % 4];
        expect(label(row)).toBe(name);
        expect(row.slot).toBe(position + 1);
        expect(row.command).toEqual(original.command);
        expect(row.children).toEqual(original.children);
        expect(row.confirm).toBe(original.confirm);
        expect(row.disabled).toBe(original.disabled);
        expect(labels(all(rows)).filter((title) => title === name)).toHaveLength(1);
      }
    }
  }
});

test('a swap and its inverse keep a custom gap until reset; replacement does not turn a missing id into a command', async () => {
  const { assignChatTile, defaultChatTiles } = await import('./chatMenuTiles');
  const start = defaultChatTiles(layout);
  expect(start).toEqual(defaults);
  const swapped = assignChatTile(start, 0, 'attach');
  expect(swapped).toEqual(['attach', 'filesLinks', 'sideChat', 'rename', ...defaults.slice(4)]);
  const back = assignChatTile(swapped, 0, 'rename');
  expect(back).toEqual(defaults);
  const document = { ...doc, sideChat: null };
  expect(grids(menu({ document, chatMenuTiles: back }))[0]).toEqual(['Rename', 'Files & Links', undefined, 'Attach']);
  expect(grids(menu({ document }))[0]).toEqual(['Rename', 'Files & Links', 'Attach']);
  expect(assignChatTile(start, 0, 'rename')).toBe(start);
  const missing = ['retired', ...start.slice(1)];
  expect(assignChatTile(missing, 0, 'searchConversation')).toEqual([
    'searchConversation',
    ...start.slice(1, 7),
    'retired',
  ]);
  expect(assignChatTile(missing, 0, 'skills')).toEqual(['skills', ...start.slice(1)]);
  expect(start).toEqual(defaults);
});

test('the editor offers only enabled extensions from computers with a summary and always offers Catch Me Up', async () => {
  const { chatTileGroups } = await import('./chatMenuTiles');
  const summary = normalizeMobileSummary({
    sessions: [],
    projects: [],
    builtInFeaturesOff: ['voiceAgent', 'sessionNotes', 'closeAfterDone', 'delayedSend'],
  });
  const choices = (...computers) => chatTileGroups(layout, computers).flatMap((group) => group.ids);
  for (const offered of [choices(), choices(null), choices(summary, null)]) {
    expect(offered).toContain('catchUp');
    for (const id of ['beads', 'voiceCall', 'note', 'closeAfterDone', 'delayedSend']) expect(offered).not.toContain(id);
  }
  const old = normalizeMobileSummary({ sessions: [], projects: [] });
  const on = { ...old, builtInFeatures: ['kanban'] };
  expect(choices(summary, old)).not.toContain('beads');
  const allChoices = choices(on, on, summary);
  expect(allChoices).toEqual([
    ...defaults,
    'expand',
    'terminalView',
    'switchToNative',
    'view',
    'stopReading',
    'coordinator',
    'markThreadDone',
    'copy',
    'tagAs',
    'stashPrompt',
    'skills',
    'voiceCall',
    'catchUp',
    'delayedSend',
    'note',
    'fork',
    'branches',
    'switchAccount',
    'linkTo',
    'export',
    'fullReload',
    'sleep',
    'bringBackToParent',
    'closeAfterDone',
    'makeCoordinator',
    'postponeBy',
    'beads',
    'projectActions',
  ]);
  for (const [feature, id] of [
    ['voiceAgent', 'voiceCall'],
    ['sessionNotes', 'note'],
    ['closeAfterDone', 'closeAfterDone'],
    ['delayedSend', 'delayedSend'],
  ]) {
    expect(choices(summary, { ...on, builtInFeaturesOff: [feature] })).toEqual(allChoices.filter((key) => key !== id));
  }
});
