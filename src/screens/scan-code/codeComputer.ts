/** What a pairing code says about its computer, made safe to show: whoever made the code chose these words. */

import { tailscaleCodeAddress, type ReadPairingCodeResult } from '../../machines/pairingCodes';

/** A code that was read, before the person said yes to it. */
export type ConfirmableCode = Exclude<ReadPairingCodeResult, null>;

export type CodeComputer = {
  /** Null when the code carries no name (a bare pairing address). */
  name: string | null;
  user: string | null;
  /** Shown for a Tailscale code only; an Easy Connect address is a long key nobody reads. */
  address: string | null;
};

const MAX_SHOWN = 60;
/** Control, invisible and text-direction characters, which could make a name read as another one. */
const UNSEEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;

function shown(text: string): string | null {
  const letters = Array.from(text.replace(UNSEEN, ' ').replace(/\s+/gu, ' ').trim());
  if (letters.length === 0) return null;
  return letters.length > MAX_SHOWN ? `${letters.slice(0, MAX_SHOWN).join('')}…` : letters.join('');
}

export function computerInCode(parsed: ConfirmableCode): CodeComputer {
  if (parsed.kind === 'legacyAddress') return { name: null, user: null, address: null };
  return {
    name: shown(parsed.code.name),
    user: shown(parsed.code.user),
    address: parsed.kind === 'tailscale' ? shown(tailscaleCodeAddress(parsed.code)) : null,
  };
}
