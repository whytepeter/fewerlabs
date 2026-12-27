/**
 * Answers blog addresses that have no page: a permanent redirect when the post moved, the 404 page otherwise.
 * vercel.json sends only those here. The list of moves is made by the site build, so it always matches the pages.
 */
export default async function moved(req, res) {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const slug = url.searchParams.get('slug') ?? '';
  const site = process.env.CMS_EMULATORS ? 'http://localhost:5197' : url.origin;
  const get = path => fetch(site + path).catch(() => null);
  const list = await get('/blog/moved.json');
  // Without the list we can't tell a moved post from a missing one, and Google drops pages that answer 404.
  if (!list?.ok) return res.writeHead(503, { 'retry-after': '60' }).end('Try again in a minute.');
  const moves = await list.json();
  if (Object.hasOwn(moves, slug)) return res.writeHead(308, { location: `/blog/${moves[slug]}`, 'cache-control': 'public, max-age=0, s-maxage=300' }).end();
  const page = await get('/404.html');
  res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(page?.ok ? await page.text() : 'Page not found');
}
