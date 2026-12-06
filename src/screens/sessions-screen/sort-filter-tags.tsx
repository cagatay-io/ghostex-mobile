/**
 * Sort & Filter's Show only tagged screen: the Project list's tag filter, as the desktop's Sort & Filter submenu of
 * the same name lists it (gx-core sidebar_menu/navigation.rs `more_menu`).
 *
 * CDXC:Sidebar 2026-12-05 DECISION: User (Q545, "the phone gets the same submenu"): the flat "Show only sessions
 * tagged" section of the phone's Sort & Filter becomes one row at its bottom, Show only tagged, ticked while a tag
 * filters the list, that opens these rows on a screen of their own with Back: the stored tag list in its order, each
 * group between its lines, with the tag's own icon and colour and a tick on the picked ones (a switched-off tag still
 * listed shows greyed, like the desktop's). Picking one keeps the screen open. Clear filter, the phone's own row, stays
 * at the bottom of this screen while a tag filters the list.
 * SEE-ALSO: packages/gx-core/src/sidebar_menu/navigation.rs (`SHOW_ONLY_TAGGED_LABEL`), ./SessionsScreenOverlays.tsx.
 */

import type { ReactElement } from 'react';

import type { ContextMenuItem } from '../../components/sessions/ContextMenu';
import { ChevronLeftGlyph, TagGlyph, TagOffGlyph } from '../../components/sessions/icons';
import { useTagFilterStore } from '../../components/sessions/tagFilterStore';
import type { GhostexMobileSummary } from '../../contract/mobileSummary';
import { normalizeTagListItems, UNTAGGED_TAG_FILTER } from '../../contract/sessionTagList';
import { resolveSessionTag } from '../../contract/sessionTags';

/** The desktop's row name (gx-core `SHOW_ONLY_TAGGED_LABEL`). */
export const SHOW_ONLY_TAGGED_LABEL = 'Show only tagged';

const ICON_SIZE = 14;
/** No tag's colour (gx-core `builtin_presentation`). */
const UNTAGGED_COLOR = '#acb6c0';

/** The Sort & Filter row that opens the screen; no icon, like the sheet's other rows. */
export function showOnlyTaggedRow(filtering: boolean, open: () => void): ContextMenuItem {
  return {
    kind: 'item',
    key: 'show-only-tagged',
    label: SHOW_ONLY_TAGGED_LABEL,
    selected: filtering,
    submenu: true,
    onPress: open,
  };
}

function tagIcon(filter: string, summary: GhostexMobileSummary | null): ReactElement {
  if (filter === UNTAGGED_TAG_FILTER) return <TagOffGlyph size={ICON_SIZE} color={UNTAGGED_COLOR} />;
  const resolved = resolveSessionTag({ sessionTag: filter }, summary?.customSessionTags);
  if (resolved === undefined) return <TagGlyph size={ICON_SIZE} color={UNTAGGED_COLOR} />;
  return <resolved.Icon size={ICON_SIZE} color={resolved.color} strokeWidth={1.9} />;
}

/** The screen's rows: Back, the tag rows in the stored list's order and groups, and Clear filter while one is on. */
export function showOnlyTaggedItems(
  summary: GhostexMobileSummary | null,
  tagFilters: readonly string[],
  tagLabel: (tag: string) => string,
  foreground: string,
  back: () => void,
): ContextMenuItem[] {
  const rows: ContextMenuItem[] = [];
  for (const item of normalizeTagListItems(summary?.sessionTagListItems, summary?.customSessionTags ?? null)) {
    // The status entries follow the agent, so they are never a filter (gx-core `more_menu`).
    if (!item.visible || item.kind === 'status') continue;
    if (item.kind === 'separator') {
      if (item.enabled) rows.push({ kind: 'separator', key: `sep:${item.id}` });
      continue;
    }
    const filter = item.kind === 'untagged' ? UNTAGGED_TAG_FILTER : item.id;
    rows.push({
      kind: 'item',
      key: `tag:${filter}`,
      label: tagLabel(filter),
      icon: tagIcon(filter, summary),
      selected: tagFilters.includes(filter),
      disabled: !item.enabled,
      onPress: () => useTagFilterStore.getState().toggle(filter),
    });
  }
  while (rows[0]?.kind === 'separator') rows.shift();
  while (rows[rows.length - 1]?.kind === 'separator') rows.pop();
  if (tagFilters.length > 0) {
    rows.push(
      { kind: 'separator', key: 'sep-clear' },
      {
        kind: 'item',
        key: 'tags-clear',
        label: 'Clear filter',
        onPress: () => useTagFilterStore.getState().clear(),
      },
    );
  }
  return [
    {
      kind: 'item',
      key: 'back',
      label: 'Back',
      icon: <ChevronLeftGlyph size={ICON_SIZE} color={foreground} />,
      onPress: back,
    },
    { kind: 'separator', key: 'sep-back' },
    ...rows,
  ];
}
