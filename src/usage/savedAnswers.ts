/**
 * Each computer's last counted Usage answer, per period, kept on the phone so Cost and Tokens can show it while that
 * computer is read again (CostView.tsx), the next time Usage opens or the app starts.
 *
 * CDXC:AgentProviders 2026-12-05 WHY: gxserver keeps a computer's records only in memory and adds them up when asked,
 * so nothing remembered the last figures. They are kept on the asking side rather than in a gxserver table, as the
 * computer's Usage does in its client storage (apps/desktop/src/app/window/usage_window/saved.rs), and an older
 * computer needs no change for it to work.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SavedAnswer, SummaryAnswer, UsagePeriod } from './costSummary';

const PREFIX = 'usage.lastAnswer.v1.';
/** A saved answer older than this is not shown. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1_000;

const key = (machineId: string, days: UsagePeriod) => `${PREFIX}${days}.${machineId}`;

/** The computer's saved answer for `days`, or null. */
export async function readSavedAnswer(machineId: string, days: UsagePeriod): Promise<SavedAnswer | null> {
  try {
    const raw = await AsyncStorage.getItem(key(machineId, days));
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { at, answer } = parsed as { at?: unknown; answer?: unknown };
    if (typeof at !== 'number' || Date.now() - at > MAX_AGE_MS) return null;
    if (typeof answer !== 'object' || answer === null) return null;
    const totals = (answer as SummaryAnswer).totals;
    if (typeof totals !== 'object' || totals === null) return null;
    return { at, answer: answer as SummaryAnswer };
  } catch {
    return null;
  }
}

/** Saves the computer's counted answer for `days`; a failed write is dropped (it is only a copy). */
export function saveAnswer(machineId: string, days: UsagePeriod, saved: SavedAnswer): void {
  void AsyncStorage.setItem(key(machineId, days), JSON.stringify(saved)).catch(() => undefined);
}
