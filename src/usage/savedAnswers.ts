/**
 * Each computer's last counted Usage answer, per period, kept on the phone so Cost and Tokens can show it while that
 * computer is read again (CostView.tsx), the next time Usage opens or the app starts.
 *
 * CDXC:AgentProviders 2026-12-05 WHY: gxserver keeps a computer's records only in memory and adds them up when asked,
 * so nothing remembered the last figures. They are kept on the asking side rather than in a gxserver table, as the
 * computer's Usage does in its client storage (apps/desktop/src/app/window/usage_window/saved.rs), and an older
 * computer needs no change for it to work. Android's AsyncStorage holds about 6 MiB in all, so the copies are bounded
 * like the computer's cache store: an index lists each copy's age and size, a save keeps at most `MAX_ENTRIES` copies
 * and `MAX_BYTES` together (oldest go first), a copy over `MAX_ENTRY_BYTES` is not kept, expired or broken copies are
 * removed when read, and a computer that is no longer paired loses its copies.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { SavedAnswer, SummaryAnswer, UsagePeriod } from './costSummary';

const PREFIX = 'usage.lastAnswer.v1.';
const INDEX_KEY = `${PREFIX}index`;
/** A saved answer older than this is not shown, and is removed. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1_000;
const MAX_ENTRIES = 32;
const MAX_ENTRY_BYTES = 1024 * 1024;
const MAX_BYTES = 3 * 1024 * 1024;

const key = (machineId: string, days: UsagePeriod) => `${PREFIX}${days}.${machineId}`;
/** The computer a copy's key belongs to (`<prefix><days>.<machineId>`). */
const machineOf = (entryKey: string) => entryKey.slice(PREFIX.length).replace(/^\d+\./, '');

/** Each kept copy's key, with when it was counted and its size in characters. */
type Index = Record<string, { at: number; bytes: number }>;

/** Index changes run one after another, so two computers answering together do not undo each other's. */
let queue: Promise<void> = Promise.resolve();
function serial(work: () => Promise<void>): Promise<void> {
  queue = queue.then(work).catch(() => undefined);
  return queue;
}

async function readIndex(): Promise<Index> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Index) : {};
  } catch {
    return {};
  }
}

/** Removes `keys` and their index rows; runs inside `serial`. */
async function forgetNow(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const index = await readIndex();
  for (const entryKey of keys) delete index[entryKey];
  await AsyncStorage.multiRemove(keys);
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
}

function forget(keys: string[]): Promise<void> {
  return serial(() => forgetNow(keys));
}

/** The computer's saved answer for `days`, or null; an expired or unreadable copy is removed. */
export async function readSavedAnswer(machineId: string, days: UsagePeriod): Promise<SavedAnswer | null> {
  const entryKey = key(machineId, days);
  try {
    const raw = await AsyncStorage.getItem(entryKey);
    if (raw === null) return null;
    const saved = parseSaved(raw);
    if (saved === null) void forget([entryKey]);
    return saved;
  } catch {
    return null;
  }
}

function parseSaved(raw: string): SavedAnswer | null {
  try {
    const parsed: unknown = JSON.parse(raw);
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

/** Saves the computer's counted answer for `days`, then trims the copies to the limits; it is only a copy, so a
 * failed or too large write is dropped. */
export function saveAnswer(machineId: string, days: UsagePeriod, saved: SavedAnswer): void {
  const entryKey = key(machineId, days);
  const raw = JSON.stringify(saved);
  if (raw.length > MAX_ENTRY_BYTES) {
    void forget([entryKey]);
    return;
  }
  void serial(async () => {
    const index = await readIndex();
    await AsyncStorage.setItem(entryKey, raw);
    index[entryKey] = { at: saved.at, bytes: raw.length };
    const now = Date.now();
    const drop = Object.keys(index).filter((k) => now - index[k]!.at > MAX_AGE_MS);
    for (const k of drop) delete index[k];
    // Oldest first, until both limits hold; the copy just saved is the newest.
    const byAge = Object.keys(index).sort((a, b) => index[a]!.at - index[b]!.at);
    let count = byAge.length;
    let bytes = byAge.reduce((sum, k) => sum + index[k]!.bytes, 0);
    for (const k of byAge) {
      if (count <= MAX_ENTRIES && bytes <= MAX_BYTES) break;
      if (k === entryKey) continue;
      count -= 1;
      bytes -= index[k]!.bytes;
      delete index[k];
      drop.push(k);
    }
    if (drop.length > 0) await AsyncStorage.multiRemove(drop);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
  });
}

/** Removes the copies of computers no longer paired, and any copy the index does not list. */
export function pruneSavedAnswers(pairedMachineIds: string[]): Promise<void> {
  const paired = new Set(pairedMachineIds);
  return serial(async () => {
    const keys = await AsyncStorage.getAllKeys();
    const index = await readIndex();
    const stale = keys.filter(
      (k) => k.startsWith(PREFIX) && k !== INDEX_KEY && (!paired.has(machineOf(k)) || index[k] === undefined),
    );
    const listedGone = Object.keys(index).filter((k) => !keys.includes(k));
    await forgetNow([...stale, ...listedGone]);
  });
}
