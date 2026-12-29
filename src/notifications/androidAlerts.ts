/**
 * Whether Android has agent alerts: notifications a computer sends this phone when an agent finishes or needs you.
 *
 * CDXC:Notifications 2026-12-29 WHY: these alerts send the phone's push token to Expo and Google, so they stayed off
 * until the Play Store's data safety form said so; Google accepted that form on 2026-12-29. An over-the-air update from
 * main reaches every Android app, the Play one too. Off again, Android is as it was before the alerts: no push token is
 * asked for, nothing is registered with a computer, Settings has no rows for them, and the question after pairing asks
 * only for Android's own permission, for the ongoing notification.
 */
export const ANDROID_ALERTS_ON: boolean = true;
