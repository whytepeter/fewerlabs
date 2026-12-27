# fewerlabs.dev

The Fewer Labs homepage with three real-time 3D scenes, three plain pages, and the blog. Vercel runs `tools/build.mjs`, which copies the site into `dist/` and adds the blog's finished pages. Visitors only ever get plain files.

- `index.html`, `site.css`: the page
- `assets/js/`: the bundled scripts, built from `scene/src/` and committed
- `assets/models/`: Maskbound's fighters and masks, and Air Riot's aircraft, packed from the game repos
- `media/`: gameplay loops, their posters, and the still pictures shown when WebGL is missing
- `scene/`: source and tools for the 3D scenes (not deployed)
- `art/`: game artwork for the cards
- `fonts/`: Anybody, Geist and Geist Mono, self-hosted (SIL Open Font License, see the two licence files)
- `og.png`: the 1200×630 link-preview image
- `robots.txt`, `sitemap.xml`, `site.webmanifest`: crawler and install files. The build adds the posts to the sitemap
- `tools/`: the build, the blog's renderer and its tests. `preview/` is the hidden page the blog's editor shows posts on
- `firebase/`: the blog's security rules and its Firebase settings
- `api/moved.mjs`: sends readers from a post's old slug to its new one
- `ads.txt`: the AdSense seller line for publisher pub-5062449177712476; it covers the subdomains too
- `privacy.html`, `about.html`, `contact.html`: served at `/privacy`, `/about` and `/contact`. Keep the policy true to what the games do: if a game starts collecting something new, add it and change the date. The footer is copied into each page, so change it in all four
- `vercel.json`: cache headers and clean URLs (the `www` ↔ apex redirect is set in Vercel's Domains settings, not here, so the two can't loop)

## Run locally

```bash
cd tools && npm install
npm run build    # writes dist/
python3 -m http.server 5196 --directory ../dist
```

For the homepage alone, serving this folder without a build is enough.

## Change the 3D scenes

```bash
cd scene && npm install
npm run bundle   # after editing scene/src
node tools/film-games.mjs deep-dive   # or ripple: films a bot playing, for the card on the page
npm run models   # after a game's models change; needs ../../maskbound and ../../air-riot checked out
```

Commit the rebuilt `assets/` with the change.

## Deploy

Vercel builds on every push, with the settings in `vercel.json`. If a build fails, the last good site stays up.
The domains are `fewerlabs.dev` and `www.fewerlabs.dev`.

## Blog

Posts are written in the Draw Am admin, under **Content > Fewer Labs blog** (https://admin.drawam.app/blog). They are kept
in Firebase. Publishing asks Vercel to rebuild this site, so every post is a finished HTML page and nothing is
fetched from Firebase while someone reads.

### Writing a post

1. **New post.** Type the title, the description under it, and the text. `/` opens the blocks: headings, lists, pictures,
   YouTube videos, WhatsApp messages, hidden answers, notes, tips, warnings, tables, quotes and code. Select words to format or link them; the link box finds
   our products and posts by name. The dots beside a block move it, change its kind or delete it.
2. The panel has the rest. The **slug** is made from the title. **Words on the cover** draws the cover, or upload your own
   (1200 x 630 or more). **Search phrase** is the Google search the post is for.
3. **Preview** saves the post and opens it in a new tab as the site will show it, at computer or phone size.
4. **Publish.** "Before publishing" lists what must be fixed first. The site changes in a minute or two.

A list of eight or more short items, such as words to draw, shows as tiles. **Word generator** in the panel adds a random
word picker with a timer above the first section, made from those lists. Links from a post to our games are tagged with the
post's slug, so the games' numbers show which posts bring players.

Changing a published post's slug leaves a
permanent redirect. Unpublishing takes the post off the site, the sitemap and the feed, and keeps it as a draft.

### Setting it up, once

Use a Firebase project of its own. The rules here would replace the rules of any project they are deployed to.

1. In the Firebase console, create the project and move it to the Blaze plan, which Storage needs. Small use stays free; set a budget alert.
2. Authentication: turn on Google. Under Settings > Authorised domains, add `admin.drawam.app` and `admin-staging.drawam.app`.
3. Create Firestore and Storage.
4. Deploy the rules. Say yes when it asks to let Storage read Firestore.
   ```bash
   firebase deploy --only firestore:rules,storage --config firebase/firebase.json --project PROJECT_ID
   ```
5. In Firestore, start a collection called `admins`. Add a document whose ID is your Google address, in lower case. It needs no fields.
   Anyone listed there can write; nobody can add to the list from the admin.
6. Push this repo with `firebase/web-config.json` still empty. The site then builds from the Markdown files, so live posts stay up.
   Check a Vercel preview first.
7. Add a web app to the Firebase project and copy its settings into `apps/admin/src/features/blog/config.ts` in the Draw Am repo.
   They are public values, not secrets. Push the admin.
8. In the admin, add the Markdown files from `blog/posts/` and publish each one, keeping its slug.
9. Copy the same settings into `firebase/web-config.json`, delete the Markdown files and push. From here the posts come from Firebase.
10. In Vercel, this project's Settings > Git > Deploy Hooks: make a hook for the live branch. Paste it on the blog's first page
    in the admin, under Publishing. Treat it like a password: anyone who has it can start a build.

### Markdown posts

Until `firebase/web-config.json` is filled in, the blog is built from the Markdown files in `blog/posts/`. After that, the
posts come from Firebase, and the build stops if a file in `blog/posts/` is not published there. To move them: **Add Markdown
files** on the blog's first page, publish each one, then delete the files.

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

The file name is the slug. `product` is one of `PRODUCTS` in `tools/render.mjs`. Optional: `updated`, `image`, `imageAlt`,
`generator: true` and `draft: true`. A YouTube link on a line of its own shows as the video. `> [!NOTE]`, `> [!TIP]` and `> [!WARNING]` start a box.
A code block marked `chat` becomes a message with Copy and Send on WhatsApp buttons. One marked `answers` stays closed until it is tapped.

### Working on the blog

```bash
cd tools
npm run cms            # Firebase emulators and the site on http://localhost:5197 (needs the Firebase CLI and Java)
npm test               # the renderer and the search checks
npm run test:rules     # who may read and write
npm run test:publish   # from Firebase to finished pages, with redirects
```

With `npm run cms` running, start the Draw Am admin in development and open its Blog page. "Test owner" signs in without
Google. Publishing there rebuilds only your local copy, and everything is thrown away when it stops.

`tools/render.mjs` is the only code that draws a post. The build uses it, and so does `preview/`, the page the admin shows in a
frame. A new kind of block needs a change there and in the admin's `features/blog/editor/`.
