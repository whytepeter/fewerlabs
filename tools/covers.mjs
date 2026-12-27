/**
 * Draws a post's cover: our wall of blue blocks with raised tiles on it. The tiles carry the post's `cover` words, or
 * the product's screenshot, or its name. Text is drawn as outlines, so covers look the same on every machine.
 */
import { readFile } from 'node:fs/promises';
import opentype from 'opentype.js';
import sharp from 'sharp';

export const WIDTH = 1200, HEIGHT = 630, SMALL = 640;
const file = await readFile(new URL('anybody-cover.ttf', import.meta.url));
const font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));

const BLUE = ['#4c82ff', '#2a5ff0', '#1238b0'], WHITE = ['#ffffff', '#eef2ff', '#a9bdf0'], YELLOW = ['#ffd54a', '#ffc21f', '#b98204'];
let n = 0;
/** A block seen from slightly above: soft shadow, side, face, and the light along its front edge. */
const block = (x, y, w, h, [top, low, side], { depth = 20, r = 34, shadow = 0.45, inside = '' } = {}) => {
  const id = `b${n++}`;
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2=".35" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient></defs>
<rect x="${x + 4}" y="${y + depth + 10}" width="${w - 8}" height="${h}" rx="${r}" fill="#040c3a" opacity="${shadow}" filter="url(#soft)"/>
<rect x="${x}" y="${y + depth}" width="${w}" height="${h}" rx="${r}" fill="${side}"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="url(#${id})"/>${inside}
<rect x="${x + 3}" y="${y + 3}" width="${w - 6}" height="${h - 6}" rx="${r - 3}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" filter="url(#edge)"/>`;
};
const widthOf = (text, size) => font.getAdvanceWidth(text, size);
const word = (text, x, y, size) => `<path d="${font.getPath(text, x, y, size).toPathData(1)}" fill="#0a1a40"/>`;

/** Splits the words over rows so that the widest row is as narrow as it can be. */
function split(widths, rows) {
  let best = null;
  const go = (from, left, cuts) => {
    if (left === 1) {
      const all = [...cuts, [from, widths.length]];
      const widest = Math.max(...all.map(([a, b]) => widths.slice(a, b).reduce((s, w) => s + w, 0)));
      if (!best || widest < best.widest) best = { widest, all };
      return;
    }
    for (let to = from + 1; to <= widths.length - left + 1; to++) go(to, left - 1, [...cuts, [from, to]]);
  };
  go(0, rows, []);
  return best.all;
}

function tiles(words) {
  const rows = words.length < 3 ? words.length : 3;
  const gap = 22;
  for (let size = rows === 1 ? 120 : 76; ; size -= 2) {
    const pad = size * 0.62, h = size * 1.75;
    const widths = words.map(w => widthOf(w, size) + pad * 2);
    const cuts = split(widths, rows);
    const wide = cuts.map(([a, b]) => widths.slice(a, b).reduce((s, w) => s + w, 0) + gap * (b - a - 1));
    if (Math.max(...wide) > WIDTH - 280 && size > 24) continue;
    const step = h + gap + 22;
    const top = (HEIGHT - (step * rows - gap)) / 2;
    return cuts.map(([a, b], row) => {
      let x = (WIDTH - wide[row]) / 2;
      return words.slice(a, b).map((w, i) => {
        const y = top + row * step, at = x;
        x += widths[a + i] + gap;
        return block(at, y, widths[a + i], h, a + i === 0 ? YELLOW : WHITE, { depth: 22, r: h * 0.27 }) + word(w, at + pad, y + h / 2 + size * 0.34, size);
      }).join('');
    }).join('');
  }
}

/** `words` is a list; `art` is a screenshot's bytes; `name` is the last resort. Returns { share } as JPEG for link previews, and { large, small } as WebP for pages. */
export async function cover({ words = [], art, name }) {
  n = 0;
  let wall = '';
  const s = 172, g = 26;
  for (let row = -1; row < 4; row++) for (let col = -1; col < 7; col++)
    wall += block(col * (s + g) + 8, row * (s + g) + 62, s, s, BLUE, { depth: 18, r: 42, shadow: 0.55 });
  let front;
  if (words.length || !art) front = tiles(words.length ? words : [name]);
  else {
    const h = 440, picture = sharp(art), { width, height } = await picture.metadata();
    const w = Math.min(880, Math.round((h * width) / height)), x = (WIDTH - w) / 2, y = 78;
    const png = await picture.resize(w, h, { fit: 'cover', position: 'top' }).png().toBuffer();
    front = block(x - 16, y - 16, w + 32, h + 32, WHITE, { depth: 28, r: 44 }) +
      `<clipPath id="shot"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="30"/></clipPath><image x="${x}" y="${y}" width="${w}" height="${h}" clip-path="url(#shot)" href="data:image/png;base64,${png.toString('base64')}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
<defs><filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="12"/></filter><filter id="edge"><feGaussianBlur stdDeviation="1.6"/></filter>
<linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#050f4a" stop-opacity=".35"/></linearGradient></defs>
<rect width="100%" height="100%" fill="#0c2690"/>${wall}<rect width="100%" height="100%" fill="url(#light)"/>${front}</svg>`;
  const large = await sharp(Buffer.from(svg)).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  const webp = width => sharp(Buffer.from(svg)).resize(width).webp({ quality: 80 }).toBuffer();
  return { share: large, large: await webp(WIDTH), small: await webp(SMALL) };
}
