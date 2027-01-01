import { strict as assert } from 'node:assert'
import type { Branch, Report } from './evidence.ts'

// Only identifiers already visible to the operator. Never record addresses,
// request headers, tokens, full cluster membership, or the user's home path.
export type Audit = {
  build: string
  rules: number
  captures: { id: string; of: string; frozen: string; ms: number }[]
  restores: { branch: Branch; parent: string; disk: string; machine: string; ms: number }[]
  remaining?: { machines: number; disks: number; points: number }
}

export const nodeImage = 'docker.io/library/node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202'
export const pinnedNode = /^docker\.io\/library\/node@sha256:[a-f0-9]{64}$/

export function checkAudit(report: Report) {
  if (report.mode === 'local') {
    assert.ok(!report.audit && !report.rpc)
    return
  }
  const { audit, checkpoint, runs } = report
  assert.ok(audit && checkpoint, 'Missing Virtax lifecycle evidence')
  assert.match(report.image ?? '', pinnedNode)
  assert.ok(audit.build && Number.isInteger(audit.rules) && audit.rules >= 0)
  if (report.mode === 'virtax') {
    assert.ok(audit.build !== 'fake' && !report.rpc, 'Simulated backend in a live report')
  } else {
    assert.equal(audit.build, 'fake', 'Expected the official test backend')
  }
  assert.deepEqual(audit.remaining, { machines: 0, disks: 0, points: 0 }, 'Incomplete cleanup')
  assert.equal(audit.captures.length, 2)
  assert.equal(audit.restores.length, 5)
  const [p0, p1] = audit.captures
  assert.deepEqual([p0.id, p1.id], [report.point, checkpoint.id])
  assert.equal(p1.of, runs[0].instance, 'P1 must come from A')
  const all = [...runs, ...checkpoint.runs]
  assert.ok(!all.some(r => r.instance === p0.of), 'Source was reused')
  for (const [i, run] of all.entries()) {
    const row: Audit['restores'][number] = audit.restores[i]
    assert.deepEqual([row.branch, row.parent, row.machine], [run.name, run.source, run.instance])
    assert.ok(row.ms <= run.readyMs + 1 && run.readyMs <= run.ms)
  }
  for (const row of [...audit.captures, ...audit.restores]) {
    assert.ok(Number.isSafeInteger(row.ms) && row.ms >= 0)
  }
  const disks = [p0.frozen, p1.frozen, ...audit.restores.map(r => r.disk)]
  assert.equal(new Set(disks).size, 7, 'Frozen or writable disk reused')
  for (const disk of disks) assert.match(disk, /^dsk_[a-zA-Z0-9_-]+$/)
  for (const id of [p0.of, ...all.map(r => r.instance)]) assert.match(id, /^mch_[a-zA-Z0-9_-]+$/)
}
