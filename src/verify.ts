import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkContinuations, classify, sha, type Report } from './evidence.ts'
import { checkAudit } from './audit.ts'

const names = ['manifest.json','events.jsonl','rapport.html',
  ...[...'ABCDE'].flatMap(n => [n+'.png',n+'-before.png',n+'.zip'])]

export async function digest(dir: string) {
  const lines = await Promise.all(names.map(async name => sha(await readFile(join(dir,name))) + '  ' + name))
  return lines.join('\n') + '\n'
}

// No path supplied by the manifest is ever opened.
export async function verify(dir: string) {
  assert.equal(await digest(dir), await readFile(join(dir,'SHA256SUMS'),'utf8'), 'Artifact checksum mismatch')
  const report: Report = JSON.parse(await readFile(join(dir,'manifest.json'),'utf8'))
  verifyObservations(report)
  const all = [...report.runs,...report.checkpoint!.runs]
  const log = await readFile(join(dir,'events.jsonl'),'utf8')
  assert.deepEqual(log.trim().split('\n').map(s=>JSON.parse(s)),all)
  return report
}

export function verifyObservations(report: Report) {
  assert.ok(report.checkpoint)
  assert.ok(['local','sdk-test','virtax'].includes(report.mode))
  if(report.mode==='sdk-test') {
    for(const [key,count] of Object.entries({'Cluster.Version':1,'Machine.List':2,'Point.List':2,'Disk.List':2,
      'Machine.Create':6,'Machine.Remove':6,'Machine.Capture':2,'Point.Remove':2,'Disk.Copy':5,'Disk.Remove':6}))
      assert.equal(report.rpc?.[key],count,key)
    assert.ok((report.rpc?.['Inside.Tunnel']??0)>0)
  }
  assert.equal(report.runs.length,3)
  assert.equal(report.checkpoint.runs.length,2)
  checkContinuations(report.runs, report.checkpoint)
  assert.equal(report.point,report.runs[0].source)
  checkAudit(report)
  assert.ok([report.point,report.checkpoint.id].every(x => x.startsWith(report.mode==='local'?'local-':'pnt_')))
  const [a,b,c] = report.runs
  assert.equal(classify(a.evidence,b.evidence,c.evidence),report.verdict)
  assert.equal(report.verdict,'verified')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error('Usage: node src/verify.ts artifacts/<id>')
  const report = await verify(process.argv[2])
  console.log('OK ·', report.mode, report.id, '· 2 points · 5 branches · 18 fichiers')
}
