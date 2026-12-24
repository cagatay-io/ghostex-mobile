/**
 * "Is this your computer?": what every pairing code meets before anything connects, whether the camera, a link or the
 * paste sheet brought it. It names the computer as the code does; Connect asks for the fingerprint, face or passcode
 * (security/ownerCheck.ts) and only then does pairing start. It fills the screen like the waiting screen after it, and
 * is no sheet: the paste sheet and Apple's scanner are still closing when it appears.
 *
 * CDXC:RemotePairing 2026-12-24 DECISION:
 * User (Q2522): "let's do a finger print scan or something like that on phone please to confirm u wanna connect to
 * that device so it's harder". A code never connects by itself.
 */

import { maskHost, maskUsername } from '../../broadcast/mask';
import { ShieldGlyph } from '../../components/onboarding/SetupIcons';
import { PairingConfirmCopy } from '../../copy';
import { useBroadcastMode } from '../../settingsSync/broadcastMode';
import { useAppearance } from '../../theme/useAppearance';
import { computerInCode, type ConfirmableCode } from './codeComputer';
import PairingQuestion from './PairingQuestion';

export type ConfirmProblem = 'notConfirmed' | 'unavailable';

export type PairingConfirmViewProps = {
  code: ConfirmableCode;
  /** The saved computer this code takes the place of (Pair again). */
  replaces: string | null;
  /** The system prompt is up. */
  checking: boolean;
  problem: ConfirmProblem | null;
  /** The phone has nothing to check with: the question is asked once more. */
  unchecked: boolean;
  onConnect: () => void;
  onDecline: () => void;
};

export default function PairingConfirmView({
  code,
  replaces,
  checking,
  problem,
  unchecked,
  onConnect,
  onDecline,
}: PairingConfirmViewProps) {
  const appearance = useAppearance();
  const broadcastMode = useBroadcastMode();
  const computer = computerInCode(code);
  const asked = unchecked ? PairingConfirmCopy.unchecked : PairingConfirmCopy;
  const rows: { label: string; value: string }[] = [];
  if (computer.user !== null)
    rows.push({
      label: PairingConfirmCopy.username,
      value: broadcastMode ? maskUsername(computer.user) : computer.user,
    });
  if (computer.address !== null)
    rows.push({
      label: PairingConfirmCopy.address,
      value: broadcastMode ? maskHost(computer.address) : computer.address,
    });
  if (replaces !== null) rows.push({ label: PairingConfirmCopy.replaces, value: replaces });
  return (
    <PairingQuestion
      mark={<ShieldGlyph size={30} color={appearance.accent} />}
      title={asked.title}
      computer={computer.name}
      rows={rows}
      body={asked.body}
      problem={problem === null ? null : PairingConfirmCopy.problem[problem]}
      yes={{ label: asked.connect, busy: checking, onPress: onConnect }}
      no={{ label: PairingConfirmCopy.decline, disabled: checking, onPress: onDecline }}
    />
  );
}
