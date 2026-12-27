/**
 * Builds the whole site into dist/: the plain files as they are, the blog's pages, feed and sitemap, and the preview page.
 * Vercel runs this on every deploy. Any problem stops it, and Vercel then keeps the last good site up.
 */
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { build as bundle } from 'esbuild';
import { cms } from './config.mjs';
import { imageSize } from 'image-size';
import { cmsMoves, cmsPictures, cmsPosts, filePosts } from './posts.mjs';
import { blogPage, check, feed, frameOf, homePage, coverWords, imagesOf, missingPage, newestFirst, postPage, present, PRODUCTS, sitemap } from './render.mjs';
import { advice } from './seo.mjs';
import { cover } from './covers.mjs';

const root = new URL('../', import.meta.url);
const next = new URL('dist.next/', root);
// Everything else at the top of the repo is published, so keep private folders in this list.
const PRIVATE = ['api', 'blog', 'dist', 'dist.next', 'firebase', 'scene', 'tools', 'node_modules', 'preview', 'README.md', 'sitemap.xml', 'vercel.json'];

// The only pages that may show the preview. Keep frame-ancestors in vercel.json the same.
const ADMINS = ['https://admin.drawam.app', 'https://admin-staging.drawam.app'];

const read = p => readFile(new URL(p, root), 'utf8');
const write = async (p, data) => {
  const to = new URL(`.${p}`, next);
  await mkdir(new URL('./', to), { recursive: true });
  await writeFile(to, data);
};

async function build() {
  const files = await filePosts(root);
  let posts = files.filter(p => !p.draft);
  if (cms) {
    posts = await cmsPosts(cms);
    const left = files.filter(p => !p.draft && !posts.some(o => o.slug === p.slug)).map(p => `blog/posts/${p.slug}.md`);
    // Going ahead would quietly take these pages off the site. On the emulators there is no site to lose them from.
    if (left.length && !cms.emulators) throw new Error(`these posts are in the repo but not published in the CMS: ${left.join(', ')}. Import and publish them there, or delete the files.`);
  }
  posts = newestFirst(posts);
  const moves = cms ? await cmsMoves(cms, posts) : {};

  await rm(next, { recursive: true, force: true });
  await mkdir(next);
  for (const name of await readdir(root))
    if (!name.startsWith('.') && !PRIVATE.includes(name)) await cp(new URL(name, root), new URL(name, next), { recursive: true });

  if (cms) for (const [path, bytes] of await cmsPictures(cms, posts)) await write(path, bytes);
  const sizes = new Map();
  const isFile = path => path.startsWith('/') && !path.includes('..') && existsSync(new URL(`.${path}`, next));
  const measure = async src => {
    if (sizes.has(src)) return sizes.get(src);
    const { width, height } = imageSize(await readFile(new URL(`.${src}`, next)));
    sizes.set(src, { width, height });
    return sizes.get(src);
  };
  await measure('/og.png');
  for (const p of posts) {
    const errors = check(p);
    for (const src of [...imagesOf(p), ...(p.image ? [p.image] : [])])
      if (isFile(src)) await measure(src); else errors.push(`The picture ${src} is not on this site.`);
    const exists = path => ['/', '/blog'].includes(path) || posts.some(o => `/blog/${o.slug}` === path)
      || Object.hasOwn(moves, path.replace('/blog/', '')) || (/\.\w+$/.test(path) && isFile(path)) || path === '/blog/feed.xml' || isFile(`${path}.html`);
    for (const { ok, text, must } of advice(p, exists)) {
      if (ok) continue;
      // Taking one post down must not be blocked by an old link to it, so with the CMS this is only a warning.
      if (must && !cms) errors.push(text); else console.warn(`site: ${p.slug}: ${text}`);
    }
    if (errors.length) throw new Error(`${p.slug}: ${errors.join(' ')}`);
  }

  posts = await Promise.all(posts.map(async p => {
    if (p.image) return present(p, { picture: p.image, size: sizes.get(p.image) });
    const product = PRODUCTS[p.product], words = coverWords(p);
    const drawn = await cover({ words, art: product?.art && await readFile(new URL(`.${product.art}`, next)), name: product?.name || 'Fewer Labs' });
    const at = `/art/covers/${p.slug}`;
    await Promise.all([write(`${at}.jpg`, drawn.share), write(`${at}-640.webp`, drawn.small), write(`${at}-1200.webp`, drawn.large)]);
    return present(p, { picture: `${at}.jpg`, small: `${at}-640.webp`, large: `${at}-1200.webp`, size: await measure(`${at}.jpg`) });
  }));

  const home = await read('index.html');
  const site = { frame: frameOf(home), sizeOf: src => sizes.get(src) };
  for (const p of posts) await write(`/blog/${p.slug}.html`, postPage(p, posts, site));
  await write('/index.html', homePage(home, posts));
  await write('/404.html', missingPage(site));
  await write('/blog/index.html', blogPage(posts, site));
  await write('/blog/feed.xml', feed(posts));
  await write('/blog/moved.json', JSON.stringify(moves)); // read by api/moved.mjs
  await write('/sitemap.xml', sitemap(posts, await read('sitemap.xml')));

  // The CMS, in the Draw Am admin, reads this to tell when a change has reached the site.
  if (cms) await write('/blog/live.json', JSON.stringify(Object.fromEntries(posts.map(p => [p.slug, p.version]))));

  // The page the CMS shows in a frame to preview a post. It uses the same code as the pages above.
  await write('/blog-preview/index.html', await read('preview/index.html'));
  await write('/blog-preview/anybody-cover.ttf', await readFile(new URL('tools/anybody-cover.ttf', root)));
  const nodePaths = [new URL('tools/node_modules', root).pathname];
  await bundle({ entryPoints: [new URL('preview/preview.js', root).pathname], outfile: new URL('blog-preview/preview.js', next).pathname,
    bundle: true, minify: true, format: 'esm', target: 'es2022', logLevel: 'warning', nodePaths,
    define: { PARENTS: JSON.stringify(process.env.CMS_EMULATORS ? ['http://localhost:5174', 'http://localhost:5185'] : ADMINS) } });

  await rm(new URL('dist/', root), { recursive: true, force: true });
  await rename(next, new URL('dist/', root));
  console.log(`site: ${posts.length} posts from ${cms ? cms.projectId : 'blog/posts/'}`);
}

try {
  await build();
} catch (err) {
  await rm(next, { recursive: true, force: true });
  console.error(`site: ${err.message}${err.cause ? ` (${err.cause.message || err.cause.code})` : ''}`);
  process.exit(1);
}
