/**
 * "Sync settings with this computer?": asked once for a computer the phone isn't paired with yet, right after the
 * fingerprint, face or passcode and before anything is sent to it. The computer pairs either way; without a yes this
 * phone trades no settings with it (CDXC:SettingsSync 2026-12-24 DECISION in settingsSync/settingsSync.ts).
 */

import { Glyph } from '../../chat/native/cards/icons';
import { PairingSyncCopy } from '../../copy';
import { useAppearance } from '../../theme/useAppearance';
import { computerInCode, type ConfirmableCode } from './codeComputer';
import PairingQuestion from './PairingQuestion';

export default function PairingSyncView({
  code,
  onAnswer,
}: {
  code: ConfirmableCode;
  onAnswer: (syncs: boolean) => void;
}) {
  const appearance = useAppearance();
  return (
    <PairingQuestion
      mark={<Glyph name="refresh" size={30} color={appearance.accent} />}
      title={PairingSyncCopy.title}
      computer={computerInCode(code).name}
      body={PairingSyncCopy.body}
      yes={{ label: PairingSyncCopy.yes, onPress: () => onAnswer(true) }}
      no={{ label: PairingSyncCopy.no, onPress: () => onAnswer(false) }}
    />
  );
}
