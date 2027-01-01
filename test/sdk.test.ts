import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { verify } from '../src/verify.ts'
import { inspectManifest } from '../tools/verify-review.ts'
import { checkAudit } from '../src/audit.ts'
import { launch } from '../src/scenario.ts'

test('official virtax/testing control plane + API + Chromium and a complete cleanup', {timeout:90000}, async () => {
  const cwd = await mkdtemp(join(tmpdir(),'qa-sdk-'))
  const {stdout} = await promisify(execFile)(process.execPath,[resolve('src/run.ts'),'--sdk-test'],{
    cwd,timeout:75000,env:{...process.env,VIRTAX_API:'https://unused.invalid',VIRTAX_API_KEY:'credential-must-never-appear'}
  })
  const id = stdout.match(/artifacts[\\/]([0-9a-f]{11})/)?.[1]
  assert.ok(id)
  const dir = join(cwd,'artifacts',id)
  const report = await verify(dir)
  const manifest = join(dir, 'manifest.json')
  await assert.rejects(inspectManifest(manifest, 'virtax'), /Unexpected backend/)
  assert.deepEqual(await inspectManifest(manifest, 'sdk-test'), report)
  assert.equal(report.mode,'sdk-test')
  assert.deepEqual(report.audit?.remaining,{machines:0,disks:0,points:0})
  assert.equal(report.audit?.captures[1].of,report.runs[0].instance)
  assert.equal(new Set(report.runs.map(r => r.visit)).size,3)
  assert.equal(report.runs[0].visit,report.checkpoint!.runs[1].visit)
  assert.throws(() => checkAudit({...report, mode:'virtax',rpc:undefined}),/Simulated/)
  const wrong = structuredClone(report)
  wrong.audit!.restores[2].disk = wrong.audit!.restores[0].disk
  assert.throws(() => checkAudit(wrong),/reused/)
  const leaked = structuredClone(report)
  leaked.audit!.remaining!.points = 1
  assert.throws(() => checkAudit(leaked),/cleanup/)
  const misdirected = structuredClone(report)
  misdirected.audit!.captures[1].of = misdirected.runs[1].instance
  assert.throws(() => checkAudit(misdirected),/from A/)
  assert.equal(report.rpc?.['Machine.Stop'],6)
  assert.equal(report.rpc?.['Point.Remove'],2)
  assert.ok((report.rpc?.['Inside.Tunnel']??0)>=25)
  const html = await readFile(join(dir,'rapport.html'),'utf8')
  assert.match(html,/SDK Virtax · VM simulée/)
  assert.doesNotMatch(html+stdout,/credential-must-never-appear|unused\.invalid/)
  const browser = await launch()
  try {
    const page = await browser.newPage({offline:true,hasTouch:true,javaScriptEnabled:false})
    await page.setContent(html)
    for (const width of [375,768,820,1180]) {
      await page.setViewportSize({width,height:1024})
      assert.equal(await page.locator('.lifecycle tbody tr').count(),5)
      const visits = await page.locator('.lifecycle td.shared').allTextContents()
      assert.equal(visits.length,3)
      assert.equal(new Set(visits).size,1)
      assert.ok(await page.evaluate(() => {
        const panel = document.querySelector('.lifecycle')!
        return panel.clientWidth > innerWidth * .78 && panel.scrollWidth <= panel.clientWidth
      }))
    }
  } finally { await browser.close() }
})
