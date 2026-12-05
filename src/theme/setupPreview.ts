/**
 * The Themes page's live preview of the setup the phone is not showing: while the app follows the phone's light or
 * dark mode (Auto) and the page is turned to the other setup, the whole app draws that appearance, as if the phone's
 * mode were the other one. Nothing is saved; leaving the page or turning back ends it.
 *
 * CDXC:Theming 2026-12-03 DECISION: User's pick on the Live page (Q5954 to Q5960): in Auto, flipping to the setup the phone is not showing
 * previews it live while you are on the Themes page; leaving Themes or flipping back returns to what the system wants.
 * Do not save anything for the preview. Every reader of the phone's light or dark mode goes through here
 * (`useSystemIsLight`, `systemIsLightNow`), so the drawer, chat, terminal and Settings all follow the preview.
 * SEE-ALSO: ./setups.ts, ../screens/settings/ThemePage.tsx (where the preview starts and ends).
 */

import { Appearance, useColorScheme } from 'react-native';
import { create } from 'zustand';

type SetupPreviewState = {
  /** The appearance drawn in place of the phone's own mode (`true` light), or null for none. */
  previewLight: boolean | null;
};

export const useSetupPreviewStore = create<SetupPreviewState>()(() => ({ previewLight: null }));

/** Starts (`true` light, `false` dark) or ends (`null`) the preview. */
export function setSetupPreview(previewLight: boolean | null): void {
  if (useSetupPreviewStore.getState().previewLight === previewLight) return;
  useSetupPreviewStore.setState({ previewLight });
}

/** Whether the phone's mode reads light, with the Themes page's preview in its place while it runs. */
export function useSystemIsLight(): boolean {
  const preview = useSetupPreviewStore((state) => state.previewLight);
  const system = useColorScheme() === 'light';
  return preview ?? system;
}

/** `useSystemIsLight` outside React. */
export function systemIsLightNow(): boolean {
  return useSetupPreviewStore.getState().previewLight ?? Appearance.getColorScheme() === 'light';
}
