/**
 * The app's own words in the language picked in Settings › Experience: the languages it offers, the one in use, and
 * the lookup from an English string to its translation (`locales/<code>.json`, English to translation). A string with
 * no translation stays in English. Only the app's own words go through `t` and `localized`: never chat text, agent
 * output, computer, project or session names, or anything else a person or an agent wrote.
 *
 * CDXC:Languages 2026-12-03 DECISION: The user named the languages (Q3, 2026-11-28): Indonesian, Russian, Chinese
 * (Simplified), Japanese, French, German, Portuguese (Brazil), Spanish, Polish and Turkish, no right-to-left languages
 * for now, on the computer, the browser build and the phone; chats and agent output stay as they are. They picked "A
 * Language row in Settings" (Q5830, "settings only": no prompt offers a language) and "English until you pick one"
 * (Q5831): the phone starts in English whatever its own language is. SEE-ALSO: the desktop's packages/i18n (the same
 * languages and codes) and tooling/i18n/extract-strings.mjs; this app's list is scripts/extract-i18n-strings.mjs.
 */

export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'ru', name: 'Русский' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'ja', name: '日本語' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'es', name: 'Español' },
  { code: 'pl', name: 'Polski' },
  { code: 'tr', name: 'Türkçe' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

type Table = Readonly<Record<string, string>>;

/** Each language's table, loaded the first time that language is picked. */
const LOADERS: Record<Exclude<LanguageCode, 'en'>, () => Table> = {
  id: () => require('./locales/id.json'),
  ru: () => require('./locales/ru.json'),
  'zh-CN': () => require('./locales/zh-CN.json'),
  ja: () => require('./locales/ja.json'),
  fr: () => require('./locales/fr.json'),
  de: () => require('./locales/de.json'),
  'pt-BR': () => require('./locales/pt-BR.json'),
  es: () => require('./locales/es.json'),
  pl: () => require('./locales/pl.json'),
  tr: () => require('./locales/tr.json'),
};

let current: LanguageCode = 'en';
let table: Table | null = null;

/** The saved setting's language: English when it is missing or unknown. */
export function sanitizeLanguage(value: unknown): LanguageCode {
  return LANGUAGES.find((language) => language.code === value)?.code ?? 'en';
}

export function currentLanguage(): LanguageCode {
  return current;
}

/** Switches the language the app's words show in (the settings store calls it on load and on every change). */
export function setLanguage(code: LanguageCode): void {
  if (code === current) return;
  current = code;
  table = code === 'en' ? null : LOADERS[code]();
}

/** `english` in the current language, or `english` itself when it has no translation. */
export function t(english: string): string;
export function t(english: string | undefined): string | undefined;
export function t(english: string | undefined): string | undefined {
  if (english === undefined || table === null || english.length === 0) return english;
  return table[english] ?? english;
}

const proxies = new WeakMap<object, object>();

/**
 * A copy object (`src/copy.ts`) whose strings read in the current language whenever a screen reads them. Functions
 * that build a sentence return it translated when the whole sentence has a translation.
 *
 * CDXC:Languages 2026-12-03 WHY: the copy objects are read at render time all over the app, so translating where
 * they are read keeps every screen's code as it is; a screen that kept a string from before the switch shows the new
 * language the next time it draws.
 */
export function localized<T extends object>(value: T): T {
  const known = proxies.get(value);
  if (known !== undefined) return known as T;
  const functions = new Map<PropertyKey, unknown>();
  const proxy = new Proxy(value, {
    get(target, key, receiver) {
      const field: unknown = Reflect.get(target, key, receiver);
      // A frozen field must read as itself (a Proxy rule), so it stays untranslated.
      const own = Reflect.getOwnPropertyDescriptor(target, key);
      if (own !== undefined && !own.configurable && own.writable !== true) return field;
      if (typeof field === 'string') return t(field);
      if (typeof field === 'function') {
        let wrapped = functions.get(key);
        if (wrapped === undefined) {
          wrapped = (...args: unknown[]) => {
            const result: unknown = (field as (...a: unknown[]) => unknown).apply(target, args);
            if (typeof result === 'string') return t(result);
            return result !== null && typeof result === 'object' ? localized(result) : result;
          };
          functions.set(key, wrapped);
        }
        return wrapped;
      }
      if (field !== null && typeof field === 'object') return localized(field);
      return field;
    },
  });
  proxies.set(value, proxy);
  return proxy;
}
