import { NativeModule, requireOptionalNativeModule } from 'expo';

/**
 * The app's notifications through Apple's push service: `ios/GhostexPushModule.swift`, with its state and the
 * notification centre's delegate in `ios/GhostexPushCentre.swift`. iOS only: on Android, and in builds made before
 * it, the module is absent (null).
 *
 * The module takes the notification centre only when no other part of the app holds it at launch
 * (`ownsNotificationCentre`): while `expo-notifications` is installed, taps, presentation in front and background
 * pushes stay with it, and nothing reaches these events.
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
  environment(): 'sandbox' | 'production';
  ownsNotificationCentre(): boolean;
  post(request: PushPostRequest): Promise<void>;
  takePendingTaps(): PushTap[];
  answerForegroundPush(id: string, taken: boolean): void;
  pendingBackgroundPushes(): BackgroundPushPayload[];
  completeBackgroundPush(id: string, result: BackgroundFetchResult): void;
}

export const GhostexPush = requireOptionalNativeModule<GhostexPushModule>('GhostexPush');
