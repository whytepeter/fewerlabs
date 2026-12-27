/** Makes the files of a post's cover from the drawing in cover-art.mjs. */
import { readFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { artSize, coverSvg, WIDTH } from './cover-art.mjs';

const SMALL = 640;
const file = await readFile(new URL('anybody-cover.ttf', import.meta.url));
const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

/** `words` is a list; `art` is a screenshot's bytes; `name` is the last resort. Returns { share } as JPEG for link previews, and { large, small } as WebP for pages. */
export async function cover({ words = [], art, name }) {
  let shot;
  if (art && !words.length) {
    const { width, height } = await sharp(art).metadata(), size = artSize({ width, height });
    const png = await sharp(art).resize(size.width, size.height, { fit: 'cover', position: 'top' }).png().toBuffer();
    shot = { width, height, href: `data:image/png;base64,${png.toString('base64')}` };
  }
  const svg = Buffer.from(coverSvg(font, { words, art: shot, name }));
  const webp = width => sharp(svg).resize(width).webp({ quality: 80 }).toBuffer();
  const [share, large, small] = await Promise.all([sharp(svg).jpeg({ quality: 84, mozjpeg: true }).toBuffer(), webp(WIDTH), webp(SMALL)]);
  return { share, large, small };
}
