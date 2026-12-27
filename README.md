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
