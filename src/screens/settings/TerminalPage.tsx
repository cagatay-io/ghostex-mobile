import { Pressable, Text } from 'react-native';

import {
  TERMINAL_BACKGROUND_STARTING_COLOR,
  TERMINAL_FONT_SIZE_MAX,
  TERMINAL_FONT_SIZE_MIN,
  useSettingsStore,
  type TerminalBackgroundMode,
} from '../../settings/store';
import { patchThemeSettings } from '../../settingsSync/settingsSync';
import { useTerminalStore } from '../../terminal/sessions';
import { useAppearanceIsLight } from '../../theme/useAppearance';
import {
  Caption,
  PickerRow,
  HexColourField,
  SectionHeader,
  SettingsScreenLayout,
  SettingToggle,
  StepperRow,
  useSettingsStyles,
} from './SettingsControls';
import { SettingsSection } from './SectionBoundary';

function FontSizeSection() {
  const styles = useSettingsStyles();
  const fontSize = useSettingsStore((state) => state.settings.fontSize);
  const setSetting = useSettingsStore((state) => state.setSetting);
  const hasFontOverrides = useTerminalStore((state) => Object.keys(state.fontSizeBySessionKey).length > 0);

  const stepFontSize = (delta: number): void => {
    setSetting('fontSize', Math.min(TERMINAL_FONT_SIZE_MAX, Math.max(TERMINAL_FONT_SIZE_MIN, fontSize + delta)));
  };

  return (
    <>
      <SectionHeader title="Font size" />
      <StepperRow
        label="Font size"
        value={`${fontSize}`}
        canDecrease={fontSize > TERMINAL_FONT_SIZE_MIN}
        canIncrease={fontSize < TERMINAL_FONT_SIZE_MAX}
        onStep={stepFontSize}
      />
      <Caption>Applies immediately to terminals without a pinch-zoom size of their own.</Caption>
      {hasFontOverrides && (
        <Pressable
          accessibilityRole="button"
          style={styles.row}
          onPress={() => useTerminalStore.getState().clearFontSizeOverrides()}
        >
          <Text style={styles.rowLabel}>Reset pinch-zoom sizes to default</Text>
        </Pressable>
      )}
    </>
  );
}

function BehaviorSection() {
  return (
    <>
      <SectionHeader title="Behavior" />
      <SettingToggle settingKey="keepScreenOn" label="Keep screen on" />
      <Caption>Keeps the screen awake while a terminal is open.</Caption>
      <SettingToggle settingKey="confirmTabClose" label="Confirm before closing tabs" />
    </>
  );
}

/** The desktop's Terminal background choices (General › Terminal), in its order. */
const TERMINAL_BACKGROUND_ROWS: ReadonlyArray<{ value: TerminalBackgroundMode; label: string }> = [
  { value: 'pure', label: 'Black / white' },
  { value: 'theme', label: 'Follow theme' },
  { value: 'custom', label: 'Custom color' },
];

/**
 * Terminal background and, for Custom, its colour (`terminalBackgroundMode`, `workspaceBackgroundColor`), of the setup
 * Ghostex shows now: the Dark setup's, or the Light setup's twins (CDXC:Theming 2026-12-03 in ../../theme/setups.ts).
 * Choosing Custom while no colour is set seeds #111111 in the same save, as the desktop does.
 */
function BackgroundSection() {
  const light = useAppearanceIsLight();
  const mode = useSettingsStore((state) =>
    light ? state.settings.terminalBackgroundModeLight : state.settings.terminalBackgroundMode,
  );
  const colour = useSettingsStore((state) =>
    light ? state.settings.workspaceBackgroundColorLight : state.settings.workspaceBackgroundColor,
  );
  const modeKey = light ? 'terminalBackgroundModeLight' : 'terminalBackgroundMode';
  const colourKey = light ? 'workspaceBackgroundColorLight' : 'workspaceBackgroundColor';

  return (
    <>
      <SectionHeader title="Terminal background" />
      <PickerRow
        label="Background"
        sheetTitle="Terminal background"
        options={TERMINAL_BACKGROUND_ROWS}
        value={mode}
        onChange={(value) =>
          patchThemeSettings(
            value === 'custom' && colour === ''
              ? { [modeKey]: value, [colourKey]: TERMINAL_BACKGROUND_STARTING_COLOR }
              : { [modeKey]: value },
          )
        }
      />
      <Caption>
        {light
          ? 'Only changes the terminal, in the Light setup. Black / white is pure white.'
          : 'Only changes the terminal, in the Dark setup. Black / white is pure black.'}
      </Caption>
      {mode === 'custom' ? (
        <>
          <HexColourField
            label="Terminal background color"
            value={colour}
            onChange={(hex) => patchThemeSettings({ [colourKey]: hex })}
          />
          <Caption>
            {light ? 'Painted behind terminal text in light mode.' : 'Painted behind terminal text in dark mode.'}
          </Caption>
        </>
      ) : null}
    </>
  );
}

export default function TerminalPage() {
  return (
    <SettingsScreenLayout>
      <SettingsSection name="settings:terminal:font-size">
        <FontSizeSection />
      </SettingsSection>
      <SettingsSection name="settings:terminal:background">
        <BackgroundSection />
      </SettingsSection>
      <SettingsSection name="settings:terminal:behavior">
        <BehaviorSection />
      </SettingsSection>
    </SettingsScreenLayout>
  );
}
