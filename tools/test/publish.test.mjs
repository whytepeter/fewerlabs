/** From Firebase to finished pages, on the emulators: publish, move to a new address, unpublish. Run with `npm run test:publish`. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const SITE = 'http://localhost:5197', DB = 'http://127.0.0.1:8180/v1/projects/demo-fewerlabs-blog/databases/(default)/documents';
const owner = { authorization: 'Bearer owner' }; // skips the rules, on the emulator only
const fields = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, stringValue]) => [k, { stringValue }])) });
const put = async (path, o) => assert.ok((await fetch(`${DB}/${path}`, { method: 'PATCH', headers: { ...owner, 'content-type': 'application/json' }, body: JSON.stringify(fields(o)) })).ok);
const drop = path => fetch(`${DB}/${path}`, { method: 'DELETE', headers: owner });
const page = async path => { const r = await fetch(SITE + path, { redirect: 'manual' }); return { status: r.status, to: r.headers.get('location'), robots: r.headers.get('x-robots-tag'), text: await r.text() }; };
const until = async ok => { for (let i = 0; i < 60; i++) { try { if (await ok()) return; } catch { /* not up yet */ } await sleep(500); } assert.fail('the site did not update in 30 seconds'); };
const deploy = async ok => { await fetch(`${SITE}/deploy`, { method: 'POST' }); await until(async () => ok(JSON.parse((await page('/blog/live.json')).text))); };

const post = { title: 'Throwaway test post, not for publishing', description: 'Only for the tests.', date: '2027-01-05', updated: '', product: 'draw-am', image: '', imageAlt: '', phrase: '', cover: '', generator: '',
  body: 'Hello\n\n![A test](/blog/img/test.png)\n', version: 'one' };
let server;
before(async () => {
  server = spawn(process.execPath, [new URL('../dev.mjs', import.meta.url).pathname], { stdio: ['ignore', 'ignore', 'inherit'] });
  await until(async () => (await page('/')).status === 200);
  const body = Buffer.concat([
    Buffer.from(`--x\r\ncontent-type: application/json\r\n\r\n${JSON.stringify({ name: 'blog/img/test.png', contentType: 'image/png', metadata: { published: 'true' } })}\r\n--x\r\ncontent-type: image/png\r\n\r\n`),
    readFileSync(new URL('../../icon-192.png', import.meta.url)), Buffer.from('\r\n--x--')]);
  const up = await fetch('http://127.0.0.1:9299/v0/b/demo-fewerlabs-blog.appspot.com/o?name=blog%2Fimg%2Ftest.png', { method: 'POST', headers: { ...owner, 'content-type': 'multipart/related; boundary=x', 'x-goog-upload-protocol': 'multipart' }, body });
  assert.ok(up.ok, await up.text());
});
after(() => server.kill());

test('publishing puts a finished page, its picture, the feed and the sitemap on the site', async () => {
  await put('published/a-test', post);
  await put('posts/a-draft', { ...post, title: 'A secret draft' });
  await deploy(live => live['a-test'] === 'one');
  const { status, text } = await page('/blog/a-test');
  assert.equal(status, 200);
  assert.match(text, /<title>Throwaway test post/);
  assert.match(text, /<link rel="canonical" href="https:\/\/fewerlabs\.dev\/blog\/a-test"/);
  assert.match(text, /<img src="\/blog\/img\/test\.png" alt="A test" width="192" height="192"/);
  assert.equal((await page('/blog/img/test.png')).status, 200);
  for (const path of ['/sitemap.xml', '/blog/feed.xml', '/blog', '/']) {
    const all = (await page(path)).text;
    assert.match(all, /\/blog\/a-test/, path);
    assert.doesNotMatch(all, /secret draft|a-draft|blog-preview/, path);
  }
  assert.match(text, /<img src="\/art\/covers\/a-test\.jpg"/);
  assert.equal((await page('/art/covers/a-test-640.webp')).status, 200);
  assert.equal((await page('/blog-preview')).robots, 'noindex, nofollow');
});

test('a changed address sends readers on for good, even after two moves', async () => {
  await put('published/newer', { ...post, version: 'two' });
  await drop('published/a-test');
  await put('redirects/a-test', { to: 'new' });
  await put('redirects/new', { to: 'newer' });
  await deploy(live => live.newer === 'two');
  for (const old of ['a-test', 'new']) {
    const { status, to } = await page(`/blog/${old}`);
    assert.deepEqual([status, to], [308, '/blog/newer']);
  }
  assert.doesNotMatch((await page('/sitemap.xml')).text, /a-test/);
});

test('an unpublished post leaves the site, the sitemap and the feed', async () => {
  await drop('published/newer');
  await deploy(live => !live.newer);
  for (const path of ['/blog/newer', '/blog/a-test']) {
    const { status, text } = await page(path);
    assert.equal(status, 404);
    assert.match(text, /Page not found/);
  }
  for (const path of ['/sitemap.xml', '/blog/feed.xml']) assert.doesNotMatch((await page(path)).text, /newer/);
});
