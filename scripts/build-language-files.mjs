#!/usr/bin/env node
// Builds the phone's language files: one `{"<short id>": "<translation>"}` file per language, named by its SHA-256,
// and src/i18n/languageFiles.json, the fingerprint and size of each, which the app's bundle carries.
//
// CDXC:Languages 2026-12-03 DECISION: the user picked "Phone: download its language too (not bundled)" and "Each
// translation keyed by: short id", with English built in. The app-size page: the phone downloads its language from
// the same server as phone updates (ota.ghostex.dev); "the phone's signed update names each language file's
// fingerprint and the phone checks the file against it", English until it arrives. The fingerprints are this
// languageFiles.json, compiled into the JavaScript bundle (so the update's signature covers them, and a phone running
// the bundle its app shipped with has them too). tooling/release-mobile/ota-export.sh runs this before `expo export`
// and stages the files in <out>/languages/; ota-publish.mjs uploads them to /v1/assets/<sha256>. The short id is
// FNV-1a (32 bits) of the English sentence (src/i18n/stringId.ts, the computer's packages/i18n `string_key`); this
// refuses two sentences with the same id.
//
// Usage: node scripts/build-language-files.mjs [--out DIR]   writes languageFiles.json, and DIR/<sha256>.json
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('..', import.meta.url));
const I18N = join(app, 'src/i18n');
const CODES = ['id', 'ru', 'zh-CN', 'ja', 'fr', 'de', 'pt-BR', 'es', 'pl', 'tr'];

function stringKey(english) {
  let hash = 0x811c9dc5;
  for (const byte of Buffer.from(english, 'utf8')) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const locales = Object.fromEntries(CODES.map((code) => [code, readJson(join(I18N, 'locales', `${code}.json`))]));

const seen = new Map();
for (const english of new Set([...readJson(join(I18N, 'source-strings.json')), ...Object.values(locales).flatMap(Object.keys)])) {
  const key = stringKey(english);
  const other = seen.get(key);
  if (other !== undefined && other !== english) {
    throw new Error(`Two sentences share the short id ${key}: ${JSON.stringify(other)} and ${JSON.stringify(english)}. Reword one of them.`);
  }
  seen.set(key, english);
}

const outIndex = process.argv.indexOf('--out');
const out = outIndex >= 0 ? process.argv[outIndex + 1] : null;
if (out) mkdirSync(out, { recursive: true });
const fingerprints = {};
for (const code of CODES) {
  const lines = {};
  for (const [english, translated] of Object.entries(locales[code])) {
    const text = typeof translated === 'string' ? translated.trim() : '';
    if (text && text !== english) lines[stringKey(english)] = text;
  }
  const sorted = Object.fromEntries(Object.entries(lines).sort(([a], [b]) => a.localeCompare(b)));
  const bytes = Buffer.from(`${JSON.stringify(sorted)}\n`, 'utf8');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  fingerprints[code] = { sha256, size: bytes.length };
  if (out) writeFileSync(join(out, `${sha256}.json`), bytes);
}
writeFileSync(join(I18N, 'languageFiles.json'), `${JSON.stringify(fingerprints, null, 2)}\n`);
for (const [code, { sha256, size }] of Object.entries(fingerprints)) console.log(`${code} ${sha256} ${size}`);
