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
  HexColourField,
  PickerRow,
  SettingsGroup,
  SettingsScreenLayout,
  SettingToggle,
  StepperRow,
  useRowStyle,
  useSettingsStyles,
} from './SettingsControls';
import { SettingsSection } from './SectionBoundary';

function ResetZoomRow() {
  const styles = useSettingsStyles();
  const row = useRowStyle();
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [row, pressed && styles.rowPressed]}
      onPress={() => useTerminalStore.getState().clearFontSizeOverrides()}
    >
      <Text style={styles.rowLabel}>Reset pinch-zoom sizes to default</Text>
    </Pressable>
  );
}

function FontSizeSection() {
  const fontSize = useSettingsStore((state) => state.settings.fontSize);
  const setSetting = useSettingsStore((state) => state.setSetting);
  const hasFontOverrides = useTerminalStore((state) => Object.keys(state.fontSizeBySessionKey).length > 0);

  const stepFontSize = (delta: number): void => {
    setSetting('fontSize', Math.min(TERMINAL_FONT_SIZE_MAX, Math.max(TERMINAL_FONT_SIZE_MIN, fontSize + delta)));
  };

  return (
    <SettingsGroup>
      <StepperRow
        label="Font size"
        help="Applies at once to every terminal you haven't pinch-zoomed."
        value={`${fontSize}`}
        canDecrease={fontSize > TERMINAL_FONT_SIZE_MIN}
        canIncrease={fontSize < TERMINAL_FONT_SIZE_MAX}
        onStep={stepFontSize}
      />
      {hasFontOverrides ? <ResetZoomRow /> : null}
    </SettingsGroup>
  );
}

function BehaviorSection() {
  return (
    <SettingsGroup>
      <SettingToggle
        settingKey="keepScreenOn"
        label="Keep screen on"
        help="Keeps the screen awake while a terminal is open."
      />
      <SettingToggle settingKey="confirmTabClose" label="Confirm before closing tabs" />
    </SettingsGroup>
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
    <SettingsGroup>
      <PickerRow
        label="Background"
        help={
          light
            ? 'Changes only the terminal while Ghostex is light. Black / white is pure white.'
            : 'Changes only the terminal while Ghostex is dark. Black / white is pure black.'
        }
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
      {mode === 'custom' ? (
        <HexColourField
          label="Terminal background color"
          dependent
          value={colour}
          onChange={(hex) => patchThemeSettings({ [colourKey]: hex })}
        />
      ) : null}
    </SettingsGroup>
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
