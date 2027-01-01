// Offline verification for the small review package. No cluster or npm install.
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { sha, type Report } from '../src/evidence.ts'
import { verifyObservations } from '../src/verify.ts'

export async function inspectManifest(path: string, expected: 'virtax' | 'sdk-test') {
  const report: Report = JSON.parse(await readFile(path, 'utf8'))
  assert.equal(report.mode, expected, 'Unexpected backend')
  verifyObservations(report)
  for (const [field, file] of [['fixture','cart.cjs'], ['scenario','scenario.ts']] as const) {
    const data = await readFile(new URL('../src/' + file, import.meta.url))
    assert.equal(report[field], sha(data), 'Source mismatch for ' + file)
  }
  return report
}

export async function inspectReview(dir: string, expected: 'virtax' | 'sdk-test') {
  const label = expected === 'virtax' ? 'virtax' : 'SIMULATION'
  const files = ['review.txt', 'report.html', 'manifest.json',
    ...['en','fr'].map(language => 'QA-Replay-' + label + '-' + language + '.mp4')]
  // The paths are fixed here. Do not follow filenames from the checksum file.
  const lines = await Promise.all(files.map(async name => sha(await readFile(join(dir, name))) + '  ' + name))
  assert.equal(await readFile(join(dir,'SHA256SUMS'), 'utf8'), lines.join('\n') + '\n', 'Review checksum mismatch')
  return inspectManifest(join(dir, 'manifest.json'), expected)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [type, path, backend = 'virtax', extra] = process.argv.slice(2)
  if (!path || extra || !['--manifest','--review'].includes(type) || (backend !== 'virtax' && backend !== 'sdk-test'))
    throw Error('Usage: node tools/verify-review.ts --manifest file.json | --review directory [virtax|sdk-test]')
  const r = await (type === '--manifest' ? inspectManifest : inspectReview)(path, backend)
  console.log('Verified', type.slice(2), r.mode, r.id, '·', r.date)
  for (const row of [...r.runs, ...r.checkpoint!.runs])
    console.log(row.name, 'API', row.evidence.api / 100, 'UI', row.evidence.ui / 100, 'EUR')
  console.log('Remaining run-labelled resources', r.audit!.remaining)
}
