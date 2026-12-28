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
for (const fail of ['none', 'point', 'clone', 'test']) {
  test('private bridge and scoped cleanup / ' + fail, { timeout: 10000 }, async () => {
    const freed: string[] = []
    const seed = cart.fresh()
    const server = cart.storefront(seed)
    const port = Number(new URL(await loopback(server)).port)
    const vm = { id: 'template', phase: 'running' }
    const sdk = {
      close: async () => { freed.push('connection') },
      disk: {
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
      point: { remove: async ({id}: Item) => { freed.push(id) } },
      machine: {
        create: async ({from}: {from: {point?:string,disk?:string}}) => {
          if (!from.point) return vm
          assert.equal(from.disk, 'copy')
          if (fail === 'clone') throw Error('clone')
          return { ...vm, id: 'fork' }
        },
        get: async (m: Item) => m, until: async (m: Item) => m,
        capture: async () => {
          assert.equal(seed.total, 12000)
          return { id: 'p0', disks: { boot: 'frozen' } }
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
      else await assert.rejects(attempt(), new RegExp(fail))
      const expected = ['template']
      if (fail === 'none' || fail === 'test') expected.push('fork')
      if (fail !== 'point') expected.push('copy')
      assert.deepEqual(freed, [...expected, 'p0', 'original', 'connection'])
    } finally { await server[Symbol.asyncDispose]() }
  })
}
