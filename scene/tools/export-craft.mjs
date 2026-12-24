// Builds models/craft-*.glb from the Air Riot source (AIR_RIOT=/path/to/air-riot to override).
import { build } from 'esbuild'
import { mkdir, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'

const here = dirname(fileURLToPath(import.meta.url))
const game = process.env.AIR_RIOT ?? resolve(here, '../../../../air-riot')
const bundle = resolve(here, '../models/.craft.mjs')
await mkdir(dirname(bundle), { recursive: true })
await build({
  entryPoints: [resolve(here, 'craft-geometry.ts')], outfile: bundle, bundle: true, format: 'esm', platform: 'node', logLevel: 'error',
  alias: { 'air-riot': resolve(game, 'src'), '@babylonjs/core': resolve(game, 'node_modules/@babylonjs/core') },
  define: { 'import.meta.env.DEV': 'false', 'import.meta.env.VITE_PERF_HOOKS': '""' },
})
const { craft } = await import(pathToFileURL(bundle))
const io = new NodeIO()
for (const c of craft()) {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const root = doc.createNode(c.id)
  doc.createScene().addChild(root)
  const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  for (const g of c.groups) {
    const material = doc.createMaterial(g.glass ? 'glass' : 'paint').setRoughnessFactor(g.glass ? 0.1 : 0.7).setMetallicFactor(0)
    if (g.glass) material.setAlphaMode('BLEND').setBaseColorFactor([1, 1, 1, 0.35])
    const prim = doc.createPrimitive().setMaterial(material)
      .setAttribute('POSITION', acc('VEC3', new Float32Array(g.position)))
      .setAttribute('NORMAL', acc('VEC3', new Float32Array(g.normal)))
      .setAttribute('COLOR_0', acc('VEC3', new Float32Array(g.color)))
      .setIndices(acc('SCALAR', new Uint32Array(g.index)))
    const node = doc.createNode(g.rate ? 'rotor' : 'body').setMesh(doc.createMesh().addPrimitive(prim)).setTranslation(g.pivot)
    if (g.rate) node.setExtras({ axis: g.axis, rate: g.rate, pivot: g.pivot })
    root.addChild(node)
  }
  await io.write(resolve(here, `../models/craft-${c.id}.glb`), doc)
  console.log(c.id, c.groups.map((g) => `${g.rate ? 'rotor' : 'body'}${g.glass ? '/glass' : ''}:${g.position.length / 3}v`).join(' '), c.mats.join('|'))
}
await rm(bundle)
