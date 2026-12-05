/**
 * The short name a computer's Ghostex AI and Autopilot rows read: the one picked for it (kept by that computer's
 * gxserver, `shortName` of `/api/computerIcon`), else one made from its full name.
 *
 * CDXC:RemoteMachines 2026-12-05 SEE-ALSO: the user's decision ("Short computer names for Ghostex AI threads too
 * please and let the user pick those names please") in packages/gx-core/src/computer_short_names.rs, whose rules these
 * copy exactly so the phone and the desktop show the same name. The full name stays in the row's long-press menu title.
 */

/** The longest short name, in characters (gx-core `COMPUTER_SHORT_NAME_MAX`). */
export const COMPUTER_SHORT_NAME_MAX = 24;

/** A short name as typed: trimmed and cut to `COMPUTER_SHORT_NAME_MAX` characters. */
export function cleanComputerShortName(value: string): string {
  return Array.from(value.trim()).slice(0, COMPUTER_SHORT_NAME_MAX).join('').trimEnd();
}

/** Drops one trailing " (N)" (macOS's name for a second computer of the same name), or `null` when there is none. */
function withoutNumberSuffix(name: string): string | null {
  if (!name.endsWith(')')) return null;
  const inner = name.slice(0, -1);
  const open = inner.lastIndexOf('(');
  if (open < 0) return null;
  const number = inner.slice(open + 1);
  return number.length > 0 && /^[0-9]+$/.test(number) ? inner.slice(0, open).trimEnd() : null;
}

/**
 * The short name a computer called `name` reads when none was picked: `name` without a trailing " (2)", a trailing
 * ".local" or a leading owner's "Name's ", or `name` itself when that would leave nothing.
 */
export function defaultComputerShortName(name: string): string {
  const full = name.trim();
  let short = full;
  for (let next = withoutNumberSuffix(short); next !== null; next = withoutNumberSuffix(short)) short = next;
  if (short.endsWith('.local')) short = short.slice(0, -'.local'.length).trimEnd();
  const space = short.indexOf(' ');
  if (space >= 0) {
    const owner = short.slice(0, space);
    const rest = short.slice(space + 1).trim();
    if ((owner.endsWith("'s") || owner.endsWith('’s')) && rest.length > 0) short = rest;
  }
  short = short.trim();
  return short.length === 0 ? full : short;
}

/** The short name a computer called `name` reads: `picked` when one is, else the default. */
export function computerShortName(name: string, picked: string | null | undefined): string {
  const cleaned = picked == null ? '' : cleanComputerShortName(picked);
  return cleaned.length > 0 ? cleaned : defaultComputerShortName(name);
}
