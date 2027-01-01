// Run from the repository root. No installer, upload, or account creation.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { sha } from '../src/evidence.ts'
import { nodeImage } from '../src/audit.ts'
import { verify } from '../src/verify.ts'
import { labOptions } from '../src/virtax.ts'

const exec = promisify(execFile)
const [mode, existing, extra] = process.argv.slice(2)
if (!['--sdk-test','--virtax'].includes(mode) || extra !== undefined ||
    (existing !== undefined && !/^[0-9a-f]{11}$/.test(existing)))
  throw Error('Usage: node tools/deliver.ts --sdk-test|--virtax [existing-run-id]')
const live = mode === '--virtax'
const env = { ...process.env }
if (live && !existing) {
  env.QA_IMAGE ||= nodeImage
  labOptions(env)
}
const clean = Object.fromEntries(Object.entries(env).filter(([key]) =>
  !key.startsWith('VIRTAX_') && !/(KEY|PASSWORD|TOKEN|SECRET)/i.test(key)))
// Check prerequisites before starting any VM. A finished run can be rendered again by ID.
const encoders = (await exec('ffmpeg',['-hide_banner','-encoders'],{env:clean})).stdout
assert.match(encoders, /\blibx264\b/)
await exec('ffprobe',['-version'],{env:clean})
let id = existing
if (!id) {
  const { stdout } = await exec(process.execPath,['src/run.ts',mode],{env:live ? env : clean})
  console.log(stdout.trim())
  const match = stdout.match(/artifacts[\\/]([0-9a-f]{11})/)
  assert.ok(match)
  id = match[1]
}
const dir = join('artifacts',id)
const r = await verify(dir)
assert.equal(r.mode, live ? 'virtax' : 'sdk-test', 'Backend mismatch. Refusing to relabel an existing run.')
assert.equal(r.fixture, sha(await readFile('src/cart.cjs')), 'Different store source')
assert.equal(r.scenario, sha(await readFile('src/scenario.ts')), 'Different test source')
assert.ok(r.audit && r.checkpoint)
const outputs: [string,string][] = [['rapport.html','report.html'],['manifest.json','manifest.json']]
const label = live ? 'virtax' : 'SIMULATION'
for(const language of ['en','fr']) {
  console.log('Rendering',language,'·',label,'·',id)
  await exec(process.execPath,['film/build.ts',dir,language],{env:clean})
  const src = join('film','QA-Replay-'+language+'.mp4')
  const info = JSON.parse((await exec('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,width,height,nb_frames','-of','json',join(dir,src)],{env:clean})).stdout)
  assert.equal(info.streams.length,1)
  assert.equal(info.streams[0].codec_name,'h264')
  assert.equal(info.streams[0].width,1280)
  assert.equal(info.streams[0].height,720)
  assert.equal(Number(info.streams[0].nb_frames),1536)
  assert.equal(Number(info.format.duration),64)
  outputs.push([src,'QA-Replay-'+label+'-'+language+'.mp4'])
}
const out = join(dir,'review-'+label)
await mkdir(out,{recursive:true})
const branches = [...r.runs, ...r.checkpoint.runs]
const summary = [
  live ? 'VIRTAX LAB RUN · Review before sharing' : 'SIMULATION ONLY · virtax/testing · No KVM guest was booted.',
  'QA Replay · '+id+' · '+r.date,
  'SDK backend build '+r.audit.build+' · '+r.audit.captures.length+' points · '+r.audit.restores.length+' independent restores.',
  ...branches.map(b => b.name+' from '+(b.source===r.point?'P0':'P1')+'   API EUR '+b.evidence.api/100+'   UI EUR '+b.evidence.ui/100+'   visit '+b.visit.slice(-7)),
  'Run-labelled resources after cleanup · '+JSON.stringify(r.audit.remaining),
  '', 'What you built',
  'QA Replay isolates a duplicate coupon redemption. A TypeScript runner captures a Node store before checkout and again after the first discount. Playwright and HTTP tests compare five runs from independent copies of the frozen disks. Two runs resume at the retry and recover the original visit and receipt from memory.',
  live ? 'In this Virtax run, both paths reproduce the EUR 80 error and both guarded paths keep the expected EUR 100 total.' : 'The attached result exercises the official Virtax test service with simulated machines. The guest lifecycle still needs a real Virtax run.'
].join('\n')+'\n'
await writeFile(join(out,'review.txt'),summary)
for(const [src,dest] of outputs) await copyFile(join(dir,src),join(out,dest))
const checks = []
for(const name of ['review.txt', ...outputs.map(row=>row[1])])
  checks.push(sha(await readFile(join(out,name)))+'  '+name)
await writeFile(join(out,'SHA256SUMS'),checks.join('\n')+'\n')
console.log('Verified ·',out)
