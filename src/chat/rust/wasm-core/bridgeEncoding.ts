/**
 * Pure encoding helpers for the hidden WebView WASM chat core bridge.
 *
 * Kept free of React Native and native modules so both `bridge.ts` and `bun` benchmarks/tests can
 * import it directly.
 */

/**
 * Formats a `window.gxChatCore.receive(...)` script call for `GhostexNative.postToWebView`.
 *
 * `assets/chat-core/chat-core.html`'s `receive(message)` accepts either a JSON string or an object
 * directly (`typeof message === 'string' ? JSON.parse(message) : message`). Passing the JSON object
 * literal directly instead of double-`JSON.stringify`ing avoids escaping multi-MB transcripts twice
 * on the RN JS thread and skips a redundant `JSON.parse` on the WebView UI thread.
 *
 * Valid JSON is valid JavaScript (ES2019); escaping U+2028/U+2029 keeps older JS parsers safe too.
 */
export function formatBridgeScript(message: unknown): string {
  return `window.gxChatCore.receive(${scriptLiteral(message)})`;
}

/** `value` as a JavaScript literal. */
export function scriptLiteral(value: unknown): string {
  const json = JSON.stringify(value);
  return json.indexOf('\u2028') === -1 && json.indexOf('\u2029') === -1
    ? json
    : json.replace(/\u2028/gu, '\\u2028').replace(/\u2029/gu, '\\u2029');
}

/**
 * The session list the page holds for every chat (`sharedDirectory.ts`). `event` stands in a request for the event's
 * own JSON, and `withSharedDirectory` has the page put its copy there.
 */
export const SHARED_DIRECTORY = { holder: 'window.gxSessionDirectory', event: '@gx-session-directory' } as const;

export function withSharedDirectory(script: string): string {
  // As an argument of its own; inside any other text its quotes would be escaped.
  return script.replaceAll(`"${SHARED_DIRECTORY.event}"`, () => `${SHARED_DIRECTORY.holder}.event()`);
}

/**
 * Wraps an already-validated JSON object text from the chat socket into the core's `frame` event
 * envelope without re-serializing multi-MB `sessionChatSnapshot` objects on the RN JS thread.
 */
export function formatFrameEventJson(rawFrameJson: string): string {
  return `{"type":"frame","frame":${rawFrameJson}}`;
}
