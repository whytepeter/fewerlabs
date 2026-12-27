/**
 * Checks that help a post rank, in plain words. The admin shows them before publishing; the build uses linksOf().
 * Like render.mjs, this runs in Node and in the browser.
 */
import { marked } from 'marked';
import { PRODUCTS } from './render.mjs';

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SMALL = new Set('a an and are for how in is of on or the to what with'.split(' '));
/** True when the text has the phrase, or every main word of it in any order. */
export function hasPhrase(text, phrase) {
  const t = ` ${plain(text)} `, p = plain(phrase);
  if (!p) return false;
  const words = p.split(' ').filter(w => !SMALL.has(w));
  return t.includes(` ${p} `) || (words.length > 0 && words.every(w => t.includes(` ${w} `)));
}

/** The headings, links, pictures and first paragraph of a post's Markdown, raw HTML included. */
export function outline(body) {
  const tokens = marked.lexer(body);
  const headings = [], links = [], images = [];
  marked.walkTokens(tokens, t => {
    if (t.type === 'heading') headings.push({ depth: t.depth, text: t.text });
    if (t.type === 'link') links.push(t.href);
    if (t.type === 'image') images.push({ src: t.href, alt: t.text.trim() });
    if (t.type === 'html') {
      for (const m of t.raw.matchAll(/<a\s[^>]*?href="([^"]*)"/gi)) links.push(m[1]);
      for (const m of t.raw.matchAll(/<img\s[^>]*>/gi)) images.push({ src: m[0].match(/\ssrc="([^"]*)"/i)?.[1] ?? '', alt: (m[0].match(/\salt="([^"]*)"/i)?.[1] ?? '').trim() });
      for (const m of t.raw.matchAll(/<h([1-6])[\s>]/gi)) headings.push({ depth: +m[1], text: '' });
    }
  });
  return { headings, links, images, first: tokens.find(t => t.type === 'paragraph')?.text ?? '' };
}

/** The address on this site a link goes to, without # or ?, or '' for a link elsewhere or within the page. */
export function sitePath(href) {
  if (!/^(\/(?!\/)|https?:\/\/(www\.)?fewerlabs\.dev(\/|$))/.test(href)) return '';
  const { pathname } = new URL(href, 'https://fewerlabs.dev');
  return pathname.replace(/(?<=.)\/$/, '');
}
export const linksOf = body => [...new Set(outline(body).links.map(sitePath).filter(Boolean))];

/**
 * The checklist, as { ok, text, must }. `text` says what to do when it isn't ok. One with `must` stops publishing.
 * `exists(path)` tells whether an address on this site works.
 */
export function advice(post, exists) {
  const { headings, links, images, first } = outline(post.body);
  const product = Object.hasOwn(PRODUCTS, post.product) && PRODUCTS[post.product];
  const list = [];
  const item = (ok, text, must = false) => list.push({ ok, text, must });
  const phrase = post.phrase?.trim();
  if (!phrase) item(false, 'Add the search phrase this post should be found for.');
  else {
    item(hasPhrase(post.title, phrase), 'Use the search phrase in the title.');
    item(hasPhrase(post.slug.replaceAll('-', ' '), phrase), 'Use the search phrase in the slug.');
    item(hasPhrase(first, phrase), 'Use the search phrase in the first paragraph.');
  }
  item(post.title.length >= 30 && post.title.length <= 60, 'Keep the title between 30 and 60 characters, so Google shows all of it.');
  item(post.description.length >= 70 && post.description.length <= 160, 'Keep the description between 70 and 160 characters.');
  item(headings.every(h => h.depth > 1), 'The title is the page\u2019s only top heading. Start sections with a smaller one.', true);
  item(headings.every((h, i) => h.depth <= (i ? headings[i - 1].depth : 1) + 1), 'Don\u2019t skip a heading level: a subheading goes under a heading.', true);
  item(images.every(i => i.alt), 'Describe every picture, for Google and for people who can\u2019t see it.', true);
  const words = (post.cover ?? '').split(',').filter(w => w.trim());
  if (!post.image) item(words.length >= 4 && words.length <= 6 && words.every(w => w.trim().length <= 22), 'Give the cover four to six short words, with commas between them.');
  item(Boolean(product), 'Pick the product this post is about.');
  if (product) item(links.some(l => l.replace(/\/$/, '').startsWith(product.url.replace(/\/$/, ''))), `Link to ${product.name} in the text.`);
  const own = `/blog/${post.slug}`;
  item(links.map(sitePath).some(p => p.startsWith('/blog/') && p !== own), 'Link to another post.');
  const broken = linksOf(post.body).filter(p => p !== own && !exists(p));
  item(!broken.length, broken.length ? `Fix the links that go nowhere: ${broken.join(', ')}` : 'Fix the links that go nowhere.', true);
  return list;
}

const day = () => new Date().toISOString().slice(0, 10);
/** The `updated` date to publish with: it moves only when readers would see different words or pictures. */
export function updatedFor(post, live, today = day()) {
  if (!live) return post.updated;
  const words = p => JSON.stringify([p.title, p.description, p.image, p.generator ?? '', p.body].map(s => s.replace(/\s+/g, ' ').trim()));
  if (words(post) === words(live)) return live.updated;
  return today > post.date ? today : '';
}
