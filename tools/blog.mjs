/**
 * Builds the blog: blog/posts/<slug>.md -> blog/<slug>.html, plus blog/index.html, blog/feed.xml and
 * sitemap.xml. Run `npm run blog` in tools/ after changing a post, then commit what it writes.
 * The header logo and the footer come from index.html, so the blog always matches the homepage.
 */
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { marked } from 'marked';

const SITE = 'https://fewerlabs.dev';
const root = new URL('../', import.meta.url);
const read = p => readFile(new URL(p, root), 'utf8');
const write = (p, s) => writeFile(new URL(p, root), s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');
const fail = msg => { console.error(`blog: ${msg}`); process.exit(1); };

// What a post can promote, set with `product:` in its front matter.
const PRODUCTS = {
  'draw-am': { name: 'Draw Am', url: 'https://www.drawam.app/', art: '/art/draw-am.webp', line: 'Draw and guess with your friends. Share a link and start; there’s no sign-up.', cta: 'Play Draw Am' },
  'street-clash': { name: 'Street Clash', url: 'https://streetclash.fewerlabs.dev/', art: '/art/street-clash.webp', line: 'Jetpack gunfights on Lagos streets, with other players.', cta: 'Play Street Clash' },
  'deep-dive': { name: 'Deep Dive', url: 'https://deepdive.fewerlabs.dev/', art: '/media/deep-dive.webp', line: 'Dive a darkening trench with one button.', cta: 'Play Deep Dive' },
  ripple: { name: 'Ripple', url: 'https://ripple.fewerlabs.dev/', art: '/media/ripple.webp', line: 'Tap ripples to push paper boats home. A calm puzzle.', cta: 'Play Ripple' },
  maskbound: { name: 'Maskbound', url: 'https://opengame.io/g/m44ptdarj9', art: '/media/maskbound.webp', line: 'A 3D fighting game where every fighter wears a living spirit mask.', cta: 'Play Maskbound' },
  'air-riot': { name: 'Air Riot', url: 'https://opengame.io/g/hv7xgk8bdp', art: '/media/air-riot.webp', line: 'Race eleven junkyard aircraft while rockets fly.', cta: 'Play Air Riot' },
  helpwren: { name: 'Helpwren', url: 'https://helpwren.fewerlabs.dev/', line: 'Live chat, tickets and a help center you host yourself, with no per-seat pricing.', cta: 'See Helpwren' },
  docent: { name: 'Docent', url: 'https://github.com/whytepeter/docent', line: 'An AI guide to any codebase, citing the real code.', cta: 'See Docent on GitHub' },
  'v-tour-guide': { name: 'v-tour-guide', url: 'https://github.com/whytepeter/v-tour-guide', line: 'Product tours and onboarding for Vue 3 and Nuxt apps.', cta: 'See v-tour-guide on GitHub' },
  'r-tour-guide': { name: 'r-tour-guide', url: 'https://github.com/whytepeter/r-tour-guide', line: 'Product tours and onboarding for React and Next.js apps.', cta: 'See r-tour-guide on GitHub' },
};

function parse(slug, src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) fail(`${slug}.md needs front matter between --- lines`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  for (const k of ['title', 'description', 'date']) if (!meta[k]) fail(`${slug}.md has no "${k}"`);
  for (const k of ['date', 'updated']) if (meta[k] && !/^\d{4}-\d{2}-\d{2}$/.test(meta[k])) fail(`${slug}.md: ${k} must be YYYY-MM-DD`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(`${slug}.md: use lower-case words and hyphens in the file name`);
  if (meta.product && !PRODUCTS[meta.product]) fail(`${slug}.md: unknown product "${meta.product}"`);
  if (/^# /m.test(m[2])) fail(`${slug}.md: the title is the page's only top heading; start sections with ##`);
  if (meta.title.length > 60) console.warn(`blog: ${slug}: the title is ${meta.title.length} characters; Google cuts it at about 60`);
  if (meta.description.length > 160) console.warn(`blog: ${slug}: the description is ${meta.description.length} characters; Google cuts it at about 160`);
  return { slug, ...meta, updated: meta.updated || meta.date, body: m[2], draft: meta.draft === 'true' };
}

const idOf = text => text.toLowerCase().replace(/<[^>]+>|&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const renderer = {
  heading({ tokens, depth }) {
    const html = this.parser.parseInline(tokens);
    return `<h${depth} id="${idOf(html)}">${html}</h${depth}>\n`;
  },
};
marked.use({ renderer });

const niceDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const home = await read('index.html');
const logo = home.match(/  <svg width="0" height="0"[\s\S]*?<\/svg>\n/)?.[0] ?? fail('no logo symbol in index.html');
const footer = home.match(/  <footer>[\s\S]*?<\/footer>\n/)?.[0] ?? fail('no footer in index.html');

const shell = ({ path, title, description, image, type = 'website', extra = '', data, head, body }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${SITE}${path}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <meta name="theme-color" content="#2c68ee" />
  <meta name="color-scheme" content="light" />

  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="Fewer Labs" />
  <meta property="og:url" content="${SITE}${path}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${SITE}${image}" />
${extra}  <meta name="twitter:card" content="summary_large_image" />

  <link rel="icon" href="/fewerlabs-mark.svg" type="image/svg+xml" />
  <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="alternate" type="application/rss+xml" title="Fewer Labs blog" href="/blog/feed.xml" />
  <link rel="preload" href="/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/geist.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/site.css" />

  <script type="application/ld+json">
${json(data)}
  </script>
</head>
<body>
  <a class="skip" href="#doc">Skip to the content</a>
${logo}
  <header class="bar">
    <a href="/" aria-label="Fewer Labs, home"><svg class="logo" aria-hidden="true"><use href="#logo" /></svg></a>
    <nav aria-label="Main">
      <a href="/#games">Games</a>
      <a href="/#tools">Tools</a>
      <a href="/#studio">Studio</a>
      <a href="/blog">Blog</a>
    </nav>
  </header>

  <main id="doc">
    <div class="doc-head">
      <div class="doc-in">
${head}
      </div>
    </div>
    <div class="doc-body">
${body}
    </div>
  </main>

${footer}</body>
</html>
`;

const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Fewer Labs', url: `${SITE}/`, logo: `${SITE}/icon-512.png` };

const promo = p => `        <aside class="promo">
${p.art ? `          <img src="${p.art}" alt="" loading="lazy" />\n` : ''}          <div>
            <p class="promo-name">${p.name}</p>
            <p>${p.line}</p>
            <a class="btn solid" href="${p.url}">${p.cta}</a>
          </div>
        </aside>
`;
const card = p => `          <li><a href="/blog/${p.slug}">
            <strong>${esc(p.title)}</strong>
            <span>${esc(p.description)}</span>
            <time datetime="${p.date}">${niceDate(p.date)}</time>
          </a></li>
`;

const files = (await readdir(new URL('blog/posts/', root))).filter(f => f.endsWith('.md'));
const all = await Promise.all(files.map(async f => parse(f.slice(0, -3), (await read(`blog/posts/${f}`)).replace(/\r\n/g, '\n'))));
const posts = all.filter(p => !p.draft).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

// Remove pages whose post was deleted, renamed or turned back into a draft.
for (const f of await readdir(new URL('blog/', root)))
  if (f.endsWith('.html') && f !== 'index.html' && !posts.some(p => `${p.slug}.html` === f)) await rm(new URL(`blog/${f}`, root));

for (const p of posts) {
  const path = `/blog/${p.slug}`;
  const image = p.image || '/og.png';
  if (!existsSync(new URL(`.${image}`, root))) fail(`${p.slug}.md: ${image} does not exist`);
  const product = PRODUCTS[p.product];
  const more = posts.filter(o => o !== p).sort((a, b) => (b.product === p.product) - (a.product === p.product)).slice(0, 3);
  await write(`blog/${p.slug}.html`, shell({
    path, title: p.title, description: p.description, image, type: 'article',
    extra: `  <meta property="article:published_time" content="${p.date}" />\n  <meta property="article:modified_time" content="${p.updated}" />\n`,
    data: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'BlogPosting', headline: p.title, description: p.description, image: SITE + image, datePublished: p.date, dateModified: p.updated,
        mainEntityOfPage: SITE + path, author: org, publisher: { '@id': org['@id'] }, inLanguage: 'en',
        ...(product && { about: { '@type': 'Thing', name: product.name, url: product.url } }) },
      { '@type': 'BreadcrumbList', itemListElement: [['Home', `${SITE}/`], ['Blog', `${SITE}/blog`], [p.title, SITE + path]]
        .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ] },
    head: `        <p class="crumb"><a href="/blog">Blog</a></p>
        <h1>${esc(p.title)}</h1>
        <p><time datetime="${p.updated}">${p.updated === p.date ? '' : 'Updated '}${niceDate(p.updated)}</time></p>`,
    body: `      <article class="doc-in post">
${marked.parse(p.body)}${product ? promo(product) : ''}      </article>
${more.length ? `      <nav class="doc-in" aria-labelledby="more"><h2 id="more">Read next</h2>
        <ul class="posts">
${more.map(card).join('')}        </ul>
      </nav>
` : ''}`,
  }));
}

const blogLine = 'Word lists, game ideas and notes on the browser games and open-source tools we make at Fewer Labs.';
await write('blog/index.html', shell({
  path: '/blog', title: 'Blog | Fewer Labs', description: blogLine, image: '/og.png',
  data: { '@context': 'https://schema.org', '@type': 'Blog', name: 'Fewer Labs blog', url: `${SITE}/blog`, publisher: org,
    blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}`, datePublished: p.date })) },
  head: `        <h1>Blog</h1>\n        <p>${blogLine}</p>`,
  body: `      <div class="doc-in">
        <ul class="posts">
${posts.map(card).join('')}        </ul>
      </div>`,
}));

const rfc = d => new Date(`${d}T09:00:00Z`).toUTCString();
await write('blog/feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Fewer Labs blog</title>
    <link>${SITE}/blog</link>
    <atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml" />
    <description>${esc(blogLine)}</description>
    <language>en</language>
${posts.map(p => `    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE}/blog/${p.slug}</link>
      <guid>${SITE}/blog/${p.slug}</guid>
      <pubDate>${rfc(p.date)}</pubDate>
      <description>${esc(p.description)}</description>
    </item>
`).join('')}  </channel>
</rss>
`);

// The sitemap keeps the date each fixed page already has; edit those by hand when the page changes.
const old = await read('sitemap.xml');
const kept = path => old.match(new RegExp(`<loc>${SITE}${path}</loc>\\s*<lastmod>([^<]+)`))?.[1] ?? fail(`sitemap.xml has no date for ${path}`);
const pages = [...['/', '/about', '/contact', '/privacy'].map(p => [p, kept(p)]),
  ...(posts.length ? [['/blog', posts.map(p => p.updated).sort().at(-1)]] : []),
  ...posts.map(p => [`/blog/${p.slug}`, p.updated])];
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, d]) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${d}</lastmod>\n  </url>\n`).join('')}</urlset>
`);
console.log(`blog: ${posts.length} published, ${all.length - posts.length} draft`);
