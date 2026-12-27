# fewerlabs.dev

The Fewer Labs homepage: one static page with three real-time 3D scenes, plus three plain pages. It deploys as plain files, with no build step.

- `index.html`, `site.css`: the page
- `assets/js/`: the bundled scripts, built from `scene/src/` and committed
- `assets/models/`: Maskbound's fighters and masks, and Air Riot's aircraft, packed from the game repos
- `media/`: gameplay loops, their posters, and the still pictures shown when WebGL is missing
- `scene/`: source and tools for the 3D scenes (not deployed, see `.vercelignore`)
- `art/`: game artwork for the cards
- `fonts/`: Anybody, Geist and Geist Mono, self-hosted (SIL Open Font License, see the two licence files)
- `og.png`: the 1200×630 link-preview image
- `robots.txt`, `sitemap.xml`, `site.webmanifest`: crawler and install files
- `ads.txt`: the AdSense seller line for publisher pub-5062449177712476; it covers the subdomains too
- `privacy.html`, `about.html`, `contact.html`: served at `/privacy`, `/about` and `/contact`. Keep the policy true to what the games do: if a game starts collecting something new, add it and change the date. The footer is copied into each page, so change it in all four
- `vercel.json`: cache headers and clean URLs (the `www` ↔ apex redirect is set in Vercel's Domains settings, not here, so the two can't loop)

## Run locally

```bash
python3 -m http.server 5196
```

## Change the 3D scenes

```bash
cd scene && npm install
npm run bundle   # after editing scene/src
node tools/film-games.mjs deep-dive   # or ripple: films a bot playing, for the card on the page
npm run models   # after a game's models change; needs ../../maskbound and ../../air-riot checked out
```

Commit the rebuilt `assets/` with the change.

## Deploy

Import this repo into Vercel (no framework, no build command) and add `fewerlabs.dev` and `www.fewerlabs.dev` as domains.

## Blog

Posts are Markdown files in `blog/posts/`. The file name is the address: `nigerian-charades-words.md` becomes
`/blog/nigerian-charades-words`. Each one starts with:

```
---
title: What people see in Google, under 60 characters
description: One or two sentences, under 160 characters
date: 2027-01-05
product: draw-am
phrase: nigerian charades words
cover: jollof rice, danfo, owambe, dramatic slap
---
```

`product` picks the card at the end of the post (the list is `PRODUCTS` in `tools/blog.mjs`).
`cover` is four to six short words for the picture that `tools/covers.mjs` draws for the post, used on the blog, the
homepage and shared links. Without it, the cover shows the product's screenshot, or its name.
`phrase` is the Google search the post is for: the build warns when the title, description, address or opening leaves it
out. Optional: `updated` (a date), `image` and `imageAlt` (your own cover, 1200 x 630) and `draft: true`, which
keeps a post off the site.

A list of eight or more short items, such as words to draw, shows as tiles.
`generator: true` adds a random word picker with a timer above the first section. It uses the post's own lists, and hides the word when the timer starts.

A code block marked `chat` becomes a message with Copy and Send on WhatsApp buttons. One marked `answers` stays closed until it is tapped.

Links from a post to our games are tagged with the post's name, so the games' numbers show which posts bring players.

The build stops on a broken link to our own pages, a picture without alt text and headings that skip a level.

After changing a post, run `npm install` once and then `npm run blog` in `tools/`. It writes the pages, `/blog`, the RSS
feed, the covers in `art/covers/`, `sitemap.xml`, `404.html` and the newest posts on the homepage; commit them with the post. Vercel serves those files as they are and skips `tools/` and
`blog/posts/`.
