import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, hasPhrase, outline, sitePath, updatedFor } from '../seo.mjs';

const good = {
  slug: 'test-phrase-words', phrase: 'test phrase words', title: 'Test phrase words for checking the editor', product: 'draw-am', image: '', cover: 'one, two, three, four', date: '2027-01-05', updated: '',
  description: 'A throwaway description that is long enough to pass the check on its length here.',
  body: 'These test phrase words are [in Draw Am](https://www.drawam.app/) and [here](/blog/other).\n\n## One\n\n### Two\n\n![A cat](/art/a.webp)\n',
};
const exists = p => ['/blog/other', '/about'].includes(p);
const failing = (more = {}) => advice({ ...good, ...more }, exists).filter(i => !i.ok).map(i => i.text);

test('a good post passes everything', () => assert.deepEqual(failing(), []));
test('each problem is named', () => {
  const one = (more, words) => { const f = failing(more); assert.equal(f.length, 1, f.join('|')); assert.match(f[0], words); };
  one({ phrase: '' }, /search phrase/);
  one({ cover: 'one, two' }, /cover/);
  one({ slug: 'something-else' }, /address/);
  one({ title: 'Test phrase words' }, /30 and 60/);
  one({ description: 'Short' }, /description/);
  one({ body: good.body.replace('## One', '# One\n\n## One') }, /only top heading/);
  one({ body: good.body.replace('## One\n\n', '') }, /skip/);
  one({ body: good.body.replace('A cat', '') }, /Describe/);
  one({ body: `${good.body}\n<img src="/art/b.webp">` }, /Describe/);
  one({ body: good.body.replace('www.drawam.app', 'example.com') }, /Draw Am/);
  one({ body: good.body.replace('/blog/other', '/about') }, /another post/);
  one({ body: `${good.body}\n[x](https://fewerlabs.dev/nope#part)` }, /\/nope/);
});
test('phrases match whole words, in any order, without accents', () => {
  assert.ok(hasPhrase('Words for Nigerian charades', 'nigerian charades words'));
  assert.ok(hasPhrase('Èkó games', 'eko games'));
  assert.ok(!hasPhrase('crosswords', 'words'));
});
test('links inside code do not count', () => assert.deepEqual(outline('```\n[x](/nope)\n```').links, []));
test('site paths', () => {
  assert.equal(sitePath('https://fewerlabs.dev/about/?a=1'), '/about');
  assert.equal(sitePath('/#games'), '/');
  assert.equal(sitePath('//elsewhere.example/a'), '');
  assert.equal(sitePath('https://ripple.fewerlabs.dev/'), '');
});
test('the updated date moves only when the content does', () => {
  const live = { ...good, updated: '2027-01-07' };
  assert.equal(updatedFor({ ...good, body: `${good.body}\n\n` }, live, '2027-02-01'), '2027-01-07');
  assert.equal(updatedFor({ ...good, product: 'ripple' }, live, '2027-02-01'), '2027-01-07');
  assert.equal(updatedFor({ ...good, body: 'New' }, live, '2027-02-01'), '2027-02-01');
  assert.equal(updatedFor(good, undefined, '2027-02-01'), '');
});
