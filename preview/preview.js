/**
 * The blog preview. The CMS in the Draw Am admin shows this page in a frame and sends it the post being written; the
 * page draws it with the blog's own code and answers with what needs fixing. That way there is one renderer and one
 * set of checks, and nothing of this site runs inside the admin.
 *
 * The admin sends { type, id, ... } and gets { type: 'answer', id, ... } back:
 *   show    { post, posts, moves, pictures }  draws the post; answers { errors, advice, cover, slugProblem }. `posts` are the published ones,
 *           `moves` the old addresses that still work, `pictures` where uploaded pictures are until they are published
 *   parse   { files: [{ name, text }] }       reads Markdown files; answers { posts: [{ post } or { name, error }] }
 *   updated { post, live }                    answers { updated }: the date to publish a changed post with
 * When it is ready it sends { type: 'ready', products, fields } by itself.
 */
import opentype from 'opentype.js';
import { artSize, coverSvg, HEIGHT, WIDTH } from '../tools/cover-art.mjs';
import { check, coverWords, FIELDS, frameOf, imagesOf, newestFirst, parse, postPage, present, PRODUCTS, runCopying, runGenerator, slugProblem } from '../tools/render.mjs';
import { advice, linksOf, updatedFor } from '../tools/seo.mjs';

/* global PARENTS */
const get = async (path, as) => { const res = await fetch(path); if (!res.ok) throw new Error(`${path} answered ${res.status}`); return res[as](); };
const once = make => { const kept = new Map(); return key => { if (!kept.has(key)) kept.set(key, make(key)); return kept.get(key); }; };

const frame = get('/', 'text').then(frameOf);
const font = get('/blog-preview/anybody-cover.ttf', 'arrayBuffer').then(opentype.parse);
/** A picture's size, or null when it doesn't load. */
const sizeOf = once(src => new Promise(done => {
  const img = new Image();
  img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight });
  img.onerror = () => done(null);
  img.src = src;
}));
/** A game's screenshot for a cover. A picture inside an SVG has to be part of it, so it becomes a data: address. */
const shotOf = once(async src => {
  const blob = await get(src, 'blob'), size = await sizeOf(src);
  const href = await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
  return { href, ...size };
});
const pageExists = once(path => fetch(path, { method: 'HEAD' }).then(res => res.ok, () => false));

async function coverOf(post, pictures) {
  if (post.image) {
    const src = pictures[post.image] ?? post.image;
    return { picture: src, size: (await sizeOf(src)) ?? { width: WIDTH, height: HEIGHT } };
  }
  const product = PRODUCTS[post.product], words = coverWords(post);
  const art = !words.length && product?.art ? await shotOf(product.art) : undefined;
  const svg = coverSvg(await font, { words, art, name: product?.name || 'Fewer Labs' });
  return { picture: `data:image/svg+xml,${encodeURIComponent(svg)}`, size: { width: WIDTH, height: HEIGHT } };
}

async function show({ post, posts, moves, pictures }) {
  const errors = check(post);
  const sizes = new Map();
  await Promise.all([...imagesOf(post), ...(post.image ? [post.image] : [])].map(async src => {
    const size = src.startsWith('/') ? await sizeOf(pictures[src] ?? src) : null;
    if (!size) errors.push(`The picture ${src} is not on this site.`);
    sizes.set(src, size ?? { width: 1200, height: 675 });
  }));
  const works = new Map(await Promise.all(linksOf(post.body).map(async path => {
    const slug = path.match(/^\/blog\/([^/.]+)$/)?.[1];
    return [path, slug ? posts.some(p => p.slug === slug) || moves.includes(slug) : await pageExists(path)];
  })));

  // Other posts' covers are already on the site.
  const others = newestFirst(posts.filter(p => p.slug !== post.slug)).map(p => present(p, p.image ? { picture: p.image, size: { width: WIDTH, height: HEIGHT } }
    : { picture: `/art/covers/${p.slug}.jpg`, size: { width: WIDTH, height: HEIGHT } }));
  // An empty date would stop the page from being drawn.
  const today = new Date().toISOString().slice(0, 10);
  const shown = present({ ...post, date: Number.isNaN(Date.parse(post.date)) ? today : post.date }, await coverOf(post, pictures));
  const html = postPage(shown, others, { frame: await frame, sizeOf: src => sizes.get(src) });

  const body = new DOMParser().parseFromString(html, 'text/html').body;
  for (const img of body.querySelectorAll('img')) {
    const src = pictures[img.getAttribute('src')];
    if (src) img.src = src;
    img.removeAttribute('loading');
  }
  document.body.replaceChildren(...body.childNodes);
  if (document.querySelector('.gen')) runGenerator();
  runCopying();
  document.title = post.title || 'Blog preview';
  return { errors, advice: advice(post, path => works.get(path) ?? true), cover: shown.picture, slugProblem: slugProblem(post.slug) };
}

const actions = {
  show,
  parse: ({ files }) => ({ posts: files.map(({ name, text }) => {
    try {
      const { draft: _, ...post } = parse(name.replace(/\.md$/i, ''), text);
      const problem = slugProblem(post.slug);
      return problem ? { name, error: `The file name is the post’s slug. ${problem}` } : { name, post };
    } catch (err) { return { name, error: err.message }; }
  }) }),
  updated: ({ post, live }) => ({ updated: updatedFor(post, live) }),
};

// One at a time, so that what is on screen is always the latest text.
let queue = Promise.resolve();
addEventListener('message', event => {
  if (event.source !== parent || !PARENTS.includes(event.origin) || !Object.hasOwn(actions, event.data?.type)) return;
  const { id, type, ...rest } = event.data;
  queue = queue.then(async () => {
    let answer;
    try { answer = await actions[type](rest); } catch (err) { answer = { failed: err.message }; }
    parent.postMessage({ type: 'answer', id, ...answer }, event.origin);
  });
});
// Links work inside the post; following one would leave the preview.
addEventListener('click', event => { const a = event.target.closest?.('a'); if (a && !a.getAttribute('href')?.startsWith('#')) event.preventDefault(); });

if (parent !== window) {
  const products = Object.entries(PRODUCTS).map(([id, p]) => ({ id, name: p.name, url: p.url }));
  for (const origin of PARENTS) parent.postMessage({ type: 'ready', products, fields: FIELDS }, origin);
}
