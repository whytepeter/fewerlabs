/**
 * Builds the blog: blog/posts/<slug>.md -> blog/<slug>.html, plus blog/index.html, blog/feed.xml, 404.html,
 * sitemap.xml and the latest posts on index.html. Run `npm run blog` in tools/ after changing a post, then commit what it writes.
 * The header logo and the footer come from index.html, so the blog always matches the homepage.
 */
import { readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { marked } from 'marked';
import { imageSize } from 'image-size';
import { cover } from './covers.mjs';

const SITE = 'https://fewerlabs.dev';
const root = new URL('../', import.meta.url);
const read = p => readFile(new URL(p, root), 'utf8');
const write = (p, s) => writeFile(new URL(p, root), s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');
const fail = msg => { console.error(`blog: ${msg}`); process.exit(1); };

// What a post can promote, set with `product:` in its front matter.
const PRODUCTS = {
  'draw-am': { name: 'Draw Am', url: 'https://www.drawam.app/', art: '/art/draw-am.webp', line: 'Draw and guess with your friends. Share a link and start; there’s no sign-up.', cta: 'Play Draw Am', solo: ['https://www.drawam.app/daily', 'On your own? Draw today’s word'], room: ['Rather draw?', 'Open a Draw Am room', 'on your phones. It picks the words and keeps score.'] },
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
  return { slug, ...meta, updated: meta.updated || meta.date, body: m[2], draft: meta.draft === 'true',
    words: (meta.cover || '').split(',').map(w => w.trim()).filter(Boolean), minutes: Math.max(1, Math.round(m[2].split(/\s+/).length / 220)) };
}

/** The width and height of a picture in this repo, so pages keep their place while it loads. */
const sizes = new Map();
const sizeOf = async src => {
  if (!sizes.has(src)) {
    if (!existsSync(new URL(`.${src}`, root))) fail(`${src} does not exist`);
    const { width, height } = imageSize(await readFile(new URL(`.${src}`, root)));
    sizes.set(src, { width, height });
  }
  return sizes.get(src);
};

let used; // heading ids on the page being built
let toc; // its ## headings
let slugNow; // its address
const idOf = text => text.toLowerCase().replace(/<[^>]+>|&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const renderer = {
  heading({ tokens, depth }) {
    const html = this.parser.parseInline(tokens);
    const base = idOf(html) || 'section';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    if (depth === 2) toc.push({ id, html });
    return `<h${depth} id="${id}">${html}</h${depth}>\n`;
  },
  // Eight or more short items, such as a word list, sit side by side as tiles instead of one long column.
  list(token) {
    if (token.ordered || token.items.length < 8 || token.items.some(i => i.text.length > 26 || i.text.includes('\n'))) return false;
    return `<ul class="words">\n${token.items.map(i => this.listitem(i)).join('')}</ul>\n`;
  },
  // ```chat is a message to copy or send on WhatsApp; ```answers keeps its text closed until it is asked for.
  code({ text, lang }) {
    const copy = '<button type="button" class="copy-it">Copy</button>';
    if (lang === 'chat') return `<div class="chat"><p class="msg">${esc(text)}</p><div class="chat-row">${copy}<a href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener nofollow">Send on WhatsApp</a></div></div>\n`;
    if (lang === 'answers') return `<details class="chat"><summary>Show the answers</summary><p class="msg">${esc(text)}</p><div class="chat-row">${copy}</div></details>\n`;
    return false;
  },
  link({ href, tokens }) {
    return `<a href="${from(esc(href), slugNow)}">${this.parser.parseInline(tokens)}</a>`;
  },
  image({ href, text }) {
    const { width, height } = sizes.get(href);
    return `<img src="${esc(href)}" alt="${esc(text)}" width="${width}" height="${height}" loading="lazy" />`;
  },
};
marked.use({ renderer });

const niceDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const home = await read('index.html');
const logo = home.match(/  <svg width="0" height="0"[\s\S]*?<\/svg>\n/)?.[0] ?? fail('no logo symbol in index.html');
const footer = home.match(/  <footer>[\s\S]*?<\/footer>\n/)?.[0] ?? fail('no footer in index.html');

/** The bar that fills as you read, and the current section in the contents list. It ends where the article ends. */
const reading = `  <div class="progress" aria-hidden="true"></div>
  <script>
    {
      const post = document.querySelector('.post'), bar = document.querySelector('.progress');
      const heads = [...post.querySelectorAll('h2[id]')], links = [...document.querySelectorAll('.toc a')];
      let due = 0;
      const draw = () => {
        due = 0;
        const end = post.getBoundingClientRect().bottom + scrollY - innerHeight;
        bar.style.transform = \`scaleX(\${end > 0 ? Math.min(1, Math.max(0, scrollY / end)) : 1})\`;
        const now = heads.filter(h => h.getBoundingClientRect().top < innerHeight * 0.35).pop();
        for (const a of links) a.hash === '#' + now?.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
      };
      const ask = () => { due ||= requestAnimationFrame(draw); };
      addEventListener('scroll', ask, { passive: true });
      addEventListener('resize', ask);
      addEventListener('load', ask);
      draw();
    }
  </script>
`;

/** `generator: true`: random words from the post's own word lists, with a timer. Without scripts the lists still work. */
const generator = (product, slug) => `<section class="gen" aria-label="Random word generator" hidden>
  <div class="gen-picks" role="group" aria-label="Kind of word"></div>
  <button class="gen-word" type="button" aria-live="polite" title="Tap to hide or show the word"></button>
  <div class="gen-row"><button class="gen-next" type="button">New word</button><button class="gen-time" type="button">Start 75 seconds</button><button class="gen-print" type="button">Print the list</button></div>
${product?.room ? `  <p>${product.room[0]} <a href="${from(product.url, slug)}">${product.room[1]}</a> ${product.room[2]}</p>\n` : ''}${product?.solo ? `  <p><a href="${from(product.solo[0], slug)}">${product.solo[1]}</a></p>\n` : ''}</section>
<script>
  addEventListener('DOMContentLoaded', () => {
    const box = document.querySelector('.gen'), $ = c => box.querySelector('.gen-' + c), word = $('word'), time = $('time');
    const decks = { All: [] };
    for (const list of document.querySelectorAll('.post .words')) {
      let h = list;
      while (h && h.tagName !== 'H2') h = h.previousElementSibling;
      const words = [...list.children].map(li => li.textContent.trim());
      (decks[h.textContent] ??= []).push(...words);
      decks.All.push(...words);
    }
    let pick = 'All', left = [], now = '', hidden = false, clock = 0;
    const show = () => { word.textContent = hidden ? 'Hidden. Tap to show' : now; word.classList.toggle('off', hidden); };
    const stop = text => { clearInterval(clock); clock = 0; time.textContent = text; };
    const next = () => {
      if (!left.length) left = decks[pick].filter(w => w !== now).sort(() => Math.random() - 0.5);
      now = left.pop();
      hidden = false;
      stop('Start 75 seconds');
      show();
    };
    for (const name of Object.keys(decks)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.setAttribute('aria-pressed', name === pick);
      b.onclick = () => {
        pick = name;
        left = [];
        now = '';
        for (const x of $('picks').children) x.setAttribute('aria-pressed', x === b);
        next();
      };
      $('picks').append(b);
    }
    word.onclick = () => { hidden = !hidden; show(); };
    $('next').onclick = next;
    $('print').onclick = () => print();
    time.onclick = () => {
      if (clock) return stop('Start 75 seconds');
      const end = Date.now() + 75000;
      const tick = () => {
        const s = Math.ceil((end - Date.now()) / 1000);
        if (s > 0) time.textContent = s + ' seconds. Stop';
        else { stop('Time! Start again'); hidden = false; show(); navigator.vibrate?.(400); }
      };
      clock = setInterval(tick, 250);
      hidden = true;
      show();
      tick();
    };
    next();
    box.hidden = false;
  });
</script>
`;

/** Makes the Copy buttons of ```chat and ```answers blocks work. */
const copying = `<script>
  for (const b of document.querySelectorAll('.copy-it')) b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.closest('.chat').querySelector('.msg').textContent); b.textContent = 'Copied'; }
    catch { b.textContent = 'Press and hold the text to copy'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 2000);
  };
</script>
`;

const shell = ({ path, title, description, image, size, imageAlt, type = 'website', extra = '', data, head, body, wide = false }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
${path ? `  <link rel="canonical" href="${SITE}${path}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />` : '  <meta name="robots" content="noindex" />'}
  <meta name="theme-color" content="#2c68ee" />
  <meta name="color-scheme" content="light" />

  <meta property="og:type" content="${type}" />
  <meta property="og:site_name" content="Fewer Labs" />
${path ? `  <meta property="og:url" content="${SITE}${path}" />\n` : ''}  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${SITE}${image}" />
  <meta property="og:image:width" content="${size.width}" />
  <meta property="og:image:height" content="${size.height}" />
  <meta property="og:image:alt" content="${esc(imageAlt)}" />
${extra}  <meta name="twitter:card" content="summary_large_image" />

  <link rel="icon" href="/fewerlabs-mark.svg" type="image/svg+xml" />
  <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="alternate" type="application/rss+xml" title="Fewer Labs blog" href="/blog/feed.xml" />
  <link rel="preload" href="/fonts/anybody.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="preload" href="/fonts/geist.woff2" as="font" type="font/woff2" crossorigin />
  <link rel="stylesheet" href="/site.css" />

${data ? `  <script type="application/ld+json">\n${json(data)}\n  </script>\n` : ''}</head>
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
    <div class="doc-head${type === 'article' ? ' has-cover' : ''}">
      <div class="doc-in${wide ? ' wide' : ''}">
${head}
      </div>
    </div>
    <div class="doc-body">
${body}
    </div>
  </main>

${footer}${type === 'article' ? reading : ''}</body>
</html>
`;

const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Fewer Labs', url: `${SITE}/`, logo: `${SITE}/icon-512.png` };

/** Our own links say which post sent the player, so the game's numbers can show which posts work. */
const from = (url, slug) => /^https:\/\/([a-z]+\.)?(drawam\.app|fewerlabs\.dev)\//.test(url) ? `${url}?utm_source=fewerlabs&amp;utm_medium=blog&amp;utm_campaign=${slug}` : url;
const promo = (p, slug) => `        <aside class="promo">
${p.art ? `          <img src="${p.art}" alt="${p.name}" width="${sizes.get(p.art).width}" height="${sizes.get(p.art).height}" loading="lazy" />\n` : ''}          <div>
            <p class="promo-name">${p.name}</p>
            <p>${p.line}</p>
            <a class="btn solid" href="${from(p.url, slug)}">${p.cta}</a>${p.solo ? `\n            <a class="solo" href="${from(p.solo[0], slug)}">${p.solo[1]}</a>` : ''}
          </div>
        </aside>
`;
const when = p => `<time datetime="${p.date}">${niceDate(p.date)}</time>, ${p.minutes} min read`;
/** The cover, at the size the page needs. Cards leave its alt empty: the title beside it says the same thing. */
const picture = (p, sizesAttr, alt = '', eager = false) => `<img src="${p.picture}" ${p.small ? `srcset="${p.small} 640w, ${p.large} 1200w" sizes="${sizesAttr}" ` : ''}alt="${esc(alt)}" width="${p.size.width}" height="${p.size.height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} />`;
const card = p => `          <li><a href="/blog/${p.slug}">
            ${picture(p, '(max-width: 640px) 90vw, (max-width: 1000px) 45vw, 330px')}
            <strong>${esc(p.title)}</strong>
            <span>${esc(p.description)}</span>
            <small>${when(p)}</small>
          </a></li>
`;
const newest = (p, h = 'h2', first = true) => `        <a class="newest" href="/blog/${p.slug}">
          ${picture(p, '(max-width: 860px) 90vw, 600px', '', first)}
          <div>
            <${h}>${esc(p.title)}</${h}>
            <p>${esc(p.description)}</p>
            <small>${when(p)}</small>
          </div>
        </a>
`;

const files = (await readdir(new URL('blog/posts/', root))).filter(f => f.endsWith('.md'));
const all = await Promise.all(files.map(async f => parse(f.slice(0, -3), (await read(`blog/posts/${f}`)).replace(/\r\n/g, '\n'))));
const posts = all.filter(p => !p.draft).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

// Remove pages whose post was deleted, renamed or turned back into a draft.
for (const f of await readdir(new URL('blog/', root)))
  if (f.endsWith('.html') && f !== 'index.html' && !posts.some(p => `${p.slug}.html` === f)) await rm(new URL(`blog/${f}`, root));

// Links between our own pages must lead somewhere, and every picture needs words for people who can't see it.
const known = new Set(['/', '/about', '/contact', '/privacy', '/blog', '/blog/feed.xml', ...posts.map(p => `/blog/${p.slug}`)]);
async function check(p) {
  const pictures = [], links = [], tops = [];
  marked.walkTokens(marked.lexer(p.body), t => {
    if (t.type === 'image') pictures.push(t);
    if (t.type === 'link') links.push(t.href);
    if (t.type === 'heading') tops.push(t.depth);
  });
  const file = `${p.slug}.md`;
  for (const { href, text } of pictures) {
    if (!text) fail(`${file}: ${href} has no alt text`);
    if (!href.startsWith('/')) fail(`${file}: ${href}: keep pictures in this repo and start the path with /`);
    await sizeOf(href);
  }
  for (const href of links) {
    const own = href.replace(SITE, '') || '/';
    if (own.startsWith('/') && !known.has(own.split('#')[0] || '/')) fail(`${file}: ${href} is not a page on the site`);
  }
  tops.forEach((d, n) => { if (d > (tops[n - 1] ?? 1) + 1) fail(`${file}: a heading skips a level (from ${tops[n - 1] ?? 1} to ${d})`); });
  const product = PRODUCTS[p.product];
  if (product && !links.some(l => l.startsWith(product.url.replace(/\/$/, '')))) console.warn(`blog: ${p.slug}: the text never links to ${product.name}`);
  if (!p.phrase) return console.warn(`blog: ${p.slug}: no "phrase" (the Google search this post is for)`);
  const words = p.phrase.toLowerCase().split(/\s+/);
  const opening = p.body.split(/\n## /)[0];
  for (const [where, text] of [['title', p.title], ['description', p.description], ['address', p.slug], ['opening', opening]])
    if (!words.every(w => text.toLowerCase().includes(w))) console.warn(`blog: ${p.slug}: the ${where} doesn't use "${p.phrase}"`);
}

await sizeOf('/og.png');
await mkdir(new URL('art/covers/', root), { recursive: true });
for (const p of posts) {
  await check(p);
  const product = PRODUCTS[p.product];
  if (product?.art) await sizeOf(product.art);
  if (p.image) p.picture = p.image;
  else {
    const drawn = await cover({ words: p.words, art: product?.art && await readFile(new URL(`.${product.art}`, root)), name: product?.name || 'Fewer Labs' });
    p.picture = `/art/covers/${p.slug}.jpg`;
    p.small = `/art/covers/${p.slug}-640.webp`;
    p.large = `/art/covers/${p.slug}-1200.webp`;
    for (const [src, bytes] of [[p.picture, drawn.share], [p.small, drawn.small], [p.large, drawn.large]]) await writeFile(new URL(`.${src}`, root), bytes);
  }
  p.size = await sizeOf(p.picture);
  p.alt = p.imageAlt || (p.words.length ? `Tiles that read ${p.words.join(', ')}` : product?.art ? `${product.name} on screen` : product?.name || 'Fewer Labs');
}
for (const f of await readdir(new URL('art/covers/', root)))
  if (!posts.some(p => [p.picture, p.small, p.large].includes(`/art/covers/${f}`))) await rm(new URL(`art/covers/${f}`, root));

for (const p of posts) {
  const path = `/blog/${p.slug}`;
  const product = PRODUCTS[p.product];
  used = new Set(['doc', 'logo', 'more', 'contents']);
  toc = [];
  slugNow = p.slug;
  let html = marked.parse(p.body);
  if (p.generator === 'true') {
    if (!html.includes('class="words"')) fail(`${p.slug}.md: the generator needs at least one list of eight or more short words`);
    html = html.replace('<h2', () => `${generator(product, p.slug)}<h2`);
  }
  if (html.includes('class="copy-it"')) html += copying;
  const contents = toc.length < 4 ? '' : `        <nav class="toc" aria-labelledby="contents"><h2 id="contents">In this post</h2>
          <ol>
${toc.map(h => `            <li><a href="#${h.id}">${h.html.replace(/<[^>]+>/g, '')}</a></li>\n`).join('')}          </ol>
        </nav>
`;
  const more = posts.filter(o => o !== p).sort((a, b) => (b.product === p.product) - (a.product === p.product)).slice(0, 3);
  await write(`blog/${p.slug}.html`, shell({
    path, title: p.title, description: p.description, image: p.picture, size: p.size, imageAlt: p.alt, type: 'article', wide: true,
    extra: `  <meta property="article:published_time" content="${p.date}" />\n  <meta property="article:modified_time" content="${p.updated}" />\n`,
    data: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated,
        image: { '@type': 'ImageObject', url: SITE + p.picture, ...p.size }, wordCount: html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length,
        mainEntityOfPage: SITE + path, author: org, publisher: { '@id': org['@id'] }, inLanguage: 'en',
        ...(product && { about: { '@type': 'Thing', name: product.name, url: product.url } }) },
      { '@type': 'BreadcrumbList', itemListElement: [['Home', `${SITE}/`], ['Blog', `${SITE}/blog`], [p.title, SITE + path]]
        .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) },
    ] },
    head: `        <p class="crumb"><a href="/">Home</a> / <a href="/blog">Blog</a></p>
        <h1>${esc(p.title)}</h1>
        <p>By <a href="/about">Fewer Labs</a>, <time datetime="${p.updated}">${p.updated === p.date ? '' : 'updated '}${niceDate(p.updated)}</time>, ${p.minutes} min read</p>`,
    body: `      <div class="cover">${picture(p, '(max-width: 1100px) 90vw, 976px', p.alt, true)}</div>
      <div class="doc-in wide read${contents ? '' : ' plain'}${p.generator === 'true' ? ' tool' : ''}">
${contents}        <article class="post"${product ? ` data-print="${esc(`${product.name}: ${new URL(product.url).host}`)}"` : ''}>
${html}${product ? promo(product, p.slug) : ''}        </article>
      </div>
${more.length ? `      <nav class="doc-in wide more" aria-labelledby="more"><h2 id="more">Read next</h2>
        <ul class="posts">
${more.map(card).join('')}        </ul>
      </nav>
` : ''}`,
  }));
}

const blogLine = 'Word lists, game ideas and notes on the browser games and open-source tools we make at Fewer Labs.';
await write('blog/index.html', shell({
  path: '/blog', wide: true, title: 'Blog: word lists and game ideas | Fewer Labs', description: blogLine, image: '/og.png', size: await sizeOf('/og.png'), imageAlt: 'Fewer Labs',
  data: { '@context': 'https://schema.org', '@type': 'Blog', name: 'Fewer Labs blog', url: `${SITE}/blog`, publisher: org,
    blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}`, datePublished: p.date })) },
  head: `        <h1>Blog</h1>\n        <p>${blogLine}</p>`,
  body: `      <div class="doc-in wide">
${posts.length ? newest(posts[0]) : '        <p>The first post is on its way.</p>'}${posts.length > 1 ? `        <ul class="posts">\n${posts.slice(1).map(card).join('')}        </ul>` : ''}
      </div>`,
}));

await write('404.html', shell({
  title: 'Page not found | Fewer Labs', description: 'This page doesn’t exist.', image: '/og.png', size: await sizeOf('/og.png'), imageAlt: 'Fewer Labs',
  head: '        <h1>Page not found</h1>\n        <p>That address doesn’t lead anywhere. It may have moved.</p>',
  body: `      <div class="doc-in">
        <p>Try the <a href="/#games">games</a>, the <a href="/#tools">tools</a> or the <a href="/blog">blog</a>.</p>
      </div>`,
}));

// The homepage links to the newest posts, which helps Google find them. With no posts there is no section.
const spot = /<!-- posts -->[\s\S]*?<!-- \/posts -->/;
if (!spot.test(home)) fail('index.html has lost its <!-- posts --> markers');
await write('index.html', home.replace(spot, () => `<!-- posts -->${posts.length ? `
    <section class="latest" aria-labelledby="l-h">
      <div class="wrap">
        <h2 id="l-h">From the blog</h2>
${posts.length === 1 ? newest(posts[0], 'h3', false).trimEnd() : `        <ul class="posts">
${posts.slice(0, 3).map(card).join('')}        </ul>`}
      </div>
    </section>
    ` : ''}<!-- /posts -->`));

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
  ...posts.map(p => [`/blog/${p.slug}`, p.updated, p.picture])];
await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(([p, d, img]) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${d}</lastmod>\n${img ? `    <image:image><image:loc>${SITE}${img}</image:loc></image:image>\n` : ''}  </url>\n`).join('')}</urlset>
`);
console.log(`blog: ${posts.length} published, ${all.length - posts.length} draft`);
