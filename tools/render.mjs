/**
 * Turns posts into pages. This is the only renderer: the site build and the admin's preview both use it,
 * so what you preview is what goes live. It runs in Node and in the browser, so keep file access out of it.
 */
import { Marked, marked } from 'marked';
import { youtubeId } from './video.mjs';

const SITE = 'https://fewerlabs.dev';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = o => JSON.stringify(o, null, 2).replace(/</g, '\\u003c');
const need = (value, msg) => { if (value == null) throw new Error(msg); return value; };

// What a post can promote, set with `product:` in its front matter.
export const PRODUCTS = {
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

/** The fields a post has, besides its slug. All are strings; an unused one is ''. */
export const FIELDS = ['title', 'description', 'date', 'updated', 'product', 'image', 'imageAlt', 'phrase', 'cover', 'generator', 'body'];
/** Where pictures uploaded in the admin are served. The build copies them there from Firebase Storage. */
export const PICTURES = '/blog/img/';

const realDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

/** Why this can't be a post's address, or ''. */
export function slugProblem(slug) {
  if (!slug) return 'Add a slug.';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Use lower-case words and numbers with single hyphens between them.';
  if (slug.length > 100) return 'Keep the slug under 100 characters.';
  if (['index', 'feed', 'img', 'live', 'moved', 'posts'].includes(slug)) return `The blog uses "${slug}" itself. Pick another slug.`;
  return '';
}

/** What is wrong with a post's fields. An empty list means it can be published; seo.mjs checks how well it will rank. */
export function check(p) {
  const errors = [];
  if (slugProblem(p.slug)) errors.push(slugProblem(p.slug));
  if (!p.title) errors.push('Add a title.');
  if (!p.description) errors.push('Add a description.');
  if (!realDate(p.date)) errors.push('Add a date, as YYYY-MM-DD.');
  if (p.updated && !realDate(p.updated)) errors.push('The updated date must be YYYY-MM-DD.');
  if (realDate(p.date) && realDate(p.updated) && p.updated < p.date) errors.push('The updated date is before the post\u2019s date.');
  if (!p.body.trim()) errors.push('Write the post.');
  else if (p.generator === 'true') {
    const tokens = marked.lexer(p.body), first = tokens.findIndex(t => t.type === 'heading' && t.depth === 2);
    if (first < 0 || !tokens.slice(first).some(t => t.type === 'list' && isWords(t))) errors.push('The word generator needs a heading with a list of eight or more short words under it.');
  }
  if (p.product && !Object.hasOwn(PRODUCTS, p.product)) errors.push(`There is no product called "${p.product}".`);
  if (p.image && (!/^\/[\w./-]+\.(png|jpe?g|webp)$/.test(p.image) || p.image.includes('..'))) errors.push('The share picture must be a picture on this site, like /og.png.');
  return errors;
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

let used; // heading ids on the page being built
let toc; // its ## headings
let sizeOf; // gives a picture's { width, height }, so the page keeps its place while it loads
let slugNow; // its address
const idOf = text => text.toLowerCase().replace(/<[^>]+>|&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const isWords = list => !list.ordered && list.items.length >= 8 && list.items.every(i => i.text.length <= 26 && !i.text.includes('\n'));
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
    if (!isWords(token)) return false;
    return `<ul class="words">\n${token.items.map(i => this.listitem(i)).join('')}</ul>\n`;
  },
  // A YouTube link on a line of its own becomes the video. It loads only when the reader gets near it.
  paragraph({ tokens }) {
    const [only] = tokens, id = tokens.length === 1 && only.type === 'link' && only.text === only.href && youtubeId(only.href);
    return id ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0" title="YouTube video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>\n` : false;
  },
  // > [!NOTE], [!TIP] and [!WARNING] are boxes set apart from the text, as on GitHub.
  blockquote({ tokens }) {
    const [first, ...rest] = tokens, lead = first?.type === 'paragraph' && first.tokens[0];
    const found = lead?.type === 'text' && lead.raw.match(/^\[!(NOTE|TIP|WARNING)\]\s*/);
    if (!found) return false;
    const cut = s => s.slice(found[0].length);
    const left = [...(cut(lead.raw) ? [{ ...lead, raw: cut(lead.raw), text: cut(lead.text) }] : []), ...first.tokens.slice(1)];
    const name = found[1][0] + found[1].slice(1).toLowerCase();
    return `<div class="callout ${name.toLowerCase()}" role="note"><p class="callout-name">${name}</p>\n${this.parser.parse([...(left.length ? [{ ...first, tokens: left }] : []), ...rest])}</div>\n`;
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
    const { width, height } = sizeOf(href);
    return `<img src="${esc(href)}" alt="${esc(text)}" width="${width}" height="${height}" loading="lazy" />`;
  },
};
const markdown = new Marked({ renderer });

const niceDate = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The logo and footer come from the homepage's HTML, so the blog always matches it. */
export const frameOf = home => ({
  logo: need(home.match(/  <svg width="0" height="0"[\s\S]*?<\/svg>\n/)?.[0], 'no logo symbol in index.html'),
  footer: need(home.match(/  <footer>[\s\S]*?<\/footer>\n/)?.[0], 'no footer in index.html'),
});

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

/** Runs in the reader's browser. The build writes it into the page as it is here; the preview calls it. */
export function runGenerator() {
  const box = document.querySelector('.gen'), $ = c => box.querySelector('.gen-' + c), word = $('word'), time = $('time');
  const decks = { All: [] };
  for (const list of document.querySelectorAll('.post .words')) {
    let h = list;
    while (h && h.tagName !== 'H2') h = h.previousElementSibling;
    const words = [...list.children].map(li => li.textContent.trim());
    if (h) (decks[h.textContent] ??= []).push(...words);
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
}

/** `generator: true`: random words from the post's own word lists, with a timer. Without scripts the lists still work. */
const generator = (product, slug) => `<section class="gen" aria-label="Random word generator" hidden>
  <div class="gen-picks" role="group" aria-label="Kind of word"></div>
  <button class="gen-word" type="button" aria-live="polite" title="Tap to hide or show the word"></button>
  <div class="gen-row"><button class="gen-next" type="button">New word</button><button class="gen-time" type="button">Start 75 seconds</button><button class="gen-print" type="button">Print the list</button></div>
${product?.room ? `  <p>${product.room[0]} <a href="${from(product.url, slug)}">${product.room[1]}</a> ${product.room[2]}</p>\n` : ''}${product?.solo ? `  <p><a href="${from(product.solo[0], slug)}">${product.solo[1]}</a></p>\n` : ''}</section>
<script>
  addEventListener('DOMContentLoaded', ${runGenerator});
</script>
`;

/** Makes the Copy buttons of ```chat and ```answers blocks work. Runs in the reader's browser; the preview calls it too. */
export function runCopying() {
  for (const b of document.querySelectorAll('.copy-it')) b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.closest('.chat').querySelector('.msg').textContent); b.textContent = 'Copied'; }
    catch { b.textContent = 'Press and hold the text to copy'; }
    setTimeout(() => { b.textContent = 'Copy'; }, 2000);
  };
}

const shell = ({ frame, path, title, description, image, size, imageAlt, type = 'website', extra = '', data, head, body, wide = false }) => `<!doctype html>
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
    <div class="doc-head${type === 'article' ? ' has-cover' : ''}">
      <div class="doc-in${wide ? ' wide' : ''}">
${head}
      </div>
    </div>
    <div class="doc-body">
${body}
    </div>
  </main>

${frame.footer}${type === 'article' ? reading : ''}</body>
</html>
`;

const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Fewer Labs', url: `${SITE}/`, logo: `${SITE}/icon-512.png` };

/** Our own links say which post sent the player, so the game's numbers can show which posts work. */
const from = (url, slug) => /^https:\/\/([a-z]+\.)?(drawam\.app|fewerlabs\.dev)\//.test(url) ? `${url}?utm_source=fewerlabs&amp;utm_medium=blog&amp;utm_campaign=${slug}` : url;
const promo = (p, slug) => `        <aside class="promo">
${p.art ? `          <img src="${p.art}" alt="${p.name}" width="${sizeOf(p.art).width}" height="${sizeOf(p.art).height}" loading="lazy" />\n` : ''}          <div>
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

/** The words drawn on a post's cover. */
export const coverWords = p => (p.cover || '').split(',').map(w => w.trim()).filter(Boolean);
/** The pictures a post's text and product card show, so the build can check and measure them first. */
export const imagesOf = p => {
  const found = [PRODUCTS[p.product]?.art].filter(Boolean);
  marked.walkTokens(marked.lexer(p.body), t => { if (t.type === 'image') found.push(t.href); });
  return [...new Set(found)];
};
/** A post ready for the pages below. `cover` is { picture, size } and, when it was drawn for the post, { small, large }. */
export function present(p, cover) {
  const product = PRODUCTS[p.product], words = coverWords(p);
  return { ...p, ...cover, updated: p.updated || p.date, minutes: Math.max(1, Math.round(p.body.split(/\s+/).length / 220)),
    alt: p.imageAlt || (words.length && !p.image ? `Tiles that read ${words.join(', ')}` : product?.art ? `${product.name} on screen` : product?.name || 'Fewer Labs') };
}

/** One post's page. `posts` are the published ones, for "Read next"; all come from present(). `site` is { frame, sizeOf }. */
export function postPage(p, posts, { frame, sizeOf: measure }) {
  sizeOf = measure;
  const path = `/blog/${p.slug}`;
  const product = PRODUCTS[p.product];
  used = new Set(['doc', 'logo', 'more', 'contents']);
  toc = [];
  slugNow = p.slug;
  let html = markdown.parse(p.body);
  const wordCount = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  if (p.generator === 'true') html = html.replace('<h2', () => `${generator(product, p.slug)}<h2`);
  if (html.includes('class="copy-it"')) html += `<script>(${runCopying})();</script>\n`;
  const contents = toc.length < 4 ? '' : `        <nav class="toc" aria-labelledby="contents"><h2 id="contents">In this post</h2>
          <ol>
${toc.map(h => `            <li><a href="#${h.id}">${h.html.replace(/<[^>]+>/g, '')}</a></li>\n`).join('')}          </ol>
        </nav>
`;
  const more = posts.filter(o => o.slug !== p.slug).sort((a, b) => (b.product === p.product) - (a.product === p.product)).slice(0, 3);
  return shell({
    frame, path, title: p.title, description: p.description, image: p.picture, size: p.size, imageAlt: p.alt, type: 'article', wide: true,
    extra: `  <meta property="article:published_time" content="${p.date}" />\n  <meta property="article:modified_time" content="${p.updated}" />\n`,
    data: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.updated,
        image: { '@type': 'ImageObject', url: SITE + p.picture, ...p.size }, wordCount,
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
  });
}

const blogLine = 'Word lists, game ideas and notes on the browser games and open-source tools we make at Fewer Labs.';
export const blogPage = (posts, { frame, sizeOf }) => shell({
  frame, path: '/blog', wide: true, title: 'Blog: word lists and game ideas | Fewer Labs', description: blogLine, image: '/og.png', size: sizeOf('/og.png'), imageAlt: 'Fewer Labs',
  data: { '@context': 'https://schema.org', '@type': 'Blog', name: 'Fewer Labs blog', url: `${SITE}/blog`, publisher: org,
    blogPost: posts.map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}`, datePublished: p.date })) },
  head: `        <h1>Blog</h1>\n        <p>${blogLine}</p>`,
  body: `      <div class="doc-in wide">
${posts.length ? newest(posts[0]) : '        <p>The first post is on its way.</p>'}${posts.length > 1 ? `        <ul class="posts">\n${posts.slice(1).map(card).join('')}        </ul>` : ''}
      </div>`,
});

export const missingPage = ({ frame, sizeOf }) => shell({
  frame,
  title: 'Page not found | Fewer Labs', description: 'This page doesn’t exist.', image: '/og.png', size: sizeOf('/og.png'), imageAlt: 'Fewer Labs',
  head: '        <h1>Page not found</h1>\n        <p>That address doesn’t lead anywhere. It may have moved.</p>',
  body: `      <div class="doc-in">
        <p>Try the <a href="/#games">games</a>, the <a href="/#tools">tools</a> or the <a href="/blog">blog</a>.</p>
      </div>`,
});

/** The homepage, with the newest posts, which helps Google find them. With no posts there is no section. */
export function homePage(home, posts) {
  const spot = /<!-- posts -->[\s\S]*?<!-- \/posts -->/;
  if (!spot.test(home)) throw new Error('index.html has lost its <!-- posts --> markers');
  return home.replace(spot, () => `<!-- posts -->${posts.length ? `
    <section class="latest" aria-labelledby="l-h">
      <div class="wrap">
        <h2 id="l-h">From the blog</h2>
${posts.length === 1 ? newest(posts[0], 'h3', false).trimEnd() : `        <ul class="posts">
${posts.slice(0, 3).map(card).join('')}        </ul>`}
      </div>
    </section>
    ` : ''}<!-- /posts -->`);
}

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
    ...posts.map(p => [`/blog/${p.slug}`, changed(p), p.picture])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(([p, d, img]) => `  <url>\n    <loc>${SITE}${p}</loc>\n    <lastmod>${d}</lastmod>\n${img ? `    <image:image><image:loc>${SITE}${img}</image:loc></image:image>\n` : ''}  </url>\n`).join('')}</urlset>
`;
}
