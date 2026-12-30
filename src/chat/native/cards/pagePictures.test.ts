/**
 * Run with `bun test src/chat/native/cards/pagePictures.test.ts`: which pictures of a Live page the
 * phone's viewer takes (`pageSheetScript.ts` `readPageMessage`).
 */

import { readPageMessage } from './pageSheetScript';

const TOKEN = '0123456789abcdef0123456789abcdef';
const read = (srcs: string[], index = 0) => {
  const message = readPageMessage(
    JSON.stringify({ type: 'images', index, images: srcs.map((src) => ({ src, name: 'image.jpg' })) }),
  );
  return message?.type === 'images' ? message : null;
};

describe('the pictures of a Live page', () => {
  test('a picture kept beside the page is loaded by its address', () => {
    const src = `http://127.0.0.1:40123/visual/video/${TOKEN}/stream`;
    expect(read([src])?.images).toEqual([{ transport: 'url', url: src, fileName: 'image.jpg' }]);
  });

  test('no other http address is taken, and the tapped picture stays the tapped one', () => {
    const kept = `http://localhost:40123/visual/video/${TOKEN}/stream`;
    const others = [
      `http://192.168.1.4:40123/visual/video/${TOKEN}/stream`,
      'http://127.0.0.1:40123/api/readSettings',
      `http://127.0.0.1:40123/visual/video/${TOKEN}/stream?x=1`,
      `http://127.0.0.1@example.com/visual/video/${TOKEN}/stream`,
    ];
    for (const other of others) expect(read([other])).toBeNull();
    const both = read([others[0], 'data:image/png;base64,AA==', kept], 2);
    expect(both?.index).toBe(1);
    expect(both?.images.map((image) => image.url)).toEqual(['data:image/png;base64,AA==', kept]);
  });
});
