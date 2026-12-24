// The small objects in the cabinets, built from primitives after each game's own art.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const paint = (color, roughness = 0.45, extra) => new THREE.MeshStandardMaterial({ color, roughness, ...extra })
const add = (group, geometry, material, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = []) => {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  m.castShadow = m.receiveShadow = true
  group.add(m)
  return m
}

/** Draw Am: a fat pencil, mid-scribble. */
export function pencil() {
  const g = new THREE.Group()
  const p = new THREE.Group()
  const yellow = paint('#ffc21a')
  const body = new THREE.CylinderGeometry(0.105, 0.105, 0.46, 6)
  add(p, body.toNonIndexed(), yellow, [0, 0.05, 0]).geometry.computeVertexNormals()
  add(p, new THREE.CylinderGeometry(0.103, 0.034, 0.13, 24), paint('#f6d3a0', 0.8), [0, -0.245, 0])
  add(p, new THREE.ConeGeometry(0.034, 0.05, 24), paint('#1c1a17'), [0, -0.335, 0], [Math.PI, 0, 0])
  add(p, new THREE.CylinderGeometry(0.108, 0.108, 0.07, 32), paint('#d5dbe2', 0.25, { metalness: 0.7 }), [0, 0.312, 0])
  add(p, new THREE.CylinderGeometry(0.1, 0.105, 0.09, 32), paint('#ff7d86', 0.8), [0, 0.39, 0])
  p.position.set(0.09, 0.07, 0.12)
  p.rotation.set(0.25, 0, -0.62)
  g.add(p)
  const pts = []
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    pts.push(new THREE.Vector3(-0.3 + t * 0.24 + Math.sin(t * 19) * 0.055, -0.19 + Math.cos(t * 19) * 0.085 * (1 - t * 0.5), -0.24))
  }
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.017, 8), paint('#fff6dc', 0.7))
  g.userData.animate = (t, on) => { p.position.x = 0.09 + Math.sin(t * 7) * 0.035 * on; p.position.y = 0.07 + Math.cos(t * 7) * 0.02 * on }
  return g
}

/** Street Clash: the Agbero, grinning, strapped to a jetpack with a rifle across his chest. */
export function brawler() {
  const g = new THREE.Group()
  const all = new THREE.Group()
  const skin = paint('#b4582a', 0.6), hair = paint('#1b1614', 0.9), ink = paint('#17120f', 0.5), white = paint('#ffffff', 0.3)
  const vest = paint('#f4e9d6', 0.85), red = paint('#e2412c', 0.35), steel = paint('#cfd6de', 0.28, { metalness: 0.5 }), gun = paint('#33373f', 0.35, { metalness: 0.4 }), wood = paint('#9a5524', 0.6)
  const head = new THREE.Group()
  add(head, new RoundedBoxGeometry(0.4, 0.34, 0.36, 6, 0.075), skin)
  add(head, new RoundedBoxGeometry(0.424, 0.115, 0.384, 4, 0.045), hair, [0, 0.158, -0.004])
  for (const x of [-0.12, 0, 0.12]) add(head, new RoundedBoxGeometry(0.115, 0.06, 0.33, 3, 0.02), hair, [x, 0.212 - Math.abs(x) * 0.1, -0.01])
  add(head, new RoundedBoxGeometry(0.412, 0.13, 0.2, 3, 0.03), hair, [0, 0.07, -0.09])
  for (const s of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.06, 24, 18), skin, [s * 0.21, -0.015, -0.01]).scale.set(0.55, 1.1, 1)
    add(head, new THREE.SphereGeometry(0.06, 28, 20), white, [s * 0.088, 0.012, 0.166]).scale.set(1, 0.86, 0.42)
    add(head, new THREE.SphereGeometry(0.028, 20, 14), ink, [s * 0.088 + 0.02, 0.01, 0.188]).scale.set(1, 1.15, 0.4)
    add(head, new RoundedBoxGeometry(0.15, 0.052, 0.055, 3, 0.014), ink, [s * 0.088, 0.068, 0.186], [0, 0, s * 0.3])
  }
  add(head, new RoundedBoxGeometry(0.05, 0.055, 0.05, 3, 0.02), skin, [0.004, -0.034, 0.19])
  add(head, new RoundedBoxGeometry(0.19, 0.068, 0.03, 4, 0.024), ink, [0.02, -0.1, 0.174], [0, 0, 0.12])
  add(head, new RoundedBoxGeometry(0.165, 0.042, 0.03, 4, 0.016), white, [0.02, -0.098, 0.18], [0, 0, 0.12])
  head.position.y = 0.1
  all.add(head)
  add(all, new RoundedBoxGeometry(0.3, 0.24, 0.2, 5, 0.06), vest, [0, -0.17, -0.02])
  const flames = []
  const hot = new THREE.MeshBasicMaterial({ color: '#ffb21c' }), core = new THREE.MeshBasicMaterial({ color: '#fff3b8' })
  for (const s of [-1, 1]) {
    add(all, new THREE.CapsuleGeometry(0.066, 0.2, 8, 20), red, [s * 0.2, -0.11, -0.14])
    add(all, new THREE.CylinderGeometry(0.07, 0.07, 0.035, 24), steel, [s * 0.2, -0.13, -0.14])
    add(all, new THREE.CylinderGeometry(0.036, 0.06, 0.055, 20), steel, [s * 0.2, -0.265, -0.14])
    const f = new THREE.Group()
    add(f, new THREE.ConeGeometry(0.046, 0.14, 18), hot, [0, -0.07, 0], [Math.PI, 0, 0]).castShadow = false
    add(f, new THREE.ConeGeometry(0.024, 0.08, 14), core, [0, -0.04, 0.02], [Math.PI, 0, 0]).castShadow = false
    f.position.set(s * 0.2, -0.29, -0.14)
    all.add(f)
    flames.push(f)
    add(all, new THREE.CapsuleGeometry(0.046, 0.1, 6, 16), skin, [s * 0.175, -0.165, 0.045], [0.9, 0, s * 0.25])
  }
  const rifle = new THREE.Group()
  add(rifle, new RoundedBoxGeometry(0.24, 0.06, 0.045, 3, 0.012), gun)
  add(rifle, new THREE.CylinderGeometry(0.012, 0.012, 0.2, 12), gun, [0.2, 0.01, 0], [0, 0, Math.PI / 2])
  add(rifle, new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12), gun, [0.3, 0.01, 0], [0, 0, Math.PI / 2])
  add(rifle, new RoundedBoxGeometry(0.1, 0.05, 0.052, 3, 0.014), wood, [0.12, -0.004, 0])
  add(rifle, new RoundedBoxGeometry(0.12, 0.066, 0.04, 3, 0.016), wood, [-0.165, -0.014, 0], [0, 0, 0.14])
  add(rifle, new THREE.TorusGeometry(0.1, 0.022, 10, 18, 0.95), gun, [-0.07, -0.075, 0], [0, 0, -0.62])
  for (const x of [-0.05, 0.13]) add(rifle, new THREE.SphereGeometry(0.044, 20, 14), skin, [x, -0.03, 0.02])
  rifle.position.set(0, -0.21, 0.17)
  rifle.rotation.z = 0.2
  all.add(rifle)
  all.scale.setScalar(1.06)
  all.position.y = 0.02
  all.rotation.set(0.06, 0.38, 0)
  g.add(all)
  g.userData.animate = (t, on) => {
    all.position.y = 0.01 + Math.sin(t * 1.7) * 0.014 + on * 0.035
    all.rotation.z = Math.sin(t * 2.1) * 0.03
    rifle.position.x = -Math.max(0, Math.sin(t * 26)) * 0.022 * on
    flames.forEach((f, i) => f.scale.set(1, 0.55 + on * 0.75 + Math.sin(t * 31 + i * 2) * 0.12, 1))
  }
  g.userData.animate(0.6, 0)
  return g
}

/** Deep Dive: Little Brass, a round yellow diver under a silver cap. */
export function diver() {
  const g = new THREE.Group()
  const head = new THREE.Group()
  const ink = paint('#16233b', 0.4), silver = paint('#dfe7ef', 0.22, { metalness: 0.35 }), white = paint('#ffffff', 0.25)
  add(head, new THREE.SphereGeometry(0.28, 48, 32), paint('#ffd23f', 0.38))
  add(head, new THREE.SphereGeometry(0.292, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.4), silver)
  add(head, new THREE.TorusGeometry(0.279, 0.026, 12, 56), silver, [0, 0.09, 0], [Math.PI / 2, 0, 0])
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; add(head, new THREE.SphereGeometry(0.011, 8, 6), ink, [Math.sin(a) * 0.304, 0.09, Math.cos(a) * 0.304]) }
  add(head, new THREE.CylinderGeometry(0.06, 0.072, 0.075, 28), silver, [0, 0.315, 0])
  for (const s of [-1, 1]) {
    add(head, new THREE.SphereGeometry(0.076, 28, 20), white, [s * 0.084, -0.012, 0.226]).scale.set(1, 1.22, 0.62)
    add(head, new THREE.SphereGeometry(0.034, 20, 14), ink, [s * 0.08 + 0.014, -0.014, 0.269]).scale.set(1, 1.1, 0.42)
    add(head, new RoundedBoxGeometry(0.15, 0.036, 0.05, 3, 0.016), ink, [s * 0.075, 0.075, 0.274], [0, s * 0.22, s * 0.2])
  }
  add(head, new THREE.TorusGeometry(0.052, 0.011, 10, 24, Math.PI), ink, [0.02, -0.125, 0.248], [0.4, 0, Math.PI])
  head.rotation.set(0.04, 0.32, 0)
  head.position.y = -0.045
  g.add(head)
  const bubbles = []
  const film = new THREE.MeshStandardMaterial({ color: '#c9f4ff', roughness: 0.05, transparent: true, opacity: 0.55 })
  for (const [x, y, r] of [[-0.3, 0.08, 0.038], [-0.33, 0.23, 0.025], [0.31, 0.2, 0.032], [0.27, 0.32, 0.018]]) { const b = add(g, new THREE.SphereGeometry(r, 18, 14), film, [x, y, 0.1]); b.castShadow = false; bubbles.push([b, y]) }
  g.userData.animate = (t, on) => { head.rotation.z = Math.sin(t * 2.4) * 0.12 * on; bubbles.forEach(([b, y], i) => { b.position.y = y + Math.sin(t * 1.6 + i * 2) * 0.03 }) }
  return g
}

/** Ripple: a folded paper boat on spreading rings. */
export function boat() {
  const g = new THREE.Group()
  const b = new THREE.Group()
  // Hull: two outward-leaning sides meeting at bow and stern; sail: the folded peak between them.
  const L = 0.34, h = 0.17, w = 0.15
  const v = {
    bow: [L, h, 0], stern: [-L, h, 0], kf: [L * 0.55, 0, 0], ka: [-L * 0.55, 0, 0],
    pf: [0, h * 0.92, w], sf: [0, h * 0.92, -w], kp: [0, 0, 0.075], ks: [0, 0, -0.075], top: [0, 0.4, 0], sa: [-0.17, 0.09, 0], sb: [0.17, 0.09, 0],
  }
  const tris = [
    ['bow', 'pf', 'kf'], ['kf', 'pf', 'kp'], ['kp', 'pf', 'ka'], ['ka', 'pf', 'stern'],
    ['bow', 'kf', 'sf'], ['kf', 'ks', 'sf'], ['ks', 'ka', 'sf'], ['ka', 'stern', 'sf'],
    ['kf', 'kp', 'ks'], ['kp', 'ka', 'ks'], ['top', 'sa', 'pf2'], ['top', 'pf2', 'sb'], ['top', 'sb', 'sf2'], ['top', 'sf2', 'sa'],
  ]
  v.pf2 = [0, 0.09, 0.055]
  v.sf2 = [0, 0.09, -0.055]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((t) => t.flatMap((k) => v[k])), 3))
  geo.computeVertexNormals()
  add(b, geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, side: THREE.DoubleSide }))
  b.position.y = -0.17
  b.rotation.y = -0.5
  g.add(b)
  const water = new THREE.Group()
  const rings = []
  for (let i = 0; i < 3; i++) {
    const r = add(water, new THREE.TorusGeometry(1, 0.03, 8, 72), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, transparent: true, opacity: 0.8 }), [], [Math.PI / 2, 0, 0])
    r.castShadow = false
    rings.push(r)
  }
  water.position.y = -0.155
  g.add(water)
  g.rotation.x = 0.36
  g.userData.animate = (t, on) => {
    rings.forEach((r, i) => { const k = (t * (0.16 + on * 0.25) + i / 3) % 1; const s = 0.1 + k * 0.3; r.scale.set(s, s, s); r.material.opacity = 0.85 * (1 - k) })
    b.rotation.z = Math.sin(t * 1.7) * (0.04 + on * 0.08)
    b.position.y = -0.17 + Math.sin(t * 1.7 + 1) * 0.012
  }
  g.userData.animate(0.6, 0)
  return g
}
