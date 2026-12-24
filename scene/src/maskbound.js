// A Maskbound fighter on a plinth, their mask looming behind them. Drag to turn, take the mask off.
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { createStage, damp, model, ramp, still } from './stage.js'

// Where each mask sits on the resting body, from the game's own model data (metres).
const FIGHTERS = {
  zaki: { at: [0, 1.522, 0.09], height: 0.314, eyes: [0.22, 0.52, 0.16, 0.085], glow: '#ff8a1e', deep: '#7a1a14', bits: 'ember' },
  kade: { at: [0, 1.607, 0.099], height: 0.255, eyes: [0.26, 0.515, 0.11, 0.034], glow: '#9ff0ff', deep: '#2a2f86', bits: 'ice' },
  sefu: { at: [0, 1.809, 0.084], height: 0.283, glow: '#ffa030', deep: '#6b4022', bits: 'stone' },
  oba: { at: [0, 1.736, 0.084], height: 0.273, eyes: [0.25, 0.58, 0.16, 0.035], glow: '#9cf2c4', deep: '#0d5a50', bits: 'wind' },
}
const BITS = {
  ember: [new THREE.TetrahedronGeometry(0.032), true],
  ice: [new THREE.OctahedronGeometry(0.06).scale(0.55, 1.7, 0.55), false],
  stone: [new THREE.DodecahedronGeometry(0.055), false],
  wind: [new THREE.TorusGeometry(0.2, 0.009, 6, 28, Math.PI * 1.1), true],
}
const COUNT = 46

export function maskbound({ canvas, frame, onmask }) {
  const stage = createStage(canvas, { frame, size: [1.9, 2.35], fov: 26 })
  const { scene, renderer, pointer } = stage
  renderer.toneMapping = THREE.NoToneMapping
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9a6b8', 1.5))
  const sun = new THREE.DirectionalLight('#fff0dc', 2.3)
  sun.position.set(-2.4, 4, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.001
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 12 })
  scene.add(sun)
  const rim = new THREE.DirectionalLight('#ffffff', 1.6)
  rim.position.set(3, 2, -3)
  scene.add(rim)

  const tones = ramp(120, 190, 255)
  const plinth = new THREE.Group()
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.94, 0.16, 72), new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: tones }))
  disc.position.y = -0.08
  disc.receiveShadow = true
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.012, 8, 90), new THREE.MeshBasicMaterial({ color: '#ffffff' }))
  band.rotation.x = Math.PI / 2
  band.position.y = 0.004
  plinth.add(disc, band)
  const floor = -1.02
  const turn = new THREE.Group()
  turn.position.y = floor
  turn.add(plinth)
  scene.add(turn)

  const loom = new THREE.Group() // the giant mask behind
  loom.position.set(0, 0.35, -3.4)
  scene.add(loom)

  const bits = new THREE.InstancedMesh(BITS.ember[0], new THREE.MeshToonMaterial({ gradientMap: tones }), COUNT)
  bits.frustumCulled = false
  scene.add(bits)
  const seeds = Array.from({ length: COUNT }, (_, i) => ({ a: i * 2.399, r: 0.75 + ((i * 37) % 100) / 125, y: ((i * 61) % 100) / 100, s: 0.5 + ((i * 17) % 10) / 9, v: 0.4 + ((i * 29) % 10) / 14 }))

  /** Toon shading in the game's three tones; masks also burn at the eyes. */
  function toon(map, spec, box) {
    const m = new THREE.MeshToonMaterial({ map, gradientMap: tones, side: THREE.DoubleSide })
    if (spec?.eyes) {
      const w = box.max.x - box.min.x, h = box.max.y - box.min.y
      const eye = new THREE.Vector4((box.min.x + box.max.x) / 2, box.min.y + spec.eyes[1] * h, spec.eyes[0] * w, 0)
      const span = new THREE.Vector2(spec.eyes[2] * w, spec.eyes[3] * h)
      m.onBeforeCompile = (s) => {
        s.uniforms.uEye = { value: eye }
        s.uniforms.uSpan = { value: span }
        s.uniforms.uHeat = { value: new THREE.Color(spec.glow) }
        s.uniforms.uMid = { value: (box.min.z + box.max.z) / 2 }
        s.vertexShader = 'varying vec3 vSpot;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
        s.fragmentShader = 'varying vec3 vSpot; uniform vec4 uEye; uniform vec2 uSpan; uniform vec3 uHeat; uniform float uMid;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
          vec2 e = vec2(abs(vSpot.x - uEye.x) - uEye.z, vSpot.y - uEye.y) / uSpan;
          float lit = (1.0 - smoothstep(0.45, 1.25, length(e))) * step(uMid, vSpot.z);
          outgoingLight = mix(outgoingLight, mix(uHeat, vec3(1.0), 1.0 - smoothstep(0.0, 0.7, length(e))) * 1.15, lit);
          #include <opaque_fragment>`)
      }
    }
    return m
  }
  function dress(root, spec) {
    root.traverse((o) => {
      if (!o.isMesh) return
      o.geometry.computeBoundingBox()
      o.material = toon(o.material.map, spec, o.geometry.boundingBox)
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
    })
  }
  const centred = (gltf, height, spec) => {
    const m = gltf.scene.clone(true)
    dress(m, spec)
    m.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(m)
    const k = height / (box.max.y - box.min.y)
    m.scale.multiplyScalar(k)
    m.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k)
    const g = new THREE.Group()
    g.add(m)
    return g
  }

  const ready = new Map()
  async function build(id) {
    if (ready.has(id)) return ready.get(id)
    const spec = FIGHTERS[id]
    const [body, face] = await Promise.all([model(id), model(`${id}-mask`)])
    if (ready.has(id)) return ready.get(id)
    const root = clone(body.scene)
    dress(root)
    root.updateMatrixWorld(true)
    let head
    root.traverse((o) => { if (o.name === 'Head') head = o })
    // The mask's place, kept as an offset from the head bone at rest.
    const offset = head.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(...spec.at))
    const mask = centred(face, spec.height, spec)
    const mixer = new THREE.AnimationMixer(root)
    const clip = (n) => mixer.clipAction(body.animations.find((a) => a.name === n))
    const idle = clip('idle').play()
    const pose = clip('pose')
    pose.setLoop(THREE.LoopOnce)
    pose.clampWhenFinished = true
    mixer.addEventListener('finished', () => { pose.fadeOut(0.45); idle.reset().fadeIn(0.45).play() })
    const giant = centred(face, 3.5, spec)
    giant.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; o.material.color.set(spec.deep).lerp(new THREE.Color('#ffffff'), 0.38) } })
    const f = { id, spec, root, head, offset, mask, mixer, idle, pose, giant }
    ready.set(id, f)
    return f
  }

  let who = null, wanted = null, worn = 1, wear = 1, spin = 0.35, yaw = 0.35, rise = 1
  const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1)
  const away = new THREE.Vector3(), turned = new THREE.Quaternion(), dummy = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0)

  stage.show = async (id) => {
    wanted = id
    const f = await build(id)
    if (wanted !== id || who === f) return
    if (who) { turn.remove(who.root); scene.remove(who.mask); loom.remove(who.giant) }
    who = f
    turn.add(f.root)
    scene.add(f.mask)
    loom.add(f.giant)
    const [geo, bright] = BITS[f.spec.bits]
    bits.geometry = geo
    bits.material.color.set(f.spec.glow)
    bits.material.emissive.set(f.spec.glow).multiplyScalar(bright ? 0.8 : 0.15)
    if (f.spec.bits === 'stone') bits.material.color.set('#a88462')
    disc.material.color.set(f.spec.deep).lerp(new THREE.Color('#ffffff'), 0.1)
    band.material.color.set(f.spec.glow)
    rim.color.set(f.spec.glow)
    rise = still ? 1 : 0
    if (!still) stage.strike()
  }
  stage.strike = () => {
    if (!who) return
    who.idle.fadeOut(0.25)
    who.pose.reset().fadeIn(0.25).play()
  }
  stage.wear = (on) => { worn = on ? 1 : 0; onmask?.(on) }

  let grab = null
  canvas.addEventListener('pointerdown', (e) => { grab = { x: e.clientX, spin }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('held') })
  canvas.addEventListener('pointermove', (e) => { if (grab) spin = grab.spin + (e.clientX - grab.x) * 0.011 })
  const drop = () => { grab = null; canvas.classList.remove('held') }
  canvas.addEventListener('pointerup', drop)
  canvas.addEventListener('pointercancel', drop)

  stage.update = (dt, t) => {
    if (!who) { bits.count = 0; return }
    bits.count = COUNT
    yaw = damp(yaw, spin, 9, dt)
    turn.rotation.y = yaw
    rise = damp(rise, 1, 5, dt)
    who.root.position.y = (1 - rise) * -0.35
    who.root.scale.setScalar(0.85 + rise * 0.15)
    who.mixer.update(still ? 0 : dt)
    turn.updateMatrixWorld(true)
    wear = damp(wear, worn, 5.5, dt)
    m4.multiplyMatrices(who.head.matrixWorld, who.offset).decompose(pos, quat, one)
    // Off: it hangs in the air beside the head, turning.
    away.set(0.52, 0.12 + (still ? 0 : Math.sin(t * 1.5) * 0.03), 0.42).add(pos)
    turned.setFromAxisAngle(up, -0.35 + (still ? 0 : Math.sin(t * 0.9) * 0.3))
    const arc = Math.sin(wear * Math.PI) * 0.12
    who.mask.position.lerpVectors(away, pos, wear)
    who.mask.position.y += arc
    who.mask.quaternion.slerpQuaternions(turned, quat, wear)
    who.mask.scale.copy(one).multiplyScalar(1 + (1 - wear) * 0.35)
    loom.rotation.y = damp(loom.rotation.y, (still ? 0 : pointer.x * 0.35), 3, dt)
    loom.rotation.x = damp(loom.rotation.x, (still ? 0 : pointer.y * 0.18), 3, dt)
    loom.scale.setScalar(0.9 + rise * 0.1)
    const kind = who.spec.bits
    const time = still ? 3 : t
    for (let i = 0; i < COUNT; i++) {
      const s = seeds[i]
      const flow = kind === 'ember' ? 0.42 : kind === 'wind' ? 0.12 : 0.05
      const y = (s.y + time * flow * s.v) % 1
      const a = s.a + time * (kind === 'wind' ? 0.9 : 0.12) * s.v
      dummy.position.set(Math.cos(a) * s.r * 1.25, floor + y * 2.7, Math.sin(a) * s.r * 0.8 - 0.7)
      dummy.rotation.set(time * s.v + i, time * s.v * 0.7 + i * 2, kind === 'ice' ? 0.2 : i)
      if (kind === 'wind') dummy.rotation.set(Math.PI / 2 + 0.2, 0, a)
      // Kept clear of the text on the left and of the lens.
      const room = THREE.MathUtils.smoothstep(dummy.position.x, -1.45, -1.05) * (1 - THREE.MathUtils.smoothstep(dummy.position.z, 0, 0.5))
      dummy.scale.setScalar(Math.max(0.0001, s.s * Math.sin(y * Math.PI) * rise * room))
      dummy.updateMatrix()
      bits.setMatrixAt(i, dummy.matrix)
    }
    bits.instanceMatrix.needsUpdate = true
  }
  return stage
}
