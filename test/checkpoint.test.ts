import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, runSuite, playwrightVersion } from '../src/scenario.ts'
import { checkContinuations, fingerprint, type Report } from '../src/evidence.ts'
import { localPoint } from '../src/local.ts'
import { digest, verify } from '../src/verify.ts'
import { render } from '../src/report.ts'

test('forked checkpoint remains isolated after source and consumer shutdown', async () => {
  const root = await localPoint()
  const p1 = await root.fork('A', async (url,_id,capture) => {
    const post = () => fetch(url+'/coupon/HIVER20',{method:'POST'}).then(r=>r.json())
    const first = await post()
    const saved = await capture()
    assert.equal((await post()).total,8000)
    return { saved, first }
  })
  const inspect = async () => p1.saved.fork('D', async url => {
    assert.deepEqual(await (await fetch(url+'/cart')).json(),p1.first)
    const result = await (await fetch(url+'/coupon/HIVER20',{method:'POST'})).json()
    assert.equal(result.uses,2)
  })
  await Promise.all([inspect(),inspect(),inspect()])
  await root.close()
  await assert.rejects(inspect(), /closed/)
})

test('cross-check two lineages, five Playwright traces, offline touch controls and artifact integrity', {timeout:60000}, async t => {
  const dir = await mkdtemp(join(tmpdir(),'qa-lineage-'))
  const browser = await launch()
  t.after(() => browser.close())
  const point = await localPoint()
  t.after(() => point.close())
  const {runs,checkpoint} = await runSuite(browser,point,dir)
  assert.deepEqual(checkpoint.runs.map(r=>r.evidence.ui), [8000,10000])
  assert.equal(checkpoint.runs[1].receipt, runs[0].receipt)
  const report: Report = {id:'sample',date:new Date().toISOString(),mode:point.mode,point:point.id,
    browser:browser.version(),node:process.version,playwright:playwrightVersion,fixture:'test',scenario:'test',
    runs,checkpoint,verdict:'verified'}
  const html = await render(report,dir)
  await writeFile(join(dir,'manifest.json'),JSON.stringify(report))
  await writeFile(join(dir,'rapport.html'),html)
  await writeFile(join(dir,'events.jsonl'),[...runs,...checkpoint.runs].map(x=>JSON.stringify(x)).join('\n'))
  const checks = join(dir,'SHA256SUMS')
  await writeFile(checks,await digest(dir))
  assert.equal((await verify(dir)).verdict,'verified')
  const page = await browser.newPage({offline:true,javaScriptEnabled:false,hasTouch:true})
  await page.setContent(html)
  for(const [width,height] of [[375,800],[768,1024],[1180,820]]) {
    await page.setViewportSize({width,height})
    for (const stage of ['before','after']) {
      await page.locator('label[for='+stage+']').tap()
      const totals = await page.locator('.pair b:visible').allInnerTexts()
      assert.deepEqual(totals,stage==='before'?['100 €','100 €']:['80 €','100 €'])
      assert.equal(await page.locator('.pair img:visible').count(),2)
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
  }
  await t.test('reject receipt, instance, lineage, and result drift',()=>{
    for (const key of ['receipt','visit','source','instance'] as const) {
      const bad = structuredClone(checkpoint)
      bad.runs[0][key] = key==='instance'?runs[0].instance:'wrong'
      assert.throws(()=>checkContinuations(runs,bad))
    }
    const bad = structuredClone(checkpoint)
    bad.runs[1].evidence.ui = 8000
    assert.throws(()=>checkContinuations(runs,bad),/observation/)
    bad.runs[1].fingerprint = fingerprint(bad.runs[1].evidence)
    assert.throws(()=>checkContinuations(runs,bad),/Divergent/)
  })
  await t.test('detect changed artifacts, inconsistent logs and missing traces',async()=>{
    const file = join(dir,'D.png')
    const bytes = await readFile(file)
    await writeFile(file,'modified')
    await assert.rejects(verify(dir),/checksum/)
    await writeFile(file,bytes)
    await writeFile(join(dir,'events.jsonl'),'{}')
    await writeFile(checks,await digest(dir))
    await assert.rejects(verify(dir),/deep-equal/)
    const {rename} = await import('node:fs/promises')
    await rename(join(dir,'E.zip'),join(dir,'missing.zip'))
    await assert.rejects(verify(dir),/ENOENT/)
  })
})
