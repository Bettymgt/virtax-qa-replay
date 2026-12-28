import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
import type { Browser } from 'playwright'
import { fingerprint, type Fork, type Point, type Run } from './evidence.ts'

const require = createRequire(import.meta.url)
export const playwrightVersion: string = require('playwright/package.json').version
export async function launch(): Promise<Browser> {
  const { chromium } = require('playwright')
  const executablePath = process.env.QA_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  return chromium.launch({ executablePath })
}

export async function exercise(browser: Browser, point: Point, name: Fork, dir: string): Promise<Run> {
  const start = performance.now()
  return point.fork(name, async (url, instance) => {
    const context = await browser.newContext({ baseURL: url, viewport: { width: 440, height: 356 }, deviceScaleFactor: 2 })
    context.setDefaultTimeout(10000)
    try {
      await context.tracing.start({ screenshots: true, snapshots: true, sources: false })
      const req = context.request
      const options = { failOnStatusCode: true, timeout: 10000 }
      const initial = await (await req.get('/cart', options)).json()
      assert.deepEqual(initial, { total: 12000, uses: 0, patched: false }, 'P0 contaminated')
      if (name === 'C') {
        const patched = await (await req.post('/patch', options)).json()
        assert.deepEqual(patched, { ...initial, patched: true })
      }
      // First submission over the API, followed by a user retry in the browser.
      const first = await (await req.post('/coupon/HIVER20', options)).json()
      const page = await context.newPage()
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.locator('output').filter({ hasText: first.total / 100 + ' €' }).waitFor()
      await page.getByLabel('Code promo').fill('HIVER20')
      const [response] = await Promise.all([
        page.waitForResponse(r => r.url() === url + '/coupon/HIVER20' && r.request().method() === 'POST'),
        page.getByRole('button', { name: 'Appliquer' }).click()
      ])
      assert.equal(response.status(), 200)
      const retry = await response.json()
      await page.locator('button:enabled').waitFor()
      const displayed = await page.locator('output').innerText()
      assert.match(displayed, /^\d+ €$/)
      const api = await (await req.get('/cart', options)).json()
      await page.screenshot({ path: join(dir, name + '.png'), fullPage: true })
      const evidence = {
        initial: { total: initial.total, uses: initial.uses },
        first: first.total, retry: retry.total, api: api.total,
        ui: Number(displayed.split(' ')[0]) * 100, uses: api.uses
      }
      return { name, instance, evidence, fingerprint: fingerprint(evidence), ms: Math.round(performance.now() - start) }
    } finally {
      try { await context.tracing.stop({ path: join(dir, name + '.zip') }) }
      finally { await context.close() }
    }
  })
}
