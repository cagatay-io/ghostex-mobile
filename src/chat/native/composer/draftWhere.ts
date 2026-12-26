/**
 * Where a new chat aimed at another project starts there, until its first message moves it.
 *
 * CDXC:Worktrees 2026-12-26 WHY: the bar's menu belongs to the project the draft is still in, so New worktree picked
 * before the project was lost with the change and could not be picked after it, and the chat started in the project's
 * own folder. New worktree goes along to any project; a branch or an existing worktree stays behind with its project.
 * The pick rides in the first message (`worktree`), which gx-chat-core holds until it has read that project's choices.
 * SEE-ALSO: gx-chat-core `menus/draft_worktree_ask.rs`, desktop's `native_chat/draft_project_picker.rs`.
 */

import type { WorktreeTray } from '../../rust/document';

export type DraftWhere = 'folder' | 'newWorktree';

export const WHERE_UNPICKED = 'Where it runs';

const WORDS: Record<DraftWhere, { label: string; glyph: string; description: string }> = {
  folder: { label: 'This folder', glyph: 'folder-open', description: "In the project's own folder" },
  newWorktree: { label: 'New worktree', glyph: 'git-fork', description: 'Made when you send' },
};

export function draftWhere(mode: unknown): DraftWhere | null {
  return mode === 'folder' || mode === 'newWorktree' ? mode : null;
}

/** What goes along when the project changes: `picked` is the pick for the project aimed at so far, if there was one. */
export function carriedWhere(aimed: boolean, picked: DraftWhere | null, tray: WorktreeTray | null): DraftWhere | null {
  const now = aimed ? picked : tray?.picked === true ? draftWhere(tray.mode) : null;
  return now === 'newWorktree' ? now : null;
}

/**
 * The bar's where part for the project aimed at. Null: that project is on another computer, is read once the chat is
 * there and starts where it remembers, so the bar names no place until one is picked.
 */
export function wherePart(where: DraftWhere | null): NonNullable<WorktreeTray['where']> {
  const { label, glyph } = where === null ? { label: WHERE_UNPICKED, glyph: WORDS.folder.glyph } : WORDS[where];
  return {
    label,
    glyph,
    menu: (['folder', 'newWorktree'] as const).map((mode) => ({
      ...WORDS[mode],
      checked: mode === where,
      command: { type: 'setDraftWorktree', mode },
    })),
  };
}
