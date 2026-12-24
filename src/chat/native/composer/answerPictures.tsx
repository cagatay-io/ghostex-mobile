/**
 * Pictures in an answer box (a question form's boxes, the question card, Codex's question strip): the
 * photo button beside the box picks from the photo library, as Reply's does (`transcript/ReplySheet.tsx`),
 * and a picture is uploaded like an attached photo and written into the answer at the caret as the
 * chat box's `[Image #N](path)` reference (gx-chat-core `insert_answer_attachments`).
 *
 * CDXC:Clipboard 2026-12-24 SEE-ALSO: the user's DECISION on pictures in question notes is in
 * apps/desktop/src/app/native_chat/form_attachments.rs, and the desktop's answer field in
 * answer_attachments.rs. The question card's box (`cards/QuestionCard.tsx`) takes pictures on the phone
 * only: the computer's (question.rs) has no paste.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { create } from 'zustand';

import { AnswerPicturesCopy } from '../../../copy/chatBox';
import type { RustChat } from '../../rust/useRustChat';
import { pickAttachments, type PickedFile } from './attachments';
import { Glyph } from './icons';
import { obj, type JsonRecord } from './json';

export type AnswerPicturesStatus = { text: string; error: boolean };

/** The box a picture goes into: what it holds now, where its caret is, and how it takes a new text. */
export type AnswerBox = {
  read(): string;
  selection(): { start: number; end: number } | null;
  write(text: string, caret: number): void;
  /** The message's other boxes, so the picture's number goes on from theirs. */
  others(): string;
  /** The question a one-question card's box answers: a picture saved after it went away is written nowhere. */
  question?: string;
};

export type AnswerPictures = {
  status: AnswerPicturesStatus | null;
  /** How many saves are on their way: Send waits for them. */
  saving: number;
  /** Uploads `files` into the box; the two sentences are what the line under it says meanwhile and when it fails. */
  add(files: readonly PickedFile[], words: { saving: string; failed: string }): void;
  /** The photo button: the photo library, then `add`. */
  pick(): void;
  fail(message: string): void;
};

export function useAnswerPictures(
  chat: { uploadFiles?: RustChat['uploadFiles']; queryAsync?: RustChat['queryAsync'] },
  box: AnswerBox,
): AnswerPictures {
  const { uploadFiles, queryAsync } = chat;
  const boxRef = useRef(box);
  boxRef.current = box;
  const [status, setStatus] = useState<AnswerPicturesStatus | null>(null);
  const [saving, setSaving] = useState(0);
  /** The card holding the box is no longer drawn. */
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const fail = useCallback((message: string) => setStatus({ text: message, error: true }), []);
  const add = useCallback(
    (files: readonly PickedFile[], words: { saving: string; failed: string }) => {
      if (uploadFiles === undefined || queryAsync === undefined || files.length === 0) return;
      const { question } = boxRef.current;
      const past = () => question !== undefined && (gone.current || boxRef.current.question !== question);
      const original = boxRef.current.read();
      const { start, end } = boxRef.current.selection() ?? { start: original.length, end: original.length };
      setStatus({ text: words.saving, error: false });
      setSaving((count) => count + 1);
      uploadFiles(files)
        .then(async (paths) => {
          // The core answers on a later turn. An answer for a text the box no longer shows (typed into, or given a
          // dictation, meanwhile) is asked for again: written as it came it would undo that.
          let asked: string;
          let inserted: JsonRecord | null;
          do {
            if (past()) return setStatus(null);
            asked = boxRef.current.read();
            inserted = obj(
              await queryAsync('insertAnswerAttachments', [
                asked,
                paths,
                original,
                start,
                end,
                boxRef.current.others(),
              ]),
            );
          } while (boxRef.current.read() !== asked);
          if (past()) return setStatus(null);
          if (typeof inserted?.text !== 'string') throw new Error(words.failed);
          boxRef.current.write(
            inserted.text,
            typeof inserted.caret === 'number' ? inserted.caret : inserted.text.length,
          );
          setStatus(null);
        })
        .catch((error: unknown) => fail(error instanceof Error ? error.message : words.failed))
        .finally(() => setSaving((count) => count - 1));
    },
    [fail, queryAsync, uploadFiles],
  );
  const pick = useCallback(() => {
    pickAttachments('library').then(
      (files) =>
        add(files, {
          saving: files.length > 1 ? AnswerPicturesCopy.savingMany : AnswerPicturesCopy.savingOne,
          failed: AnswerPicturesCopy.notSaved,
        }),
      (error: unknown) => fail(error instanceof Error ? error.message : AnswerPicturesCopy.notOpened),
    );
  }, [add, fail]);
  return { status, saving, add, pick, fail };
}

/** The photo button beside an answer box. */
export function AddPicturesButton({
  color,
  pressedColor,
  disabled = false,
  onPress,
}: {
  color: string;
  pressedColor: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={AnswerPicturesCopy.add}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.disabled,
        pressed && { backgroundColor: pressedColor },
      ]}
    >
      <Glyph name="photo" size={18} color={color} />
    </Pressable>
  );
}

/** How many pictures each form is saving, by form id, for the form's Send (`form_images_pending` on desktop). */
const useFormPictures = create<{ [formId: string]: number }>(() => ({}));

/** Counts a form box's running saves on its form while the box is drawn. */
export function useFormPicturesReport(formId: string, saving: number): void {
  useEffect(() => {
    if (saving === 0) return;
    const change = (by: number) =>
      useFormPictures.setState((counts) => ({ [formId]: Math.max(0, (counts[formId] ?? 0) + by) }));
    change(saving);
    return () => change(-saving);
  }, [formId, saving]);
}

export function useFormPicturesSaving(formId: string): boolean {
  return useFormPictures((counts) => (counts[formId] ?? 0) > 0);
}

const styles = StyleSheet.create({
  button: { width: 38, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
});
