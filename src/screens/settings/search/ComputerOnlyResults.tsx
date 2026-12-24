/**
 * Settings search › Only on the computer: what the search finds that this phone cannot change, each with where it is
 * (computerOnlySettings.ts, which holds the decision). While the computer is connected a row opens that page in Ghostex
 * there; otherwise, or when its Ghostex can't be asked to, the row only says where it is.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Masked } from '../../../broadcast/Masked';
import { chatMachineLink } from '../../../chat/rust/machine-link';
import { SettingsSearchCopy } from '../../../copy';
import { useComputerReachable } from '../../../inventory/useComputerReachable';
import { machineName, type MachineRecord } from '../../../machines/store';
import { useSettingsComputer } from '../../../settings/settingsComputer';
import { LinkRow, SectionHeader, SettingsGroup, useRowStyle, useSettingsStyles } from '../SettingsControls';
import type { ComputerOnlySetting } from './computerOnlySettings';

const CALL_TIMEOUT_MS = 10_000;
/** How many show before "Show more": the phone's own settings are what most searches are for. */
const FIRST = 6;

type Opened = { key: string; state: 'opening' | 'opened' | 'unreached' | 'closed' };

function OpenRow({
  setting,
  machine,
  opened,
  onOpen,
}: {
  setting: ComputerOnlySetting;
  /** Null while no computer can be asked. */
  machine: MachineRecord | null;
  opened: Opened | null;
  onOpen: () => void;
}) {
  const styles = useSettingsStyles();
  const row = useRowStyle();
  const place = SettingsSearchCopy.computerPlace(setting.page, setting.system);
  const text = (
    <View style={styles.linkText}>
      <Text style={styles.linkTitle}>{setting.title}</Text>
      <Text style={styles.linkDescription}>{place}</Text>
      {opened !== null && machine !== null ? (
        <Text style={styles.linkDescription} accessibilityLiveRegion="polite">
          <Masked text={SettingsSearchCopy.computerOpened[opened.state](machineName(machine))} />
        </Text>
      ) : null}
    </View>
  );
  if (machine === null) {
    return (
      <View style={row} accessible accessibilityLabel={SettingsSearchCopy.resultLabel(setting.title, place)}>
        {text}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={SettingsSearchCopy.resultLabel(setting.title, place)}
      accessibilityHint={SettingsSearchCopy.openOnComputer(machineName(machine))}
      disabled={opened?.state === 'opening'}
      style={({ pressed }) => [row, pressed && styles.rowPressed]}
      onPress={onOpen}
    >
      {text}
      <Text style={[styles.linkDescriptionAccent, local.open]} numberOfLines={2}>
        <Masked text={SettingsSearchCopy.openOnComputer(machineName(machine))} />
      </Text>
    </Pressable>
  );
}

export function ComputerOnlyResults({ settings }: { settings: readonly ComputerOnlySetting[] }) {
  const { machine } = useSettingsComputer();
  const connected = useComputerReachable(machine);
  const [opened, setOpened] = useState<Opened | null>(null);
  /** A computer that answered it knows no such command or page: its rows only say where the setting is. */
  const [tooOld, setTooOld] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const open = async (target: MachineRecord, setting: ComputerOnlySetting): Promise<void> => {
    setOpened({ key: setting.key, state: 'opening' });
    const answer = await chatMachineLink(target)
      .rpc(
        'dispatchRendererCommand',
        {
          action: 'openSettings',
          // A page opens by its id; a row, or a page it does not open by id, is searched for by name there.
          payload: setting.tab === undefined ? { tab: 'settings', searchQuery: setting.title } : { tab: setting.tab },
        },
        CALL_TIMEOUT_MS,
      )
      .catch(() => null);
    if (answer === null || answer.error?.code === 'unreachable') setOpened({ key: setting.key, state: 'unreached' });
    else if (answer.error === null) setOpened({ key: setting.key, state: 'opened' });
    else if (/^(unsupported|invalid)/iu.test(answer.error.message)) {
      setTooOld(target.id);
      setOpened(null);
    } else setOpened({ key: setting.key, state: 'closed' });
  };

  if (settings.length === 0) return null;
  const target = machine !== null && connected && tooOld !== machine.id ? machine : null;
  const shown = all ? settings : settings.slice(0, FIRST);
  return (
    <>
      <SectionHeader title={SettingsSearchCopy.computerOnly} />
      <SettingsGroup>
        {shown.map((setting) => (
          <OpenRow
            key={setting.key}
            setting={setting}
            machine={target}
            opened={opened?.key === setting.key ? opened : null}
            onOpen={() => {
              if (target !== null) void open(target, setting);
            }}
          />
        ))}
        {shown.length < settings.length ? (
          <LinkRow
            title={SettingsSearchCopy.showMore(settings.length - shown.length)}
            choices
            onPress={() => setAll(true)}
          />
        ) : null}
      </SettingsGroup>
    </>
  );
}

const local = StyleSheet.create({
  open: { fontSize: 13, maxWidth: '42%', textAlign: 'right' },
});
