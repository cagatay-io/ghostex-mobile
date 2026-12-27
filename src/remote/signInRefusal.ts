/** A sign-in the computer refused (or another host key than the one paired with), told to what does not wait for SSH. */

import type { GhostexErrorCode } from '../../modules/ghostex-native/src';

const REFUSALS: readonly unknown[] = ['E_AUTH_FAILED', 'E_HOST_KEY_MISMATCH'] satisfies GhostexErrorCode[];
const listeners = new Set<(machineId: string) => void>();
const failureListeners = new Set<(machineId: string) => void>();

/** Whether a connect ended because the computer turned the phone away, or is not the one paired with. */
export function isSignInRefusal(error: unknown): boolean {
  return REFUSALS.includes((error as { code?: unknown } | null)?.code);
}

/** Hears a computer whose whole connection attempt, on every address it has, ended refused. */
export function onSignInRefused(listener: (machineId: string) => void): void {
  listeners.add(listener);
}

/** Hears a computer whose connection attempt ended without a connection, whatever the reason. */
export function onAttemptFailed(listener: (machineId: string) => void): void {
  failureListeners.add(listener);
}

/** A computer's connection attempt ended without a connection, and no newer attempt runs. */
export function noteAttemptEnded(machineId: string): void {
  for (const listener of failureListeners) listener(machineId);
}

/** Called once a computer's connection attempt ended with `error`. */
export function noteAttemptFailed(machineId: string, error: unknown): void {
  if (isSignInRefusal(error)) for (const listener of listeners) listener(machineId);
}
