type Item = { id: string }
import test from 'node:test'
import assert from 'node:assert/strict'
import { connect } from 'node:net'
import { once } from 'node:events'
import type { Client } from 'virtax'
import { captureLab } from '../src/virtax.ts'
import { loopback } from '../src/local.ts'
import cart from '../src/cart.cjs'

// A contract double, not a Virtax cluster. The HTTP traffic crosses real TCP sockets.
for (const fail of ['none', 'point', 'clone', 'test','leak']) {
  test('private bridge and scoped cleanup / ' + fail, { timeout: 10000 }, async () => {
    const freed: string[] = []
    const seed = cart.fresh()
    const server = cart.storefront(seed)
    const port = Number(new URL(await loopback(server)).port)
    const vm = { id: 'template', phase: 'running' }
    const sdk = {
      cluster: { version: async () => ({build:'double',rules:1}) },
      close: async () => { freed.push('connection') },
      disk: {
        list: async (filter: unknown) => {
          assert.deepEqual(filter, {labels:{replay:'test'}})
          return fail === 'leak' && freed.includes('original') ? [{id:'orphan'}] : []
        },
        fromImage: async () => ({ id: 'original' }),
        copy: async (id: string) => {
          assert.equal(id, 'frozen')
          return { id: 'copy' }
        },
        remove: async ({id}: Item) => { freed.push(id) }
      },
      image: { oci: async () => ({}), point: async (p: Item, {disk}: {disk: Item}) => ({ point: p.id, disk: disk.id }) },
      waitForReady: async (p: Item) => {
        if (fail === 'point') throw Error('point')
        return { ...p, ready: true }
      },
      point: { list: async () => [], remove: async ({id}: Item) => { freed.push(id) } },
      machine: {
        list: async () => [],
        create: async ({from}: {from: {point?:string,disk?:string}}) => {
          if (!from.point) return vm
          assert.equal(from.disk, 'copy')
          if (fail === 'clone') throw Error('clone')
          return { ...vm, id: 'fork' }
        },
        get: async (m: Item) => m, until: async (m: Item) => m,
        capture: async () => {
          assert.equal(seed.total, 12000)
          return { id: 'p0', of:'template', disks: { boot: 'frozen' } }
        },
        stop: async (m: Item) => ({ arrived: m }),
        remove: async ({id}: Item) => { freed.push(id) },
        tunnel: async (_: Item, guestPort:number) => {
          assert.equal(guestPort, 8080)
          const socket = connect(port, '127.0.0.1')
          await once(socket, 'connect')
          return { output: socket, write: async (b:Buffer) => socket.write(b), end: async () => socket.end(), close: async () => socket.destroy() }
        }
      }
    }
    const attempt = async () => {
      const p = await captureLab(sdk as unknown as Client, 'image', 'test')
      try {
        await p.fork('A', async url => {
          assert.equal((await (await fetch(url + '/cart')).json()).total, 12000)
          if (fail === 'test') throw Error('test')
        })
      } finally { await p.close() }
    }
    try {
      if (fail === 'none') await attempt()
      else await assert.rejects(attempt(), fail === 'leak' ? /Check lab resources with replay=test/ : new RegExp(fail))
      const expected = ['template']
      if (['none','test','leak'].includes(fail)) expected.push('fork')
      if (fail !== 'point') expected.push('copy')
      assert.deepEqual(freed, [...expected, 'p0', 'original', 'connection'])
    } finally { await server[Symbol.asyncDispose]() }
  })
}

test('abort before creating or deleting anything on a conflicting label or simulated backend', async () => {
  for (const build of ['fake','double']) {
    let closed = false
    const sdk = {
      cluster: { version: async () => ({ build, rules:1 }) },
      machine: { list: async () => [{id:'not-owned'}] },
      disk: { list: async () => [] },
      point: { list: async () => [] },
      close: async () => { closed = true }
    }
    await assert.rejects(captureLab(sdk as unknown as Client,'image','test'), build === 'fake' ? /Wrong backend/ : /label already in use/)
    assert.ok(closed)
  }
})
