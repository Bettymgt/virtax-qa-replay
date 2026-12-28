import { once } from 'node:events'
import type { Server } from 'node:net'
import { randomUUID } from 'node:crypto'
import cart from './cart.cjs'
import { sha, type Point } from './evidence.ts'

export async function loopback(server: Server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Missing local port')
  return 'http://127.0.0.1:' + address.port
}

export async function seed(url: string) {
  const res = await fetch(url + '/seed', { method: 'POST', signal: AbortSignal.timeout(6000) })
  if (!res.ok || (await res.json()).total !== 12000) throw Error('Cart preparation failed')
}

// Local snapshots contain only serialized application state, never VM memory.
export async function localPoint(): Promise<Point> {
  const state = cart.fresh()
  const source = cart.storefront(state)
  try {
    await seed(await loopback(source))
  } finally { await source[Symbol.asyncDispose]() }
  const snapshot = JSON.stringify(state)
  let closed = false
  return {
    id: 'local-' + sha(snapshot).slice(0, 12), mode: 'local',
    async fork(name, task) {
      if (closed) throw Error('Point closed')
      const server = cart.storefront(JSON.parse(snapshot))
      try { return await task(await loopback(server), name + '-' + randomUUID()) }
      finally { await server[Symbol.asyncDispose]() }
    },
    async close() { closed = true }
  }
}
