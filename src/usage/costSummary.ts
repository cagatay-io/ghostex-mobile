/**
 * Usage's Cost and Tokens: each computer's own sums (gxserver's `agentAccounts` `usageSummary`, its `totals`) added
 * together for the chosen computers and agents, as the computer's Usage does (apps/desktop/src/app/window/usage_window/
 * data.rs, `build`). Every computer adds up its own records; this only adds computers together, so the phone and the
 * computer show the same numbers. A computer whose answer has no `totals` (Ghostex 12.9.x), or that does not know
 * `usageSummary` at all (older), is "Update Ghostex on <computer>", never added up another way.
 *
 * SEE-ALSO: server/src/accounts/usage_summary.rs (`aggregate`, the `totals` shape), server/src/accounts/usage_prices.rs
 * (`set_override`, the user's own prices)
 */

import { sessionChatRpc } from '../chat/rust/transport';
import type { MachineConnectionTarget } from '../machines/credentials';

export type UsagePeriod = 1 | 7 | 30 | 90;
export const USAGE_PERIODS: readonly UsagePeriod[] = [1, 7, 30, 90];
export type UsageMetric = 'cost' | 'tokens';
export type UsageAgent = 'claude' | 'codex' | 'antigravity';
/**
 * The agents Cost and Tokens show, in order; a provider id a computer sends that is not here is left out (`agentKey`),
 * which is how an older phone treats "antigravity".
 *
 * CDXC:AgentProviders 2026-12-04 DECISION:
 * User approved Antigravity as a third agent in Usage's Cost and Tokens (Q264 "Computer and phone"), as on the
 * computer (usage_window/data.rs `AGENTS`). Limits is unchanged.
 */
export const USAGE_AGENTS: readonly UsageAgent[] = ['claude', 'codex', 'antigravity'];

/** A computer reading its records for the first time can take a while; it answers within 25 seconds. */
const SUMMARY_TIMEOUT_MS = 45_000;

/** Tokens by type and their cost at the computer's prices. */
export type Sum = {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  costInput: number;
  costCacheRead: number;
  costCacheWrite: number;
  costOutput: number;
  savings: number;
  unpriced: number;
};

export const emptySum = (): Sum => ({
  input: 0,
  cacheRead: 0,
  cacheWrite: 0,
  output: 0,
  costInput: 0,
  costCacheRead: 0,
  costCacheWrite: 0,
  costOutput: 0,
  savings: 0,
  unpriced: 0,
});

const SUM_KEYS = Object.keys(emptySum()) as (keyof Sum)[];

function addSum(into: Sum, other: Sum): void {
  for (const key of SUM_KEYS) into[key] += other[key];
}

/** A sum as a computer sends it; a figure left out is zero. */
function sumFrom(value: unknown): Sum {
  const sum = emptySum();
  if (typeof value !== 'object' || value === null) return sum;
  const record = value as Record<string, unknown>;
  for (const key of SUM_KEYS) {
    const n = record[key];
    if (typeof n === 'number' && Number.isFinite(n)) sum[key] = n;
  }
  return sum;
}

export const sumTokens = (sum: Sum): number => sum.input + sum.cacheRead + sum.cacheWrite + sum.output;
export const sumCost = (sum: Sum): number => sum.costInput + sum.costCacheRead + sum.costCacheWrite + sum.costOutput;
export const sumValue = (sum: Sum, metric: UsageMetric): number =>
  metric === 'tokens' ? sumTokens(sum) : sumCost(sum);

/** Cache reads over all input, cache writes included. */
export function cacheHit(sum: Sum): number {
  const input = sum.input + sum.cacheRead + sum.cacheWrite;
  return input > 0 ? sum.cacheRead / input : 0;
}

/** The four types in the computer's order, as [label key, cost, tokens]. */
export function byType(sum: Sum): readonly [TypeKey, number, number][] {
  return [
    ['cacheRead', sum.costCacheRead, sum.cacheRead],
    ['output', sum.costOutput, sum.output],
    ['cacheWrite', sum.costCacheWrite, sum.cacheWrite],
    ['input', sum.costInput, sum.input],
  ];
}
export type TypeKey = 'cacheRead' | 'output' | 'cacheWrite' | 'input';

/** Prices per million tokens, as gxserver writes them. */
export type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };

/** A price as the user typed it: a blank cache price is left out, and the computer then uses the input price. */
export type PriceEntry = Pick<Price, 'input' | 'output'> & Partial<Pick<Price, 'cacheRead' | 'cacheWrite'>>;

/** One computer's answer, as the view keeps it. */
export type ComputerAnswer =
  | { kind: 'loading' }
  | { kind: 'ready'; answer: SummaryAnswer }
  /** Its Ghostex has no Usage, or one that does not add up its own usage (12.9.x). */
  | { kind: 'outdated' }
  | { kind: 'failed'; message: string };

export type SummaryAnswer = Record<string, unknown> & {
  buckets?: unknown;
  resolution?: unknown;
  status?: unknown;
  totals?: unknown;
  prices?: unknown;
};

export type UsageComputer = {
  id: string;
  name: string;
  state: ComputerAnswer;
};

/** Asks one computer for its sums of the last `days` days in this phone's time zone. */
export async function readCostSummary(
  machine: MachineConnectionTarget,
  days: UsagePeriod,
  refresh: boolean,
): Promise<ComputerAnswer> {
  const answer = await sessionChatRpc(
    machine,
    'agentAccounts',
    {
      operation: 'usageSummary',
      days,
      // The computer buckets by the asker's day, so every computer's days line up.
      utcOffsetMinutes: -new Date().getTimezoneOffset(),
      refresh,
      rows: false,
    },
    SUMMARY_TIMEOUT_MS,
  );
  if (answer.error !== null) {
    if (answer.error.message.includes('Unknown account operation')) return { kind: 'outdated' };
    return { kind: 'failed', message: answer.error.message };
  }
  const result = answer.result;
  const totals = typeof result === 'object' && result !== null ? (result as { totals?: unknown }).totals : undefined;
  if (typeof totals !== 'object' || totals === null || Array.isArray(totals)) return { kind: 'outdated' };
  return { kind: 'ready', answer: result as SummaryAnswer };
}

/** The computer is still reading its records: ask again shortly. */
export function stillReading(state: ComputerAnswer): boolean {
  return state.kind === 'ready' && (state.answer.status === 'scanning' || state.answer.status === 'refreshing');
}

/**
 * Sets (or with `price` null, removes) the user's own price for `model` on one computer. Only the user may: the
 * computer lets a paired phone do it (`user_only_gate` in server/src/server/accounts_http.rs).
 */
export async function setOwnPrice(
  machine: MachineConnectionTarget,
  model: string,
  price: PriceEntry | null,
): Promise<void> {
  const answer = await sessionChatRpc(
    machine,
    'agentAccounts',
    price === null
      ? { operation: 'usageSetPrice', model, remove: true }
      : { operation: 'usageSetPrice', model, ...price },
    15_000,
  );
  if (answer.error !== null) throw new Error(answer.error.message);
}

export type ModelRow = {
  agent: UsageAgent;
  model: string;
  sum: Sum;
  sessions: number;
  perBucket: Sum[];
  priced: boolean;
};

/** Everything Cost and Tokens draw for the chosen period, computers and agents. */
export type CostView = {
  total: Sum;
  sessions: number;
  buckets: string[];
  hourly: boolean;
  /** Per chosen agent: its sum, its sessions and one sum per bucket. */
  agents: { agent: UsageAgent; sum: Sum; sessions: number; perBucket: Sum[] }[];
  /** Per chosen computer that answered, in the computers' order. */
  computers: { id: string; name: string; sum: Sum }[];
  /** Largest first in the metric. */
  models: ModelRow[];
  /** Newest first; buckets with no usage left out. */
  days: { bucket: string; byAgent: Partial<Record<UsageAgent, Sum>> }[];
  ownPrices: Record<string, Price>;
  listPrices: Record<string, Price>;
};

function agentKey(provider: unknown): UsageAgent | null {
  return provider === 'claude' || provider === 'codex' || provider === 'antigravity' ? provider : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function asPrice(value: unknown): Price | null {
  const record = asRecord(value);
  const n = (key: string) => (typeof record[key] === 'number' ? (record[key] as number) : 0);
  if (typeof record.input !== 'number' || typeof record.output !== 'number') return null;
  return { input: n('input'), output: n('output'), cacheRead: n('cacheRead'), cacheWrite: n('cacheWrite') };
}

/**
 * Adds up the chosen computers' sums for the chosen agents. The buckets come from the first answer (every computer
 * is asked with the same days and time zone); each computer's per-bucket sums are placed by its own bucket names.
 */
export function buildCostView(
  computers: readonly UsageComputer[],
  chosenComputers: ReadonlySet<string>,
  chosenAgents: ReadonlySet<UsageAgent>,
  metric: UsageMetric,
): CostView {
  const ready = computers.flatMap((computer) =>
    computer.state.kind === 'ready' ? [{ computer, answer: computer.state.answer }] : [],
  );
  const first = ready[0]?.answer;
  const buckets = asArray(first?.buckets).filter((b): b is string => typeof b === 'string');
  const hourly = first?.resolution === 'hour';
  const index = new Map(buckets.map((bucket, i) => [bucket, i]));
  const slots = buckets.length;
  const blank = () => Array.from({ length: slots }, emptySum);
  const view: CostView = {
    total: emptySum(),
    sessions: 0,
    buckets,
    hourly,
    agents: USAGE_AGENTS.filter((agent) => chosenAgents.has(agent)).map((agent) => ({
      agent,
      sum: emptySum(),
      sessions: 0,
      perBucket: blank(),
    })),
    computers: [],
    models: [],
    days: [],
    ownPrices: {},
    listPrices: {},
  };
  const models = new Map<string, ModelRow>();
  for (const { computer, answer } of ready) {
    if (!chosenComputers.has(computer.id)) continue;
    const totals = asRecord(answer.totals);
    const slotsOf = asArray(answer.buckets).map((b) => (typeof b === 'string' ? index.get(b) : undefined));
    const addBuckets = (into: Sum[], perBucket: unknown) => {
      asArray(perBucket).forEach((sum, i) => {
        const slot = slotsOf[i];
        if (slot !== undefined) addSum(into[slot]!, sumFrom(sum));
      });
    };
    const computerSum = emptySum();
    for (const raw of asArray(totals.agents)) {
      const entry = asRecord(raw);
      const agent = agentKey(entry.provider);
      if (agent === null || !chosenAgents.has(agent)) continue;
      const sum = sumFrom(entry.sum);
      const sessions = typeof entry.sessions === 'number' ? entry.sessions : 0;
      addSum(view.total, sum);
      view.sessions += sessions;
      addSum(computerSum, sum);
      const row = view.agents.find((candidate) => candidate.agent === agent);
      if (row !== undefined) {
        addSum(row.sum, sum);
        row.sessions += sessions;
        addBuckets(row.perBucket, entry.perBucket);
      }
    }
    for (const raw of asArray(totals.models)) {
      const entry = asRecord(raw);
      const agent = agentKey(entry.provider);
      if (agent === null) continue;
      const name = typeof entry.model === 'string' ? entry.model : 'unknown';
      const list = asPrice(entry.listPrice);
      if (list !== null) view.listPrices[name] = list;
      if (!chosenAgents.has(agent)) continue;
      const key = `${agent}\u0000${name}`;
      let row = models.get(key);
      if (row === undefined) {
        row = { agent, model: name, sum: emptySum(), sessions: 0, perBucket: blank(), priced: true };
        models.set(key, row);
      }
      addSum(row.sum, sumFrom(entry.sum));
      row.sessions += typeof entry.sessions === 'number' ? entry.sessions : 0;
      row.priced = row.priced && entry.priced !== false;
      addBuckets(row.perBucket, entry.perBucket);
    }
    for (const [model, price] of Object.entries(asRecord(asRecord(answer.prices).own))) {
      const own = asPrice(price);
      if (own !== null) view.ownPrices[model] = own;
    }
    view.computers.push({ id: computer.id, name: computer.name, sum: computerSum });
  }
  view.models = [...models.values()].sort(
    (a, b) => sumValue(b.sum, metric) - sumValue(a.sum, metric) || sumTokens(b.sum) - sumTokens(a.sum),
  );
  for (let slot = slots - 1; slot >= 0; slot -= 1) {
    const byAgent: Partial<Record<UsageAgent, Sum>> = {};
    for (const row of view.agents) {
      const sum = row.perBucket[slot]!;
      if (sumTokens(sum) > 0) byAgent[row.agent] = sum;
    }
    if (Object.keys(byAgent).length > 0) view.days.push({ bucket: buckets[slot]!, byAgent });
  }
  return view;
}

/** "$1,284", "$41.20", "$0.54" or "$0", as the computer writes it. */
export function money(value: number): string {
  if (value >= 1000) return `$${Math.round(value).toLocaleString('en-US')}`;
  if (value >= 100) return `$${Math.round(value)}`;
  if (value > 0) return `$${value.toFixed(2)}`;
  return '$0';
}

/** "2.6B", "96M", "14K", "512". */
export function tokens(value: number): string {
  const [div, unit] = value >= 1e9 ? [1e9, 'B'] : value >= 1e6 ? [1e6, 'M'] : value >= 1e3 ? [1e3, 'K'] : [1, ''];
  if (unit === '') return String(Math.round(value));
  const scaled = value / div;
  return scaled >= 100 ? `${Math.round(scaled)}${unit}` : `${scaled.toFixed(1).replace('.0', '')}${unit}`;
}

export const figure = (value: number, metric: UsageMetric): string =>
  metric === 'tokens' ? tokens(value) : money(value);

/** The share of `part` in `whole` as "63%". */
export function share(part: number, whole: number): string {
  if (whole <= 0) return '0%';
  const percent = (part / whole) * 100;
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 4" for a day bucket, "14:00" for an hour bucket. */
export function bucketLabel(bucket: string): string {
  const hour = bucket.split('T')[1];
  if (hour !== undefined) return `${hour}:00`;
  const [, month, day] = bucket.split('-').map(Number);
  if (month === undefined || day === undefined || Number.isNaN(month) || Number.isNaN(day)) return bucket;
  return `${MONTHS[month - 1] ?? ''} ${day}`;
}
