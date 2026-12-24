// An Air Riot craft in flight: rings, clouds and peaks stream past while it banks with the pointer.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createStage, damp, model, ramp, rigCraft, still } from './stage.js'

const rand = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(4711)

export function airriot({ canvas, frame }) {
  const stage = createStage(canvas, { frame, size: [7.4, 4.9], fov: 34, shadows: false })
  const { scene, renderer, pointer } = stage
  renderer.toneMapping = THREE.NoToneMapping
  scene.fog = new THREE.Fog('#f3c4bd', 30, 95)
  stage.onlayout = () => { scene.fog.near = stage.distance + 14; scene.fog.far = stage.distance + 78 }
  stage.onlayout()
  scene.add(new THREE.HemisphereLight('#ffffff', '#e2a7b4', 1.9))
  const sun = new THREE.DirectionalLight('#fff1d6', 2.3)
  sun.position.set(-5, 8, 7)
  scene.add(sun)

  const cel = ramp(150, 150, 255)
  const paint = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(130, 185, 255), side: THREE.DoubleSide })
  const glass = new THREE.MeshToonMaterial({ color: '#d8f2ff', transparent: true, opacity: 0.42, gradientMap: cel, depthWrite: false })
  // The game's ink line: the hull again, back faces only, pushed out in screen space.
  const ink = new THREE.MeshBasicMaterial({ color: '#2b2927', side: THREE.BackSide })
  ink.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec3 inkN = normalize(normalMatrix * normal);
      gl_Position.xy += normalize(inkN.xy + 1e-5) * vec2(projectionMatrix[1][1] / projectionMatrix[0][0], 1.0).yx * 0.0022 * gl_Position.w;`)
  }

  // Travel runs along the course's own z; the course is turned so the craft comes three-quarters at us.
  const course = new THREE.Group()
  course.rotation.set(0.1, Math.PI - 0.72, 0)
  scene.add(course)

  const flow = []
  const stream = (object, z, span, speed) => { object.position.z = z; course.add(object); flow.push({ object, span, speed }) }

  // Boost rings, in the race's red and white.
  const ringRed = new THREE.MeshToonMaterial({ color: '#d8402f', gradientMap: cel })
  const ringWhite = new THREE.MeshToonMaterial({ color: '#fff4e2', gradientMap: cel })
  const arc = new THREE.TorusGeometry(3.3, 0.2, 10, 8, Math.PI / 8)
  for (let r = 0; r < 3; r++) {
    const ring = new THREE.Group()
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(arc, i % 2 ? ringRed : ringWhite); m.rotation.z = (i * Math.PI) / 8; ring.add(m) }
    stream(ring, -30 + r * 30, 90, 1)
    flow.at(-1).fade = true
  }
  // Clouds: clumps of puffs, flat underneath.
  const puff = new THREE.MeshToonMaterial({ color: '#fff3f0', gradientMap: ramp(195, 225, 255) })
  const clouds = Array.from({ length: 5 }, () => mergeGeometries(Array.from({ length: 9 }, (_, i) => {
    const s = 0.7 + rand() * 1.1
    const g = new THREE.IcosahedronGeometry(s, 3)
    g.translate((i - 4) * 0.95 + rand() * 0.5, s * 0.55 + rand() * 0.5 * (1 - Math.abs(i - 4) / 5), rand() * 1.8 - 0.9)
    return g.scale(1, 0.72, 1)
  })))
  for (let i = 0; i < 20; i++) {
    const c = new THREE.Mesh(clouds[i % 5], puff)
    const side = i % 2 ? 1 : -1
    c.position.set(side * (9 + rand() * 24), -9 + rand() * 16, 0)
    c.scale.setScalar(0.7 + rand() * 1.5)
    stream(c, -80 + i * 8, 160, 0.5)
    flow.at(-1).size = c.scale.x
  }
  // Snow peaks below.
  const rock = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(165, 215, 255) })
  const peak = (() => {
    const g = new THREE.ConeGeometry(10, 17, 9, 7).toNonIndexed()
    const p = g.attributes.position
    const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const n = Math.sin(v.x * 1.7 + v.y) * Math.cos(v.z * 1.3 - v.y * 0.8)
      const k = 1 + n * 0.17
      p.setXYZ(i, v.x * k, v.y + n * 0.9, v.z * k)
    }
    g.computeVertexNormals()
    const col = [], snow = new THREE.Color('#fff6fb'), stone = new THREE.Color('#8b6b86')
    for (let i = 0; i < p.count; i += 3) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
      const c = y + Math.sin(i * 1.3) * 2.2 > 0.5 ? snow : stone
      for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b)
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    return g
  })()
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(peak, rock)
    m.position.set((i % 2 ? 1 : -1) * (6 + rand() * 40), -20 - rand() * 5, 0)
    m.rotation.y = rand() * 6
    m.scale.set(0.8 + rand() * 0.9, 0.6 + rand() * 0.9, 0.8 + rand() * 0.9)
    stream(m, -85 + i * 8, 176, 0.42)
  }
  // Wind streaks.
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.02, 2.4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), 40)
  streaks.frustumCulled = false
  course.add(streaks)
  const lines = Array.from({ length: 40 }, () => [(rand() - 0.5) * 18, (rand() - 0.5) * 12, rand() * 60, 0.7 + rand() * 0.7])

  const made = new Map()
  async function build(id) {
    if (made.has(id)) return made.get(id)
    const craft = rigCraft(await model(`craft-${id}`), paint, glass)
    if (made.has(id)) return made.get(id)
    craft.holder.scale.setScalar(5.9 / Math.max(craft.size.x, craft.size.z, craft.size.y * 1.5))
    const hulls = []
    craft.holder.traverse((o) => { if (o.isMesh && o.material === paint) hulls.push(o) })
    for (const o of hulls) { const line = new THREE.Mesh(o.geometry, ink); o.add(line) }
    made.set(id, craft)
    return craft
  }

  let now = null, leaving = null, wanted = null, enter = 1, exit = 1, roll = 0, trick = 0
  stage.show = async (id) => {
    wanted = id
    const craft = await build(id)
    if (wanted !== id || now === craft) return
    if (leaving) course.remove(leaving.holder)
    leaving = still ? null : now
    if (still && now) course.remove(now.holder)
    now = craft
    enter = still ? 1 : 0
    exit = 0
    course.add(craft.holder)
  }
  stage.roll = () => { if (!still && trick <= 0) trick = 1 }
  canvas.addEventListener('click', stage.roll)

  const dummy = new THREE.Object3D()
  const where = new THREE.Vector3()
  let travel = 0
  stage.update = (dt, t) => {
    if (!still) travel = dt * 21
    else travel = 0
    for (const f of flow) {
      f.object.position.z += travel * f.speed
      if (f.object.position.z > f.span / 2) f.object.position.z -= f.span
      // Rings shrink away once passed, so they never sit behind the text.
      // Clouds thin out before they reach the lens, so none blots out the craft.
      if (f.size) f.object.scale.setScalar(Math.max(0.0001, f.size * (1 - THREE.MathUtils.smoothstep(f.object.getWorldPosition(where).z, -9, -1))))
      if (f.fade) f.object.scale.setScalar(Math.max(0.0001, 1 - THREE.MathUtils.smoothstep(f.object.position.z, 0, 9)))
    }
    lines.forEach((l, i) => {
      l[2] = (l[2] + travel * 2.2 * l[3]) % 60
      dummy.position.set(l[0], l[1], l[2] - 30)
      dummy.updateMatrix()
      streaks.setMatrixAt(i, dummy.matrix)
    })
    streaks.instanceMatrix.needsUpdate = true
    if (!now) return
    enter = damp(enter, 1, 3.2, dt)
    if (leaving) {
      exit = Math.min(1, exit + dt * 1.5)
      leaving.holder.position.z = -exit * exit * 46
      leaving.holder.position.y = exit * exit * 7
      leaving.spin(dt * 16)
      if (exit === 1) { course.remove(leaving.holder); leaving = null }
    }
    trick = Math.max(0, trick - dt * 1.15)
    const e = trick * trick * (3 - 2 * trick)
    const px = still ? 0 : pointer.x, py = still ? 0 : pointer.y
    roll = damp(roll, px * 0.55, 3.5, dt)
    const h = now.holder
    h.position.set(-roll * 0.9, -py * 0.45 + (still ? 0 : Math.sin(t * 1.3) * 0.12) - (1 - enter) * 4, (1 - enter) * 34)
    h.rotation.set(-py * 0.16 + (still ? 0 : Math.sin(t * 1.3 + 0.8) * 0.03) + (1 - enter) * 0.4, roll * 0.25, roll + (still ? 0.12 : Math.sin(t * 0.9) * 0.05 + 0.12) + e * Math.PI * 2)
    now.spin(still ? 0 : dt * 16)
  }
  return stage
}
