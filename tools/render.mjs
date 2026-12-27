/**
 * Turns posts into pages. This is the only renderer: the site build and the admin's preview both use it,
 * so what you preview is what goes live. It runs in Node and in the browser, so keep file access out of it.
 */
import { Marked } from 'marked';

const SITE = 'https://fewerlabs.dev';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');
const need = (value, msg) => { if (value == null) throw new Error(msg); return value; };

// What a post can promote, set with `product:` in its front matter.
export const PRODUCTS = {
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

export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;
/** The fields a post has, besides its slug. All are strings; an unused one is ''. */
export const FIELDS = ['title', 'description', 'date', 'updated', 'product', 'image', 'body'];
/** Where pictures uploaded in the admin are served. The build copies them there from Firebase Storage. */
export const PICTURES = '/blog/img/';

const realDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

/** Why this can't be a post's address, or ''. */
export function slugProblem(slug) {
  if (!slug) return 'Add an address.';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Use lower-case words and numbers with single hyphens between them.';
  if (slug.length > 100) return 'Keep the address under 100 characters.';
  if (['index', 'feed', 'img', 'live', 'posts'].includes(slug)) return `The blog uses "${slug}" itself. Pick another address.`;
  return '';
}

/** What stops a post from being published, and what is only worth a look. */
export function check(p) {
  const errors = [], warnings = [];
  if (slugProblem(p.slug)) errors.push(slugProblem(p.slug));
  if (!p.title) errors.push('Add a title.');
  if (!p.description) errors.push('Add a description.');
  if (!realDate(p.date)) errors.push('Add a date, as YYYY-MM-DD.');
  if (p.updated && !realDate(p.updated)) errors.push('The updated date must be YYYY-MM-DD.');
  if (realDate(p.date) && realDate(p.updated) && p.updated < p.date) errors.push('The updated date is before the post\u2019s date.');
  if (!p.body.trim()) errors.push('Write the post.');
  if (p.product && !Object.hasOwn(PRODUCTS, p.product)) errors.push(`There is no product called "${p.product}".`);
  if (p.image && (!/^\/[\w./-]+\.(png|jpe?g|webp)$/.test(p.image) || p.image.includes('..'))) errors.push('The share picture must be a picture on this site, like /og.png.');
  if (/^# /m.test(p.body.replace(/^(```|~~~)[\s\S]*?^\1/gm, ''))) errors.push('The title is the page\u2019s only top heading. Start sections with ##.');
  if (p.title.length > TITLE_MAX) warnings.push(`The title is ${p.title.length} characters. Google cuts it at about ${TITLE_MAX}.`);
  if (p.description.length > DESCRIPTION_MAX) warnings.push(`The description is ${p.description.length} characters. Google cuts it at about ${DESCRIPTION_MAX}.`);
  if (/!\[\s*\]\(/.test(p.body)) warnings.push('A picture has no description. Write one between the [ ] for people who can\u2019t see it.');
  return { errors, warnings };
}

/** Reads a Markdown file with front matter. Throws when there is none. */
export function parse(slug, src) {
  const m = src.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${slug}.md needs front matter between --- lines`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { slug, ...Object.fromEntries(FIELDS.map(k => [k, meta[k] ?? ''])), body: m[2], draft: meta.draft === 'true' };
}

/** File names of the uploaded pictures a post uses, in its text or as its share picture. */
export const picturesOf = p => [...new Set([...`${p.image} ${p.body}`.matchAll(/\/blog\/img\/([\w-]+\.(?:png|jpg|webp))/g)].map(m => m[1]))];

export const newestFirst = posts => [...posts].sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

const idOf = text => text.toLowerCase().replace(/<[^>]+>|&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const renderer = {
  heading({ tokens, depth }) {
    const html = this.parser.parseInline(tokens);
    return `<h${depth} id="${idOf(html)}">${html}</h${depth}>\n`;
  },
};
const markdown = new Marked({ renderer });

const niceDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The logo and footer come from the homepage's HTML, so the blog always matches it. */
export const frameOf = home => ({
  logo: need(home.match(/  <svg width="0" height="0"[\s\S]*?<\/svg>\n/)?.[0], 'no logo symbol in index.html'),
  footer: need(home.match(/  <footer>[\s\S]*?<\/footer>\n/)?.[0], 'no footer in index.html'),
});

const shell = ({ frame, path, title, description, image, type = 'website', extra = '', data, head, body }) => `<!doctype html>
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
${frame.logo}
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

${frame.footer}</body>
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

/** One post's page. `posts` are the published ones, for "Read next". */
export function postPage(post, posts, frame) {
  const p = { ...post, updated: post.updated || post.date };
  const path = `/blog/${p.slug}`;
  const image = p.image || '/og.png';
  const product = PRODUCTS[p.product];
  const more = posts.filter(o => o.slug !== p.slug).sort((a, b) => (b.product === p.product) - (a.product === p.product)).slice(0, 3);
  return shell({
    frame, path, title: p.title, description: p.description, image, type: 'article',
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
${markdown.parse(p.body)}${product ? promo(product) : ''}      </article>
${more.length ? `      <nav class="doc-in" aria-labelledby="more"><h2 id="more">Read next</h2>
        <ul class="posts">
${more.map(card).join('')}        </ul>
      </nav>
` : ''}`,
  });
}

const blogLine = 'Word lists, game ideas and notes on the browser games and open-source tools we make at Fewer Labs.';
export const blogPage = (posts, frame) => shell({
  frame, path: '/blog', title: 'Blog | Fewer Labs', description: blogLine, image: '/og.png',
  data: { '@context': 'https://schema.org', '@type': 'Blog', name: 'Fewer Labs blog', url: `${SITE}/blog`, publisher: org,
    blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}`, datePublished: p.date })) },
  head: `        <h1>Blog</h1>\n        <p>${blogLine}</p>`,
  body: `      <div class="doc-in">
        <ul class="posts">
${posts.map(card).join('')}        </ul>
      </div>`,
});

const rfc = d => new Date(`${d}T09:00:00Z`).toUTCString();
export const feed = posts => `<?xml version="1.0" encoding="UTF-8"?>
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
`;

/** `old` is sitemap.xml from the repo: it holds the date of each fixed page. Edit those by hand when a page changes. */
export function sitemap(posts, old) {
  const kept = path => need(old.match(new RegExp(`<loc>${SITE}${path}</loc>\\s*<lastmod>([^<]+)`))?.[1], `sitemap.xml has no date for ${path}`);
  const changed = p => p.updated || p.date;
  const pages = [...['/', '/about', '/contact', '/privacy'].map(p => [p, kept(p)]),
    ...(posts.length ? [['/blog', posts.map(changed).sort().at(-1)]] : []),
    ...posts.map(p => [`/blog/${p.slug}`, changed(p)])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([p, d]) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${d}</lastmod>\n  </url>\n`).join('')}</urlset>
`;
}
