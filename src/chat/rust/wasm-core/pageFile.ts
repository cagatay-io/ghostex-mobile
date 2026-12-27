/**
 * Which file the chat core's page loads from (ChatCoreWebView.tsx), and the copy of it the app keeps
 * in its documents folder when expo-asset would only leave one in the cache folder.
 *
 * CDXC:SessionChat 2026-12-01 WHY: a phone gave up on the chat with "error -1
 * (net::ERR_FILE_NOT_FOUND) loading ExponentAsset-<md5>.html", six times in a row. When the app
 * runs its built-in bundle (Play builds, or a GitHub APK before its first over-the-air update),
 * expo-asset copies the page out of the APK into the cache folder once and then marks it
 * downloaded in memory. Android may empty the cache folder while the app runs, and every reload
 * after that asked for the missing file. The user approved the fix (Q5593): the page is copied into
 * the documents folder, which Android leaves alone, under a name that carries its hash, so a new
 * page never reuses an old copy; before each load the copy is checked and made again when it is
 * gone, past expo-asset's in-memory flag. A page from a downloaded update (the updates folder) or
 * the iOS app bundle is not in the cache folder, so it still loads where it is.
 */

import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as Updates from 'expo-updates';

import { keptPageName, pageFromUpdate, pageIsCacheCopy } from './pageLoad';

// Built by `cargo xtask build-mobile-chat-wasm` in the main repo (gitignored); Metro bundles it as
// an asset, so it ships in every over-the-air update.
const CHAT_CORE_PAGE = require('../../../../assets/chat-core/chat-core.html') as number;

/** The folder in the app's documents folder that holds the kept copy of the page, and nothing else. */
const KEPT_PAGE_FOLDER = 'chat-core-page';

/** The page's file. `kept`: the app's own copy in its documents folder, checked before each load. */
export type PageFile = { uri: string; from: string; kept: boolean };

/** The page exists, but the app could not copy it into its documents folder. */
export class PageCopyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PageCopyError';
  }
}

/**
 * The page's file as expo-asset knows it: its copy, or, when expo-asset found none in the running
 * update, the update's own HTML asset (pageLoad.ts pageFromUpdate). '' when neither exists.
 *
 * With `fresh`, a new Asset stands in for the one expo-asset holds per hash: that one says it is
 * downloaded for the rest of the process, so it would hand back a cache file that is gone. The
 * native side copies the file again when it is missing.
 *
 * CDXC:SessionChat 2026-11-02 WHY: issue #393. When expo-asset finds no local copy it leaves the
 * URI empty, and `downloadAsync()` on iOS turns '' into `file:///`, a folder WKWebView can never
 * load. So the empty case is caught before `downloadAsync()` runs.
 */
async function assetPage(known: Asset, fresh: boolean): Promise<{ uri: string; from: string }> {
  if (known.localUri == null && known.uri === '') {
    return { uri: pageFromUpdate(Updates.manifest, Updates.localAssets) ?? '', from: 'the update manifest' };
  }
  const asset = fresh
    ? new Asset({ name: known.name, type: known.type, hash: known.hash, uri: known.uri })
    : known;
  const downloaded = await asset.downloadAsync();
  return { uri: downloaded.localUri ?? downloaded.uri, from: 'expo-asset' };
}

/** True when `page` is the app's kept copy and that copy is no longer there. */
export function keptPageMissing(page: PageFile): boolean {
  if (!page.kept) return false;
  try {
    const file = new File(page.uri);
    return !file.exists || file.size === 0;
  } catch {
    return true;
  }
}

/** The resolve under way, so two never copy the same file at once. */
let resolving: Promise<unknown> = Promise.resolve();

/**
 * The file the WebView loads. A page expo-asset left in the cache folder is copied into the
 * documents folder first (written beside it and then renamed, so a copy cut short is never taken
 * for the page), and any older page there is removed. Without `fresh`, a failed copy is tried once
 * more with `fresh` (the cache file may have gone between expo-asset's answer and the copy); throws
 * {@link PageCopyError} when the last try fails.
 */
export function resolvePageFile(options: { fresh: boolean }): Promise<PageFile> {
  const run = resolving.then(
    () => resolveOnce(options),
    () => resolveOnce(options),
  );
  resolving = run.catch(() => undefined);
  return run;
}

async function resolveOnce({ fresh }: { fresh: boolean }): Promise<PageFile> {
  const known = Asset.fromModule(CHAT_CORE_PAGE);
  let failure: unknown = null;
  for (const freshTry of fresh ? [true] : [false, true]) {
    try {
      const source = await assetPage(known, freshTry);
      if (!pageIsCacheCopy(source.uri)) return { ...source, kept: false };
      return { uri: await keepCopy(source.uri, fresh), from: `${source.from}, kept in the documents folder`, kept: true };
    } catch (error: unknown) {
      failure = error;
    }
  }
  throw new PageCopyError(String(failure));
}

async function keepCopy(sourceUri: string, overwrite: boolean): Promise<string> {
  const folder = new Directory(Paths.document, KEPT_PAGE_FOLDER);
  folder.create({ idempotent: true, intermediates: true });
  const name = keptPageName(sourceUri);
  const kept = new File(folder, name);
  if (overwrite || !kept.exists || kept.size === 0) {
    const partial = new File(folder, `${name}.partial`);
    if (partial.exists) partial.delete();
    await new File(sourceUri).copy(partial);
    if (kept.exists) kept.delete();
    await partial.move(kept);
  }
  removeOlderPages(folder, name);
  return kept.uri;
}

/** Removes every other file in the kept page's own folder: older pages, or a copy cut short. */
function removeOlderPages(folder: Directory, keep: string): void {
  try {
    for (const entry of folder.list()) {
      if (entry instanceof File && entry.name !== keep) entry.delete();
    }
  } catch {
    // Only tidying: a file left here costs space, never the page.
  }
}
