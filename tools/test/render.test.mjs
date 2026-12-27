import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { check, feed, frameOf, parse, picturesOf, postPage, sitemap, slugProblem } from '../render.mjs';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const frame = frameOf(read('index.html'));
const post = parse('a-test', '---\ntitle: A "test": <b>\ndescription: For tests\ndate: 2027-01-05\nproduct: draw-am\n---\n\nHello\n\n## Part one\n');

test('reads front matter, with colons in a value and Windows line ends', () => {
  assert.equal(post.title, 'A "test": <b>');
  assert.equal(post.updated, '');
  assert.equal(parse('x', '---\r\ntitle: T\r\ndraft: true\r\n---\r\nBody').draft, true);
  assert.throws(() => parse('x', 'no front matter'), /front matter/);
});

test('a post page is complete and carries its search tags', () => {
  const html = postPage(post, [post], frame);
  assert.match(html, /<title>A &quot;test&quot;: &lt;b&gt;<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/fewerlabs\.dev\/blog\/a-test" \/>/);
  assert.match(html, /<meta property="og:image" content="https:\/\/fewerlabs\.dev\/og\.png" \/>/);
  assert.match(html, /<h2 id="part-one">Part one<\/h2>/);
  assert.match(html, /Play Draw Am/);
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data['@graph'][0]['@type'], 'BlogPosting');
  assert.equal(data['@graph'][0].headline, post.title);
});

test('the feed and sitemap list the post and never the admin', () => {
  assert.match(feed([post]), /<guid>https:\/\/fewerlabs\.dev\/blog\/a-test<\/guid>/);
  const map = sitemap([post], read('sitemap.xml'));
  assert.match(map, /blog\/a-test<\/loc>\s*<lastmod>2027-01-05/);
  assert.doesNotMatch(map, /admin/);
});

test('check() stops a broken post and only warns about long text', () => {
  assert.deepEqual(check(post), { errors: [], warnings: [] });
  const errors = p => check({ ...post, ...p }).errors.length;
  assert.equal(errors({ title: '' }), 1);
  assert.equal(errors({ date: '2027-02-31' }), 1);
  assert.equal(errors({ updated: '2026-01-01' }), 1);
  assert.equal(errors({ product: 'constructor' }), 1);
  assert.equal(errors({ image: '/../secret.png' }), 1);
  assert.equal(errors({ image: 'https://elsewhere.example/a.png' }), 1);
  assert.equal(errors({ body: '# Top' }), 1);
  assert.equal(errors({ body: '```\n# a comment\n```' }), 0);
  assert.equal(check({ ...post, title: 'x'.repeat(61) }).warnings.length, 1);
});

test('addresses', () => {
  assert.equal(slugProblem('charades-words-2027'), '');
  for (const bad of ['', 'Caps', 'a--b', '-a', 'a b', 'index', 'a'.repeat(101)]) assert.notEqual(slugProblem(bad), '');
});

test('finds uploaded pictures once each', () => {
  assert.deepEqual(picturesOf({ image: '/blog/img/a.jpg', body: '![x](/blog/img/b-1.webp) ![x](/blog/img/a.jpg) ![x](/art/c.webp)' }), ['a.jpg', 'b-1.webp']);
});
