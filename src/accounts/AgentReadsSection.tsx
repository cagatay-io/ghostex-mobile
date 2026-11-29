/**
 * What Ghostex reads, at the top of Accounts: the plain explanation of the Claude and Codex sign-ins Ghostex reads,
 * with its one OK, and the Read chats from outside Ghostex switch, the same as the desktop's Settings › Accounts
 * (apps/desktop/src/app/window/settings_modal/tabs/accounts/agent_reads.rs). Both are settings
 * (`agentSignInsOk`, `readChatsOutsideGhostex`) that sync to every computer, so the phone reads them from the computer
 * the screen shows (`/api/readAgentDataAccess`) and saves them there with `updateSettingsPatch`; the computer passes
 * them on to the others.
 *
 * CDXC:AgentDataAccess 2026-11-29 DECISION:
 * User (Q195 "card and switch on the phone"): the phone gets the explanation with its OK and the switch, in
 * JavaScript only, so it ships over the air. A computer whose Ghostex is older answers `notFound`, and one that
 * can't be reached answers nothing: the section is left out, since there is nothing it could change there.
 * SEE-ALSO: server/src/agent_data_access.rs (the decisions and `read_endpoint_value`),
 * server/src/settings_agent_writable.rs (`OWNER_DEVICE_ONLY_API_KEYS`, which lets the phone save both).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { AGENT_ICONS } from '../assets/agentIcons.generated';
import { chatMachineLink } from '../chat/rust/machine-link';
import { SwitchRow } from '../components/common/SwitchRow';
import { AgentReadsCopy } from '../copy';
import { pairingDeviceName } from '../machines/pairing';
import { machineTargetFor } from '../screens/terminal-screen/session-lookups';
import { GhostexRadii } from '../theme/palette';
import { useAppearance, type Appearance } from '../theme/useAppearance';
import { usageProviderIconColor, usageProviderIconId } from '../usage/usageMeters';

const CALL_TIMEOUT_MS = 15_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type SignInsOk = { computer: string; at: string };
type Values = { signInsOk: SignInsOk | null; readChatsOutsideGhostex: boolean };

function parseOk(value: unknown): SignInsOk | null {
  if (value === null || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (typeof record.at !== 'string' || record.at.length === 0) return null;
  return { at: record.at, computer: typeof record.computer === 'string' ? record.computer : '' };
}

/** "You said OK on Studio on 29 Nov." */
function okLine(ok: SignInsOk): string {
  const at = new Date(ok.at);
  const day = Number.isNaN(at.getTime()) ? '' : `${at.getDate()} ${MONTHS[at.getMonth()]}`;
  return AgentReadsCopy.saidOk(ok.computer.trim(), day);
}

async function readValues(machineId: string): Promise<Values | null> {
  const machine = machineTargetFor(machineId);
  if (machine === null) return null;
  const answer = await chatMachineLink(machine).rpc('readAgentDataAccess', {}, CALL_TIMEOUT_MS);
  if (answer.error !== null) return null;
  const result = (answer.result ?? {}) as Record<string, unknown>;
  return {
    signInsOk: parseOk(result.signInsOk),
    readChatsOutsideGhostex: result.readChatsOutsideGhostex !== false,
  };
}

async function savePatch(machineId: string, patch: Record<string, unknown>): Promise<string | null> {
  const machine = machineTargetFor(machineId);
  if (machine === null) return AgentReadsCopy.cantReach;
  const answer = await chatMachineLink(machine).rpc(
    'dispatchRendererCommand',
    { action: 'updateSettingsPatch', payload: { patch } },
    CALL_TIMEOUT_MS,
  );
  return answer.error === null ? null : answer.error.message;
}

export function AgentReadsSection({ machineId }: { machineId: string }) {
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const [values, setValues] = useState<Values | null>(null);
  const [open, setOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setValues(null);
    setSaveError(null);
    void readValues(machineId).then((next) => {
      if (live) setValues(next);
    });
    return () => {
      live = false;
    };
  }, [machineId]);

  const change = useCallback(
    (next: Partial<Values>, patch: Record<string, unknown>) => {
      if (values === null) return;
      const before = values;
      setValues({ ...before, ...next });
      setSaveError(null);
      void savePatch(machineId, patch).then((error) => {
        if (error === null) return;
        setValues(before);
        setSaveError(AgentReadsCopy.saveFailed(error));
      });
    },
    [machineId, values],
  );

  if (values === null) return null;

  const sayOk = () => {
    const ok = { computer: AgentReadsCopy.yourDevice(pairingDeviceName()), at: new Date().toISOString() };
    setOpen(false);
    change({ signInsOk: ok }, { agentSignInsOk: ok });
  };

  const folded = values.signInsOk !== null && !open;
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">
        {AgentReadsCopy.heading}
      </Text>
      <View style={styles.card}>
        <Text style={styles.title}>{AgentReadsCopy.signInsTitle}</Text>
        {folded && values.signInsOk !== null ? (
          <View style={styles.footLine}>
            <Text style={[styles.paragraph, styles.grow]}>{okLine(values.signInsOk)}</Text>
            <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setOpen(true)}>
              <Text style={styles.quietLabel}>{AgentReadsCopy.show}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.paragraph}>{AgentReadsCopy.readsLine}</Text>
            <ProviderLine provider="claude" name="Claude" line={AgentReadsCopy.claudeLine} />
            <ProviderLine provider="codex" name="Codex" line={AgentReadsCopy.codexLine} />
            <Text style={styles.paragraph}>{AgentReadsCopy.onlyReadsLine}</Text>
            {values.signInsOk === null ? (
              <View style={styles.footLine}>
                <Pressable
                  accessibilityRole="button"
                  onPress={sayOk}
                  style={({ pressed }) => [styles.neutralButton, pressed && styles.neutralPressed]}
                >
                  <Text style={styles.neutralLabel}>{AgentReadsCopy.gotIt}</Text>
                </Pressable>
                <Text style={[styles.quiet, styles.grow]}>{AgentReadsCopy.oneOk}</Text>
              </View>
            ) : (
              <View style={styles.footLine}>
                <Text style={[styles.quiet, styles.grow]}>{okLine(values.signInsOk)}</Text>
                <Pressable accessibilityRole="button" hitSlop={6} onPress={() => setOpen(false)}>
                  <Text style={styles.quietLabel}>{AgentReadsCopy.hide}</Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </View>
      <SwitchRow
        value={values.readChatsOutsideGhostex}
        onValueChange={(next) => change({ readChatsOutsideGhostex: next }, { readChatsOutsideGhostex: next })}
        label={AgentReadsCopy.outsideChatsTitle}
        style={[styles.card, styles.switchRow]}
        pressedStyle={styles.pressed}
      >
        <View style={styles.grow}>
          <Text style={styles.title}>{AgentReadsCopy.outsideChatsTitle}</Text>
          <Text style={styles.paragraph}>{AgentReadsCopy.outsideChatsLine}</Text>
        </View>
        <Switch
          value={values.readChatsOutsideGhostex}
          onValueChange={(next) => change({ readChatsOutsideGhostex: next }, { readChatsOutsideGhostex: next })}
          trackColor={{ false: appearance.control, true: appearance.accent }}
          thumbColor={
            values.readChatsOutsideGhostex
              ? appearance.light
                ? '#ffffff'
                : appearance.foreground
              : appearance.controlThumb
          }
          ios_backgroundColor={appearance.control}
        />
      </SwitchRow>
      {saveError !== null ? <Text style={styles.paragraph}>{saveError}</Text> : null}
    </View>
  );
}

function ProviderLine({ provider, name, line }: { provider: string; name: string; line: string }) {
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const iconId = usageProviderIconId(provider);
  const Icon = AGENT_ICONS[iconId];
  return (
    <View style={styles.providerLine}>
      {Icon !== undefined ? (
        <View style={styles.icon}>
          <Icon size={14} color={usageProviderIconColor(iconId, appearance.light, appearance.foreground)} />
        </View>
      ) : null}
      <Text style={[styles.paragraph, styles.grow]}>
        <Text style={styles.strongInline}>{`${name} · `}</Text>
        {line}
      </Text>
    </View>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    section: { gap: 8 },
    heading: { color: appearance.muted, fontSize: 12, fontWeight: '600', paddingLeft: 4 },
    card: { gap: 10, padding: 12, borderRadius: GhostexRadii.section, backgroundColor: appearance.card },
    switchRow: { flexDirection: 'row', alignItems: 'center' },
    pressed: { backgroundColor: appearance.cardActive },
    title: { color: appearance.foreground, fontSize: 14, fontWeight: '600' },
    paragraph: { color: appearance.muted, fontSize: 13, lineHeight: 18 },
    strongInline: { color: appearance.foreground, fontWeight: '600' },
    quiet: { color: appearance.muted, fontSize: 12, lineHeight: 16 },
    grow: { flex: 1, minWidth: 0 },
    providerLine: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    icon: { width: 14, height: 14, marginTop: 2 },
    footLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    neutralButton: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: GhostexRadii.control,
      backgroundColor: appearance.neutralFill,
    },
    neutralPressed: { backgroundColor: appearance.neutralFillPressed },
    neutralLabel: { color: appearance.foreground, fontSize: 13, fontWeight: '600' },
    quietLabel: { color: appearance.muted, fontSize: 13, fontWeight: '600' },
  });
