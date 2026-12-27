/**
 * The chat core's hidden WebView, mounted once at the app's root. It loads the page that carries
 * the Rust chat core as WebAssembly and hands everything the page posts to {@link wasmCoreBridge}. Nothing in it is ever drawn: it is a 1×1
 * view behind the app.
 */

import { Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { findNodeHandle, StyleSheet, View, type HostInstance } from 'react-native';
import { WebView } from 'react-native-webview';

import { logAppEvent } from '../../../app/appLog';
import { loadSessionMenuLayout } from '../../../session-menu/layout';
import { wasmCoreBridge } from './bridge';
import { keptPageMissing, PageCopyError, resolvePageFile, type PageFile } from './pageFile';
import { describeLoadError, isFileNotFoundError, pageUriProblem, uriBasename, type PagePathKind } from './pageLoad';

/** One stat of a local page path; null for remote URIs or when the app may not read the folder. */
function pagePathKind(uri: string): PagePathKind {
  if (!uri.startsWith('file:')) return null;
  try {
    const info = Paths.info(uri);
    if (!info.exists) return null;
    return info.isDirectory ? 'directory' : 'file';
  } catch {
    return null;
  }
}

/** What the WebView loads now: the page's file, for which reload, and whether it was copied again after a failed load. */
type PageLoad = { uri: string; reloadKey: number; recopied: boolean };

/** Mounted as soon as the app shows, so the page starts while SSH connects; a chat waits for it (`wasmCoreBridge.ready`). */
export function ChatCoreWebViewHost() {
  const reloadKey = useSyncExternalStore(wasmCoreBridge.subscribeView, wasmCoreBridge.reloadKey);
  const [load, setLoad] = useState<PageLoad | null>(null);
  const hostRef = useRef<HostInstance>(null);
  /** The page's file as last resolved; null until the first resolve. */
  const pageRef = useRef<PageFile | null>(null);
  /** The reload now under way, for a copy that finishes after another reload began. */
  const reloadKeyRef = useRef(reloadKey);

  /**
   * The page's file for the next load: the one resolved before while it is still there, else
   * resolved (and copied) again. Null after telling the bridge why there is none.
   *
   * CDXC:SessionChat 2026-12-01 WHY: Q5593. The file was resolved once per process, so a copy the
   * system deleted failed every reload and retry (pageFile.ts). Each load now checks the kept copy
   * first, and `force` (a load that found no file) resolves and copies it again.
   */
  const preparePage = useCallback(async (force: boolean): Promise<PageFile | null> => {
    const current = pageRef.current;
    if (current !== null && !force && !keptPageMissing(current)) return current;
    if (current !== null && !force) logAppEvent('Chat engine: the copy of the page is gone; copying it again.');
    try {
      const page = await resolvePageFile({ fresh: force || current !== null });
      const kind = pagePathKind(page.uri);
      logAppEvent(
        `Chat engine: page ${uriBasename(page.uri) || '(none)'} from ${page.from}${kind ? `, a ${kind === 'directory' ? 'folder' : 'file'}` : ''}.`,
      );
      const problem = pageUriProblem(page.uri, kind);
      if (problem !== null) {
        console.warn(`[chat-core] ${problem}`);
        wasmCoreBridge.fail(problem);
        return null;
      }
      pageRef.current = page;
      return page;
    } catch (error: unknown) {
      if (error instanceof PageCopyError) {
        // The file system's error runs to several lines (a Java exception on Android): the log keeps
        // it, the chat says it in one line.
        const reason = 'The app could not copy the chat core page.';
        console.warn(`[chat-core] ${reason} ${error.message}`);
        logAppEvent(`Chat engine: ${reason} ${error.message}`);
        wasmCoreBridge.fail(reason, { restartApp: true });
      } else {
        wasmCoreBridge.fail(`The chat core page is missing from this build (${String(error)}).`);
      }
      return null;
    }
  }, []);

  // Every load, the first one and each reload (a crash, a grown page, a retry), starts from a page
  // file that is there.
  useEffect(() => {
    reloadKeyRef.current = reloadKey;
    let cancelled = false;
    const force = wasmCoreBridge.consumeForceRecopy();
    void preparePage(force).then((page) => {
      if (!cancelled && page !== null) setLoad({ uri: page.uri, reloadKey, recopied: force });
    });
    return () => {
      cancelled = true;
    };
  }, [preparePage, reloadKey]);

  useEffect(() => {
    wasmCoreBridge.mounted();
    // The session menus' layout comes from this core (session-menu/layout.ts): asked for now, so the first long
    // press finds it here; the ask waits for the page like a chat does.
    void loadSessionMenuLayout().catch(() => undefined);
    return () => wasmCoreBridge.unmounted();
  }, []);

  // A reload (a crash, or a grown page) starts the page over.
  useEffect(() => {
    if (reloadKey > 0) wasmCoreBridge.mounted();
  }, [reloadKey]);

  if (load === null || load.reloadKey !== reloadKey) return null;
  const { uri } = load;

  /**
   * A load that found no file copies the page again and loads once more before it counts as a
   * failed start (Q5593); a load that fails again, or fails any other way, goes to the bridge.
   */
  const onLoadError = (error: Parameters<typeof describeLoadError>[0]) => {
    const reason = describeLoadError(error, uri, pagePathKind(uri));
    if (!isFileNotFoundError(error) || load.recopied) {
      wasmCoreBridge.died(reason);
      return;
    }
    logAppEvent(`Chat engine: ${reason} Copying the page again.`);
    void preparePage(true).then((page) => {
      if (page === null || reloadKeyRef.current !== load.reloadKey) return;
      // Nothing started in the load that failed: the bridge waits for the new one from the start.
      wasmCoreBridge.mounted();
      setLoad({ uri: page.uri, reloadKey: load.reloadKey, recopied: true });
    });
  };

  return (
    // Keyed with the page, so a reload gives the wrapper a fresh tag too; never flattened, as the
    // bridge posts to the page through the wrapper's tag (bridge.ts `attach`).
    <View
      key={`${load.reloadKey}:${load.recopied ? 'recopied' : 'first'}`}
      ref={hostRef}
      collapsable={false}
      style={styles.host}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <WebView
        source={{ uri }}
        originWhitelist={['*']}
        allowFileAccess
        allowingReadAccessToURL={uri.slice(0, uri.lastIndexOf('/') + 1)}
        javaScriptEnabled
        onLoadEnd={(event) => {
          const target = (event.nativeEvent as unknown as { target?: unknown }).target;
          if (typeof target === 'number') wasmCoreBridge.attach(target, findNodeHandle(hostRef.current) ?? null);
        }}
        onMessage={(event) => wasmCoreBridge.receive(event.nativeEvent.data)}
        onRenderProcessGone={() => wasmCoreBridge.died('The chat core page stopped.')}
        onContentProcessDidTerminate={() => wasmCoreBridge.died('The chat core page stopped.')}
        // Keeps WebKit's own reason (code, domain, the file it tried and whether that is a folder):
        // issue #393's -1101 reached no log while it was dropped here.
        onError={(event) => onLoadError(event.nativeEvent)}
        style={styles.webView}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // 1×1 and nearly transparent: a WebView that is not laid out or fully transparent can stop running
  // its scripts on some Android versions.
  host: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, opacity: 0.01 },
  webView: { width: 1, height: 1, backgroundColor: 'transparent' },
});
