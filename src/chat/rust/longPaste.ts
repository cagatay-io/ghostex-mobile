/**
 * A paste too long for the chat box: saved as a text file whose reference goes in the box, with a toast whose Keep
 * inline puts the text back instead. The phone's port of gx-chat-core's `composer/long_paste.rs`: the same limit, the
 * same file name and the same toast words, so the computer and the phone behave alike.
 *
 * CDXC:Clipboard 2026-12-03 DECISION:
 * User (Q5363, "Long pastes: automatic or ask first?"): "Automatic, with Keep inline", and on 3 Dec Build now for the
 * phone part ("Pasting text over 32 KB into the phone's chat box saves it as a file with a Keep inline choice, like on
 * the computer"). A text paste into the chat box longer than `LONG_PASTE_BYTES` goes up through the chat box's own
 * attachment upload as a text file and shows as the usual file chip where the text would have gone; the toast's Keep
 * inline swaps the reference back for the text. The rule lives in the core (packages/gx-chat-core/src/composer/
 * long_paste.rs), but the phone's chat box has no paste event: React Native's TextInput only reports the new text, so
 * the phone tells a paste from typing by the size of one edit (no keyboard types 32 KB in one change), and the core's
 * functions are mirrored here instead of crossing the WebAssembly bridge for three string operations.
 * SEE-ALSO: apps/desktop/src/app/native_chat/long_paste.rs in the Ghostex repo (desktop and web).
 */

/** Pasted text longer than this many bytes (UTF-8) goes in as a file. */
export const LONG_PASTE_BYTES = 32 * 1024;

/** The name the saved file is given (the computer puts a time stamp in front of it). */
export const PASTED_TEXT_FILE_NAME = 'pasted-text.txt';

/** The toast's title, its line and its button. */
export const LONG_PASTE_TOAST_TITLE = 'Long paste added as a file';
export const LONG_PASTE_TOAST_DESCRIPTION = 'The agent reads it from the file.';
export const KEEP_INLINE_LABEL = 'Keep inline';
/** How long the toast stays: long enough to read it and decide (desktop's `TOAST_MS`). */
export const LONG_PASTE_TOAST_MS = 10_000;

/** The length of `text` in UTF-8 bytes, stopping once it passes `limit`. */
function utf8BytesUpTo(text: string, limit: number): number {
  let bytes = 0;
  for (let index = 0; index < text.length && bytes <= limit; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff && index + 1 < text.length) {
      // A surrogate pair is one character of four bytes.
      bytes += 4;
      index += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** Whether `text`, pasted into the chat box, goes in as a file. */
export function isLongPaste(text: string): boolean {
  return text.length > LONG_PASTE_BYTES / 4 && utf8BytesUpTo(text, LONG_PASTE_BYTES) > LONG_PASTE_BYTES;
}

/**
 * The one run of text an edit put in, found by what the two drafts share at their ends: `start` and `end` are where
 * it replaced `before` (the selection the paste went over), `inserted` what came in. Null when nothing came in.
 */
export function insertedRun(before: string, after: string): { start: number; end: number; inserted: string } | null {
  if (after === before) return null;
  let prefix = 0;
  const shortest = Math.min(before.length, after.length);
  while (prefix < shortest && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix += 1;
  let suffix = 0;
  while (
    suffix < shortest - prefix &&
    before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)
  )
    suffix += 1;
  const inserted = after.slice(prefix, after.length - suffix);
  if (inserted.length === 0) return null;
  return { start: prefix, end: before.length - suffix, inserted };
}

/** A long paste whose file reference went into the chat box, kept so Keep inline can put its text back. */
export type LongPaste = {
  /** The saved file, as its reference names it. */
  path: string;
  /** What was pasted. */
  text: string;
  /** The reference got a space before it that the text would not have had. */
  spaced: boolean;
  /** The reference got a space after it (none is added when a space already follows it). */
  trailed: boolean;
};

/**
 * The spaces the chat box adds around a reference it writes at `at` in `draft` (`insertUploadTokens`): one before it
 * after a word, one after it unless a space already follows.
 */
export function referenceSpacing(draft: string, at: number): { spaced: boolean; trailed: boolean } {
  return { spaced: at > 0 && !/\s/u.test(draft[at - 1] ?? ''), trailed: draft[at] !== ' ' };
}

/**
 * Keep inline: the paste's reference (with the spaces its insertion added) becomes the pasted text, the caret after
 * it. Null when the reference is no longer in `draft` (removed, or sent). Desktop: `keep_inline` in the core.
 */
export function keepInline(draft: string, paste: LongPaste): { text: string; caret: number } | null {
  const close = `](${paste.path})`;
  const closeAt = draft.indexOf(close);
  if (closeAt < 0) return null;
  let start = draft.lastIndexOf('[', closeAt);
  if (start < 0) return null;
  let end = closeAt + close.length;
  // The spaces the reference's insertion added go with it.
  if (paste.trailed && draft[end] === ' ') end += 1;
  if (paste.spaced && draft[start - 1] === ' ') start -= 1;
  const before = draft.slice(0, start);
  return { text: `${before}${paste.text}${draft.slice(end)}`, caret: before.length + paste.text.length };
}
