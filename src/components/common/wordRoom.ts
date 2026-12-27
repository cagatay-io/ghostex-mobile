/** Room for words that sit side by side at any text size: they never shrink (`theme/readableText.test.ts`). Free of React Native. */

/** How wide a letter is as a share of the text size, in the phones' own fonts: a Chinese or Japanese one is square. */
const LETTERS: readonly (readonly [RegExp, number])[] = [
  [/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/u, 1],
  [/[mwMWжшщюыфмЖШЩЮЫФМ]/u, 0.88],
  [/[iljI.,:;'’|!]/u, 0.27],
  [/[rtf\s-]/u, 0.35],
  [/\p{Lu}/u, 0.66],
];
const OTHER_LETTER = 0.55;

/** About how wide `words` draws on one line, in points, at `fontSize` and the phone's text size. */
export function wordsWidth(words: string, fontSize: number, fontScale: number): number {
  let width = 0;
  for (const letter of words) width += LETTERS.find(([kind]) => kind.test(letter))?.[1] ?? OTHER_LETTER;
  return width * fontSize * fontScale;
}

/** The widest word of all `labels`: a cell narrower than this would break a word in the middle. */
export function widestWord(labels: readonly string[], fontSize: number, fontScale: number): number {
  return Math.max(
    0,
    ...labels.flatMap((label) => label.split(/\s+/).map((word) => wordsWidth(word, fontSize, fontScale))),
  );
}
