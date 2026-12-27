/** Collects the published posts and their pictures, from Firebase once it is set up and from blog/posts/ before that. */
import { readdir, readFile } from 'node:fs/promises';
import { FIELDS, PICTURES, parse, picturesOf } from './render.mjs';

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).pathname} answered ${res.status}`);
  return res;
}

export async function filePosts(root) {
  const dir = new URL('blog/posts/', root);
  const names = await readdir(dir).catch(err => { if (err.code === 'ENOENT') return []; throw err; });
  return Promise.all(names.filter(f => f.endsWith('.md')).map(async f => parse(f.slice(0, -3), await readFile(new URL(f, dir), 'utf8'))));
}

/** Reads `published`, which anyone may read, so the build needs no secret. */
export async function cmsPosts(cms) {
  const base = `${cms.emulators?.firestore ?? 'https://firestore.googleapis.com'}/v1/projects/${cms.projectId}/databases/(default)/documents/published`;
  const posts = [];
  let page = '';
  do {
    const reply = await (await get(`${base}?pageSize=100&key=${cms.apiKey}${page && `&pageToken=${encodeURIComponent(page)}`}`)).json();
    for (const doc of reply.documents ?? []) {
      const field = k => doc.fields[k]?.stringValue ?? '';
      posts.push({ slug: doc.name.split('/').at(-1), ...Object.fromEntries(FIELDS.map(k => [k, field(k)])), version: field('version') });
    }
    page = reply.nextPageToken ?? '';
  } while (page);
  return posts;
}

/** Every uploaded picture the posts use, as [address on the site, bytes]. */
export async function cmsPictures(cms, posts) {
  const base = `${cms.emulators?.storage ?? 'https://firebasestorage.googleapis.com'}/v0/b/${cms.storageBucket}/o/`;
  return Promise.all([...new Set(posts.flatMap(picturesOf))].map(async name =>
    [PICTURES + name, new Uint8Array(await (await get(`${base}${encodeURIComponent(`blog/img/${name}`)}?alt=media`)).arrayBuffer())]));
}
