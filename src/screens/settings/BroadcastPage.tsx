/** Settings › Broadcast mode: the switch that hides private things while you stream or record (settingsSync/broadcastMode.ts). */

import { Platform } from 'react-native';

import { useSettingsStore } from '../../settings/store';
import {
  broadcastAutoOriginLabel,
  setBroadcastModeByHand,
  useBroadcastAutoOn,
  useBroadcastMode,
  useBroadcastModeAuto,
} from '../../settingsSync/broadcastMode';
import { SettingsSection } from './SectionBoundary';
import { Caption, SettingsGroup, SettingsScreenLayout, ToggleRow } from './SettingsControls';

/** Android tells apps about a screen recording from version 15 on; before that only a mirrored screen is seen. */
const BROADCAST_AUTO_CAPTION =
  Platform.OS === 'android' && Number(Platform.Version) < 35
    ? 'Turns on automatically while this phone mirrors its screen. Turn it on yourself before you record: this Android version does not tell apps about a recording.'
    : 'Turns on automatically while this phone records or mirrors its screen.';

export default function BroadcastPage() {
  const settingsSyncThroughPhone = useSettingsStore((state) => state.settings.settingsSyncThroughPhone);
  const broadcastMode = useBroadcastMode();
  const broadcastModeAuto = useBroadcastModeAuto();
  const broadcastAutoOn = useBroadcastAutoOn();
  const broadcastAutoLabel = broadcastAutoOriginLabel(broadcastModeAuto);
  return (
    <SettingsScreenLayout>
      {/* CDXC:ScreenshotMode SEE-ALSO: src/settingsSync/broadcastMode.ts */}
      <SettingsSection name="settings:broadcast">
        <SettingsGroup>
          <ToggleRow
          label="Broadcast mode"
          help={[
            'Hides emails, names, computer addresses, keys, codes, Find results, terminals and web previews while you stream or record. Syncs with your computers.',
            'Passwords that look like words, text inside pictures, and other apps can still show. To see a hidden value, turn Broadcast mode off.',
          ]}
          value={broadcastMode}
          onValueChange={(next) => void setBroadcastModeByHand(next)}
        />
        </SettingsGroup>
        {broadcastAutoOn ? <Caption>{BROADCAST_AUTO_CAPTION}</Caption> : null}
        {broadcastMode && broadcastAutoLabel !== null ? <Caption>{broadcastAutoLabel}</Caption> : null}
        {!settingsSyncThroughPhone ? (
          <Caption>Settings Sync through this phone is off, so this switch applies to this phone only.</Caption>
        ) : null}
      </SettingsSection>
    </SettingsScreenLayout>
  );
}
