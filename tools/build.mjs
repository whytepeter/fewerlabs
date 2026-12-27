/**
 * Builds the whole site into dist/: the plain files as they are, the blog's pages, feed and sitemap, and the admin.
 * Vercel runs this on every deploy. Any problem stops it, and Vercel then keeps the last good site up.
 */
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { build as bundle } from 'esbuild';
import { cms } from './config.mjs';
import { imageSize } from 'image-size';
import { cmsMoves, cmsPictures, cmsPosts, filePosts } from './posts.mjs';
import { blogPage, check, feed, frameOf, homePage, imagesOf, missingPage, newestFirst, postPage, sitemap } from './render.mjs';
import { advice } from './seo.mjs';

const root = new URL('../', import.meta.url);
const next = new URL('dist.next/', root);
// Everything else at the top of the repo is published, so keep private folders in this list.
const PRIVATE = ['admin', 'api', 'blog', 'dist', 'dist.next', 'firebase', 'scene', 'tools', 'node_modules', 'README.md', 'sitemap.xml', 'vercel.json'];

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
    // Going ahead would quietly take these pages off the site.
    if (left.length) throw new Error(`these posts are in the repo but not published in the admin: ${left.join(', ')}. Import and publish them there, or delete the files.`);
  }
  posts = newestFirst(posts);
  const moves = cms ? await cmsMoves(cms, posts) : {};

  await rm(next, { recursive: true, force: true });
  await mkdir(next);
  for (const name of await readdir(root))
    if (!name.startsWith('.') && !PRIVATE.includes(name)) await cp(new URL(name, root), new URL(name, next), { recursive: true });

  if (cms) for (const [path, bytes] of await cmsPictures(cms, posts)) await write(path, bytes);
  const sizes = new Map();
  const isFile = path => existsSync(new URL(`.${path}`, next));
  for (const p of posts) {
    const errors = check(p);
    for (const src of imagesOf(p)) {
      if (sizes.has(src)) continue;
      if (!src.startsWith('/') || src.includes('..') || !isFile(src)) { errors.push(`The picture ${src} is not on this site.`); continue; }
      const { width, height } = imageSize(await readFile(new URL(`.${src}`, next)));
      sizes.set(src, { width, height });
    }
    const exists = path => path === '/' || path === '/blog' || path === '/blog/feed.xml' || posts.some(o => `/blog/${o.slug}` === path)
      || Object.hasOwn(moves, path.replace('/blog/', '')) || (isFile(path) && /\.\w+$/.test(path)) || isFile(`${path}.html`);
    for (const { ok, text, must } of advice(p, exists)) {
      if (ok) continue;
      // Taking one post down must not be blocked by an old link to it, so with the admin this is only a warning.
      if (must && !cms) errors.push(text); else console.warn(`site: ${p.slug}: ${text}`);
    }
    if (errors.length) throw new Error(`${p.slug}: ${errors.join(' ')}`);
  }
  if (!sizes.has('/og.png')) { const { width, height } = imageSize(await readFile(new URL('og.png', root))); sizes.set('/og.png', { width, height }); }

  const home = await read('index.html');
  const site = { frame: frameOf(home), sizeOf: src => sizes.get(src) };
  for (const p of posts) await write(`/blog/${p.slug}.html`, postPage(p, posts, site));
  await write('/index.html', homePage(home, posts));
  await write('/404.html', missingPage(site));
  await write('/blog/index.html', blogPage(posts, site));
  await write('/blog/feed.xml', feed(posts));
  await write('/blog/moved.json', JSON.stringify(moves)); // read by api/moved.mjs
  await write('/sitemap.xml', sitemap(posts, await read('sitemap.xml')));

  if (cms) {
    // The admin reads this to tell when a change has reached the site.
    await write('/blog/live.json', JSON.stringify(Object.fromEntries(posts.map(p => [p.slug, p.version]))));
    await write('/admin/index.html', await read('admin/index.html'));
    await write('/admin/admin.css', await read('admin/admin.css'));
    await bundle({
      entryPoints: [new URL('admin/main.js', root).pathname], outfile: new URL('admin/admin.js', next).pathname,
      bundle: true, minify: true, format: 'esm', target: 'es2022', logLevel: 'warning',
      nodePaths: [new URL('tools/node_modules', root).pathname], define: { CMS: JSON.stringify(cms) },
    });
  }

  await rm(new URL('dist/', root), { recursive: true, force: true });
  await rename(next, new URL('dist/', root));
  console.log(`site: ${posts.length} posts from ${cms ? cms.projectId : 'blog/posts/'}${cms ? ', with the admin' : ''}`);
}

try {
  await build();
} catch (err) {
  await rm(next, { recursive: true, force: true });
  console.error(`site: ${err.message}${err.cause ? ` (${err.cause.message || err.cause.code})` : ''}`);
  process.exit(1);
}
