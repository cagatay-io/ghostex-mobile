/**
 * Reads a computer's badges: gxserver's `/api/achievements`, the desktop's Achievements page reads the same.
 * SEE-ALSO: server/src/achievements/endpoint.rs and apps/desktop/src/app/native_achievements/ in the Ghostex repo.
 */

import { sessionChatRpc } from '../chat/rust/transport';
import type { MachineConnectionTarget } from '../machines/credentials';

export type Badge = {
  id: string;
  name: string;
  how: string;
  group: string;
  /** Counts towards the full set. */
  main: boolean;
  secret: boolean;
  needed: number;
  progress: number;
  earnedAt: string | null;
};

export type BadgeBoard = {
  badges: Badge[];
  earned: number;
  needed: number;
  /** The free call is on. */
  offer: boolean;
};

export type BadgesAnswer = { kind: 'board'; board: BadgeBoard } | { kind: 'tooOld' } | { kind: 'failed' };

type Row = Record<string, unknown>;

const asRow = (value: unknown): Row => (typeof value === 'object' && value !== null ? (value as Row) : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const count = (value: unknown, otherwise: number): number => (typeof value === 'number' ? value : otherwise);

export async function readBadges(machine: MachineConnectionTarget): Promise<BadgesAnswer> {
  const answer = await sessionChatRpc(machine, 'achievements', {});
  if (answer.error !== null) {
    // An older Ghostex has no such endpoint, or its CLI no such method.
    const old = answer.error.code === 'notFound' || /unknown session chat method/i.test(answer.error.message);
    return { kind: old ? 'tooOld' : 'failed' };
  }
  const result = asRow(answer.result);
  const full = asRow(result.fullSet);
  // The first Ghostex with badges counted the Getting started steps only, without their names.
  if (!Array.isArray(result.achievements) || typeof full.needed !== 'number') return { kind: 'tooOld' };
  return {
    kind: 'board',
    board: {
      badges: result.achievements.map((value) => {
        const row = asRow(value);
        return {
          id: text(row.id),
          name: text(row.name),
          how: text(row.how),
          group: text(row.group),
          main: row.main === true,
          secret: row.secret === true,
          needed: count(row.needed, 1),
          progress: count(row.progress, 0),
          earnedAt: typeof row.earnedAt === 'string' ? row.earnedAt : null,
        };
      }),
      earned: count(full.earned, 0),
      needed: full.needed,
      offer: full.offer === true,
    },
  };
}

/** The picture of the full set as base64 PNG; null when the computer has none. */
export async function readFullSetPicture(machine: MachineConnectionTarget): Promise<string | null> {
  const answer = await sessionChatRpc(machine, 'achievements', { picture: true });
  return answer.error === null ? text(asRow(answer.result).picture) || null : null;
}

export const isFull = (board: BadgeBoard): boolean => board.needed > 0 && board.earned >= board.needed;

/** The groups on the page and their badges, in the computer's order: the extras only with the full set. */
export function badgeGroups(board: BadgeBoard): { name: string; badges: Badge[] }[] {
  const groups: { name: string; badges: Badge[] }[] = [];
  for (const badge of board.badges) {
    if (badge.group === '' || (!badge.main && !isFull(board))) continue;
    const last = groups[groups.length - 1];
    if (last?.name === badge.group) last.badges.push(badge);
    else groups.push({ name: badge.group, badges: [badge] });
  }
  return groups;
}
