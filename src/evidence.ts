import { createHash } from 'node:crypto'
import type { Audit } from './audit.ts'

export type Evidence = {
  initial: { total: number; uses: number }
  first: number; retry: number; api: number; ui: number; uses: number
}
export const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
export function fingerprint(e: Evidence) {
  return sha(JSON.stringify([e.initial.total, e.initial.uses, e.first, e.retry, e.api, e.ui, e.uses]))
}
export const expected = 10000
export function classify(a: Evidence, b: Evidence, c: Evidence) {
  const clean = (x: Evidence) => x.initial.total === 12000 && x.initial.uses === 0 && x.first === expected
  if (!clean(a) || a.retry !== 8000 || a.ui !== a.retry || a.api !== a.ui || a.uses !== 2) return 'absent'
  if (fingerprint(a) !== fingerprint(b)) return 'different'
  return clean(c) && c.retry === expected && c.ui === expected && c.api === expected && c.uses === 1
    ? 'verified' : 'unfixed'
}

export type Fork = 'A' | 'B' | 'C'
export type Branch = Fork | 'D' | 'E'
export type Capture = () => Promise<Source>
export type Task<T> = (url: string, instance: string, capture: Capture) => Promise<T>
export type Source = {
  id: string
  fork<T>(name: Branch, task: Task<T>): Promise<T>
}
export type Point = Source & {
  mode: 'local' | 'virtax' | 'sdk-test'
  audit?: Audit
  rpc?: Record<string,number>
  image?: string
  close(): Promise<void>
}
export type Run<N extends Branch = Fork> = {
  name: N; instance: string; evidence: Evidence; fingerprint: string; ms: number
  receipt: string; visit: string; source: string; readyMs: number
}
export type Checkpoint = { id: string; runs: [Run<'D'>,Run<'E'>] }
export type Report = {
  id: string; date: string; mode: Point['mode']; point: string; image?: string
  audit?: Audit
  rpc?: Record<string,number>
  browser: string; node: string; playwright: string; fixture: string; scenario: string
  runs: Run[]; verdict: ReturnType<typeof classify>; checkpoint?: Checkpoint
}

// Receipt is allocated by the cart on the very first redemption. Only a
// continuation should inherit it. Wall time and addresses are intentionally ignored.
export function checkContinuations(runs: Run[], checkpoint: Checkpoint) {
  const [a,b,c] = runs
  const [d,e] = checkpoint.runs
  const all = [a,b,c,d,e]
  if (all.map(r => r.name).join('') !== 'ABCDE') throw Error('Unexpected branch order')
  if (new Set(all.map(r => r.instance)).size !== 5) throw Error('Instance reused')
  if (a.source === checkpoint.id || !runs.every(r => r.source === a.source)) throw Error('Incorrect P0 lineage')
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
  if (all.some(r => !uuid.test(r.receipt) || !uuid.test(r.visit) || r.fingerprint !== fingerprint(r.evidence))) throw Error('Invalid observation')
  if (new Set(runs.map(r => r.visit)).size !== 3) throw Error('Full runs must have independent visit IDs')
  for (const r of checkpoint.runs) {
    if (r.source !== checkpoint.id || r.receipt !== a.receipt || r.visit !== a.visit) throw Error('P1 visit, receipt or parent mismatch')
    if (r.evidence.initial.uses !== 1 || r.evidence.initial.total !== expected || r.evidence.first !== expected)
      throw Error('P1 was not restored at the retry boundary')
  }
  for (const [full, short] of [[a,d],[c,e]] as const) {
    if (fingerprint({ ...short.evidence, initial: full.evidence.initial }) !== full.fingerprint)
      throw Error('Divergent continuation ' + short.name)
  }
}
