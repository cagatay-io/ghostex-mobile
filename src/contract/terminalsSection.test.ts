/**
 * Run with `bun test src/contract/terminalsSection.test.ts`. A project's plain terminals sit under Terminals, right below
 * Sessions (gx-core sidebar_view/ordering.rs `is_plain_terminal`).
 */

import { buildDrawerItems } from './grouping';
import { normalizeMobileSummary } from './mobileSummary/parseSummary';

// The globals `bun test` gives a test file, typed here for `bunx tsc --noEmit` (the repo has no test types).
type Matchers = { toEqual(expected: unknown): void };
declare const test: (name: string, body: () => void) => void;
declare const expect: (value: unknown) => Matchers;

const AT = '2026-12-01T12:00:00Z';
const terminal = (sessionId: string, more: Record<string, unknown> = {}) => ({
  sessionId,
  projectId: 'P1',
  provider: 'zmx',
  title: sessionId,
  kind: 'terminal',
  createdAt: AT,
  lastInteractionAt: AT,
  ...more,
});

/** The open project's headings (as `# heading`) and rows, from top to bottom. */
function listed(sessions: Record<string, unknown>[], folded: string[] = []): string[] {
  const summary = normalizeMobileSummary({ projects: [{ projectId: 'P1', name: 'Shop' }], sessions })!;
  const build = (expanded: string[]) =>
    buildDrawerItems({
      nowMs: Date.parse('2026-12-29T12:00:00Z'),
      machineId: 'm1',
      summary,
      expandedProjectKeys: new Set(expanded),
      expandedCollectionIds: new Set<string>(),
      expandedGroupKeys: new Set<string>(),
      collapsedSessionKindKeys: new Set(expanded.flatMap((key) => folded.map((section) => `${key}|${section}`))),
    });
  const keys = build([]).flatMap((item) => (item.type === 'PROJECT_HEADER' ? [item.projectKey] : []));
  return build(keys).flatMap((item) =>
    item.type === 'SESSION_KIND_LABEL' ? [`# ${item.label}`] : item.type === 'SESSION' ? [item.session.sessionId] : [],
  );
}

const CHAT = terminal('chat', { agentIcon: 'claude', agentName: 'Claude' });

test('plain terminals follow the sessions under their own heading', () => {
  expect(listed([terminal('shell'), CHAT])).toEqual(['# Sessions', 'chat', '# Terminals', 'shell']);
});

test('a terminal with an agent in it stays a session, also when only its name says so', () => {
  expect(listed([CHAT, terminal('named', { agentName: 'codex' })]).sort()).toEqual(['chat', 'named']);
});

test('a pinned terminal stays under Pinned', () => {
  expect(listed([terminal('shell', { isPinned: true }), CHAT])).toEqual(['# Pinned', 'shell', '# Sessions', 'chat']);
});

test('the Terminals heading folds its rows', () => {
  expect(listed([terminal('shell'), CHAT], ['terminals'])).toEqual(['# Sessions', 'chat', '# Terminals']);
});
