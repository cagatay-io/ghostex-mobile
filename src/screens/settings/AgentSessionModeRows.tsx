/**
 * Settings › Agents › Session mode: per-agent Terminal / Native mode (`agentSessionMode`) for Claude
 * Code, Codex, and Antigravity on the picked computer, matching desktop's Settings › Agents ›
 * Session mode (`agentSessionMode`).
 *
 * CDXC:AgentProviders 2026-11-24 SEE-ALSO:
 * apps/mobile/app/src/settings/agentSessionMode.ts,
 * apps/mobile/app/src/screens/settings/ClaudeCompactionRows.tsx (same picked-computer pattern),
 * apps/mobile/app/src/screens/machine-form/MachineToolsSection.tsx (inline per-agent toggle).
 */

import { useCallback, useEffect, useState } from 'react';

import { machineDisplayLabel, machineName } from '../../machines/store';
import {
  modeForFamily,
  NATIVE_MODE_AGENTS,
  readAgentSessionModes,
  saveAgentSessionMode,
  SESSION_MODE_OPTIONS,
  TERMINAL_MODE_LEGACY_WARNING,
  type AgentSessionMode,
  type NativeModeFamily,
  type ReadSessionModesResult,
} from '../../settings/agentSessionMode';
import { useSettingsComputer } from '../../settings/settingsComputer';
import { Caption, NoticeCard, PickerRow, SectionHeader, SettingsGroup } from './SettingsControls';
import { UpdateComputerCard } from '../../machines/UpdateComputerCard';
import { SettingsSearchAnchor } from './search/SettingsSearchAnchor';

type Loaded = { kind: 'loading' } | ReadSessionModesResult;

const SESSION_MODE_HELP = [
  'Native: Ghostex talks to the agent directly. It is faster and more stable, and best for most people. Native Antigravity needs Antigravity CLI 1.5.1 or newer.',
  TERMINAL_MODE_LEGACY_WARNING,
  'A change applies to chats started or resumed after it.',
];

const MODE_CHOICES = [...SESSION_MODE_OPTIONS].reverse().map((option) => ({
  ...option,
  detail: option.value === 'non-cli' ? 'Ghostex talks to the agent directly' : 'Legacy: the agent runs in its terminal',
}));

export function AgentSessionModeRows() {
  const { machine } = useSettingsComputer();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  // The agent whose save failed, and why: its error card sits under that agent's control.
  const [saveError, setSaveError] = useState<{ family: NativeModeFamily; message: string } | null>(null);
  const machineId = machine?.id ?? null;

  const load = useCallback(() => {
    if (machine === null) return () => undefined;
    let live = true;
    setLoaded({ kind: 'loading' });
    setSaveError(null);
    void readAgentSessionModes(machine).then((next) => {
      if (live) setLoaded(next);
    });
    return () => {
      live = false;
    };
    // Reload when the picked computer changes, not on every store update of the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId]);

  useEffect(() => load(), [load]);

  if (machine === null) return null;

  const change = (family: NativeModeFamily, mode: AgentSessionMode) => {
    if (loaded.kind !== 'values') return;
    const before = loaded.modes;
    const next = { ...before, [family]: mode };
    setLoaded({ kind: 'values', modes: next });
    setSaveError(null);
    void saveAgentSessionMode(machine, family, mode, before).then((error) => {
      if (error === null) return;
      setLoaded({ kind: 'values', modes: before });
      setSaveError({ family, message: `Couldn't save it on ${machineDisplayLabel(machine)}: ${error}` });
    });
  };

  return (
    <>
      <SettingsSearchAnchor label="Session mode">
        <SectionHeader title="Session mode" help={SESSION_MODE_HELP} />
      </SettingsSearchAnchor>
      {loaded.kind === 'loading' ? <Caption>Reading {machineDisplayLabel(machine)}'s settings…</Caption> : null}
      {loaded.kind === 'unsupported' ? (
        <UpdateComputerCard
          machineId={machine.id}
          detail={`Ghostex on ${machineName(machine)} is too old to change Session mode from the phone.`}
        />
      ) : null}
      {loaded.kind === 'failed' ? (
        <NoticeCard
          tone="error"
          title="Couldn't read Session mode"
          detail={loaded.message}
          action={{ label: 'Try again', onPress: () => load() }}
        />
      ) : null}
      {loaded.kind === 'values' ? (
        <SettingsGroup>
          {NATIVE_MODE_AGENTS.map((agent) => (
            <PickerRow
              key={agent.family}
              label={agent.label}
              options={MODE_CHOICES}
              value={modeForFamily(loaded.modes, agent.family)}
              onChange={(next) => change(agent.family, next)}
              card={
                saveError?.family === agent.family
                  ? { tone: 'error', title: "Couldn't save Session mode", detail: saveError.message }
                  : null
              }
            />
          ))}
        </SettingsGroup>
      ) : null}
    </>
  );
}
