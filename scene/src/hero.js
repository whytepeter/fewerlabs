// The studio mark as six cabinets: one block of the F per game, each holding a piece of it.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createStage, damp, model, rigCraft, still } from './stage.js'
import { boat, brawler, diver, pencil } from './toys.js'

const PITCH = 31 / 26 // block spacing in the logo, in block widths
const BLOCKS = [
  { id: 'maskbound', at: [0, 0], lining: '#5b1a3a' },
  { id: 'air-riot', at: [1, 0], lining: '#ffb08a' },
  { id: 'street-clash', at: [2, 0], lining: '#ffc01e' },
  { id: 'draw-am', at: [0, 1], lining: '#0c7a52', toy: pencil },
  { id: 'deep-dive', at: [1, 1], lining: '#0b2f6e', toy: diver },
  { id: 'ripple', at: [0, 2], lining: '#46cfe0', toy: boat },
]
BLOCKS[2].toy = brawler

function squircle(half, r, Type = THREE.Shape) {
  const s = new Type()
  s.moveTo(-half + r, -half)
  s.lineTo(half - r, -half); s.absarc(half - r, -half + r, r, -Math.PI / 2, 0)
  s.lineTo(half, half - r); s.absarc(half - r, half - r, r, 0, Math.PI / 2)
  s.lineTo(-half + r, half); s.absarc(-half + r, half - r, r, Math.PI / 2, Math.PI)
  s.lineTo(-half, -half + r); s.absarc(-half + r, -half + r, r, Math.PI, Math.PI * 1.5)
  return s
}
const tray = (outer, ro, inner, ri, depth, bevel) => {
  const shape = squircle(outer - bevel, ro - bevel)
  shape.holes.push(squircle(inner + bevel, ri + bevel, THREE.Path))
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 14 })
  g.translate(0, 0, -depth / 2 + bevel)
  return g
}

export function hero({ canvas, frame, tag, onpick }) {
  const stage = createStage(canvas, { frame, size: [3.75, 3.75], fov: 24 })
  const { scene, camera, renderer, pointer } = stage
  renderer.toneMapping = THREE.NeutralToneMapping
  const pm = new THREE.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.32
  scene.add(new THREE.HemisphereLight('#ffffff', '#5f8cff', 0.9))
  const key = new THREE.DirectionalLight('#fff4e4', 2.7)
  key.position.set(-4.5, 6, 8)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 9
  key.shadow.bias = -0.0006
  key.shadow.normalBias = 0.02
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6, near: 1, far: 22 })
  scene.add(key)
  // The wall behind is made of the same blocks, on the same spacing: a slow swell runs through it and it dips under the pointer.
  const COLS = 27, ROWS = 17
  const tileGeo = new THREE.ExtrudeGeometry(squircle(0.5 - 0.05, 0.23 - 0.05), { depth: 0.4, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 8 })
  const wall = new THREE.InstancedMesh(tileGeo, new THREE.MeshStandardMaterial({ roughness: 0.62 }), COLS * ROWS)
  wall.receiveShadow = true
  wall.frustumCulled = false
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshStandardMaterial({ color: '#1a48ba', roughness: 0.9 }))
  floor.position.z = -1.8
  floor.receiveShadow = true
  scene.add(wall, floor)
  const tiles = []
  const tint = new THREE.Color(), spot = new THREE.Matrix4()
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const n = Math.sin(c * 127.1 + r * 311.7) * 43758.5453
    const x = (c - (COLS - 1) / 2) * PITCH, y = (r - (ROWS - 1) / 2) * PITCH
    wall.setColorAt(tiles.length, tint.set('#2558d6').lerp(new THREE.Color('#1c49bd'), (n - Math.floor(n)) * 0.75))
    tiles.push({ x, y, z: 0 })
  }
  const touch = new THREE.Vector3()
  const swell = (dt, t) => {
    touch.set((pointer.px / stage.width) * 2 - 1, 1 - (pointer.py / stage.height) * 2, 0.5).unproject(camera).sub(camera.position)
    const k = (-1.3 - camera.position.z) / touch.z
    const tx = camera.position.x + touch.x * k, ty = camera.position.y + touch.y * k
    tiles.forEach((b, i) => {
      const wave = Math.sin(b.x * 0.55 + t * 0.5) * Math.cos(b.y * 0.7 - t * 0.38)
      const calm = THREE.MathUtils.smoothstep(-b.x, 0.5, 5) * 0.16 // shallower behind the words
      const near = pointer.inside && !still ? Math.exp(-((b.x - tx) ** 2 + (b.y - ty) ** 2) / 2.6) : 0
      b.z = damp(b.z, wave * 0.1 - calm - near * 0.26, dt ? 5 : 1e4, dt || 1)
      wall.setMatrixAt(i, spot.makeTranslation(b.x, b.y, -1.72 + b.z))
    })
    wall.instanceMatrix.needsUpdate = true
  }

  const mark = new THREE.Group()
  scene.add(mark)
  const shellGeo = tray(0.5, 0.23, 0.415, 0.15, 0.74, 0.024)
  const liningGeo = tray(0.43, 0.165, 0.405, 0.14, 0.66, 0.004)
  const backGeo = new THREE.ShapeGeometry(squircle(0.42, 0.155), 14)
  const lidGeo = new THREE.ShapeGeometry(squircle(0.49, 0.22), 14)
  const hitGeo = new THREE.BoxGeometry(1.1, 1.1, 0.8)
  const shell = new THREE.MeshPhysicalMaterial({ color: '#5a97ff', roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.25 })
  const hidden = new THREE.MeshBasicMaterial({ visible: false })

  const blocks = BLOCKS.map((def, i) => {
    const group = new THREE.Group()
    const body = new THREE.Mesh(shellGeo, shell)
    const lining = new THREE.Mesh(liningGeo, new THREE.MeshStandardMaterial({ color: def.lining, roughness: 0.7 }))
    lining.position.z = -0.035
    const back = new THREE.Mesh(backGeo, lining.material)
    back.position.z = -0.33
    const lid = new THREE.Mesh(lidGeo, shell)
    lid.position.z = -0.36
    lid.rotation.y = Math.PI
    for (const m of [body, lining, back, lid]) { m.castShadow = true; m.receiveShadow = true }
    const hit = new THREE.Mesh(hitGeo, hidden)
    hit.userData.block = i
    const shelf = new THREE.Group()
    shelf.position.set(-0.035, 0, 0.1)
    group.add(body, lining, back, lid, hit, shelf)
    mark.add(group)
    const home = new THREE.Vector3((def.at[0] - 1) * PITCH, (1 - def.at[1]) * PITCH, 0)
    const b = { ...def, i, group, shelf, hit, home, lift: 0, on: 0, pop: 0, arrive: still ? 1 : 0, wait: 0.12 + i * 0.09, toyGroup: null }
    if (def.toy) place(b, def.toy())
    return b
  })
  function place(b, toy) { b.toyGroup = toy; b.shelf.add(toy) }

  const glass = new THREE.MeshStandardMaterial({ color: '#bfe6ff', roughness: 0.08, transparent: true, opacity: 0.35 })
  model('craft-red-baron').then((g) => {
    const craft = rigCraft(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), glass)
    craft.holder.scale.setScalar(0.86 / Math.max(craft.size.x, craft.size.z))
    const toy = new THREE.Group()
    const tilt = new THREE.Group()
    tilt.add(craft.holder)
    toy.add(tilt)
    tilt.rotation.set(0.42, Math.PI + 0.62, 0, 'XYZ')
    toy.position.z = 0.08
    toy.userData.animate = (t, on) => { toy.rotation.z = Math.sin(t * 1.3) * 0.05 + Math.sin(t * 5) * 0.12 * on; toy.position.y = Math.sin(t * 1.6) * 0.02 }
    place(blocks[1], toy)
  }).catch(() => {})
  model('zaki-mask').then((g) => {
    const mask = g.scene.clone(true)
    const box = new THREE.Box3().setFromObject(mask)
    const k = 0.7 / (box.max.y - box.min.y)
    mask.scale.multiplyScalar(k)
    mask.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k)
    mask.traverse((o) => {
      if (!o.isMesh) return
      o.castShadow = o.receiveShadow = true
      const map = o.material.map
      o.material = new THREE.MeshStandardMaterial({ map, roughness: 0.42, side: THREE.DoubleSide, emissive: '#ff9a4a', emissiveMap: map, emissiveIntensity: 0.22 })
    })
    const toy = new THREE.Group()
    toy.add(mask)
    toy.userData.animate = (t, on) => { toy.rotation.y = 0.2 + Math.sin(t * 0.9) * 0.16 + Math.sin(t * 4) * 0.35 * on; toy.position.y = Math.sin(t * 1.4) * 0.015 }
    place(blocks[0], toy)
  }).catch(() => {})

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const world = new THREE.Vector3()
  let hot = -1
  const cast = (x, y) => {
    ndc.set((x / stage.width) * 2 - 1, -(y / stage.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const [h] = ray.intersectObjects(blocks.map((b) => b.hit), false)
    return h ? h.object.userData.block : -1
  }
  canvas.addEventListener('click', (e) => {
    const c = canvas.getBoundingClientRect()
    const i = cast(e.clientX - c.left, e.clientY - c.top)
    if (i >= 0) onpick(blocks[i].id)
  })
  const names = Object.fromEntries([...document.querySelectorAll('[data-game]')].map((n) => [n.dataset.game, n.dataset.name]))

  // Starts away from the wall and falls into the shape of the mark.
  const spring = (k) => 1 - Math.exp(-6.2 * k) * Math.cos(7.5 * k)
  let clock = 0
  stage.update = (dt, t) => {
    clock += dt
    swell(dt, still ? 0 : t)
    const next = pointer.over ? cast(pointer.px, pointer.py) : -1
    if (next !== hot) {
      hot = next
      canvas.style.cursor = hot >= 0 ? 'pointer' : ''
      tag.classList.toggle('on', hot >= 0)
      if (hot >= 0) tag.textContent = names[blocks[hot].id]
    }
    const left = THREE.MathUtils.clamp(-canvas.getBoundingClientRect().top / stage.height, 0, 1)
    const lean = still ? 0 : 1
    mark.rotation.y = damp(mark.rotation.y, -0.3 + pointer.x * 0.16 * lean, 4, dt)
    mark.rotation.x = damp(mark.rotation.x, 0.12 + pointer.y * 0.1 * lean + left * 0.5 * lean, 4, dt)
    for (const b of blocks) {
      const k = still ? 1 : spring(Math.max(0, clock - b.wait))
      b.on = damp(b.on, b.i === hot ? 1 : 0, 9, dt)
      const drift = still ? 0 : Math.sin(t * 0.8 + b.i * 1.7) * 0.025
      b.group.position.set(
        b.home.x * (1 + (1 - k) * 0.55), b.home.y * (1 + (1 - k) * 0.55),
        (1 - k) * 4.2 + b.on * 0.5 + drift + left * (0.4 + b.i * 0.28) * lean)
      b.group.rotation.set((1 - k) * (b.i % 2 ? 1.1 : -0.9), (1 - k) * (b.i % 3 - 1) * 1.4, 0)
      b.group.scale.setScalar(clock < b.wait && !still ? 0.0001 : Math.min(1, 0.4 + k * 0.6))
      if (b.toyGroup) {
        b.pop = damp(b.pop, 1, 7, dt)
        b.toyGroup.scale.setScalar(Math.max(0.0001, b.pop) * (1 + b.on * 0.12))
        b.toyGroup.userData.animate?.(still ? 0.6 : t, still ? 0 : b.on)
        b.shelf.position.z = 0.1 + b.on * 0.18
      }
    }
    if (hot >= 0) {
      world.set(0, -0.56, 0.4)
      blocks[hot].group.localToWorld(world).project(camera)
      tag.style.transform = `translate(${((world.x + 1) / 2) * stage.width}px, ${((1 - world.y) / 2) * stage.height}px) translate(-50%, 0)`
    }
  }
  stage.finish = () => { clock = 9; for (const b of blocks) b.pop = 1 }
  return stage
}
