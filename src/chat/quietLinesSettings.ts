/**
 * What the phone tells the chat core about the quiet lines: the work between two replies folds into one line in every
 * chat, shut until it is tapped. The computer's Expand the last turn has no switch here. A core from before 2026-12-30
 * reads `coordinators`, `chats` and `calm` too; the user's decision is in gx-chat-core `transcript/quiet_view.rs`.
 */
export const QUIET_LINES = { coordinators: true, chats: true, expandLast: false, calm: false } as const;
