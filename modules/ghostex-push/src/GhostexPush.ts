import { NativeModule, requireOptionalNativeModule } from 'expo';

/**
 * The app's notifications through Apple's push service: `ios/GhostexPushModule.swift`, with its state and the
 * notification centre's delegate in `ios/GhostexPushCentre.swift`. iOS only: on Android, and in builds made before
 * it, the module is absent (null).
 *
 * The module takes the notification centre only when no other part of the app holds it at launch
 * (`ownsNotificationCentre`): while `expo-notifications` is installed, taps, presentation in front and background
 * pushes stay with it, and nothing reaches these events.
 *
 * Push needs the build's push capability, set by `plugins/withPushNotifications.js` (`GHOSTEX_PUSH_NOTIFICATIONS`).
 * A build with that switch off has no device token and no background pushes, for Expo's route as for this one: the
 * switch off is for builds made push-less on purpose (signed without the Push Notifications capability), never for a
 * release. Such a build has an iOS over-the-air runtime version of its own and only takes updates exported with the
 * switch off.
 */

/** A notification's routing identifiers (`data`), as the app posted them or as a push carried them in the clear. */
export type PushRoutingData = Record<string, unknown>;

export type PushTap = { identifier: string; data: PushRoutingData | null };
export type ForegroundPush = { id: string; data: PushRoutingData | null };
/** A background push as iOS delivered it (`aps`, `data`, …) with the id its answer names. */
export type BackgroundPushPayload = Record<string, unknown> & { id: string };
export type BackgroundFetchResult = 'newData' | 'noData' | 'failed';

export type PushPostRequest = {
  identifier: string;
  title: string;
  body: string;
  sound: boolean;
  threadId?: string;
  data: PushRoutingData;
};

type GhostexPushEvents = {
  onDeviceToken: (event: { token: string }) => void;
  onRegistrationFailed: () => void;
  onTap: (tap: PushTap) => void;
  onForegroundPush: (push: ForegroundPush) => void;
  onBackgroundPush: (push: BackgroundPushPayload) => void;
};

export declare class GhostexPushModule extends NativeModule<GhostexPushEvents> {
  permissionState(): Promise<'granted' | 'denied' | 'undetermined'>;
  requestPermission(): Promise<'granted' | 'denied' | 'undetermined'>;
  registerForRemoteNotifications(): Promise<void>;
  /** Hex, or null before iOS issued one. */
  deviceToken(): string | null;
  /** Reads the provisioning profile once, off the JavaScript thread. */
  environment(): Promise<'sandbox' | 'production'>;
  ownsNotificationCentre(): boolean;
  post(request: PushPostRequest): Promise<void>;
  takePendingTaps(): PushTap[];
  answerForegroundPush(id: string, taken: boolean): void;
  /** The background pushes no JavaScript context took yet; this context now answers them. */
  pendingBackgroundPushes(): BackgroundPushPayload[];
  completeBackgroundPush(id: string, result: BackgroundFetchResult): void;
}

export const GhostexPush = requireOptionalNativeModule<GhostexPushModule>('GhostexPush');
