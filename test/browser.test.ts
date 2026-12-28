import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch, exercise, playwrightVersion } from '../src/scenario.ts'
import { classify, type Report } from '../src/evidence.ts'
import { localPoint } from '../src/local.ts'
import { render } from '../src/report.ts'

test('API → browser → replay → patched cart and touch report', { timeout: 60000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'qa-replay-'))
  const browser = await launch()
  t.after(() => browser.close())
  const point = await localPoint()
  t.after(() => point.close())
  const runs: Report['runs'] = []
  for (const name of ['A','B','C'] as const) runs.push(await exercise(browser, point, name, dir))
  assert.equal(new Set(runs.map(r => r.instance)).size, 3)
  assert.deepEqual(runs.map(r => r.evidence.ui), [8000,8000,10000])
  const verdict = classify(runs[0].evidence, runs[1].evidence, runs[2].evidence)
  assert.equal(verdict, 'verified')
  const file = join(dir,'rapport.html')
  await writeFile(file, await render({
    id:'test',date:new Date().toISOString(),mode:point.mode,point:point.id,browser:browser.version(),
    node:process.version, playwright:playwrightVersion, fixture:'test', scenario:'test', runs, verdict
  },dir))
  const page = await browser.newPage({ hasTouch: true, javaScriptEnabled: false, offline: true })
  page.setDefaultTimeout(3000)
  await page.setContent(await readFile(file, 'utf8'))
  for (const [width,height] of [[820,1180],[1180,820],[375,800],[768,1024]]) {
    await page.setViewportSize({ width, height })
    for (const name of ['A','C','B']) {
      await page.locator('.fork'+name).tap()
      assert.equal(await page.locator('.view:visible').count(),1)
      assert.ok(await page.locator('.view'+name).isVisible())
      assert.ok(await page.locator('.view:visible img').evaluate((el: HTMLImageElement) => el.naturalWidth > 200))
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await page.locator('summary').tap()
    assert.ok(await page.locator('pre').isVisible())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.locator('summary').tap()
  }
})

test('offline manual mode uses the store coupon rule and preserves recorded evidence', async t => {
  const pageBrowser = await launch()
  t.after(() => pageBrowser.close())
  const page = await pageBrowser.newPage({ offline: true, hasTouch: true, viewport: {width: 768,height: 1024} })
  page.setDefaultTimeout(3000)
  const dir = await mkdtemp(join(tmpdir(), 'qa-manual-'))
  const point = await localPoint()
  t.after(() => point.close())
  const runs: Report['runs'] = []
  for (const name of ['A','B','C'] as const) runs.push(await exercise(pageBrowser, point, name, dir))
  const html = await render({
    id:'test',date:new Date().toISOString(),mode:point.mode,point:point.id,browser:pageBrowser.version(),
    node:process.version, playwright:playwrightVersion, fixture:'test', scenario:'test', runs, verdict:'verified'
  },dir)
  await page.setContent(html)
  const before = await page.locator('fieldset').innerHTML()
  await page.locator('#try').tap()
  for (const [a,c] of [[100,100],[80,100],[80,100],[120,120]]) {
    await page.locator(a===120?'#reset':'#apply').tap()
    assert.equal(await page.locator('#original').innerText(), a+' €')
    assert.equal(await page.locator('#patched').innerText(), c+' €')
  }
  assert.equal(await page.locator('fieldset').innerHTML(), before)
})
