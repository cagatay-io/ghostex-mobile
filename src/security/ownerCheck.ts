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
 * - `notConfirmed`: the prompt was cancelled, did not recognise them, or ended in any way this can't tell from that.
 * - `unavailable`: this phone has nothing to check with, known for certain (no screen lock, or a key that can't be
 *   made). Nothing a person does at the prompt leads here.
 */
export type OwnerCheckResult = 'passed' | 'notConfirmed' | 'unavailable';

/** The approver key Android was signing with; still there at the next check when the app closed in between. */
const SIGNING_KEY = 'ghostex.ownerCheck.signing';
/** The key and service of the values saved below; they say nothing and are never read. */
const CHECK_ITEM = 'ghostex.ownerCheck';

/** The approver key's public half, made on first use; null when this phone can't have one. */
async function usableKey(): Promise<string | null> {
  if (!hasApproverKey()) return null;
  try {
    return await approverKeyPublic();
  } catch {
    return null;
  }
}

/** The approver key's prompt. */
async function passesKeyPrompt(reason: string): Promise<boolean> {
  try {
    await approverKeySign(`ghostex-owner-check\n${Date.now()}`, reason);
    return true;
  } catch {
    return false;
  }
}

async function canSave(keychainAccessible: SecureStore.KeychainAccessibilityConstant): Promise<boolean> {
  const options = { keychainService: `${CHECK_ITEM}.${keychainAccessible}`, keychainAccessible };
  try {
    await SecureStore.setItemAsync(CHECK_ITEM, '1', options);
  } catch {
    return false;
  }
  await SecureStore.deleteItemAsync(CHECK_ITEM, options).catch(() => undefined);
  return true;
}

/**
 * CDXC:Security 2026-12-24 WHY:
 * An iPhone's refused prompt reads the same whether it was cancelled or there is no passcode, and only in the phone's
 * language. Apple keeps items of the "passcode set" class off a phone without a passcode, so one that can't be saved
 * while an ordinary one can means there is none. Any other outcome counts as a passcode.
 */
async function iphoneHasNoPasscode(): Promise<boolean> {
  if (await canSave(SecureStore.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY)) return false;
  return canSave(SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY);
}

async function checkOnIphone(reason: string): Promise<OwnerCheckResult> {
  if ((await usableKey()) === null) return 'unavailable';
  if (await passesKeyPrompt(reason)) return 'passed';
  return (await iphoneHasNoPasscode()) ? 'unavailable' : 'notConfirmed';
}

function canUseBiometrics(): boolean {
  try {
    return SecureStore.canUseBiometricAuthentication();
  } catch {
    return false;
  }
}

/** Android's second way: saving a value that the fingerprint or face must unlock. */
async function passesBiometrics(reason: string): Promise<boolean> {
  try {
    await SecureStore.setItemAsync(CHECK_ITEM, '1', {
      keychainService: CHECK_ITEM,
      requireAuthentication: true,
      authenticationPrompt: reason,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * CDXC:Security 2026-12-24 WHY:
 * Android 11 and older keep an approver key that stopped working when the screen lock was turned off, and the native
 * module then throws where JavaScript can't catch it, which closes the app. JavaScript can't delete that key. So the
 * key is noted before it signs, and one that closed the app is not used again while the fingerprint or face can take
 * its place. Newer Android deletes such keys itself, and the next check makes a new one. A close never counts as
 * `unavailable`: anyone can close an app.
 */
async function checkOnAndroid(reason: string): Promise<OwnerCheckResult> {
  const answer = (passed: boolean): OwnerCheckResult => (passed ? 'passed' : 'notConfirmed');
  const key = await usableKey();
  if (key === null) return canUseBiometrics() ? answer(await passesBiometrics(reason)) : 'unavailable';
  const closedWith = await AsyncStorage.getItem(SIGNING_KEY).catch(() => null);
  if (closedWith === key && canUseBiometrics()) return answer(await passesBiometrics(reason));
  await AsyncStorage.setItem(SIGNING_KEY, key).catch(() => undefined);
  const passed = await passesKeyPrompt(reason);
  await AsyncStorage.removeItem(SIGNING_KEY).catch(() => undefined);
  return answer(passed);
}

/** Shows the system prompt with `reason` and says how it ended. */
export function checkOwner(reason: string): Promise<OwnerCheckResult> {
  return Platform.OS === 'android' ? checkOnAndroid(reason) : checkOnIphone(reason);
}
