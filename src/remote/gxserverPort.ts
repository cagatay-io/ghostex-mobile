/**
 * The phone's loopback port to a computer's gxserver.
 *
 * CDXC:RemoteMachines 2026-12-27 WHY:
 * User: "please make it INSTANT to connect". Over Easy Connect the tunnel is up about two seconds before the SSH
 * sign-in through it is done, and the computer's Easy Connect address serves the gxserver port as it is (pairing calls
 * it that way), with the same token. So the list, the chats and the notification feed go straight through the tunnel
 * (`openTailcatPort`, one tunnel with several ports: `OpenPort` in tailcat-bridge/bridge.go), and SSH, which terminals
 * and commands need, signs in beside them. Older apps, computers reached another way and a tunnel that does not carry
 * the port use the forward over SSH, as before.
 */

import { AppState, Platform } from 'react-native';

import { GhostexNative } from '../../modules/ghostex-native/src';
import { GXSERVER_FORWARD_HOST } from '../chat/rust/serverEndpoint';
import type { MachineConnectionTarget } from '../machines/credentials';
import { ensureConnected } from '../inventory/client';

/** How often a port on the tunnel is asked for while the connection attempt has not begun the tunnel yet. */
const TUNNEL_POLL_MS = 100;
/** How long the tunnel's port is still waited for once SSH is up: it answers in a few ms, or is not there. */
const AFTER_CONNECT_MS = 300;

const direct = new Map<string, { remotePort: number; localPort: number }>();
/** Computers whose direct port carried nothing: they use SSH until their next connection. */
const overSsh = new Set<string>();

let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  GhostexNative.addListener('onConnectionState', ({ machineId, state }) => {
    if (state === 'connected') overSsh.delete(machineId);
    else if (state !== 'connecting') direct.delete(machineId);
  });
  AppState.addEventListener('change', (next) => {
    // iOS takes a suspended app's idle listeners away; the port is asked for again after.
    if (next === 'background' && Platform.OS === 'ios') direct.clear();
  });
}

async function openDirect(machine: MachineConnectionTarget, remotePort: number): Promise<number | null> {
  if (machine.transport !== 'tailcat' || overSsh.has(machine.id)) return null;
  const kept = direct.get(machine.id);
  if (kept?.remotePort === remotePort) return kept.localPort;
  const opened = await GhostexNative.openTailcatPort?.(machine.id, remotePort).catch(() => null);
  if (!opened || overSsh.has(machine.id)) return null;
  direct.set(machine.id, { remotePort, localPort: opened.localPort });
  return opened.localPort;
}

/** The port, over what is up already or comes up first: the computer's tunnel, or its SSH connection. */
export async function gxserverPort(machine: MachineConnectionTarget, remotePort: number): Promise<number> {
  const connecting = ensureConnected(machine);
  if (machine.transport === 'tailcat' && typeof GhostexNative.openTailcatPort === 'function') {
    listen();
    let attempting = true;
    const pause = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));
    const over = connecting.then(
      () => pause(AFTER_CONNECT_MS),
      () => null,
    );
    void over.then(() => (attempting = false));
    while (attempting && !overSsh.has(machine.id)) {
      const port = await Promise.race([openDirect(machine, remotePort), over]);
      if (port !== null) return port;
      if (attempting) await Promise.race([over, pause(TUNNEL_POLL_MS)]);
    }
  }
  await connecting;
  return (await GhostexNative.startPortForward(machine.id, remotePort, GXSERVER_FORWARD_HOST)).localPort;
}

/** Whether `localPort` goes straight through the computer's tunnel. */
export function isDirectPort(machineId: string, localPort: number | undefined): boolean {
  return localPort !== undefined && direct.get(machineId)?.localPort === localPort;
}

/** Nothing came through `localPort`: a direct one is given up for SSH until the computer connects again. */
export function gxserverPortFailed(machineId: string, localPort: number | undefined): void {
  if (!isDirectPort(machineId, localPort)) return;
  direct.delete(machineId);
  overSsh.add(machineId);
}

/** Whether `localPort` still leads to `remotePort` there. Never dials or opens anything. */
export async function gxserverPortStands(machineId: string, remotePort: number, localPort: number): Promise<boolean> {
  if (isDirectPort(machineId, localPort)) return true;
  const forwards = await GhostexNative.listPortForwards(machineId).catch(() => []);
  return forwards.some((forward) => forward.remotePort === remotePort && forward.localPort === localPort);
}
