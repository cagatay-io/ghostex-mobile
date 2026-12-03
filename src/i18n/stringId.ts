/**
 * A sentence's short id: FNV-1a (32 bits) over its UTF-8 English text, as 8 lowercase hex digits. The language files
 * key their lines by it (scripts/build-language-files.mjs); the computer computes the same id (packages/i18n
 * `string_key`).
 */
const keys = new Map<string, string>();

export function stringKey(english: string): string {
  const known = keys.get(english);
  if (known !== undefined) return known;
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(english)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const key = hash.toString(16).padStart(8, '0');
  keys.set(english, key);
  return key;
}
