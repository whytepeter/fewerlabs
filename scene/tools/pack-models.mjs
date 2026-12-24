// Shrinks the game models for the web: keeps only the clips the site plays, quantizes and
// meshopt-compresses. Reads Maskbound's shipped GLBs and models/craft-*.glb, writes ../assets/models.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, resample, textureCompress, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const maskbound = process.env.MASKBOUND ?? resolve(here, '../../../../maskbound')
const out = resolve(here, '../../assets/models')
await mkdir(out, { recursive: true })
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const fighters = {
  kade: ['Idle_7', 'Relax_arms_then_strike_battle_pose'],
  zaki: ['Idle_5', 'victory'],
  sefu: ['Idle_8', 'Show_Both_Arm_Muscles'],
  oba: ['Idle_5', 'mage_soell_cast_8'],
}
const masks = { kade: 'frost', zaki: 'spark', sefu: 'quarry', oba: 'wind' }

const jobs = []
const pack = async (from, name, clips, texture) => {
  const doc = await io.read(from)
  if (clips) {
    for (const a of doc.getRoot().listAnimations()) {
      const i = clips.indexOf(a.getName())
      if (i < 0) { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((s) => s.dispose()); a.dispose() } else a.setName(['idle', 'pose'][i])
    }
  }
  await doc.transform(dedup(), prune({ keepAttributes: !clips }), weld(), ...(clips ? [resample()] : []),
    ...(texture ? [textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texture, texture], quality: 86 })] : []),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(resolve(out, name), doc)
  console.log(name, Math.round((await stat(resolve(out, name))).size / 1024) + ' KB')
}
for (const [id, clips] of Object.entries(fighters)) {
  jobs.push(pack(resolve(maskbound, `public/models/${id}.glb`), `${id}.glb`, clips, 1024))
  jobs.push(pack(resolve(maskbound, `public/models/${id}-mask-${masks[id]}.glb`), `${id}-mask.glb`, null, 512))
}
for (const f of await readdir(resolve(here, '../models'))) if (f.endsWith('.glb')) jobs.push(pack(resolve(here, '../models', f), f))
await Promise.all(jobs)
