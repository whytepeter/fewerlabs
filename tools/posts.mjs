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

/** All of a collection anyone may read, as { id, text fields }, so the build needs no secret. */
async function list(cms, collection) {
  const base = `${cms.emulators?.firestore ?? 'https://firestore.googleapis.com'}/v1/projects/${cms.projectId}/databases/(default)/documents/${collection}`;
  const docs = [];
  let page = '';
  do {
    const reply = await (await get(`${base}?pageSize=100&key=${cms.apiKey}${page && `&pageToken=${encodeURIComponent(page)}`}`)).json();
    for (const doc of reply.documents ?? []) docs.push({ id: doc.name.split('/').at(-1), field: k => doc.fields?.[k]?.stringValue ?? '' });
    page = reply.nextPageToken ?? '';
  } while (page);
  return docs;
}

export const cmsPosts = async cms => (await list(cms, 'published')).map(({ id, field }) =>
  ({ slug: id, ...Object.fromEntries(FIELDS.map(k => [k, field(k)])), version: field('version') }));

/** Old addresses and where each post is now, following posts that moved more than once. */
export async function cmsMoves(cms, posts) {
  const to = new Map((await list(cms, 'redirects')).map(({ id, field }) => [id, field('to')]));
  const live = new Set(posts.map(p => p.slug));
  const moves = {};
  for (const from of to.keys()) {
    let slug = from;
    for (const seen = new Set(); !live.has(slug) && to.has(slug) && !seen.has(slug); slug = to.get(slug)) seen.add(slug);
    if (slug !== from && live.has(slug)) moves[from] = slug;
  }
  return moves;
}

/** Every uploaded picture the posts use, as [address on the site, bytes]. */
export async function cmsPictures(cms, posts) {
  const base = `${cms.emulators?.storage ?? 'https://firebasestorage.googleapis.com'}/v0/b/${cms.storageBucket}/o/`;
  return Promise.all([...new Set(posts.flatMap(picturesOf))].map(async name =>
    [PICTURES + name, new Uint8Array(await (await get(`${base}${encodeURIComponent(`blog/img/${name}`)}?alt=media`)).arrayBuffer())]));
}
