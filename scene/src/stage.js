import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const cache = new Map()
/** Loads assets/models/<name>.glb once and shares the result. */
export function model(name) {
  if (!cache.has(name)) {
    const p = loader.loadAsync(`assets/models/${name}.glb`)
    p.catch(() => cache.delete(name))
    cache.set(name, p)
  }
  return cache.get(name)
}

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches

/** Frame-rate independent ease toward a target. */
export const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt))

/** A stepped ramp for toon shading. */
export function ramp(...steps) {
  const t = new THREE.DataTexture(new Uint8Array(steps.flatMap((s) => [s, s, s, 255])), steps.length, 1)
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}

/**
 * One canvas, one scene. `frame` is the element the subject should fill: the camera is placed so that
 * `size` world units ([w, h], centred on the origin) fit inside it, wherever the page layout puts it.
 * Draws only while the canvas is on screen.
 */
export function createStage(canvas, { frame, size, fov = 28, shadows = true }) {
  // No real graphics chip: refuse, so the page shows the still picture instead of a scene that freezes it.
  const renderer = new THREE.WebGLRenderer({ canvas, failIfMajorPerformanceCaveat: true, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.75 : 2))
  renderer.shadowMap.enabled = shadows
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200)
  const pointer = { x: 0, y: 0, px: -1e4, py: -1e4, over: false, inside: false }
  const stage = { renderer, scene, camera, canvas, pointer, size, update: () => {}, width: 1, height: 1 }

  function layout() {
    const c = canvas.getBoundingClientRect()
    const f = frame.getBoundingClientRect()
    if (!c.width || !c.height || !f.width || !f.height) return
    stage.width = c.width
    stage.height = c.height
    renderer.setSize(c.width, c.height, false)
    const perUnit = Math.min(f.width / stage.size[0], f.height / stage.size[1])
    camera.aspect = c.width / c.height
    stage.distance = c.height / (perUnit * 2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)))
    camera.position.set(0, 0, stage.distance)
    const cx = f.left - c.left + f.width / 2
    const cy = f.top - c.top + f.height / 2
    camera.setViewOffset(c.width, c.height, c.width / 2 - cx, c.height / 2 - cy, c.width, c.height)
    stage.onlayout?.()
  }
  stage.layout = layout
  const watch = new ResizeObserver(layout)
  watch.observe(canvas)
  watch.observe(frame)
  layout()

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    const c = canvas.getBoundingClientRect()
    pointer.px = e.clientX - c.left
    pointer.py = e.clientY - c.top
    pointer.x = (e.clientX / innerWidth) * 2 - 1
    pointer.y = (e.clientY / innerHeight) * 2 - 1
    pointer.over = e.target === canvas
    pointer.inside = pointer.py >= 0 && pointer.py <= c.height
  }, { passive: true })

  let visible = false, raf = 0, last = 0, time = 0
  const tick = (now) => {
    raf = requestAnimationFrame(tick)
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    time += dt
    stage.update(dt, time)
    renderer.render(scene, camera)
  }
  const sync = () => {
    cancelAnimationFrame(raf)
    if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick) }
  }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync() }, { rootMargin: '80px' }).observe(canvas)
  document.addEventListener('visibilitychange', sync)
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf) })
  canvas.addEventListener('webglcontextrestored', sync)
  /** For screenshots and tests: draw one frame at a set time. */
  stage.draw = (dt = 0, t = time) => { stage.update(dt, t); renderer.render(scene, camera) }
  return stage
}

/** Turns the exported craft's rotors into groups that spin about their own hubs. */
export function rigCraft(gltf, material, glass) {
  const root = gltf.scene.clone(true)
  const rotors = []
  root.updateMatrixWorld(true)
  const nodes = []
  root.traverse((o) => { if (o.userData.pivot) nodes.push(o) })
  for (const node of nodes) {
    const hub = new THREE.Group()
    hub.position.fromArray(node.userData.pivot)
    node.parent.add(hub)
    hub.updateMatrixWorld(true)
    hub.attach(node)
    rotors.push({ hub, axis: new THREE.Vector3().fromArray(node.userData.axis).normalize(), rate: node.userData.rate })
  }
  root.traverse((o) => {
    if (!o.isMesh) return
    const clear = o.material.transparent
    o.material = clear ? glass : material
    o.castShadow = !clear
    o.receiveShadow = !clear
  })
  const box = new THREE.Box3().setFromObject(root)
  root.position.sub(box.getCenter(new THREE.Vector3()))
  const holder = new THREE.Group()
  holder.add(root)
  return { holder, size: box.getSize(new THREE.Vector3()), spin(angle) { for (const r of rotors) r.hub.rotateOnAxis(r.axis, angle * r.rate) } }
}
