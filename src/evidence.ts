import { createHash } from 'node:crypto'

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
export type Point = {
  id: string
  mode: 'local' | 'virtax'
  image?: string
  fork<T>(name: Fork, task: (url: string, instance: string) => Promise<T>): Promise<T>
  close(): Promise<void>
}
export type Run = { name: Fork; instance: string; evidence: Evidence; fingerprint: string; ms: number }
export type Report = {
  id: string; date: string; mode: Point['mode']; point: string; image?: string
  browser: string; node: string; playwright: string; fixture: string; scenario: string
  runs: Run[]; verdict: ReturnType<typeof classify>
}
