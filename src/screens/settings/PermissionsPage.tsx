/**
 * Settings › Permissions: how agents ask before acting on the computer picked at the top (settings/permissionLevel.ts
 * has the user's decision). Lowering the level is one tap; Skip permissions shows its notice, then Face ID or the
 * fingerprint.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { LevelChoices, SkipNoticeSheet } from '../../components/permissions/LevelChoices';
import { PermissionsCopy } from '../../copy/permissions';
import { isDemoMachine } from '../../demo/identity';
import { isMachineEnabled, machineDisplayLabel, machineName, useMachinesStore } from '../../machines/store';
import {
  readPermissionLevel,
  savePermissionLevel,
  type LevelReading,
  type PermissionLevel,
} from '../../settings/permissionLevel';
import { openAddComputer } from './openAddComputer';
import { SettingsSection } from './SectionBoundary';
import { Caption, NoticeCard, PickerRow, SectionHeader, SettingsScreenLayout } from './SettingsControls';

export default function PermissionsPage() {
  const all = useMachinesStore((state) => state.machines);
  const selectedId = useMachinesStore((state) => state.selectedMachineId);
  const machines = useMemo(() => all.filter((entry) => isMachineEnabled(entry) && !isDemoMachine(entry)), [all]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const machine =
    machines.find((entry) => entry.id === pickedId) ??
    machines.find((entry) => entry.id === selectedId) ??
    machines[0] ??
    null;
  const [reading, setReading] = useState<LevelReading | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);

  const read = useCallback(async () => {
    if (machine === null) return;
    setReading(await readPermissionLevel(machine));
  }, [machine]);

  useEffect(() => {
    setReading(null);
    setError(null);
    void read();
  }, [read]);

  const save = useCallback(
    async (level: PermissionLevel) => {
      if (machine === null) return;
      setSaving(true);
      setError(null);
      try {
        const refused = await savePermissionLevel(machine, level, PermissionsCopy.notice.reason);
        if (refused !== null) setError(refused);
      } catch (thrown) {
        // Face ID or the fingerprint was cancelled or failed: nothing was sent.
        setError(thrown instanceof Error ? thrown.message : String(thrown));
      } finally {
        setSaving(false);
        setNoticeOpen(false);
        void read();
      }
    },
    [machine, read],
  );

  if (machine === null)
    return (
      <SettingsScreenLayout>
        <NoticeCard
          icon="device-desktop"
          title="No computer yet"
          detail={PermissionsCopy.noComputers}
          action={{ label: 'Add a computer', onPress: openAddComputer }}
        />
      </SettingsScreenLayout>
    );

  const values = reading?.kind === 'values' ? reading : null;
  const pick = (level: PermissionLevel) => {
    if (values === null || saving) return;
    if (level === values.level && !values.custom) return;
    if (level === 'skip-permissions' && values.level !== 'skip-permissions') {
      setNoticeOpen(true);
      return;
    }
    void save(level);
  };
  const computer = machineName(machine);

  return (
    <SettingsScreenLayout>
      <SettingsSection name="settings:permissions:computer">
        <PickerRow
          label={PermissionsCopy.computerLabel}
          options={machines.map((entry) => ({ value: entry.id, label: machineDisplayLabel(entry) }))}
          value={machine.id}
          onChange={setPickedId}
        />
      </SettingsSection>
      {error !== null ? <NoticeCard tone="error" title={PermissionsCopy.failed} detail={error} /> : null}
      {reading !== null && reading.kind !== 'values' ? (
        <NoticeCard
          tone={reading.kind === 'failed' ? 'error' : 'neutral'}
          title={reading.kind === 'failed' ? "Couldn't read the level" : 'Update Ghostex first'}
          detail={reading.message}
          action={reading.kind === 'failed' ? { label: 'Try again', onPress: () => void read() } : null}
        />
      ) : null}
      {reading === null || values !== null ? (
        <SettingsSection name="settings:permissions:level">
          <SectionHeader
            title={
              values?.custom === true
                ? `${PermissionsCopy.levelSection} · ${PermissionsCopy.custom}`
                : PermissionsCopy.levelSection
            }
          />
          <Caption>{PermissionsCopy.levelCaption(computer)}</Caption>
          <LevelChoices
            level={values?.custom === true ? null : (values?.level ?? null)}
            disabled={values === null || saving}
            onPick={pick}
          />
          {values?.custom === true ? <Caption>{PermissionsCopy.customNote(computer)}</Caption> : null}
          <Caption>{PermissionsCopy.footer}</Caption>
        </SettingsSection>
      ) : null}
      <SkipNoticeSheet
        visible={noticeOpen}
        busy={saving}
        onCancel={() => setNoticeOpen(false)}
        onConfirm={() => void save('skip-permissions')}
      />
    </SettingsScreenLayout>
  );
}
