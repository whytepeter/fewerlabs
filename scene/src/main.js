import { blockField } from './field.js'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const stages = (window.stages = {})

/** Runs `go` once, when the element is about to come into view. */
const near = (el, go, margin = '700px') => {
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); go() } }, { rootMargin: margin })
  io.observe(el)
}
/** No WebGL (or a failed download): show the still picture instead. */
const fallback = (section) => {
  const img = $('.poster', section)
  if (img?.dataset.src) { img.src = img.dataset.src; img.hidden = false }
  $('canvas', section)?.remove()
  section.classList.add('flat')
}
/** Can this device draw 3D with a real graphics chip? Asked once, before downloading any of the 3D code. */
const chip = (() => {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
})()
const scene = (section, load) => (chip ? load() : Promise.reject(new Error('no graphics chip'))).catch((error) => { console.warn('3D scene unavailable:', error.message); fallback(section) })

/** Waits until the page has loaded and the browser has a quiet moment, so the words are up first. */
const settled = () => new Promise((go) => {
  const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1200 }) : setTimeout(go, 200))
  document.readyState === 'complete' ? idle() : addEventListener('load', idle, { once: true })
})

/* Hero: the six cabinets */
const top = $('.hero')
scene(top, async () => {
  await settled()
  const { hero } = await import('./hero.js')
  stages.hero = hero({
    canvas: $('canvas', top), frame: $('.hero-frame'), tag: $('.hero-tag'),
    onpick: (id) => document.getElementById(id)?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' }),
  })
  top.classList.add('live')
})

/** A row of buttons where one is pressed. */
const picker = (root, onpick) => {
  const buttons = $$('button', root)
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    for (const x of buttons) x.setAttribute('aria-pressed', String(x === b))
    onpick(b)
  })
}

/* Maskbound */
const mb = $('#maskbound')
let fighter = 'zaki', masked = true
const describe = (b) => {
  fighter = b.dataset.id
  mb.dataset.fighter = fighter
  $('.who-mask', mb).textContent = b.dataset.mask
  $('.who-line', mb).textContent = b.dataset.line
  stages.maskbound?.show(fighter)
}
picker($('.fighters'), describe)
const toggle = $('.mask-toggle')
toggle.addEventListener('click', () => {
  masked = !masked
  toggle.textContent = masked ? 'Take the mask off' : 'Put the mask on'
  stages.maskbound?.wear(masked)
})
near(mb, () => scene(mb, async () => {
  const { maskbound } = await import('./maskbound.js')
  stages.maskbound = maskbound({ canvas: $('canvas', mb), frame: $('.stage-frame', mb) })
  stages.maskbound.wear(masked)
  await stages.maskbound.show(fighter)
  mb.classList.add('live')
}))

/* Air Riot */
const ar = $('#air-riot')
let craft = 'hot-rod'
picker($('.hangar'), (b) => {
  craft = b.dataset.id
  $('.craft-name', ar).textContent = b.textContent
  $('.craft-line', ar).textContent = b.dataset.line
  stages.airriot?.show(craft)
})
near(ar, () => scene(ar, async () => {
  const { airriot } = await import('./airriot.js')
  stages.airriot = airriot({ canvas: $('canvas', ar), frame: $('.stage-frame', ar) })
  await stages.airriot.show(craft)
  ar.classList.add('live')
}))

/* Gameplay loops: play only while on screen; the button always works */
for (const reel of $$('.reel')) {
  const video = $('video', reel), button = $('button', reel)
  let wanted = !still
  const label = () => { button.textContent = video.paused ? 'Play' : 'Pause'; button.setAttribute('aria-label', `${button.textContent} the gameplay video`) }
  video.addEventListener('play', label)
  video.addEventListener('pause', label)
  button.addEventListener('click', () => { wanted = video.paused; wanted ? video.play().catch(() => {}) : video.pause() })
  new IntersectionObserver(([e]) => { e.isIntersecting && wanted ? video.play().catch(() => {}) : video.pause() }, { threshold: 0.35 }).observe(video)
}

/* Cards lean toward the pointer */
if (!still && matchMedia('(hover: hover)').matches) {
  for (const card of $$('.quick')) {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect()
      card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`)
      card.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 9}deg`)
    })
    card.addEventListener('pointerleave', () => { card.style.setProperty('--ry', '0deg'); card.style.setProperty('--rx', '0deg') })
  }
}

/* Cards play the game: on hover or focus with a mouse, or while centred on screen with touch */
const cards = $$('.quick').map((card) => {
  const video = $('video', card)
  let on = false
  video.addEventListener('playing', () => { if (on) card.classList.add('playing') })
  return {
    card,
    play(want) {
      if (want === on) return
      on = want
      if (!on) { card.classList.remove('playing'); video.pause(); return }
      if (!video.src) video.src = video.dataset.src
      video.currentTime = 0
      video.play().catch(() => {})
    },
  }
})
if (!still) {
  if (matchMedia('(hover: hover)').matches) {
    for (const c of cards) {
      c.card.addEventListener('pointerenter', () => c.play(true))
      c.card.addEventListener('pointerleave', () => c.play(false))
      c.card.addEventListener('focus', () => { if (c.card.matches(':focus-visible')) c.play(true) })
      c.card.addEventListener('blur', () => c.play(false))
    }
  } else {
    const io = new IntersectionObserver((seen) => { for (const e of seen) cards.find((c) => c.card === e.target).play(e.isIntersecting) }, { rootMargin: '-42% 0px -42% 0px' })
    for (const c of cards) io.observe(c.card)
  }
}

/* The pale sections sit on a wall of blocks, like the opening screen */
for (const section of $$('.field')) blockField(section, still)

/* Footer: the letters rise into place the first time they are seen */
const word = $('.foot-word')
if (!still) { word.classList.add('wait'); near(word, () => word.classList.remove('wait'), '-8% 0px') }

/* Copy an install command */
for (const b of $$('.copy')) {
  const text = b.textContent
  b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied' } catch { b.textContent = 'Copy failed' }
    setTimeout(() => { b.textContent = text }, 1600)
  })
}
