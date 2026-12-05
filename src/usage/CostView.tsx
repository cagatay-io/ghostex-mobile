/**
 * Usage's Cost and Tokens tabs: the computer's Usage dashboard stacked for a phone (usage_window/render.rs,
 * `render_dashboard`). The period, the computers and agents it counts, the total, the chart, agents, computers, the
 * totals, cost or tokens by type, and the breakdown by model, day or computer. Every paired computer is asked for its
 * own sums (`costSummary.ts`) and they are added together, so the numbers match the computer's Usage.
 *
 * Touch only: press and drag on the chart to read a day (`UsageChart`); tap a model to open its details in a sheet
 * (`ModelSheet`), where Set price edits the user's own price.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AGENT_ICONS } from '../assets/agentIcons.generated';
import { COMMAND_ICONS } from '../assets/tablerIcons.generated';
import ActionSheet from '../components/common/ActionSheet';
import SegmentedStrip from '../components/common/SegmentedStrip';
import { useScrollToBarEdges } from '../components/common/verticalBar/VerticalBarArea';
import { NO_BAR_INSETS } from '../components/common/verticalBar/layout';
import { UsageCopy } from '../copy';
import { machineDisplayLabel, useMachinesStore } from '../machines/store';
import { machineTargetFor } from '../screens/terminal-screen/session-lookups';
import { GhostexRadii } from '../theme/palette';
import { useAppearance, type Appearance } from '../theme/useAppearance';

import {
  bucketLabel,
  buildCostView,
  byType,
  figure,
  money,
  readCostSummary,
  setOwnPrice,
  share,
  stillReading,
  sumCost,
  sumTokens,
  sumValue,
  tokens,
  USAGE_PERIODS,
  type ComputerAnswer,
  type CostView as CostViewModel,
  type ModelRow,
  type PriceEntry,
  type UsageAgent,
  type UsageAgentInfo,
  type UsageComputer,
  type UsageMetric,
  type UsagePeriod,
} from './costSummary';
import ModelSheet from './ModelSheet';
import TypeBar from './TypeBar';
import UsageChart, { agentLineColor } from './UsageChart';
import { usageProviderIconColor, usageProviderIconId } from './usageMeters';

/** While a computer is still reading its records, it is asked again this often. */
const ASK_AGAIN_MS = 3_000;
const PADDING = 12;

type Breakdown = 'model' | 'day' | 'computer';

export default function CostView({
  metric,
  horizontalInset,
  barEdges,
}: {
  metric: UsageMetric;
  horizontalInset: { left: number; right: number };
  /** Full screen: the list scrolls under the side bar to the window's edges, as Limits does. */
  barEdges: boolean;
}) {
  const appearance = useAppearance();
  const styles = useMemo(() => createStyles(appearance), [appearance]);
  const padding = useMemo(
    () => ({ paddingLeft: PADDING + horizontalInset.left, paddingRight: PADDING + horizontalInset.right }),
    [horizontalInset.left, horizontalInset.right],
  );
  const edges = useScrollToBarEdges(padding, barEdges ? null : NO_BAR_INSETS);
  const machines = useMachinesStore((state) => state.machines);
  const paired = useMemo(() => machines.filter((machine) => machine.disabled !== true), [machines]);
  // The computers asked, as a key that only changes when one is paired, removed or turned off (a connection's
  // status changing the store asks nothing again).
  const pairedKey = paired.map((machine) => machine.id).join('\n');
  const [period, setPeriod] = useState<UsagePeriod>(30);
  const [answers, setAnswers] = useState<Record<string, ComputerAnswer>>({});
  // Null: every computer (and one paired later).
  const [onlyComputer, setOnlyComputer] = useState<string | null>(null);
  // Null: every agent (and one a computer starts sending later).
  const [onlyAgent, setOnlyAgent] = useState<UsageAgent | null>(null);
  const [breakdown, setBreakdown] = useState<Breakdown>('model');
  const [slot, setSlot] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ model: string; agent: UsageAgent; editing: boolean } | null>(null);
  const [picker, setPicker] = useState<'computers' | 'agents' | null>(null);
  const chartTouched = useRef(false);
  const generation = useRef(0);

  const ask = useCallback(
    (refresh: boolean) => {
      generation.current += 1;
      const ticket = generation.current;
      const ids = pairedKey.length === 0 ? [] : pairedKey.split('\n');
      setAnswers((current) =>
        Object.fromEntries(ids.map((id) => [id, current[id]?.kind === 'ready' ? current[id]! : { kind: 'loading' }])),
      );
      for (const id of ids) {
        const target = machineTargetFor(id);
        if (target === null) {
          setAnswers((current) => ({ ...current, [id]: { kind: 'failed', message: UsageCopy.noConnection } }));
          continue;
        }
        const once = (fresh: boolean) => {
          readCostSummary(target, period, fresh).then(
            (state) => {
              if (ticket !== generation.current) return;
              setAnswers((current) => ({ ...current, [id]: state }));
              if (stillReading(state)) setTimeout(() => ticket === generation.current && once(false), ASK_AGAIN_MS);
            },
            (error: unknown) => {
              if (ticket !== generation.current) return;
              const message = error instanceof Error ? error.message : String(error);
              setAnswers((current) => ({ ...current, [id]: { kind: 'failed', message } }));
            },
          );
        };
        once(refresh);
      }
    },
    [pairedKey, period],
  );

  useEffect(() => {
    setSlot(null);
    ask(false);
    return () => {
      generation.current += 1;
    };
  }, [ask]);

  const computers: UsageComputer[] = useMemo(
    () =>
      paired.map((machine) => ({
        id: machine.id,
        name: machineDisplayLabel(machine),
        state: answers[machine.id] ?? { kind: 'loading' },
      })),
    [paired, answers],
  );
  const chosen = useMemo(
    () =>
      new Set(
        onlyComputer !== null && paired.some((m) => m.id === onlyComputer) ? [onlyComputer] : paired.map((m) => m.id),
      ),
    [onlyComputer, paired],
  );
  const view = useMemo(
    () => buildCostView(computers, chosen, onlyAgent, metric),
    [computers, chosen, onlyAgent, metric],
  );
  const total = sumValue(view.total, metric);
  const model =
    sheet === null
      ? null
      : (view.models.find((row) => row.model === sheet.model && row.agent.id === sheet.agent) ?? null);

  const savePrice = useCallback(
    async (name: string, price: PriceEntry | null) => {
      // Every computer that answered prices the model the same way, as the computer's prices editor does.
      const targets = computers
        .filter((computer) => computer.state.kind === 'ready')
        .flatMap((computer) => {
          const target = machineTargetFor(computer.id);
          return target === null ? [] : [target];
        });
      const results = await Promise.allSettled(targets.map((target) => setOwnPrice(target, name, price)));
      const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
      ask(false);
      if (failed !== undefined) throw failed.reason instanceof Error ? failed.reason : new Error(String(failed.reason));
    },
    [computers, ask],
  );

  const notes = computers
    .filter((computer) => chosen.has(computer.id))
    .flatMap((computer) => {
      const state = computer.state;
      if (state.kind === 'loading') return [UsageCopy.readingComputer(computer.name)];
      if (state.kind === 'outdated') return [UsageCopy.updateComputer(computer.name)];
      if (state.kind === 'failed') return [UsageCopy.computerFailed(computer.name, state.message)];
      if (state.answer.status === 'scanning') return [UsageCopy.readingComputer(computer.name)];
      if (state.answer.status === 'partial') return [UsageCopy.partialComputer(computer.name)];
      return [];
    });
  const anyReady = computers.some((computer) => chosen.has(computer.id) && computer.state.kind === 'ready');
  const unpriced = view.total.unpriced;
  const middle = view.buckets[Math.floor((view.buckets.length - 1) / 2)];

  return (
    <>
      <ScrollView
        style={[styles.scroll, edges.scroll]}
        contentContainerStyle={[styles.content, padding, edges.content]}
        onScrollBeginDrag={() => setSlot(null)}
        onTouchStart={() => {
          // A touch anywhere but the chart puts its readout away.
          if (!chartTouched.current) setSlot(null);
          chartTouched.current = false;
        }}
      >
        <View style={styles.periodRow}>
          <View style={styles.bleed}>
            <SegmentedStrip
              items={USAGE_PERIODS.map((days) => ({ key: String(days), label: UsageCopy.period[days] }))}
              selected={String(period)}
              onSelect={(key) => setPeriod(Number(key) as UsagePeriod)}
              accessibilityLabel={UsageCopy.periodLabel}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={UsageCopy.refreshCost}
            hitSlop={4}
            onPress={() => ask(true)}
            style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}
          >
            <COMMAND_ICONS.refresh size={17} color={appearance.foreground} />
          </Pressable>
        </View>
        <View style={styles.pickers}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicker('computers')}
            style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
          >
            <Text style={styles.pickLabel} numberOfLines={1}>
              {chosen.size === paired.length && paired.length !== 1
                ? UsageCopy.allComputers
                : (computers.find((c) => chosen.has(c.id))?.name ?? UsageCopy.allComputers)}
            </Text>
            <Text style={styles.chevron}>▾</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicker('agents')}
            style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
          >
            <Text style={styles.pickLabel} numberOfLines={1}>
              {onlyAgent === null
                ? UsageCopy.allAgents
                : (view.catalog.find((agent) => agent.id === onlyAgent)?.name ?? UsageCopy.allAgents)}
            </Text>
            <Text style={styles.chevron}>▾</Text>
          </Pressable>
        </View>
        {notes.map((note) => (
          <Text key={note} style={styles.note}>
            {note}
          </Text>
        ))}
        {!anyReady && notes.length === 0 ? (
          <ActivityIndicator size="small" color={appearance.muted} accessibilityLabel={UsageCopy.loadingCost} />
        ) : null}
        {/* With no chosen computer able to count, the notes above say why and no figures show, rather than $0. */}
        {anyReady ? (
          <>
            <View style={styles.totalBlock}>
              <Text style={styles.big}>{figure(total, metric)}</Text>
              <Text style={styles.sub}>{UsageCopy.totalLine(view.sessions, metric === 'cost')}</Text>
              {metric === 'cost' && unpriced > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const first = view.models.find((row) => !row.priced);
                    if (first !== undefined) setSheet({ model: first.model, agent: first.agent.id, editing: true });
                  }}
                >
                  <Text style={[styles.note, styles.flush]}>
                    {UsageCopy.unpricedNote(share(unpriced, sumTokens(view.total)), tokens(sumTokens(view.total)))}{' '}
                    <Text style={styles.link}>{UsageCopy.setPrices}</Text>
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{UsageCopy.chartTitle(metric, view.hourly)}</Text>
                {view.agents.map((row) => (
                  <View key={row.agent.id} style={styles.legend}>
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: agentLineColor(row.agent, appearance.light, appearance.muted) },
                      ]}
                    />
                    <Text style={styles.legendLabel}>{row.agent.name}</Text>
                  </View>
                ))}
              </View>
              <UsageChart view={view} metric={metric} touchedRef={chartTouched} selected={slot} onSelect={setSlot} />
              {view.buckets.length > 0 ? (
                <View style={styles.axis}>
                  <Text style={styles.axisLabel}>{bucketLabel(view.buckets[0]!)}</Text>
                  {middle !== undefined && view.buckets.length > 2 ? (
                    <Text style={styles.axisLabel}>{bucketLabel(middle)}</Text>
                  ) : null}
                  <Text style={styles.axisLabel}>{bucketLabel(view.buckets[view.buckets.length - 1]!)}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.section}>{UsageCopy.agentsHead}</Text>
            <View style={styles.list}>
              {view.agents.map((row, index) => {
                const value = sumValue(row.sum, metric);
                const other =
                  metric === 'tokens' ? money(sumCost(row.sum)) : UsageCopy.tokenCount(tokens(sumTokens(row.sum)));
                return (
                  <ListRow
                    key={row.agent.id}
                    first={index === 0}
                    icon={<AgentLogo agent={row.agent} />}
                    name={row.agent.name}
                    meta={`${share(value, total)} · ${other} · ${UsageCopy.sessions(row.sessions)}`}
                    value={figure(value, metric)}
                    styles={styles}
                  />
                );
              })}
            </View>
            <Text style={styles.section}>{UsageCopy.computersHead}</Text>
            <View style={styles.list}>
              {computers
                .filter((computer) => chosen.has(computer.id))
                .map((computer, index) => {
                  const sum = view.computers.find((entry) => entry.id === computer.id)?.sum;
                  return (
                    <ListRow
                      key={computer.id}
                      first={index === 0}
                      icon={<COMMAND_ICONS.deviceDesktop size={15} color={appearance.muted} />}
                      name={computer.name}
                      meta={
                        sum === undefined
                          ? ''
                          : `${share(sumValue(sum, metric), total)} · ${metric === 'tokens' ? money(sumCost(sum)) : UsageCopy.tokenCount(tokens(sumTokens(sum)))}`
                      }
                      value={
                        computer.state.kind === 'outdated'
                          ? UsageCopy.updateRequired
                          : sum === undefined
                            ? '…'
                            : figure(sumValue(sum, metric), metric)
                      }
                      styles={styles}
                    />
                  );
                })}
            </View>
            <View style={styles.tiles}>
              <Tile label={UsageCopy.tile.processedTokens} value={tokens(sumTokens(view.total))} styles={styles} />
              <Tile label={UsageCopy.tile.cacheSavings} value={money(view.total.savings)} styles={styles} />
              <Tile label={UsageCopy.tile.cachedInput} value={tokens(view.total.cacheRead)} styles={styles} />
              <Tile
                label={UsageCopy.tile.uncachedInput}
                value={tokens(view.total.input + view.total.cacheWrite)}
                styles={styles}
              />
              <Tile label={UsageCopy.tile.output} value={tokens(view.total.output)} styles={styles} />
              <Tile label={UsageCopy.tile.sessions} value={String(view.sessions)} styles={styles} />
            </View>
            <Text style={styles.section}>{metric === 'tokens' ? UsageCopy.tokensByType : UsageCopy.costByType}</Text>
            <TypeBar
              parts={byType(view.total).map(([key, cost, count]) => [key, metric === 'tokens' ? count : cost])}
            />
            <View style={styles.bleed}>
              <SegmentedStrip
                items={(['model', 'day', 'computer'] as const).map((key) => ({
                  key,
                  label: key === 'day' && view.hourly ? UsageCopy.breakdown.hour : UsageCopy.breakdown[key],
                }))}
                selected={breakdown}
                onSelect={setBreakdown}
                accessibilityLabel={UsageCopy.breakdownLabel}
              />
            </View>
            <Breakdowns
              view={view}
              metric={metric}
              breakdown={breakdown}
              computers={computers.filter((computer) => chosen.has(computer.id))}
              onModel={(row) => setSheet({ model: row.model, agent: row.agent.id, editing: false })}
              styles={styles}
            />
          </>
        ) : null}
      </ScrollView>
      <ModelSheet
        model={model}
        metric={metric}
        hourly={view.hourly}
        totalCost={sumCost(view.total)}
        ownPrice={model === null ? null : (view.ownPrices[model.model.toLowerCase()] ?? null)}
        listPrice={model === null ? null : (view.listPrices[model.model] ?? null)}
        startEditing={sheet?.editing === true}
        onSave={savePrice}
        onClose={() => setSheet(null)}
      />
      <ActionSheet
        visible={picker === 'computers'}
        title={UsageCopy.computersHead}
        onClose={() => setPicker(null)}
        items={[
          {
            key: 'all',
            label: UsageCopy.allComputers,
            selected: onlyComputer === null,
            onPress: () => {
              setOnlyComputer(null);
              setPicker(null);
            },
          },
          ...computers.map((computer) => ({
            key: computer.id,
            label: computer.name,
            selected: onlyComputer === computer.id,
            onPress: () => {
              setOnlyComputer(computer.id);
              setPicker(null);
            },
          })),
        ]}
      />
      <ActionSheet
        visible={picker === 'agents'}
        title={UsageCopy.agentsHead}
        onClose={() => setPicker(null)}
        items={[
          { key: 'all', agent: null, label: UsageCopy.allAgents },
          ...view.catalog.map((agent) => ({ key: `agent:${agent.id}`, agent: agent.id, label: agent.name })),
        ].map((choice) => ({
          key: choice.key,
          label: choice.label,
          selected: choice.agent === onlyAgent,
          onPress: () => {
            setOnlyAgent(choice.agent);
            setPicker(null);
          },
        }))}
      />
    </>
  );
}

/** Claude, Codex and Antigravity keep the logo Limits draws them with; any other agent takes the icon its computer sent. */
const LIMITS_LOGOS = new Set(['claude', 'codex', 'antigravity']);

function AgentLogo({ agent }: { agent: UsageAgentInfo }) {
  const appearance = useAppearance();
  const id = usageProviderIconId(LIMITS_LOGOS.has(agent.id) ? agent.id : agent.icon);
  const Icon = AGENT_ICONS[id];
  return Icon === undefined ? null : (
    <Icon size={15} color={usageProviderIconColor(id, appearance.light, appearance.foreground)} />
  );
}

function Breakdowns({
  view,
  metric,
  breakdown,
  computers,
  onModel,
  styles,
}: {
  view: CostViewModel;
  metric: UsageMetric;
  breakdown: Breakdown;
  computers: UsageComputer[];
  onModel: (row: ModelRow) => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const appearance = useAppearance();
  const total = sumValue(view.total, metric);
  if (breakdown === 'model') {
    const top = Math.max(0, ...view.models.map((row) => sumValue(row.sum, metric))) || 1;
    return (
      <View style={styles.list}>
        {view.models.map((row, index) => {
          const value = sumValue(row.sum, metric);
          const count = sumTokens(row.sum);
          return (
            <Pressable
              key={`${row.agent.id}:${row.model}`}
              accessibilityRole="button"
              onPress={() => onModel(row)}
              style={({ pressed }) => [styles.row, index > 0 && styles.divided, pressed && styles.pressed]}
            >
              <AgentLogo agent={row.agent} />
              <View style={styles.rowMain}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {row.model}
                </Text>
                {metric === 'cost' && !row.priced && sumCost(row.sum) === 0 ? (
                  <Text style={styles.rowMeta}>{UsageCopy.noKnownPrice}</Text>
                ) : (
                  <View style={styles.shareTrack}>
                    <View style={[styles.shareFill, { width: `${(value / top) * 100}%` }]} />
                  </View>
                )}
              </View>
              <View style={styles.rowValues}>
                <Text style={styles.rowValue}>
                  {metric === 'cost' && !row.priced && sumCost(row.sum) === 0
                    ? UsageCopy.unpriced
                    : figure(value, metric)}
                </Text>
                <Text style={styles.rowSmall}>
                  {metric === 'cost'
                    ? `${share(value, total)} · ${tokens(count)}`
                    : `${share(value, total)} · ${money(sumCost(row.sum))}`}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }
  if (breakdown === 'day') {
    return (
      <View style={styles.list}>
        {view.days.map((day, index) => {
          const parts = view.agents.map((row) => [row.agent, day.byAgent[row.agent.id]] as const);
          const sum = parts.reduce((acc, [, s]) => acc + (s === undefined ? 0 : sumValue(s, metric)), 0);
          const other = parts.reduce(
            (acc, [, s]) => acc + (s === undefined ? 0 : metric === 'tokens' ? sumCost(s) : sumTokens(s)),
            0,
          );
          return (
            <View key={day.bucket} style={[styles.row, index > 0 && styles.divided]}>
              <View style={styles.rowMain}>
                <Text style={styles.rowName}>{bucketLabel(day.bucket)}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                  {parts
                    .map(([agent, s]) => `${agent.name} ${figure(s === undefined ? 0 : sumValue(s, metric), metric)}`)
                    .join(' · ')}
                </Text>
              </View>
              <View style={styles.rowValues}>
                <Text style={styles.rowValue}>{figure(sum, metric)}</Text>
                <Text style={styles.rowSmall}>{metric === 'tokens' ? money(other) : tokens(other)}</Text>
              </View>
            </View>
          );
        })}
      </View>
    );
  }
  return (
    <View style={styles.list}>
      {computers.map((computer, index) => {
        const sum = view.computers.find((entry) => entry.id === computer.id)?.sum;
        return (
          <ListRow
            key={computer.id}
            first={index === 0}
            icon={<COMMAND_ICONS.deviceDesktop size={15} color={appearance.muted} />}
            name={computer.name}
            meta={
              sum === undefined
                ? ''
                : `${share(sumValue(sum, metric), total)} · ${metric === 'tokens' ? money(sumCost(sum)) : UsageCopy.tokenCount(tokens(sumTokens(sum)))}`
            }
            value={
              computer.state.kind === 'outdated'
                ? UsageCopy.updateRequired
                : sum === undefined
                  ? '…'
                  : figure(sumValue(sum, metric), metric)
            }
            styles={styles}
          />
        );
      })}
    </View>
  );
}

function ListRow({
  first,
  icon,
  name,
  meta,
  value,
  styles,
}: {
  first: boolean;
  icon: ReactNode;
  name: string;
  meta: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={[styles.row, !first && styles.divided]}>
      {icon}
      <View style={styles.rowMain}>
        <Text style={styles.rowName} numberOfLines={1}>
          {name}
        </Text>
        {meta.length > 0 ? (
          <Text style={styles.rowMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function Tile({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </View>
  );
}

const createStyles = (appearance: Appearance) =>
  StyleSheet.create({
    scroll: { flex: 1, backgroundColor: appearance.background },
    content: { paddingTop: 4, paddingBottom: 28, gap: 12 },
    bleed: { marginHorizontal: -PADDING },
    periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    refresh: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
    pressed: { backgroundColor: appearance.cardActive },
    pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pick: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      maxWidth: '100%',
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: GhostexRadii.control,
      backgroundColor: appearance.neutralFill,
    },
    pickLabel: { flexShrink: 1, color: appearance.foreground, fontSize: 13, fontWeight: '600' },
    chevron: { color: appearance.muted, fontSize: 12 },
    totalBlock: { gap: 2, paddingHorizontal: 4 },
    big: { color: appearance.foreground, fontSize: 32, fontWeight: '700' },
    sub: { color: appearance.muted, fontSize: 13 },
    note: { color: appearance.muted, fontSize: 12, lineHeight: 17, paddingHorizontal: 4 },
    /** Inside the total block, which is already inset. */
    flush: { paddingHorizontal: 0 },
    link: { color: appearance.foreground, textDecorationLine: 'underline' },
    card: { gap: 8, padding: 12, borderRadius: GhostexRadii.section, backgroundColor: appearance.card },
    cardHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
    cardTitle: { color: appearance.foreground, fontSize: 14, fontWeight: '600' },
    legend: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendLabel: { color: appearance.muted, fontSize: 12 },
    dot: { width: 7, height: 7, borderRadius: 4 },
    axis: { flexDirection: 'row', justifyContent: 'space-between' },
    axisLabel: { color: appearance.muted, fontSize: 11 },
    section: {
      color: appearance.muted,
      fontSize: 11,
      fontWeight: '600',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      paddingHorizontal: 4,
      marginBottom: -4,
    },
    list: { borderRadius: GhostexRadii.section, backgroundColor: appearance.card, overflow: 'hidden' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 10,
      paddingHorizontal: 12,
      minHeight: 52,
    },
    divided: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: appearance.border },
    rowMain: { flex: 1, minWidth: 0, gap: 3 },
    rowName: { color: appearance.foreground, fontSize: 14, fontWeight: '600' },
    rowMeta: { color: appearance.muted, fontSize: 12 },
    rowValues: { alignItems: 'flex-end', gap: 2 },
    rowValue: { color: appearance.foreground, fontSize: 14, fontWeight: '700' },
    rowSmall: { color: appearance.muted, fontSize: 11 },
    shareTrack: { height: 4, borderRadius: 2, backgroundColor: appearance.control, overflow: 'hidden' },
    shareFill: { height: 4, borderRadius: 2, backgroundColor: appearance.muted },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    tile: {
      flexBasis: '47%',
      flexGrow: 1,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: GhostexRadii.card,
      backgroundColor: appearance.card,
    },
    tileLabel: { color: appearance.muted, fontSize: 12 },
    tileValue: { color: appearance.foreground, fontSize: 18, fontWeight: '700', marginTop: 2 },
  });
