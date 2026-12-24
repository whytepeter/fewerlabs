// Runs inside Node with Babylon's NullEngine: builds each Air Riot craft with the game's own code
// and hands back plain arrays. Bundled by export-craft.mjs; needs the air-riot repo next door.
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { AircraftAssembler } from 'air-riot/engine/aircraftAssembler'
import { createMatteMaterial } from 'air-riot/engine/shaders/styleMaterials'
import * as content from 'air-riot/content/aircraft'

const srgb = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

export function craft() {
  const engine = new NullEngine()
  const scene = new Scene(engine)
  const assembler = new AircraftAssembler(scene, createMatteMaterial(scene))
  const all = Object.values(content).filter((c: any) => c && typeof c === 'object' && c.schemaVersion === 1 && c.loadout) as any[]
  const seen = new Set<string>()
  return all.filter((c) => !seen.has(c.id) && seen.add(c.id)).map((def) => {
    const visual = assembler.build(def, def.loadout, { detail: true })
    const refresh = () => { visual.root.computeWorldMatrix(true); for (const n of visual.root.getDescendants(false)) (n as any).computeWorldMatrix(true) }
    refresh()
    const meshes = visual.root.getChildMeshes(false).filter((m: any) => m.isEnabled() && m.isVisible && m.getTotalVertices() > 0)
    const before = meshes.map((m) => m.getWorldMatrix().clone())
    visual.animateDrive(0.02)
    refresh()
    const groups = new Map<string, any>()
    meshes.forEach((mesh: any, i) => {
      const a = before[i], b = mesh.getWorldMatrix()
      // What did a small step of the engine do to this mesh? A turn about a fixed line means it is a rotor.
      const delta = a.clone().invert().multiply(b)
      const q = new Quaternion(); const s = new Vector3(); const t = new Vector3()
      delta.decompose(s, q, t)
      const len = Math.hypot(q.x, q.y, q.z)
      let key = 'body', pivot = [0, 0, 0], axis = [0, 0, 0], rate = 0
      if (len > 1e-4) {
        axis = [q.x / len, q.y / len, q.z / len]
        rate = (2 * Math.atan2(len, q.w)) / 0.02
        const p = Vector3.TransformCoordinates(Vector3.Zero(), a)
        pivot = [p.x, p.y, p.z]
        key = 'rotor:' + [...pivot, ...axis].map((v) => v.toFixed(2)).join()
      }
      const alpha = !!(mesh.material?.name ?? '').toLowerCase().match(/glass|glaz/) || (mesh.material?.alpha ?? 1) < 1
      key += alpha ? ':glass' : ''
      const g = groups.get(key) ?? { key, glass: alpha, pivot, axis, rate, position: [], normal: [], color: [], index: [] }
      groups.set(key, g)
      const pos = mesh.getVerticesData('position'), nor = mesh.getVerticesData('normal'), col = mesh.getVerticesData('color'), idx = mesh.getIndices()
      const base = g.position.length / 3
      const nm = a.clone(); nm.setTranslationFromFloats(0, 0, 0)
      const diffuse = mesh.material?.diffuseColor
      const stride = col ? col.length / (pos.length / 3) : 0
      for (let v = 0; v < pos.length / 3; v++) {
        const p = Vector3.TransformCoordinates(new Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]), a)
        const n = nor ? Vector3.TransformNormal(new Vector3(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]), nm).normalize() : new Vector3(0, 1, 0)
        g.position.push(p.x - pivot[0], p.y - pivot[1], -(p.z - pivot[2]))
        g.normal.push(n.x, n.y, -n.z)
        const c = col ? [col[v * stride], col[v * stride + 1], col[v * stride + 2]] : diffuse ? [diffuse.r, diffuse.g, diffuse.b] : [0.6, 0.6, 0.6]
        g.color.push(...c.map(srgb))
      }
      const flip = a.determinant() > 0
      for (let k = 0; k < idx.length; k += 3) flip ? g.index.push(base + idx[k], base + idx[k + 1], base + idx[k + 2]) : g.index.push(base + idx[k], base + idx[k + 2], base + idx[k + 1])
    })
    visual.root.dispose(false, false)
    return { id: def.id, name: def.name, description: def.description, groups: [...groups.values()].map((g) => ({ ...g, pivot: [g.pivot[0], g.pivot[1], -g.pivot[2]], axis: [-g.axis[0], -g.axis[1], g.axis[2]] })), mats: [...new Set(meshes.map((m: any) => m.material?.name))] }
  })
}
