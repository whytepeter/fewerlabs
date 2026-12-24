/**
 * A wall of the logo's blocks behind a pale section, drawn in 2D. At rest each block has its own faint shade;
 * a hovered `.quick` card sends its colour out through the wall, block by block. Draws only when something moves.
 */
export function blockField(section, still) {
  const canvas = section.querySelector('canvas'), ctx = canvas.getContext('2d')
  let w = 0, h = 0, pitch = 0, tiles = [], raf = 0, last = 0
  const flood = { x: 0, y: 0, rgb: [44, 104, 238], r: 0, on: 0, want: 0 }
  const rand = (c, r) => { const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453; return n - Math.floor(n) }
  const LIGHT = [247, 250, 255], DARK = [219, 229, 248]

  function layout() {
    w = section.clientWidth; h = section.clientHeight
    const dpr = Math.min(devicePixelRatio, 2)
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    pitch = w / Math.max(5, Math.round(w / 118))
    tiles = []
    for (let r = 0; r * pitch < h; r++) for (let c = 0; c * pitch < w; c++) tiles.push({ x: (c + 0.5) * pitch, y: (r + 0.5) * pitch, n: rand(c, r) })
    draw()
  }
  function draw() {
    ctx.fillStyle = '#e3ebfa'
    ctx.fillRect(0, 0, w, h)
    const size = pitch * 26 / 31, round = size * 0.23
    for (const t of tiles) {
      const d = Math.hypot(t.x - flood.x, t.y - flood.y)
      const reach = Math.max(0, Math.min(1, (flood.r - d) / (pitch * 1.6)))
      const crest = Math.max(0, 1 - Math.abs(flood.r - d) / (pitch * 1.1)) * flood.on
      const k = reach * flood.on * (0.2 + t.n * 0.42) * Math.max(0.25, 1 - d / (w * 0.85))
      const s = size * (1 - crest * 0.12), x = t.x - s / 2, y = t.y - s / 2
      const mix = (i) => { const base = DARK[i] + (LIGHT[i] - DARK[i]) * (0.35 + t.n * 0.65); return Math.round(base + (flood.rgb[i] - base) * k) }
      // Lit from the upper left: a shaded lip below, a bright one above.
      ctx.fillStyle = `rgba(70, 104, 178, ${0.2 + k * 0.2})`
      ctx.beginPath(); ctx.roundRect(x + 1, y + 4, s, s, round); ctx.fill()
      ctx.fillStyle = 'rgba(255, 255, 255, .95)'
      ctx.beginPath(); ctx.roundRect(x - 1, y - 1.5, s, s, round); ctx.fill()
      ctx.fillStyle = `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`
      ctx.beginPath(); ctx.roundRect(x, y, s, s, round); ctx.fill()
    }
  }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    flood.r += dt * w * 1.1
    flood.on += (flood.want - flood.on) * (1 - Math.exp(-(flood.want ? 14 : 4) * dt))
    draw()
    const busy = flood.want ? flood.r < Math.hypot(w, h) * 1.2 : flood.on > 0.004
    raf = busy ? requestAnimationFrame(tick) : 0
    if (!busy && !flood.want) { flood.on = 0; draw() }
  }
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick) } }
  if (!still) {
    for (const card of section.querySelectorAll('.quick')) {
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch') return
        const a = card.getBoundingClientRect(), b = section.getBoundingClientRect()
        flood.x = a.left - b.left + a.width / 2
        flood.y = a.top - b.top + a.height / 2
        const css = getComputedStyle(card), hex = css.getPropertyValue('--flood').trim() // a dark card names a brighter wash
        flood.rgb = hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : css.backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number)
        flood.r = Math.min(a.width, a.height) / 2
        flood.on = 0.5
        flood.want = 1
        run()
      })
      card.addEventListener('pointerleave', () => { flood.want = 0; run() })
    }
  }
  new ResizeObserver(layout).observe(section)
}
