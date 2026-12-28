/**
 * The project list as flat rows (`DrawerBlock`s from drawerModel.ts, one entry for each row on screen), so the list
 * draws only the rows in view: a project with 50 chats was one entry that drew all of them at once. Both looks of the
 * Sessions page (Settings › Sessions, `sessionsPageTop`) draw these rows. Free of React Native, so it loads in a plain
 * `bun test`.
 */

import type {
  CollectionHeaderItem,
  DrawerItem,
  GroupHeaderItem,
  ProjectHeaderItem,
  SessionItem,
  SessionKindLabelItem,
  StateCardItem,
} from '../../contract/grouping';
import { tileRuns } from '../../screens/wall/layout';
import type { DrawerBlock, ProjectCardBlock } from './drawerModel';
import { projectFoldSections } from './projectFold';

/** Where a row stands: the colour of the project group around it, and whether it is in one of a project's own groups. */
type Place = { key: string; machineId: string; rail?: string; inGroup?: boolean };

export type ProjectListRow = Place &
  (
    | { kind: 'collection'; header: CollectionHeaderItem }
    | { kind: 'project'; header: ProjectHeaderItem }
    /** Ghostex AI's one row, on the computer it stands for; without a chat before its first open. */
    | { kind: 'chief'; item: SessionItem | null }
    /** A project's unfolded folders: what stands right under a header. */
    | { kind: 'underHeader'; header: ProjectHeaderItem }
    | { kind: 'group'; header: ProjectHeaderItem; item: GroupHeaderItem }
    | { kind: 'heading'; item: SessionKindLabelItem }
    /** The hairline between the pinned chats and the rest, where their headings are left out. */
    | { kind: 'line' }
    /** `usual`: the computer whose chats go without its name (`ProjectListOptions.usual`). */
    | { kind: 'chat'; item: SessionItem; usual: string | null }
    | { kind: 'tiles'; items: SessionItem[]; columns: number }
    | { kind: 'older'; item: Extract<DrawerItem, { type: 'COORDINATOR_OLDER' }> }
    | { kind: 'empty'; header: ProjectHeaderItem | null; text: string }
    | { kind: 'state'; item: StateCardItem }
  );

export type ProjectListOptions = {
  /** Pinned and Sessions carry no heading while they are open: a pin on the row and a line below the last say it. */
  quietHeadings: boolean;
  /** The one project the page's title names already (`titleProject`), so it draws no header of its own. */
  hideHeader: boolean;
  /** The session wall: sessions as tiles, this many side by side. */
  tileColumns: number | null;
  /** The computer a chat need not name: a chat on any other one says where it runs. */
  usual: string | null;
};

const sessionsOf = (card: ProjectCardBlock): SessionItem[] =>
  card.children.filter((child): child is SessionItem => child.type === 'SESSION');

/** The computer most of these chats run on; null without chats. */
export function usualComputer(items: readonly SessionItem[]): string | null {
  const counts = new Map<string, number>();
  for (const { machineId } of items) counts.set(machineId, (counts.get(machineId) ?? 0) + 1);
  let usual: string | null = null;
  for (const [machineId, count] of counts) if (usual === null || count > counts.get(usual)!) usual = machineId;
  return usual;
}

/** The cards of every project in the list, those of a closed project group aside. */
export const cardsShown = (blocks: readonly DrawerBlock[]): ProjectCardBlock[] =>
  blocks.flatMap((block) =>
    block.kind === 'project' ? [block.card] : block.kind === 'collection' ? block.projects : [],
  );

/** The chats of every open project, on whichever computer. */
export const chatsShown = (blocks: readonly DrawerBlock[]): SessionItem[] => cardsShown(blocks).flatMap(sessionsOf);

/**
 * The project the page's title stands for: the only one shown, with nothing to say in a header of its own (a missing
 * folder, more folders, Ghostex AI, chats without a project).
 */
export function titleProject(blocks: readonly DrawerBlock[]): { machineId: string; header: ProjectHeaderItem } | null {
  const only = blocks.length === 1 ? blocks[0] : undefined;
  if (only === undefined || only.kind !== 'project') return null;
  const { header } = only.card;
  const plain =
    // Closed, only its header opens it again.
    !header.collapsed &&
    header.folderProblem === undefined &&
    (header.extraFolders ?? []).length === 0 &&
    header.isHome !== true &&
    header.isNoProject !== true;
  return plain ? { machineId: only.machineId, header } : null;
}

function projectRows(
  machineId: string,
  card: ProjectCardBlock,
  options: ProjectListOptions,
  rail: string | undefined,
): ProjectListRow[] {
  const { header } = card;
  const place = (key: string, inGroup = false): Place => ({ key, machineId, rail, ...(inGroup ? { inGroup } : {}) });
  const chief = header.isHome === true ? (header.chiefRow ?? { machineId, item: null }) : null;
  const out: ProjectListRow[] = chief !== null
    ? [{ key: `chief:${header.key}`, machineId: chief.machineId, rail, kind: 'chief', item: chief.item }]
    : options.hideHeader ? [] : [{ ...place(`p:${header.key}`), kind: 'project', header }];
  if (header.collapsed) return out;
  if (chief === null && (header.extraFolders ?? []).length > 0) {
    out.push({ ...place(`u:${header.key}`), kind: 'underHeader', header });
  }
  let lineBefore = false;
  const add = (items: readonly DrawerItem[], inGroup: boolean): void => {
    const runs =
      options.tileColumns === null
        ? items.map((item) => ({ kind: 'row' as const, item }))
        : tileRuns(items, options.tileColumns);
    for (const run of runs) {
      if (run.kind === 'tiles') {
        out.push({ ...place(run.key, inGroup), kind: 'tiles', items: run.items, columns: options.tileColumns! });
        continue;
      }
      const { item } = run;
      if (item.type === 'SESSION') out.push({ ...place(item.key, inGroup), kind: 'chat', item, usual: options.usual });
      else if (item.type === 'COORDINATOR_OLDER') out.push({ ...place(item.key, inGroup), kind: 'older', item });
      else if (item.type === 'PROJECT_EMPTY') out.push({ ...place(item.key), kind: 'empty', header, text: item.text });
      else if (item.type === 'SESSION_KIND_LABEL') {
        const quiet = options.quietHeadings && !item.collapsed;
        if (quiet && item.section === 'pinned') lineBefore = true;
        else if (quiet && item.section === 'sessions') {
          if (lineBefore) out.push({ ...place(`line:${item.key}`), kind: 'line' });
        } else out.push({ ...place(item.key), kind: 'heading', item });
      }
    }
  };
  const sections = projectFoldSections(card.children);
  add(sections.own, false);
  for (const group of sections.groups) {
    out.push({ ...place(group.header.key), kind: 'group', header, item: group.header });
    if (!group.header.collapsed) add(group.rows, true);
  }
  return out;
}

export function projectListRows(blocks: readonly DrawerBlock[], options: ProjectListOptions): ProjectListRow[] {
  return blocks.flatMap((block): ProjectListRow[] => {
    const { machineId, listKey: key } = block;
    if (block.kind === 'project') return projectRows(machineId, block.card, options, undefined);
    if (block.kind === 'collection') {
      const rail = block.header.color;
      return [
        { key, machineId, rail, kind: 'collection', header: block.header },
        ...(block.header.collapsed
          ? []
          : block.projects.flatMap((card) => projectRows(machineId, card, options, rail))),
      ];
    }
    const { item } = block;
    switch (item.type) {
      case 'STATE_CARD':
        return [{ key, machineId, kind: 'state', item }];
      case 'PROJECT_EMPTY':
        return [{ key, machineId, kind: 'empty', header: null, text: item.text }];
      case 'SESSION':
        return options.tileColumns === null
          ? [{ key, machineId, kind: 'chat', item, usual: null }]
          : [{ key, machineId, kind: 'tiles', items: [item], columns: options.tileColumns }];
      case 'COORDINATOR_OLDER':
        return [{ key, machineId, kind: 'older', item }];
      default:
        return [];
    }
  });
}
