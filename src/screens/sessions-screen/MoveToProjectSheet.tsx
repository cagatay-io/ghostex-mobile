/**
 * Move to Project for a chat in No project: the project sheet, what the move asks before it goes, and the move
 * (./move-to-project.ts, where the user's decision lives).
 *
 * CDXC:Projects 2026-12-25 WHY:
 * The question used to be a dialog window of its own, opened as this sheet's window closed. iOS cannot present a window
 * while another is still closing, so it never showed: the pick did nothing and the list took no more presses. The sheet
 * now stays open while the computer is asked, and `showAlert` draws the question inside it (dialog/AlertHost.tsx).
 */

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ChatMoveStopped, moveChat, readMoveQuestion, workingQuestion, type MoveQuestion } from '../../chat/native/chatMove';
import { ProjectPickerSheet } from '../../chat/native/composer/ProjectPickerSheet';
import { showAlert } from '../../components/common/dialog/alert';
import { moveToProjectChoicesNow, projectMoveRequest } from './move-to-project';
import type { SessionContext } from './session-actions';

export function MoveToProjectSheet({
  ctx,
  onClose,
  onNotMoved,
}: {
  /** The chat to move, or null while the sheet is closed. */
  ctx: SessionContext | null;
  onClose: () => void;
  onNotMoved: (error: unknown) => void;
}) {
  const [asking, setAsking] = useState(false);
  // The opening a question was read for: one closed meanwhile asks nothing.
  const opening = useRef(0);
  useEffect(() => {
    opening.current += 1;
    setAsking(false);
  }, [ctx]);

  const pick = async (from: SessionContext, projectId: string, project: string): Promise<void> => {
    const asked = opening.current;
    const chat = { projectId: from.item.session.projectId, sessionId: from.item.session.sessionId };
    const ask = (question: MoveQuestion): void =>
      showAlert(question.title, question.body, [
        { text: 'Cancel', style: 'cancel' },
        { text: question.go, onPress: () => go(question) },
      ]);
    const go = (question: MoveQuestion): void => {
      onClose();
      moveChat(from.machine, chat, projectMoveRequest(from.machine, projectId, question)).catch((error: unknown) => {
        // It started working after the question, or its computer's Ghostex is too old to have said so in it.
        if (error instanceof ChatMoveStopped && error.code === 'agentWorking' && !question.stopsWork) {
          ask(workingQuestion(error.message));
        } else onNotMoved(error);
      });
    };
    setAsking(true);
    try {
      const question = await readMoveQuestion(from.machine, chat, projectId, project);
      if (opening.current === asked) ask(question);
    } catch (error) {
      if (opening.current !== asked) return;
      onClose();
      onNotMoved(error);
    } finally {
      if (opening.current === asked) setAsking(false);
    }
  };

  return (
    <ProjectPickerSheet
      visible={ctx !== null}
      title="Move to Project"
      choices={ctx !== null ? moveToProjectChoicesNow(ctx.machine.id) : []}
      accessory={asking ? <ActivityIndicator size="small" accessibilityLabel="Asking the computer" /> : undefined}
      onClose={onClose}
      onPick={(choice) => {
        const target = choice.machines[0];
        if (ctx !== null && target !== undefined && !asking) void pick(ctx, target.projectId, choice.label);
      }}
    />
  );
}
