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
import { pairingEpoch, samePairing } from '../machines/pairingEpoch';
import { ensureConnected } from '../inventory/client';
import { onSignInRefused } from './signInRefusal';

/** How often a port on the tunnel is asked for while the connection attempt has not begun the tunnel yet. */
const TUNNEL_POLL_MS = 100;
/** How long the tunnel's port is still waited for once SSH is up: it answers in a few ms, or is not there. */
const AFTER_CONNECT_MS = 300;

type DirectPort = { remotePort: number; localPort: number; epoch: number };
const direct = new Map<string, DirectPort>();
/** The port being opened, by computer: everyone who asks meanwhile gets the same one, as each new one ends the last. */
const opening = new Map<string, { remotePort: number; port: Promise<number | null> }>();
/** Computers whose direct port carried nothing, or that refused the sign-in: SSH only until they are connected. */
const overSsh = new Set<string>();

let listening = false;

function listen(): void {
  if (listening) return;
  listening = true;
  GhostexNative.addListener('onConnectionState', ({ machineId, state }) => {
    if (state === 'connected') overSsh.delete(machineId);
    // A new dial may build another tunnel.
    else direct.delete(machineId);
  });
  // A computer that turns the phone away over SSH (its key taken out, another host key) gets nothing around it either:
  // the tunnel ends, and with it every list, chat and feed that went straight through it.
  onSignInRefused((machineId) => {
    direct.delete(machineId);
    overSsh.add(machineId);
    void GhostexNative.stopTailcatForward(machineId).catch(() => undefined);
  });
  AppState.addEventListener('change', (next) => {
    // iOS takes a suspended app's idle listeners away; the port is asked for again after.
    if (next === 'background' && Platform.OS === 'ios') direct.clear();
  });
}

async function openDirect(machine: MachineConnectionTarget, remotePort: number): Promise<number | null> {
  if (machine.transport !== 'tailcat' || overSsh.has(machine.id)) return null;
  const kept = keptPort(machine.id);
  if (kept?.remotePort === remotePort) return kept.localPort;
  const underWay = opening.get(machine.id);
  if (underWay?.remotePort === remotePort) return underWay.port;
  const epoch = pairingEpoch(machine.id);
  const port = (async () => {
    const opened = await GhostexNative.openTailcatPort?.(machine.id, remotePort).catch(() => null);
    if (!opened || overSsh.has(machine.id) || !samePairing(machine.id, epoch)) return null;
    direct.set(machine.id, { remotePort, localPort: opened.localPort, epoch });
    return opened.localPort;
  })();
  const entry = { remotePort, port };
  opening.set(machine.id, entry);
  void port.then(() => {
    if (opening.get(machine.id) === entry) opening.delete(machine.id);
  });
  return port;
}

/** The computer's direct port, unless its entry was paired again since. */
function keptPort(machineId: string): DirectPort | undefined {
  const kept = direct.get(machineId);
  return kept !== undefined && samePairing(machineId, kept.epoch) ? kept : undefined;
}

/** The port, over what is up already or comes up first: the computer's tunnel, or its SSH connection. */
export async function gxserverPort(
  machine: MachineConnectionTarget,
  remotePort: number,
  connecting: Promise<void> = ensureConnected(machine),
): Promise<number> {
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
  return localPort !== undefined && keptPort(machineId)?.localPort === localPort;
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
