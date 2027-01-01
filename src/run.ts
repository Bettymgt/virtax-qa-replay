import { digest, verify } from './verify.ts'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { classify, sha, type Report } from './evidence.ts'
import { localPoint } from './local.ts'
import { virtaxPoint, labOptions } from './virtax.ts'
import { runSuite, launch, playwrightVersion } from './scenario.ts'
import { render } from './report.ts'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && !['--virtax','--sdk-test'].includes(args[0]))) throw Error('Usage: node src/run.ts [--virtax|--sdk-test]')
const real = args[0] === '--virtax'
const sdk = args[0] === '--sdk-test'
if (real) labOptions(process.env)

const id = randomUUID().slice(0, 12).replace('-', '')
const date = new Date().toISOString()
const dir = join('artifacts', id)
await mkdir(dir, { recursive: true })
console.log('QA Replay •', real ? 'LAB VIRTAX' : sdk ? 'VIRTAX/TESTING (VM simulée)' : 'LOCAL (état simulé)', '•', dir)
const browser = await launch()

try {
  const point = real ? await virtaxPoint(id) : sdk ? await (await import('./sdk-test.ts')).sdkTestPoint(id) : await localPoint()
  let suite
  try {
    suite = await runSuite(browser, point, dir, async run => {
      await appendFile(join(dir,'events.jsonl'), JSON.stringify(run) + '\n')
      console.log(run.name, run.source, run.evidence.ui / 100, 'EUR', run.fingerprint.slice(0, 12))
    })
  } finally { await point.close() }
  const {runs,checkpoint} = suite
  if (point.rpc) console.log('SDK calls',point.rpc)
  const verdict = classify(runs[0].evidence, runs[1].evidence, runs[2].evidence)
  const hashFile = async (path: string) => sha(await readFile(new URL(path, import.meta.url)))
  const report: Report = {
    id, date, mode: point.mode, point: point.id, image: point.image, rpc:point.rpc, audit:point.audit, browser: browser.version(),
    node: process.version, playwright: playwrightVersion, fixture: await hashFile('cart.cjs'),
    scenario: await hashFile('scenario.ts'), runs, checkpoint, verdict
  }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(report, null, 2) + '\n')
  await writeFile(join(dir, 'rapport.html'), await render(report, dir))
  await writeFile(join(dir, 'SHA256SUMS'), await digest(dir))
  if (verdict === 'verified') await verify(dir)
  console.log(verdict, '→', join(dir, 'rapport.html'))
  if (verdict !== 'verified') process.exitCode = 1
} finally { await browser.close() }
