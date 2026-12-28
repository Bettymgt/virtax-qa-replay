import test from 'node:test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { guestArgs } from '../src/virtax.ts'

test('OCI payload starts in a separate Node process with the host environment removed', {timeout: 10000}, async t => {
  const script = await readFile(new URL('../src/cart.cjs',import.meta.url), 'utf8')
  const args = guestArgs(script,0)
  const child = spawn(process.execPath, args, { stdio:['ignore','pipe','pipe','ipc'], env:{} })
  const end = once(child,'exit')
  t.after(async () => { child.kill(); await end })
  const [port] = await once(child,'message', {signal:AbortSignal.timeout(5000)})
  const url = 'http://127.0.0.1:'+port
  const post = async (path: string) => (await fetch(url+path,{method:'POST'})).json()
  assert.equal((await post('/seed')).total,12000)
  const first = await post('/coupon/HIVER20')
  assert.equal(first.total,10000)
  await post('/patch')
  const retry = await post('/coupon/HIVER20')
  assert.equal(retry.total,10000)
  assert.equal(retry.receipt,first.receipt)
})
