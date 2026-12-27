import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { newSessionPriorityExpiresAt } from '../../contract/sessionDrafts';
import type { GhostexSession } from '../../contract/mobileSummary';

/** How often the ages on a list's rows are read again. */
const AGES_MS = 30_000;

/** The list's time: moves with its sessions, when a new session loses its first place, and every 30 s while `ages` show. */
export function useSessionListClock(sessions: readonly GhostexSession[], ages: boolean): number {
  const [clockTick, setClockTick] = useState(Date.now);
  const nowMs = useMemo(() => Date.now(), [sessions, clockTick]);
  useFocusEffect(
    useCallback(() => {
      const nextExpiry = sessions.reduce((next, session) => {
        const expiry = newSessionPriorityExpiresAt(session);
        return expiry > nowMs ? Math.min(next, expiry) : next;
      }, Infinity);
      if (!ages && !Number.isFinite(nextExpiry)) return;
      const delay = Math.max(0, Math.min(nextExpiry - Date.now(), ages ? AGES_MS : 2_147_483_647));
      const timeout = setTimeout(() => setClockTick(Date.now()), delay);
      return () => clearTimeout(timeout);
    }, [ages, sessions, nowMs]),
  );
  return nowMs;
}
