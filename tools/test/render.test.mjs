import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check, feed, frameOf, parse, picturesOf, postPage, present, sitemap, slugProblem } from '../render.mjs';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const site = { frame: frameOf(read('index.html')), sizeOf: () => ({ width: 12, height: 34 }) };
const written = parse('a-test', '---\ntitle: A "test": <b>\ndescription: For tests\ndate: 2027-01-05\nproduct: draw-am\n---\n\nHello\n\n## Part one\n');
const post = { ...written, ...present(written, { picture: '/art/covers/a-test.jpg', size: { width: 12, height: 34 } }) };

test('reads front matter, with colons in a value and Windows line ends', () => {
  assert.equal(post.title, 'A "test": <b>');
  assert.equal(written.updated, '');
  assert.equal(parse('x', '---\r\ntitle: T\r\ndraft: true\r\n---\r\nBody').draft, true);
  assert.throws(() => parse('x', 'no front matter'), /front matter/);
});

test('a post page is complete and carries its search tags', () => {
  const html = postPage(post, [post], site);
  assert.match(html, /<title>A &quot;test&quot;: &lt;b&gt;<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/fewerlabs\.dev\/blog\/a-test" \/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/fewerlabs\.dev\/art\/covers\/a-test\.jpg" \/>/);
  assert.match(html, /<meta property="og:image:width" content="12" \/>/);
  assert.match(html, /<h2 id="part-one">Part one<\/h2>/);
  assert.match(html, /Play Draw Am/);
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data['@graph'][0]['@type'], 'BlogPosting');
  assert.equal(data['@graph'][0].headline, post.title);
});

test('the feed and sitemap list the post and never the preview', () => {
  assert.match(feed([post]), /<guid>https:\/\/fewerlabs\.dev\/blog\/a-test<\/guid>/);
  const map = sitemap([post], read('sitemap.xml'));
  assert.match(map, /blog\/a-test<\/loc>\s*<lastmod>2027-01-05/);
  assert.doesNotMatch(map, /preview/);
});

test('check() stops a broken post', () => {
  assert.deepEqual(check(post), []);
  const errors = p => check({ ...post, ...p }).length;
  assert.equal(errors({ title: '' }), 1);
  assert.equal(errors({ date: '2027-02-31' }), 1);
  assert.equal(errors({ updated: '2026-01-01' }), 1);
  assert.equal(errors({ product: 'constructor' }), 1);
  assert.equal(errors({ image: '/../secret.png' }), 1);
  assert.equal(errors({ image: 'https://elsewhere.example/a.png' }), 1);
});

test('addresses', () => {
  assert.equal(slugProblem('charades-words-2027'), '');
  for (const bad of ['', 'Caps', 'a--b', '-a', 'a b', 'index', 'a'.repeat(101)]) assert.notEqual(slugProblem(bad), '');
});

test('finds uploaded pictures once each', () => {
  assert.deepEqual(picturesOf({ image: '/blog/img/a.jpg', body: '![x](/blog/img/b-1.webp) ![x](/blog/img/a.jpg) ![x](/art/c.webp)' }), ['a.jpg', 'b-1.webp']);
});
