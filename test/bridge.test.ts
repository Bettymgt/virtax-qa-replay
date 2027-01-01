type Item = { id: string }
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { connect } from 'node:net'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Client } from 'virtax'
import { launch, runSuite } from '../src/scenario.ts'
import { captureLab } from '../src/virtax.ts'
import { loopback } from '../src/local.ts'
import cart from '../src/cart.cjs'

// Live HTTP app per fake machine. The adapter, private TCP bridge, browser,
// and API clients run unchanged. Only the SDK boundary is replaced.
test('five-branch run through the private TCP bridge releases all handles', {timeout:60000}, async t => {
  const dir = await mkdtemp(join(tmpdir(),'qa-bridge-'))
  const browser = await launch()
  t.after(() => browser.close())
  let uid = 0
  const disks = new Set<string>()
  const machines = new Map<string,{ state: ReturnType<typeof cart.fresh>, server: ReturnType<typeof cart.storefront>, port: number }>()
  const saved = new Map<string,string>()
  const disk = () => {
    const id = 'dsk_' + (++uid)
    disks.add(id)
    return {id}
  }
  let closed = false
  let streams = 0
  const sdk = {
    cluster: { version: async () => ({ build: 'double', rules: 1 }) },
    close: async () => { closed=true },
    disk: {
      list: async () => [...disks],
      fromImage: async () => disk(),
      copy: async (frozen: string) => { assert.ok(saved.has(frozen));return disk() },
      remove: async ({id}: Item) => assert.ok(disks.delete(id))
    },
    image: {
      oci: async (d: Item) => ({disk:d.id}),
      point: async (point: Item,{disk}: {disk:Item}) => ({point:point.id,disk:disk.id})
    },
    waitForReady: async (p: Item) => ({...p,ready:true}),
    point: { list: async () => [...saved.keys()], remove: async ({id}: Item) => assert.ok(saved.delete(id)) },
    machine: {
      list: async () => [...machines.keys()],
      create: async ({from,devices}: {from:{disk:string,point?:string},devices?:unknown}) => {
        assert.ok(disks.has(from.disk))
        assert.equal(devices,undefined)
        const state = from.point ? JSON.parse(saved.get(from.point)!) : cart.fresh()
        const server = cart.storefront(state)
        const port = Number(new URL(await loopback(server)).port)
        const id = 'mch_' + (++uid)
        machines.set(id,{state,server,port})
        return {id,phase:'running'}
      },
      capture: async (m: Item) => {
        const id = 'pnt_' + (++uid)
        saved.set(id,JSON.stringify(machines.get(m.id)!.state))
        return {id,of:m.id,disks:{boot:id}}
      },
      get: async (m: Item) => m, until: async (m: Item) => m, stop: async (m: Item) => ({ arrived: m }),
      remove: async (m: Item) => {
        await machines.get(m.id)!.server[Symbol.asyncDispose]()
        machines.delete(m.id)
      },
      tunnel: async (m:Item,port:number) => {
        assert.equal(port,8080)
        const socket = connect(machines.get(m.id)!.port,'127.0.0.1')
        await once(socket,'connect')
        streams++
        return {output:socket, write: async (b:Buffer) => socket.write(b), end: async () => socket.end(),
          close: async () => { streams--;socket.destroy() }}
      }
    }
  }
  const point = await captureLab(sdk as unknown as Client,'fixture','isolated')
  try {
    const {runs,checkpoint} = await runSuite(browser,point,dir)
    assert.deepEqual([...runs,...checkpoint.runs].map(x=>x.evidence.ui),[8000,8000,10000,8000,10000])
    assert.equal(saved.size,2)
  } finally { await point.close() }
  assert.equal(machines.size+saved.size+disks.size+streams,0)
  assert.ok(closed)
})
