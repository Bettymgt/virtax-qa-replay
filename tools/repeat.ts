// No live cluster. Each iteration starts another process, browser and seeded P0.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { verify } from '../src/verify.ts'

const sdk = process.argv[3] === '--sdk-test'
const mode = sdk ? 'sdk-test' : 'local'
const n = Number(process.argv[2] ?? 3)
if (!Number.isInteger(n) || n < 2 || n > 10) throw Error('Expected 2–10 fresh local suites')
const data: {id:string,date:string,ms:number[],fingerprints:string[]}[] = []
const instances = new Set<string>()
const receipts = new Set<string>()
for (let i=0; i<n; i++) {
  const {stdout} = await promisify(execFile)(process.execPath,sdk ? ['src/run.ts','--sdk-test'] : ['src/run.ts'],{timeout:90000})
  const id = stdout.match(/artifacts[\\/]([0-9a-f]{11})/)?.[1]
  assert.ok(id)
  const r = await verify(join('artifacts',id))
  assert.equal(r.mode,mode)
  const runs = [...r.runs,...r.checkpoint!.runs]
  const fingerprints = runs.map(x=>x.fingerprint)
  if (i) assert.deepEqual(fingerprints,data[0].fingerprints,'cross-run drift')
  for (const x of runs) instances.add(x.instance)
  receipts.add(r.runs[0].receipt)
  data.push({id,date:r.date,ms:runs.map(x=>x.ms),fingerprints})
  console.log('OK',i+1,'/',n,id,runs.map(x=>x.evidence.ui/100).join(' → '))
}
assert.equal(instances.size,n*5)
assert.equal(receipts.size,n)
const file = join('artifacts','stability-'+data[0].id+'.json')
await writeFile(file,JSON.stringify({mode,instances:instances.size,uniqueInitialReceipts:receipts.size,data},null,2)+'\n')
console.log(file)
