/**
 * Run with `bun test src/chat/native/cards/replyDrafts.test.ts`: a suggestion's comment and the reason it is dismissed
 * stay its own drafts, and only a computer that keeps them apart gets them.
 */

type Matchers = { toBe(expected: unknown): void; toEqual(expected: unknown): void };
declare const test: (name: string, body: () => void | Promise<void>) => void;
declare const expect: (value: unknown) => Matchers;
declare const jest: { mock(specifier: string, factory: () => unknown): void };

import type { ReplyDraftScope } from './replyDrafts';

type Call = { op: string; row?: string; text?: string; rows?: string[]; sessionId: string };
const calls: Call[] = [];
const lists: Record<string, unknown> = {};
const answer = async (params: Call) => {
  calls.push(params);
  return { error: null, result: params.op === 'list' ? lists[params.sessionId] : {} };
};
jest.mock('../../rust/machine-link', () => ({
  chatMachineLink: () => ({ rpc: (_: string, params: Call) => answer(params) }),
}));
jest.mock('../../rust/transport', () => ({
  sessionChatRpc: (_: unknown, __: string, params: Call) => answer(params),
}));

const { commentDraftRow, dropReplyDrafts, keepReplyDraft, loadReplyDrafts, replyDraft, SESSION_REPLY_ROW } = await import(
  './replyDrafts'
);

const scope = (sessionId: string) => ({ machine: { id: 'm' }, projectId: 'P1', sessionId }) as unknown as ReplyDraftScope;
/** Longer than the pause before a save. */
const saved = () => new Promise<void>((done) => setTimeout(done, 500));
const sent = (sessionId: string, op: string) => calls.filter((call) => call.sessionId === sessionId && call.op === op);

const comment = commentDraftRow('status-note:N1');
const why = 'status-note:N1:why';

test('a computer that keeps them apart: its comment is read, stays out of Reply and is saved', async () => {
  const chat = scope('new');
  lists.new = { drafts: {}, ownDrafts: { [comment]: 'Only gusts' } };
  keepReplyDraft(chat, why, 'Not now');
  loadReplyDrafts(chat);
  await saved();
  expect(replyDraft(chat, comment)).toBe('Only gusts');
  expect(replyDraft(chat, why)).toBe('Not now');
  expect(replyDraft(chat, SESSION_REPLY_ROW)).toBe('');
  expect(sent('new', 'drop')).toEqual([]);
  // Typed before the computer answered.
  expect(sent('new', 'set').map(({ row, text }) => [row, text])).toEqual([[why, 'Not now']]);

  keepReplyDraft(chat, comment, 'Only gusts over 40');
  await saved();
  expect(sent('new', 'set').at(-1)?.text).toBe('Only gusts over 40');
  dropReplyDrafts(chat, [comment]);
  expect(replyDraft(chat, comment)).toBe('');
  expect(replyDraft(chat, why)).toBe('Not now');
});

test('an older computer gets none, and they stay on the phone', async () => {
  const chat = scope('old');
  lists.old = { drafts: { 'work-ask:W1:Q1': 'An old reply' } };
  keepReplyDraft(chat, comment, 'Only gusts');
  loadReplyDrafts(chat);
  await saved();
  keepReplyDraft(chat, comment, 'Only gusts over 40');
  await saved();
  expect(replyDraft(chat, comment)).toBe('Only gusts over 40');
  expect(replyDraft(chat, SESSION_REPLY_ROW)).toBe('An old reply');
  expect(sent('old', 'set').map(({ row }) => row)).toEqual([SESSION_REPLY_ROW]);
  expect(sent('old', 'drop').flatMap(({ rows }) => rows)).toEqual(['work-ask:W1:Q1']);
});
