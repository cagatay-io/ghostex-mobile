/**
 * Words keep their size: nothing under 11 points, and none that shrink to fit their place.
 *
 * CDXC:Accessibility 2026-12-27 DECISION: User, of the Inbox bar: "the text is so tiny. This should never happen, and we
 * should also try to never truncate the text." React Native 0.88 drops `minimumFontScale` on both phones, so
 * `adjustsFontSizeToFit` goes down to 4 points whatever it is given. Let words wrap, or stand the parts on more rows.
 */
declare const test: (name: string, body: () => void | Promise<void>) => void;
declare const expect: (value: unknown) => { toEqual(expected: unknown): void };
declare const Bun: {
  Glob: new (pattern: string) => { scanSync(folder: string): Iterable<string> };
  file(path: string): { text(): Promise<string> };
};
declare const __dirname: string;

const ROOT = `${__dirname}/..`;

/** The ones there were when the rule came: the faces of keys on a keyboard, and one line each in two chat cards. */
const SHRINK = [
  'chat/native/cards/EmptyTranscript.tsx',
  'chat/native/cards/SubagentViewer.tsx',
  'components/terminal/CommandPadKeyFace.tsx',
  'remoteScreen/ControlsDrawer.tsx',
  'remoteScreen/keyboard/KeyboardAccessory.tsx',
  'remoteScreen/keyboard/ModifierKeyButton.tsx',
  'remoteScreen/keyboard/SpecialKeysDeck.tsx',
];
/** A dot between two words. */
const SMALL = ['chat/native/composer/StatusLine.tsx: 7'];

async function sources(): Promise<{ file: string; code: string }[]> {
  const files = [...new Bun.Glob('**/*.{ts,tsx}').scanSync(ROOT)].filter((file) => !file.includes('.test.')).sort();
  return Promise.all(
    files.map(async (file) => ({
      file,
      code: (await Bun.file(`${ROOT}/${file}`).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''),
    })),
  );
}

test('no new words shrink to fit', async () => {
  const shrink = (await sources()).filter(({ code }) => /\badjustsFontSizeToFit\b/.test(code));
  expect(shrink.map(({ file }) => file)).toEqual(SHRINK);
});

test('no new words are smaller than 11', async () => {
  const small = (await sources()).flatMap(({ file, code }) =>
    [...code.matchAll(/\bfontSize:\s*(ds\()?([\d.]+)/g)]
      // The sessions list draws everything a quarter larger (`ds`, components/sessions/rows.tsx).
      .map(([, scaled, size]) => Number(size) * (scaled === undefined ? 1 : 1.25))
      .filter((size) => size < 11)
      .map((size) => `${file}: ${size}`),
  );
  expect(small).toEqual(SMALL);
});
