/**
 * Settings › Agents › No project: the folder new No project chats start in on the picked computer, matching the
 * desktop's Settings › Projects › Global settings › No project chats start in (settings/noProjectChatsFolder.ts).
 * The folder saves when Return is pressed or the field is left.
 */

import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { machineDisplayLabel, machineName } from '../../machines/store';
import { UpdateComputerCard } from '../../machines/UpdateComputerCard';
import {
  readNoProjectChatsFolder,
  saveNoProjectChatsFolder,
  type NoProjectChatsFolderReading,
} from '../../settings/noProjectChatsFolder';
import { useSettingsComputer } from '../../settings/settingsComputer';
import { useAppearance } from '../../theme/useAppearance';
import { useRowHelp } from './rowHelp';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';
import {
  Caption,
  NoticeCard,
  RowWithCard,
  SectionHeader,
  SettingsGroup,
  useRowStyle,
  useSettingsStyles,
} from './SettingsControls';

type Loaded = { kind: 'loading' } | NoProjectChatsFolderReading;

export function NoProjectFolderRows() {
  const { machine } = useSettingsComputer();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [draft, setDraft] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const machineId = machine?.id ?? null;

  const load = useCallback(() => {
    if (machine === null) return () => undefined;
    let live = true;
    setLoaded({ kind: 'loading' });
    setSaveError(null);
    void readNoProjectChatsFolder(machine).then((next) => {
      if (!live) return;
      setLoaded(next);
      if (next.kind === 'value') setDraft(next.folder);
    });
    return () => {
      live = false;
    };
    // Reload when the picked computer changes, not on every store update of the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId]);

  useEffect(() => load(), [load]);

  if (machine === null) return null;

  const save = () => {
    if (loaded.kind !== 'value') return;
    const next = draft.trim();
    if (next === loaded.folder.trim()) return;
    const before = loaded.folder;
    setLoaded({ kind: 'value', folder: next });
    setSaveError(null);
    void saveNoProjectChatsFolder(machine, next).then((error) => {
      if (error === null) return;
      setLoaded({ kind: 'value', folder: before });
      setSaveError(`Couldn't save it on ${machineDisplayLabel(machine)}: ${error}`);
    });
  };

  return (
    <>
      <SettingsSearchAnchor label="No project chats start in">
        <SectionHeader title="No project" />
      </SettingsSearchAnchor>
      {loaded.kind === 'loading' ? <Caption>Reading {machineDisplayLabel(machine)}'s settings…</Caption> : null}
      {loaded.kind === 'unsupported' ? (
        <UpdateComputerCard
          machineId={machine.id}
          detail={`Update Ghostex on ${machineName(machine)} to pick where its No project chats start.`}
        />
      ) : null}
      {loaded.kind === 'failed' ? (
        <NoticeCard
          tone="error"
          title="Couldn't read the folder"
          detail={loaded.message}
          action={{ label: 'Try again', onPress: () => load() }}
        />
      ) : null}
      {loaded.kind === 'value' ? (
        <SettingsGroup>
          <RowWithCard
            card={saveError === null ? null : { tone: 'error', title: "Couldn't save the folder", detail: saveError }}
          >
            <FolderField draft={draft} onChange={setDraft} onSave={save} />
          </RowWithCard>
        </SettingsGroup>
      ) : null}
    </>
  );
}

/** The folder, under its name with its i. */
function FolderField({
  draft,
  onChange,
  onSave,
}: {
  draft: string;
  onChange: (text: string) => void;
  onSave: () => void;
}) {
  const styles = useSettingsStyles();
  const appearance = useAppearance();
  const row = useRowStyle();
  const { button, sheet } = useRowHelp('No project chats start in', [
    'New chats without a project start in this folder on the computer, so the files they make stay together. It is made if it is missing.',
    'Leave it blank for the home folder. Chats you already started keep their folder.',
  ]);
  return (
    <View style={[row, local.field]}>
      <View style={styles.titleLine}>
        <Text style={styles.cardLabel}>No project chats start in</Text>
        {button}
      </View>
      <TextInput
        keyboardAppearance={appearance.light ? 'light' : 'dark'}
        accessibilityLabel="No project chats folder"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        placeholder="Home folder"
        placeholderTextColor={appearance.muted}
        style={[styles.rowLabel, local.input]}
        value={draft}
        onChangeText={onChange}
        onSubmitEditing={onSave}
        onBlur={onSave}
      />
      {sheet}
    </View>
  );
}

const local = StyleSheet.create({
  field: { flexDirection: 'column', alignItems: 'stretch', gap: 6 },
  input: { minHeight: 32, paddingVertical: 4, paddingHorizontal: 0 },
});
