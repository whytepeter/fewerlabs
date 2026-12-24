/**
 * Films real play from Deep Dive and Ripple for the cards on the page: a small bot plays the dev build in its own
 * headless Chrome, one stepped frame at a time, with the network cut off so nothing is reported or saved anywhere.
 *
 *   node tools/film-games.mjs deep-dive|ripple [outDir] [--skip s] [--seconds s]
 *
 * Needs the games next to this repo (GAMES to override) and air-riot's Chrome driver (AIR_RIOT to override).
 */
import { mkdirSync, rmSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const here = import.meta.dirname
const GAMES = resolve(process.env.GAMES ?? join(here, '../../../fewerlabs-games'))
const AIR_RIOT = resolve(process.env.AIR_RIOT ?? join(here, '../../../../air-riot'))
const name = process.argv[2]
const opt = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d }
const CFG = { 'deep-dive': { size: [900, 720], port: 5291, skip: 9, seconds: 9 }, ripple: { size: [1180, 648], port: 5292, skip: 14, seconds: 9 } }[name]
const seconds = opt('seconds', CFG.seconds), skip = opt('skip', CFG.skip)
const frames = join(tmpdir(), `film-${name}`)
rmSync(frames, { recursive: true, force: true })
mkdirSync(frames, { recursive: true })
const out = resolve(process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : join(here, '../../media'))

const root = join(GAMES, name)
const { launch } = await import(pathToFileURL(join(AIR_RIOT, 'tools/perf/cdp.mjs')))
const vite = await import(pathToFileURL(createRequire(join(root, 'package.json')).resolve('vite').replace(/index\.cjs$/, 'dist/node/index.js')))
const server = await vite.createServer({ root, cacheDir: join(tmpdir(), `film-vite-${name}`), logLevel: 'error', server: { port: CFG.port, strictPort: true, host: '127.0.0.1', hmr: false } })
await server.listen()

const DIVER = `(() => {
  const s = __game.scene.getScenes(true).find((x) => x.startRun), g = __game
  g.loop.stop(); s.learned = true
  let clock = performance.now(), aim = null
  const edge = (pts, x) => { for (let i = 1; i < pts.length; i++) if (pts[i].x >= x) { const a = pts[i - 1], b = pts[i]; return a.y + (b.y - a.y) * (x - a.x) / ((b.x - a.x) || 1) } return null }
  const plan = () => {
    const now = aim ?? s.diverY
    let best = now, low = Infinity
    for (let k = -8; k <= 8; k++) {
      const y1 = s.diverY + k * 26
      let y = s.diverY, cost = Math.abs(y1 - now) * 0.012
      for (let t = 0.05; t < 1.7; t += 0.05) {
        y += Math.max(-300, Math.min(300, (y1 - y) * 5)) * 0.05
        const x = s.dist + s.speed * t
        const top = edge(s.topEdge, x), bot = edge(s.botEdge, x), soon = 1.8 - t
        if (top !== null && y - top < 46) cost += (46 - (y - top)) * 0.14 * soon
        if (bot !== null && bot - y < 46) cost += (46 - (bot - y)) * 0.14 * soon
        for (const o of s.obs) {
          if (o.dead) continue
          const long = o.kind === 'shark' ? 40 : o.kind === 'swordfish' ? 62 : o.kind === 'eel' ? 50 : 0
          const dx = Math.max(0, Math.abs(o.x + (o.vx || 0) * t - x) - long), gap = Math.hypot(dx, o.y + (o.dy || 0) - y) - o.r - 13
          if (gap < 30) cost += (30 - gap) * 0.5 * soon
        }
        for (const p of s.items) if (Math.hypot(p.x - x, p.y - y) < 24) cost -= p.type === 'air' ? (s.oxy < 65 ? 9 : 4) : 3
      }
      if (cost < low) { low = cost; best = y1 }
    }
    aim = best
  }
  s.touchTargetY = () => aim
  s.startRun()
  window.__film = {
    step(n) { for (let i = 0; i < n; i++) { if (i % 3 === 0) plan(); clock += 1000 / 60; g.step(clock, 1000 / 60) } return { state: s.state, hearts: s.hearts, oxy: Math.round(s.oxy), depth: Math.round(s.dist / 10) } },
    ok: (a, b) => b.state === 'play' && b.hearts >= a.hearts, again() { s.leaveDive(); aim = null; s.startRun() },
  }
})()`
const BOATS = `(() => {
  const r = __ripple; r.game.loop.stop()
  let wait = 0
  const read = () => ({ state: r.scene.mode, hearts: r.sim.lives, score: r.sim.score })
  r.scene.startRun()
  window.__film = {
    step(n) {
      for (let i = 0; i < n; i++) {
        if ((wait -= 1 / 60) <= 0 && r.scene.mode === 'play') {
          wait = 0.4
          let hit = null, low = Infinity
          const p = r.sim.pond
          for (const b of r.sim.boats) {
            const d = b.state === 'in' && r.sim.dockFor(b)
            if (!d || b.life - b.age >= low) continue
            const dx = d.x - b.x, dy = d.y - b.y, l = Math.hypot(dx, dy) || 1, pace = Math.min(75, 22 + l * 0.35)
            // Push against the difference between where it is drifting and where it should go.
            const ex = dx / l * pace - b.vx, ey = dy / l * pace - b.vy, e = Math.hypot(ex, ey)
            if (e < 16) continue
            low = b.life - b.age
            hit = [Math.max(p.x + 1, Math.min(p.x + p.w - 1, b.x - ex / e * 46)), Math.max(p.y + 1, Math.min(p.y + p.h - 1, b.y - ey / e * 46))]
          }
          if (hit) r.tap(...hit)
        }
        r.frames(1)
      }
      return read()
    },
    ok: (a, b) => b.state === 'play' && b.hearts >= a.hearts && b.score > a.score, again() { r.scene.startRun() },
  }
})()`

const b = await launch({ width: CFG.size[0], height: CFG.size[1], port: CFG.port + 4000 })
try {
  await b.send('Network.enable')
  await b.send('Network.setBlockedURLs', { urls: ['https://*', 'wss://*'] })
  await b.goto(`http://127.0.0.1:${CFG.port}/`)
  const ready = name === 'ripple' ? `!!window.__ripple?.game.scene.isActive('game')` : `!!window.__game?.scene.getScenes(true).some((x) => x.startRun && x.diver)`
  for (let i = 0; i < 200 && !(await b.eval(ready).catch(() => false)); i++) await new Promise((r) => setTimeout(r, 150))
  await new Promise((r) => setTimeout(r, 1500))
  // First-visit questions sit over the game; they are left unanswered and just not drawn.
  await b.eval(`document.head.insertAdjacentHTML('beforeend', '<style>.age-gate, #namePop, [class*=consent], [id*=cookie] { display: none !important }</style>')`)
  await b.eval(name === 'ripple' ? BOATS : DIVER)
  for (let take = 1; ; take++) {
    if (take > 6) throw new Error('No clean take in six tries')
    const from = await b.eval(`__film.step(${skip * 60})`)
    let at = from
    if (from.state === 'play') {
      for (let f = 0; f < seconds * 30; f++) {
        at = await b.eval('__film.step(2)')
        if (at.state !== 'play') break
        await b.screenshot(join(frames, `${String(f).padStart(4, '0')}.png`))
      }
    }
    console.log(name, 'take', take, JSON.stringify(from), '->', JSON.stringify(at))
    if (await b.eval(`__film.ok(${JSON.stringify(from)}, ${JSON.stringify(at)})`)) break
    await b.eval('__film.again()')
  }
} finally { await b.close(); await server.close() }

const ff = (...a) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' }); if (r.status) throw new Error('ffmpeg failed') }
ff('-framerate', '30', '-i', join(frames, '%04d.png'), '-an', '-c:v', 'libx264', '-crf', '25', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${name}.mp4`))
await (await import('sharp')).default(join(frames, '0000.png')).webp({ quality: 84 }).toFile(join(out, `${name}.webp`))
process.exit(0)
