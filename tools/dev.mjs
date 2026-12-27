/**
 * The CMS on this computer: `npm run cms` starts the Firebase emulators and then this server, on http://localhost:5197.
 * The CMS itself is the Blog page in the Draw Am admin, which finds these emulators when it runs in development.
 * It serves dist/ the way Vercel does, and stands in for the deploy hook: publishing rebuilds the site here.
 * Everything is thrown away when it stops.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname } from 'node:path';
import moved from '../api/moved.mjs';

process.env.CMS_EMULATORS = '1';
const { cms } = await import('./config.mjs');
const PORT = 5197;
const dist = new URL('../dist/', import.meta.url);
const { headers } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };

const run = () => new Promise(done => spawn(process.execPath, [new URL('build.mjs', import.meta.url).pathname], { stdio: 'inherit' }).on('exit', done));
let building = run();

// The test owner may use the CMS, and the deploy hook points back here. "Bearer owner" skips the rules on the emulator only.
const seed = async (path, fields) => {
  const res = await fetch(`${cms.emulators.firestore}/v1/projects/${cms.projectId}/databases/(default)/documents/${path}`,
    { method: 'PATCH', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!res.ok) throw new Error(`could not prepare ${path}: ${res.status}`);
};
await seed('admins/owner@example.com', {});
await seed('settings/publish', { hook: { stringValue: `http://localhost:${PORT}/deploy` } });

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (req.method === 'POST' && pathname === '/deploy') { building = building.then(run); return res.writeHead(201).end(); }
  for (const rule of headers) if (new RegExp(`^${rule.source}$`).test(pathname))
    for (const { key, value } of rule.headers) res.setHeader(key, value.replace('img-src', 'img-src http://127.0.0.1:*').replace('frame-ancestors', 'frame-ancestors http://localhost:5174 http://localhost:5185'));
  await building;
  const path = decodeURIComponent(pathname).replace(/\/$/, '');
  for (const name of extname(path) ? [path] : [`${path}.html`, `${path}/index.html`]) {
    const file = new URL(`.${name}`, dist);
    const data = file.href.startsWith(dist.href) && await readFile(file).catch(() => null);
    if (data) return res.writeHead(200, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' }).end(data);
  }
  const slug = path.match(/^\/blog\/([^/]+)$/)?.[1];
  if (slug) { req.url = `/api/moved?slug=${encodeURIComponent(slug)}`; return moved(req, res); }
  res.writeHead(404, { 'content-type': TYPES['.html'] }).end(await readFile(new URL('404.html', dist)));
}).listen(PORT, '127.0.0.1', () => console.log(`\nSite: http://localhost:${PORT}   (Ctrl+C to stop)\n`));
