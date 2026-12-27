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

test('a YouTube link on its own line is the video; anywhere else it stays a link', () => {
  const page = body => postPage({ ...post, body }, [post], site).match(/<article class="post"[\s\S]*?<\/article>/)[0];
  for (const link of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42', 'https://youtu.be/dQw4w9WgXcQ', 'https://youtube.com/shorts/dQw4w9WgXcQ'])
    assert.match(page(`Hi\n\n${link}\n\nBye`), /<div class="video"><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?rel=0" title="YouTube video" loading="lazy"/);
  for (const text of ['See https://youtu.be/dQw4w9WgXcQ', '[this](https://youtu.be/dQw4w9WgXcQ)', 'https://youtu.be.example.com/dQw4w9WgXcQ', 'https://youtu.be/short'])
    assert.doesNotMatch(page(text), /<iframe/);
});

test('notes, tips and warnings are boxes; other quotes stay quotes', () => {
  const page = body => postPage({ ...post, body }, [post], site);
  assert.match(page('> [!TIP]\n>\n> Use **two**\n>\n> - or three'), /<div class="callout tip" role="note"><p class="callout-name">Tip<\/p>\n<p>Use <strong>two<\/strong><\/p>\n<ul>/);
  assert.match(page('> [!NOTE]\n> Same line'), /Note<\/p>\n<p>Same line<\/p>/);
  assert.match(page('> Just said'), /<blockquote>\n<p>Just said<\/p>/);
});

test('the word generator goes above the first section and needs a word list', () => {
  const list = Array.from({ length: 8 }, (_, i) => `- word ${i}`).join('\n');
  const made = { ...post, generator: 'true', body: `Hi\n\n## Food\n\n${list}` };
  assert.deepEqual(check(made), []);
  assert.match(postPage(made, [made], site), /<section class="gen"[\s\S]*DOMContentLoaded[\s\S]*<h2 id="food">/);
  assert.match(check({ ...made, body: 'Hi\n\n## Food\n\n- one' })[0], /word generator needs/);
  assert.match(check({ ...made, body: list })[0], /word generator needs/);
});

test('links to our games say which post they are in', () => {
  const html = postPage({ ...post, body: '[Play](https://www.drawam.app/daily) [out](https://example.com/)' }, [post], site);
  assert.match(html, /href="https:\/\/www\.drawam\.app\/daily\?utm_source=fewerlabs&amp;utm_medium=blog&amp;utm_campaign=a-test"/);
  assert.match(html, /href="https:\/\/example\.com\/"/);
});

test('a chat block can be copied and sent, and an answers block starts closed', () => {
  const html = postPage({ ...post, body: '```chat\nPick <1> & go 😈\n```\n\n```answers\n1. Yes\n```\n\n```js\nx\n```' }, [post], site);
  assert.match(html, /<p class="msg">Pick &lt;1&gt; &amp; go 😈<\/p>/);
  assert.match(html, /wa\.me\/\?text=Pick%20%3C1%3E%20%26%20go%20%F0%9F%98%88"/);
  assert.match(html, /<details class="chat"><summary>Show the answers/);
  assert.match(html, /<script>\(function runCopying/);
  assert.match(html, /<code class="language-js">/);
});
