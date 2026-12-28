import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { classify, sha, type Report, type Run } from './evidence.ts'
import { localPoint } from './local.ts'
import { virtaxPoint, labOptions } from './virtax.ts'
import { exercise, launch, playwrightVersion } from './scenario.ts'
import { render } from './report.ts'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length && args[0] !== '--virtax')) throw Error('Usage: node src/run.ts [--virtax]')
const real = args[0] === '--virtax'
if (real) labOptions(process.env)

const id = randomUUID().slice(0, 12).replace('-', '')
const date = new Date().toISOString()
const dir = join('artifacts', id)
await mkdir(dir, { recursive: true })
console.log('QA Replay •', real ? 'LAB VIRTAX' : 'LOCAL (état simulé)', '•', dir)
const browser = await launch()
const runs: Run[] = []
try {
  const point = real ? await virtaxPoint(id) : await localPoint()
  try {
    for (const branch of ['A', 'B', 'C'] as const) {
      const run = await exercise(browser, point, branch, dir)
      runs.push(run)
      console.log(branch, run.evidence.ui / 100, 'EUR', run.fingerprint.slice(0, 12))
    }
    const verdict = classify(runs[0].evidence, runs[1].evidence, runs[2].evidence)
    const hashFile = async (path: string) => sha(await readFile(new URL(path, import.meta.url)))
    const report: Report = {
      id, date, mode: point.mode, point: point.id, image: point.image, browser: browser.version(),
      node: process.version, playwright: playwrightVersion, fixture: await hashFile('cart.cjs'),
      scenario: await hashFile('scenario.ts'), runs, verdict
    }
    await writeFile(join(dir, 'manifest.json'), JSON.stringify(report, null, 2) + '\n')
    await writeFile(join(dir, 'rapport.html'), await render(report, dir))
    console.log(verdict, '→', join(dir, 'rapport.html'))
    if (verdict !== 'verified') process.exitCode = 1
  } finally { await point.close() }
} finally { await browser.close() }
