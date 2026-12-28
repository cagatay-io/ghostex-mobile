/**
 * The Live pages of the search: each computer looks through its own, by their words, the user's answers and their
 * videos (livePages/search.ts).
 */

import { askLivePages, type LivePagesAnswer } from '../livePages/search';
import type { MachineRecord } from '../machines/store';

/** Asked of each computer: what the Pages kind lists before anything is typed. */
const PAGES = 100;

/** `answer` is null from a Ghostex older than this search. */
export type ComputerPages = { answer: LivePagesAnswer | null };

/** Throws when the computer does not answer. */
export async function searchPages(machine: MachineRecord, query: string): Promise<ComputerPages> {
  return { answer: await askLivePages(machine, { query, limit: PAGES }) };
}
