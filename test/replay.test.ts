import test from 'node:test'
import assert from 'node:assert/strict'
import { localPoint } from '../src/local.ts'
import { classify, fingerprint, type Evidence } from '../src/evidence.ts'
import { labOptions } from '../src/virtax.ts'
import { nodeImage } from '../src/audit.ts'

test('plaintext is limited to an explicitly enabled, assigned IPv4 address', () => {
  const lab = { QA_LAB:'personal', VIRTAX_API_KEY:'test', QA_IMAGE:nodeImage }
  const here = { ...lab, VIRTAX_API:'127.0.0.1' }
  assert.throws(() => labOptions(here))
  assert.equal(labOptions({...here,QA_SAME_HOST:'1'}).endpoint,here.VIRTAX_API)
  assert.equal(labOptions({...lab,VIRTAX_API:'https://lab.invalid'}).endpoint,'https://lab.invalid')
  for (const VIRTAX_API of ['192.0.2.55','http://example.org','https://user@unsafe.invalid','https://lab.invalid/x','127.0.0.1:7400','localhost']) {
    assert.throws(() => labOptions({...lab,VIRTAX_API,QA_SAME_HOST:'1'}))
  }
})

test('a fork cannot change P0 or another fork, even after an exception', async () => {
  const point = await localPoint()
  const urls: string[] = []
  try {
    await assert.rejects(point.fork('A', async url => {
      urls.push(url)
      const res = await fetch(url + '/coupon/HIVER20', { method: 'POST' })
      assert.equal((await res.json()).total, 10000)
      throw Error('interrupted')
    }), /interrupted/)
    await assert.rejects(fetch(urls[0]))
    await point.fork('B', async url => {
      const state = await (await fetch(url + '/cart')).json()
      assert.equal(state.total, 12000)
      assert.equal(state.uses, 0)
      assert.equal((await fetch(url + '/coupon/UNKNOWN', { method: 'POST' })).status, 404)
      assert.deepEqual(await (await fetch(url + '/cart')).json(), state)
    })
  } finally { await point.close() }
})

test('diagnosis uses all observations and the initial state, not just the final price', () => {
  const failure: Evidence = { initial: { total: 12000, uses: 0 }, first: 10000, retry: 8000, api: 8000, ui: 8000, uses: 2 }
  const fixed = { ...failure, retry: 10000, api: 10000, ui: 10000, uses: 1 }
  assert.equal(classify(failure, failure, fixed), 'verified')
  assert.equal(classify(failure, failure, failure), 'unfixed')
  assert.equal(classify(failure, { ...failure, retry: 7000 }, fixed), 'different')
  assert.equal(classify(failure, { ...failure, initial: { total: 8000, uses: 2 } }, fixed), 'different')
  assert.equal(classify(fixed, fixed, fixed), 'absent')
  assert.equal(classify(failure, failure, { ...fixed, ui: 8000 }), 'unfixed')
  assert.equal(fingerprint(failure), fingerprint({ uses: 2, api: 8000, ui: 8000, retry: 8000, first: 10000, initial: failure.initial }))
})

test('no accidental use of the cluster or floating image tag', () => {
  assert.throws(() => labOptions({}), /QA_LAB/)
  assert.throws(() => labOptions({ QA_LAB: 'personal', VIRTAX_API: 'https://lab.invalid', VIRTAX_API_KEY: 'test', QA_IMAGE: 'node:latest' }), /digest/)
})
