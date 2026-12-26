/**
 * After this phone connected two computers to each other: asks for the one that isn't with the person's other
 * computers yet to be brought in, so every one of them can use it.
 *
 * CDXC:RemotePairing 2026-12-25 DECISION: User: "all my machines being connected to that main machine can connect and
 * access each other please", so connecting two computers from the phone counts too. The phone only asks, and one Approve
 * in Ghostex on a computer does it (CDXC:RemotePairing 2026-12-25 DECISION in security/meshRequests.ts).
 */

import { askMeshChange, readMesh } from '../security/meshRequests';
import { identifyComputer, type LinkComputer } from './linkComputers';

/** `name` waits for an Approve on `on`. */
export type BringIn = { name: string; on: string };

const TRIES = 12;
const TRY_AGAIN_MS = 5_000;

/** Resolves to what was asked for; null when there is nothing to ask. */
export async function askToBringIn(first: LinkComputer, second: LinkComputer): Promise<BringIn | null> {
  const [firstId, secondId] = (await Promise.all([first, second].map(identifyComputer))).map((it) => it.serverId);
  const ways = [
    { host: first, other: second, otherId: secondId },
    { host: second, other: first, otherId: firstId },
  ];
  // A computer lists a new one a moment after its app connected to it.
  for (let tries = 0; tries < TRIES; tries += 1) {
    const read = await Promise.all(
      ways.map(async (way) => ({ ...way, view: await readMesh(way.host).catch(() => null) })),
    );
    const groups = read.flatMap(({ view, ...way }) => (view?.meshVersion ? [{ ...way, view, version: view.meshVersion }] : []));
    // In none: Ghostex on the computer offers to pick the main computer.
    if (groups.length === 0) return null;
    // The smaller group comes over to the bigger one.
    groups.sort((a, b) => b.view.computers.length - a.view.computers.length);
    const open = groups.find(({ view, otherId }) => view.canAdd.some((computer) => computer.serverId === otherId));
    if (open !== undefined) {
      if (open.view.request?.status === 'waiting') return null;
      await askMeshChange(open.host, open.version, { change: 'add', serverId: open.otherId ?? '' });
      return { name: open.other.name, on: open.host.name };
    }
    await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_MS));
  }
  return null;
}
