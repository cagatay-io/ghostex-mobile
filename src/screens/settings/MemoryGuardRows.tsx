/**
 * Settings › Memory: the memory guard's two switches on one computer, the same as the
 * desktop's Settings › Power & Sleep › Memory (`memoryGuardEnabled`, `memoryGuardNotify`). They live
 * in that computer's settings, which its gxserver reads on every tick: read through
 * `/api/readMemoryGuard` and saved with `updateSettingsPatch`, like any settings write.
 *
 * CDXC:MemoryGuard 2026-11-14 DECISION:
 * User (Q3123): add the memory guard switches to the phone's Settings. They are a page of the Settings
 * home's Computer list (Q2450 in pages.ts; before 2026-12-24 a section of Settings › Connection), for the
 * computer picked at its top. Notify me when it steps in shows only while the guard is
 * on (the rule in AGENTS.md). A computer whose Ghostex is older answers `notFound`: the section says
 * to update it.
 * SEE-ALSO: server/src/memory_guard/mod.rs (the decision and `read_endpoint_value`),
 * apps/desktop/src/app/window/settings_modal/tabs/general/memory_guard.rs, ClaudeCompactionRows.tsx (the same shape).
 */

import { useCallback, useEffect, useState } from 'react';

import { chatMachineLink } from '../../chat/rust/machine-link';
import { machineDisplayLabel, machineName, type MachineRecord } from '../../machines/store';
import { useSettingsComputer } from '../../settings/settingsComputer';
import { UpdateComputerCard } from '../../machines/UpdateComputerCard';
import { Caption, NoticeCard, SettingsGroup, ToggleRow, type RowCardSpec } from './SettingsControls';

const CALL_TIMEOUT_MS = 15_000;

type Values = {
  memoryGuardEnabled: boolean;
  memoryGuardNotify: boolean;
};

type Loaded =
  { kind: 'loading' } | { kind: 'values'; values: Values } | { kind: 'outdated' } | { kind: 'failed'; message: string };

async function readValues(machine: MachineRecord): Promise<Loaded> {
  const answer = await chatMachineLink(machine).rpc('readMemoryGuard', {}, CALL_TIMEOUT_MS);
  if (answer.error !== null) {
    // A computer whose Ghostex predates the guard: an update card, not a read error (Try again can't help).
    if (answer.error.code === 'notFound') return { kind: 'outdated' };
    return { kind: 'failed', message: answer.error.message };
  }
  const result = (answer.result ?? {}) as Record<string, unknown>;
  return {
    kind: 'values',
    values: {
      memoryGuardEnabled: result.enabled !== false,
      memoryGuardNotify: result.notify !== false,
    },
  };
}

async function saveValue(machine: MachineRecord, patch: Partial<Values>): Promise<string | null> {
  const answer = await chatMachineLink(machine).rpc(
    'dispatchRendererCommand',
    { action: 'updateSettingsPatch', payload: { patch } },
    CALL_TIMEOUT_MS,
  );
  return answer.error === null ? null : answer.error.message;
}

export function MemoryGuardRows() {
  const { machine } = useSettingsComputer();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  // The switch whose save failed, and why: its error card sits in that switch's row.
  const [saveError, setSaveError] = useState<{ key: keyof Values; message: string } | null>(null);
  const machineId = machine?.id ?? null;

  const load = useCallback(() => {
    if (machine === null) return () => undefined;
    let live = true;
    setLoaded({ kind: 'loading' });
    setSaveError(null);
    void readValues(machine).then((next) => {
      if (live) setLoaded(next);
    });
    return () => {
      live = false;
    };
    // Reload when the computer changes, not on every store update of the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId]);

  useEffect(() => load(), [load]);

  if (machine === null) return null;

  const change = (patch: Partial<Values>) => {
    if (loaded.kind !== 'values') return;
    const before = loaded.values;
    setLoaded({ kind: 'values', values: { ...before, ...patch } });
    setSaveError(null);
    void saveValue(machine, patch).then((error) => {
      if (error === null) return;
      setLoaded({ kind: 'values', values: before });
      const key = (Object.keys(patch)[0] ?? 'memoryGuardEnabled') as keyof Values;
      setSaveError({ key, message: `Couldn't save it on ${machineDisplayLabel(machine)}: ${error}` });
    });
  };

  // Notify me shows only while the guard is on; its failed save goes to the guard's row once it is hidden.
  const errorRow =
    saveError === null || loaded.kind !== 'values'
      ? null
      : saveError.key === 'memoryGuardNotify' && loaded.values.memoryGuardEnabled
        ? 'memoryGuardNotify'
        : 'memoryGuardEnabled';
  const cardFor = (key: keyof Values): RowCardSpec | null =>
    saveError !== null && errorRow === key
      ? { tone: 'error', title: "Couldn't save the setting", detail: saveError.message }
      : null;

  return (
    <>
      {loaded.kind === 'loading' ? <Caption>Reading {machineDisplayLabel(machine)}'s settings…</Caption> : null}
      {loaded.kind === 'outdated' ? (
        <UpdateComputerCard
          machineId={machine.id}
          detail={`Ghostex on ${machineName(machine)} is too old to change the memory guard from the phone.`}
        />
      ) : null}
      {loaded.kind === 'failed' ? (
        <NoticeCard
          tone="error"
          title="Couldn't read the memory guard"
          detail={loaded.message}
          action={{ label: 'Try again', onPress: () => load() }}
        />
      ) : null}
      {loaded.kind === 'values' ? (
        <SettingsGroup>
          <ToggleRow
            label="Stop sessions that run the computer out of memory"
            help={[
              'When memory is about to run out, Ghostex stops the build, test run or dev server an agent started that uses the most, and restarts an agent that grew too big.',
              'As a last step it stops the session, which you can resume. Apps outside Ghostex are never touched.',
            ]}
            value={loaded.values.memoryGuardEnabled}
            onValueChange={(next) => change({ memoryGuardEnabled: next })}
            card={cardFor('memoryGuardEnabled')}
          />
          {loaded.values.memoryGuardEnabled ? (
            <ToggleRow
              label="Notify me when it steps in"
              dependent
              value={loaded.values.memoryGuardNotify}
              onValueChange={(next) => change({ memoryGuardNotify: next })}
              card={cardFor('memoryGuardNotify')}
            />
          ) : null}
        </SettingsGroup>
      ) : null}
    </>
  );
}
