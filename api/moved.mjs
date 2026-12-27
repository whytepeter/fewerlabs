/**
 * Answers blog addresses that have no page: a permanent redirect when the post moved, the 404 page otherwise.
 * vercel.json sends only those here, and packs both files in with the function (includeFiles), so they always match the pages.
 */
import { readFile } from 'node:fs/promises';

const built = path => readFile(new URL(`../dist/${path}`, import.meta.url), 'utf8');

export default async function moved(req, res) {
  const slug = new URL(req.url, 'https://fewerlabs.dev').searchParams.get('slug') ?? '';
  let moves, page;
  try {
    moves = JSON.parse(await built('blog/moved.json'));
    page = await built('404.html');
  } catch (err) {
    // Without the list we can't tell a moved post from a missing one, and Google drops pages that answer 404.
    console.error(err);
    return res.writeHead(503, { 'retry-after': '60' }).end('Try again in a minute.');
  }
  if (Object.hasOwn(moves, slug)) return res.writeHead(308, { location: `/blog/${moves[slug]}`, 'cache-control': 'public, max-age=0, s-maxage=300' }).end();
  res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(page);
}
