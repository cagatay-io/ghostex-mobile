/**
 * The primary computer as this phone's synced entries name it: the computer whose settings the other computers and
 * the phones use (gx-core settings_sync/primary.rs `primary_of`, the same rules). The phone only shows it; it is
 * picked in Settings › Sync on a computer, and the pick reaches the phone with the other synced entries.
 *
 * CDXC:SettingsSync 2026-12-05 DECISION:
 * User (Q486 to Q492 and the note "when we set a primary it's set for all machines and the phone also"): the phone
 * shows which computer is the primary in Settings › Sync and "From <primary>" on the settings that follow it, and it
 * takes the primary's settings through the sync it already does. Only a computer can be the primary.
 * SEE-ALSO: packages/gx-core/src/settings_sync/primary.rs, server/src/settings_sync/primary.rs.
 */

import { useSettingsStore } from '../settings/store';
import { useSyncedEntriesStore } from './syncedEntries';

export const PRIMARY_KEY = 'group/primary';

export type PrimaryComputer = { serverId: string; name: string };

/** The categories the phone applies, with their Settings › Sync switch and its default. */
const PHONE_CATEGORIES = {
  spaces: { label: 'Sidebar organization', switchKey: 'syncSpaces', defaultOn: true },
  appearance: { label: 'Appearance', switchKey: 'syncAppearance', defaultOn: false },
} as const;

export type PhoneSyncCategory = keyof typeof PHONE_CATEGORIES;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** The primary computer the entries name, while it is still a computer of the group (not removed, not a phone). */
export function primaryOf(values: Record<string, unknown>): PrimaryComputer | null {
  const picked = record(values[PRIMARY_KEY]);
  const serverId = typeof picked?.serverId === 'string' ? picked.serverId.trim() : '';
  if (serverId === '' || serverId.startsWith('phone-')) return null;
  if (values[`group/removed/${serverId}`] !== undefined) return null;
  const member = record(values[`group/member/${serverId}`]);
  const name =
    (typeof member?.name === 'string' && member.name) ||
    (typeof picked?.name === 'string' && picked.name) ||
    serverId;
  return { serverId, name };
}

/** Whether a category follows the primary: its shared Settings › Sync switch, else that switch's default. */
export function categoryFollowsPrimary(values: Record<string, unknown>, category: PhoneSyncCategory): boolean {
  const { switchKey, defaultOn } = PHONE_CATEGORIES[category];
  const shared = values[`primary/setting/${switchKey}`];
  return typeof shared === 'boolean' ? shared : defaultOn;
}

/** The primary computer, while this phone carries settings and one is set. */
export function usePrimaryComputer(): PrimaryComputer | null {
  const values = useSyncedEntriesStore((state) => state.values);
  const carrying = useSettingsStore((state) => state.settings.settingsSyncThroughPhone);
  return carrying ? primaryOf(values) : null;
}

/** "From Atlas" for the settings of `category` while they follow the primary computer Atlas. */
export function usePrimaryLine(category: PhoneSyncCategory): string | null {
  const values = useSyncedEntriesStore((state) => state.values);
  const primary = usePrimaryComputer();
  if (primary === null || !categoryFollowsPrimary(values, category)) return null;
  return `From ${primary.name}`;
}

/** The phone's categories that follow the primary, by their Settings › Sync names. */
export function usePrimaryFollowedLabels(): string[] {
  const values = useSyncedEntriesStore((state) => state.values);
  return (Object.keys(PHONE_CATEGORIES) as PhoneSyncCategory[])
    .filter((category) => categoryFollowsPrimary(values, category))
    .map((category) => PHONE_CATEGORIES[category].label);
}
