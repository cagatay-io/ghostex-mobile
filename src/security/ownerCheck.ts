/**
 * Asks for this phone's fingerprint, face or passcode before something that only its owner may do, with nothing sent
 * anywhere: the approver key's own prompt over words nobody checks, as `setNeverStop` (approvals.ts) does.
 *
 * It fails closed. An answer other than a finished prompt is never a yes, whatever the reason.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { approverKeyPublic, approverKeySign, hasApproverKey } from './approverKey';

/**
 * - `passed`: the person proved it is them.
 * - `notConfirmed`: the prompt was cancelled or did not recognise them.
 * - `unavailable`: this phone has nothing to check with (no screen lock).
 */
export type OwnerCheckResult = 'passed' | 'notConfirmed' | 'unavailable';

/** Set while Android's approver key signs; still there at the next check when the app closed in between. */
const SIGNING_KEY = 'ghostex.ownerCheck.signing';
/** The key and service of the Android second way; the value says nothing and is never read. */
const BIOMETRIC_ITEM = 'ghostex.ownerCheck';

function canUseBiometrics(): boolean {
  try {
    return SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

function refusedByPrompt(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('Not approved') || message.includes('Open Ghostex to approve');
}

/** The approver key's prompt; null when the key cannot be used on this phone. */
async function checkWithApproverKey(reason: string): Promise<OwnerCheckResult | null> {
  if (!hasApproverKey()) return null;
  try {
    // The key is made on first use; a phone that never approved anything has none yet.
    await approverKeyPublic();
  } catch {
    return null;
  }
  try {
    await approverKeySign(`ghostex-owner-check\n${Date.now()}`, reason);
    return 'passed';
  } catch (error) {
    return refusedByPrompt(error) ? 'notConfirmed' : null;
  }
}

/**
 * Android's second way, for a phone whose approver key stopped working: saving a value the fingerprint or face must
 * unlock. The secure store makes its key again when the old one no longer works.
 */
async function checkWithBiometrics(reason: string): Promise<OwnerCheckResult> {
  if (!canUseBiometrics()) return 'unavailable';
  try {
    await SecureStore.setItemAsync(BIOMETRIC_ITEM, '1', {
      keychainService: BIOMETRIC_ITEM,
      requireAuthentication: true,
      authenticationPrompt: reason,
    });
    return 'passed';
  } catch {
    return 'notConfirmed';
  }
}

/**
 * Shows the system prompt with `reason` and says how it ended.
 *
 * CDXC:Security 2026-12-24 WHY:
 * Android ends an approver key for good when the screen lock is turned off, and the native module then throws where
 * JavaScript can't catch it, which closes the app. The mark below is written before signing, so the check after such
 * a close skips the key once and uses the fingerprint or face instead. iOS keeps its key and shows the passcode
 * itself, and its secure store needs a Face ID text the app doesn't have, so the second way is Android's only.
 */
export async function checkOwner(reason: string): Promise<OwnerCheckResult> {
  if (Platform.OS !== 'android') return (await checkWithApproverKey(reason)) ?? 'unavailable';
  const closedWhileSigning = (await AsyncStorage.getItem(SIGNING_KEY).catch(() => null)) !== null;
  if (!closedWhileSigning) {
    await AsyncStorage.setItem(SIGNING_KEY, '1').catch(() => undefined);
    const result = await checkWithApproverKey(reason);
    await AsyncStorage.removeItem(SIGNING_KEY).catch(() => undefined);
    if (result !== null) return result;
  } else {
    await AsyncStorage.removeItem(SIGNING_KEY).catch(() => undefined);
  }
  return checkWithBiometrics(reason);
}
