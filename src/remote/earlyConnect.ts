/**
 * Dials the phone's computers as soon as the app's script starts, ahead of the rest of the app.
 *
 * CDXC:RemoteMachines 2026-12-27 WHY:
 * User: "please make it INSTANT to connect". The first dial used to begin once the app's script had loaded, its stores
 * were read and the first list was drawn, over a second after the script started, and only then came the tunnel and the
 * sign-in. index.ts imports this file first: it repeats each computer's last connect that worked while the rest of the
 * script still loads, and the computer's usual connection attempt takes that connect over (`connectOrTakeEarly`) instead
 * of dialling again. Everything that decides what is dialled stays in connection.ts: a connect made with other details
 * than the attempt would use is ended there.
 * The kept file holds no secret: names and ports only. The keys are read from the secure store, as in any connect.
 * SEE-ALSO: src/remote/connection.ts, src/app/inheritedNative.ts.
 */

import type GhostexNativeModule from '../../modules/ghostex-native/src/GhostexNativeModule';
import type { SshConfig } from '../../modules/ghostex-native/src/GhostexNative.types';
import { jsonValuesEqual } from '../inventory/keepUnchanged';
import { credentialKey, type CredentialKind } from '../machines/credentialKeys';
import { decodeSavedAddresses, easyConnectDialOrder } from '../machines/easyConnectAddresses';

type NativeModules = {
  GhostexNative: typeof GhostexNativeModule;
  ExpoSecureStore: { getValueWithKeySync(key: string, options: object): string | null };
  FileSystem: {
    documentDirectory: string;
    FileSystemFile: new (uri: string) => { exists: boolean; textSync(): string; writeSync(content: string): void };
  };
};

/**
 * The app's native modules, asked for as `expo` itself does. Not through their packages: importing those loads Expo and
 * React Native's components first, half a second on a phone, and this file's point is to go before them.
 */
function nativeModules(): NativeModules {
  if (globalThis.expo === undefined) turboModule<{ installModules(): void }>('ExpoModulesCore')?.installModules();
  return globalThis.expo.modules as NativeModules;
}

/** React Native loads each of its parts when it is first used, so this loads the registry alone (metro.config.js). */
function turboModule<T>(name: string): T | null {
  const { TurboModuleRegistry } = require('react-native') as typeof import('react-native');
  return TurboModuleRegistry.get(name) as T | null;
}

const FILE_NAME = 'early-connect.v1.json';
/** The computers connected last; each costs a few reads of the secure store before the app is drawn. */
const MAX_COMPUTERS = 4;
/** The port a connect's own Easy Connect tunnel reaches on the computer (`TAILCAT_SSH_PORT` in GhostexSshConnection.kt). */
const SSH_PORT = 22;
/** An early connect that failed sooner than this may have lost its tunnel to the choice of key, so it is dialled again. */
const QUICK_FAILURE_MS = 5_000;

const SECRETS = { password: 'password', privateKey: 'sshkey', passphrase: 'passphrase' } as const satisfies Partial<
  Record<keyof SshConfig, CredentialKind>
>;
type Secret = keyof typeof SECRETS;

/** One computer's last connect that worked, without its secrets. */
type KeptConnect = {
  id: string;
  config: Omit<SshConfig, Secret | 'tailcatToken'>;
  secrets: Secret[];
  easyConnect: boolean;
  /** Its Easy Connect link uses a key of its own (machines/easyConnectLinkKeyState.ts). */
  ownKey: boolean;
};
type Kept = { computers: KeptConnect[] };

type EarlyConnect = {
  config: SshConfig;
  startedAt: number;
  done: Promise<void>;
  failed: boolean;
  /** Set once it is being ended; a new connect waits for it. */
  ending?: Promise<void>;
};
const early = new Map<string, EarlyConnect>();

let kept: Kept = { computers: [] };

function file(): InstanceType<NativeModules['FileSystem']['FileSystemFile']> {
  const { FileSystem } = nativeModules();
  return new FileSystem.FileSystemFile(`${FileSystem.documentDirectory.replace(/\/+$/u, '')}/${FILE_NAME}`);
}

function save(next: Kept): void {
  if (jsonValuesEqual(kept, next)) return;
  kept = next;
  try {
    file().writeSync(JSON.stringify(next));
  } catch {
    // The next start dials when the app is ready, as it did before.
  }
}

function read(): Kept {
  try {
    const stored = file();
    if (!stored.exists) return { computers: [] };
    const value = JSON.parse(stored.textSync()) as Partial<Kept> | null;
    if (value === null || !Array.isArray(value.computers)) return { computers: [] };
    return { computers: value.computers };
  } catch {
    return { computers: [] };
  }
}

function secret(id: string, kind: CredentialKind): string | null {
  const value = nativeModules().ExpoSecureStore.getValueWithKeySync(credentialKey(id, kind), {});
  return value === null || value.length === 0 ? null : value;
}

function configOf({ id, config, secrets, easyConnect }: KeptConnect): SshConfig | null {
  const full: SshConfig = { ...config };
  for (const name of secrets) {
    const value = secret(id, SECRETS[name]);
    if (value === null) return null;
    full[name] = value;
  }
  if (!easyConnect) return full;
  const paired = secret(id, 'tailcattoken');
  const [first] = easyConnectDialOrder({
    paired,
    saved: decodeSavedAddresses(secret(id, 'easyconnectaddresses'), paired),
    failedRecently: () => false,
    relayDown: () => false,
  });
  return first === undefined ? null : { ...full, tailcatToken: first.address };
}

function dialKept(): void {
  const { GhostexNative } = nativeModules();
  kept = read();
  // Started in the background, for a notification: nobody is looking.
  const state = turboModule<{ getConstants(): { initialAppState: string } }>('AppState')?.getConstants();
  if (__DEV__ || state?.initialAppState === 'background') return;
  for (const computer of kept.computers) {
    const { id } = computer;
    try {
      if (computer.ownKey) void GhostexNative.useTailcatMachineClientKey?.(id, true).catch(() => undefined);
      const config = configOf(computer);
      if (config === null) continue;
      // The tunnel first, on its own: the connect loads its sign-in code for about half a second, then joins the tunnel.
      if (config.tailcatToken !== undefined) {
        void GhostexNative.startTailcatForward(id, config.tailcatToken, SSH_PORT).catch(() => undefined);
      }
      const connect: EarlyConnect = { config, startedAt: Date.now(), done: dialOnce(id, config), failed: false };
      connect.done.catch(() => {
        connect.failed = true;
      });
      early.set(id, connect);
    } catch {
      // A kept entry this build cannot use: the usual attempt dials.
    }
  }
}

/** On the iPhone connections outlive a restart of the script, and a connect would replace one (app/inheritedNative.ts). */
function dialOnce(id: string, config: SshConfig): Promise<void> {
  const { GhostexNative } = nativeModules();
  if (process.env.EXPO_OS !== 'ios') return GhostexNative.connect(id, config);
  return GhostexNative.isConnected(id).then((up) => (up ? undefined : GhostexNative.connect(id, config)));
}

/** Whether a connect made at the start still waits for the computer's attempt to take it over. */
export function earlyConnectWaits(machineId: string): boolean {
  const connect = early.get(machineId);
  return connect !== undefined && connect.ending === undefined;
}

/** Ends an early connect nobody took over; resolves once it can no longer come up. */
export function dropEarlyConnect(machineId: string): Promise<void> {
  const connect = early.get(machineId);
  if (connect === undefined) return Promise.resolve();
  const end = (): Promise<unknown> => nativeModules().GhostexNative.disconnect(machineId).catch(() => undefined);
  // The iPhone's connect goes on past a disconnect and registers itself once it is up, so it is ended again then.
  connect.ending ??= end()
    .then(() => connect.done)
    .then(end, () => undefined)
    .then(() => {
      early.delete(machineId);
    });
  return connect.ending;
}

/** Connects `machineId`: takes over the connect made at the start when it used these details, else dials. */
export async function connectOrTakeEarly(
  machineId: string,
  config: SshConfig,
  dial: () => Promise<void>,
): Promise<void> {
  const connect = early.get(machineId);
  if (connect !== undefined && !connect.ending && !connect.failed && jsonValuesEqual(connect.config, config)) {
    early.delete(machineId);
    try {
      return await connect.done;
    } catch (error) {
      if (Date.now() - connect.startedAt >= QUICK_FAILURE_MS) throw error;
    }
  }
  await dropEarlyConnect(machineId);
  await dial();
}

/** Keeps a connect that worked for the next start; of its secrets, only which ones it used. */
export function keepEarlyConnect(machineId: string, dialled: SshConfig, options: { ownKey: boolean }): void {
  const { password, privateKey, passphrase, tailcatToken, ...config } = dialled;
  const present = { password, privateKey, passphrase };
  const entry: KeptConnect = {
    id: machineId,
    config,
    secrets: (Object.keys(SECRETS) as Secret[]).filter((name) => present[name] !== undefined),
    easyConnect: tailcatToken !== undefined,
    ownKey: options.ownKey,
  };
  save({ computers: [entry, ...kept.computers.filter(({ id }) => id !== machineId)].slice(0, MAX_COMPUTERS) });
}

/** The computer was removed, turned off, paired again or edited: the next start does not dial what was kept. */
export function forgetEarlyConnect(machineId: string): void {
  save({ computers: kept.computers.filter(({ id }) => id !== machineId) });
}

try {
  dialKept();
} catch {
  // Whatever fails here, the usual attempt dials once the app has loaded.
}
