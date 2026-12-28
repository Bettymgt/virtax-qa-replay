import { once } from 'node:events'
import type { Server } from 'node:net'
import { randomUUID } from 'node:crypto'
import cart from './cart.cjs'
import { sha, type Point, type Source } from './evidence.ts'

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
  let closed = false
  function freeze(current: typeof state): Source {
    const snapshot = JSON.stringify(current)
    return {
      id: 'local-' + sha(snapshot).slice(0, 12),
      async fork(name, task) {
        if (closed) throw Error('Point closed')
        const copy = JSON.parse(snapshot)
        const server = cart.storefront(copy)
        try { return await task(await loopback(server), name + '-' + randomUUID(), async () => freeze(copy)) }
        finally { await server[Symbol.asyncDispose]() }
      }
    }
  }
  return { ...freeze(state), mode: 'local', async close() { closed = true } }
}
