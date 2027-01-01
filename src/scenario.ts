import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import type { Browser } from 'playwright'
import { checkContinuations, fingerprint, type Branch, type Source, type Run, type Checkpoint } from './evidence.ts'

const require = createRequire(import.meta.url)
export const playwrightVersion: string = require('playwright/package.json').version
export async function launch(): Promise<Browser> {
  const { chromium } = require('playwright')
  const executablePath = process.env.QA_CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  // The browser never needs the control-plane credential or endpoint.
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([name]) => /^(HOME|PATH|TEMP|TMP|TMPDIR|LANG|LC_ALL|TZ|SystemRoot|USERPROFILE|LOCALAPPDATA|XDG_RUNTIME_DIR|LD_LIBRARY_PATH)$/i.test(name)))
  return chromium.launch({ executablePath, env })
}

export async function exercise<N extends Branch>(
  browser: Browser, point: Source, name: N, dir: string, save?: (snapshot: Source) => void
): Promise<Run<N>> {
  const start = performance.now()
  return point.fork(name, async (url, instance, capture) => {
    const readyMs = Math.round(performance.now() - start)
    const resumed = name === 'D' || name === 'E'
    const context = await browser.newContext({ baseURL: url, viewport: { width: 440, height: 356 }, deviceScaleFactor: 2 })
    context.setDefaultTimeout(10000)
    try {
      await context.tracing.start({ screenshots: true, snapshots: true, sources: false })
      const req = context.request
      const options = { failOnStatusCode: true, timeout: 10000 }
      const initial = await (await req.get('/cart', options)).json()
      const visit: string = resumed ? initial.visit : randomUUID()
      if (resumed) {
        assert.match(initial.receipt, /^[0-9a-f-]{36}$/)
        assert.match(initial.visit, /^[0-9a-f-]{36}$/)
        assert.deepEqual(initial, { total: 10000, uses: 1, patched: false, receipt: initial.receipt, visit: initial.visit }, 'P1 contaminated')
      } else {
        assert.deepEqual(initial, { total: 12000, uses: 0, patched: false }, 'P0 contaminated')
      }
      if (name === 'C' || name === 'E') {
        const patched = await (await req.post('/patch', options)).json()
        assert.deepEqual(patched, { ...initial, patched: true })
      }
      // First submission over the API, followed by a user retry in the browser.
      const first = resumed ? initial : await (await req.post('/coupon/HIVER20', {
        ...options, headers: { 'X-QA-Visit': visit }
      })).json()
      assert.equal(first.visit, visit)
      assert.match(first.receipt, /^[0-9a-f-]{36}$/)
      if (save) save(await capture())
      const page = await context.newPage()
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await page.locator('output').filter({ hasText: first.total / 100 + ' €' }).waitFor()
      await page.getByLabel('Code promo').fill('HIVER20')
      await page.screenshot({ path: join(dir, name + '-before.png'), fullPage: true })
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
      assert.equal(first.receipt, retry.receipt)
      assert.equal(first.receipt, api.receipt)
      assert.equal(retry.visit, visit)
      assert.equal(api.visit, visit)
      await page.screenshot({ path: join(dir, name + '.png'), fullPage: true })
      const evidence = {
        initial: { total: initial.total, uses: initial.uses },
        first: first.total, retry: retry.total, api: api.total,
        ui: Number(displayed.split(' ')[0]) * 100, uses: api.uses
      }
      return { name, instance, source: point.id, readyMs, visit, receipt: first.receipt, evidence, fingerprint: fingerprint(evidence), ms: Math.round(performance.now() - start) }
    } finally {
      try { await context.tracing.stop({ path: join(dir, name + '.zip') }) }
      finally { await context.close() }
    }
  })
}

export async function runSuite(browser: Browser, point: Source, dir: string,
  record: (run: Run<Branch>) => Promise<void> = async () => {}) {
  let continuation: Source | undefined
  const a = await exercise(browser, point, 'A', dir, captured => { continuation = captured })
  await record(a)
  if (!continuation) throw Error('P1 missing')
  const b = await exercise(browser, point, 'B', dir)
  await record(b)
  const c = await exercise(browser, point, 'C', dir)
  await record(c)
  const d = await exercise(browser, continuation, 'D', dir)
  await record(d)
  const e = await exercise(browser, continuation, 'E', dir)
  await record(e)
  const runs = [a,b,c]
  const checkpoint: Checkpoint = { id: continuation.id, runs: [d,e] }
  checkContinuations(runs, checkpoint)
  return { runs, checkpoint }
}
