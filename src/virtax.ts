import { readFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Client, OciMachine } from 'virtax'
import { loopback, seed } from './local.ts'
import type { Fork, Point } from './evidence.ts'

export function labOptions(env: NodeJS.ProcessEnv) {
  if (env.QA_LAB !== 'personal') throw Error('Set QA_LAB=personal only for a dedicated personal lab')
  if (!env.VIRTAX_API?.startsWith('https://') || !env.VIRTAX_API_KEY) throw Error('Lab TLS endpoint and key required')
  if (!env.QA_IMAGE?.match(/^docker\.io\/library\/node@sha256:[a-f0-9]{64}$/))
    throw Error('QA_IMAGE must pin the official Node image by digest')
  return { endpoint: env.VIRTAX_API, apiKey: env.VIRTAX_API_KEY, image: env.QA_IMAGE }
}

// Each browser socket is carried over one private SDK stream. No public ingress.
async function through<T>(client: Client, vm: OciMachine, task: (url: string) => Promise<T>) {
  const sockets = new Set<import('node:net').Socket>()
  const bridge = createServer({ allowHalfOpen: true }, socket => {
    sockets.add(socket)
    const controller = new AbortController()
    socket.once('close', () => { sockets.delete(socket); controller.abort() })
    socket.on('error', () => socket.destroy())
    socket.setTimeout(15000, () => socket.destroy())
    async function relay() {
      const conn = await client.machine.tunnel(vm, 8080, { signal: controller.signal })
      try {
        await Promise.all([
          (async () => {
            for await (const data of socket) await conn.write(data)
            await conn.end()
          })(),
          (async () => {
            for await (const data of conn.output) if (!socket.write(data)) await once(socket, 'drain', { signal: controller.signal })
            socket.end()
          })()
        ])
      } finally { await conn.close() }
    }
    relay().catch(() => socket.destroy())
  })
  try { return await task(await loopback(bridge)) }
  finally {
    for (const socket of sockets) socket.destroy()
    await bridge[Symbol.asyncDispose]()
  }
}

const limit = () => ({ signal: AbortSignal.timeout(120000) })
async function running(c: Client, vm: OciMachine, stack: AsyncDisposableStack) {
  stack.defer(async () => {
    if ((await c.machine.get(vm)).phase !== 'stopped') {
      const result = await c.machine.stop(vm, { wait: true, ...limit() })
      if (!('arrived' in result)) throw Error('Could not stop ' + vm.id)
    }
    // Disks are tracked separately, even when machine creation fails.
    await c.machine.remove(vm)
  })
  await c.machine.until(vm, 'running', limit())
}

async function prepare(url: string) {
  for (let i = 0; i < 30; i++) {
    const ready = await fetch(url + '/cart', { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (ready?.ok) {
      await ready.json()
      return seed(url)
    }
    await sleep(250)
  }
  throw Error('Guest HTTP service not ready')
}

export async function virtaxPoint(run: string): Promise<Point> {
  const { image, endpoint, apiKey } = labOptions(process.env)
  const { connect } = await import('virtax')
  return captureLab(await connect({ endpoint, apiKey }), image, run)
}

export async function captureLab(c: Client, image: string, run: string): Promise<Point> {
  const scope = new AsyncDisposableStack()
  scope.defer(() => c.close())
  const meta = (role: string) => ({ name: 'qa-' + run + '-' + role, labels: { replay: run } })
  try {
    const fixture = await readFile(new URL('./cart.cjs', import.meta.url), 'utf8')
    const disk = await c.disk.fromImage(image, meta('source'))
    scope.defer(() => c.disk.remove(disk))
    const from = await c.image.oci(disk, limit())
    const source = new AsyncDisposableStack()
    let point
    try {
      // The guest needs no network adapter. Its only listener is on loopback.
      const vm = await c.machine.create({ ...meta('source'), from,
        command: ['/usr/local/bin/node'], args: ['--input-type=commonjs', '-e',
          fixture + "\nstorefront(fresh()).listen(8080, '127.0.0.1')"] })
      await running(c, vm, source)
      await through(c, vm, prepare)
      const pending = await c.machine.capture(vm, meta('p0'))
      scope.defer(() => c.point.remove(pending))
      point = await c.waitForReady(pending, limit())
      if (!point.ready || point.doubtful || point.failed || !point.disks.boot) throw Error('Unusable point ' + point.id)
    } finally { await source.disposeAsync() }
    const p0 = point
    return {
      mode: 'virtax', id: p0.id, image,
      async fork<T>(name: Fork, task: (url: string, instance: string) => Promise<T>) {
        if (scope.disposed) throw Error('Point closed')
        const clone = new AsyncDisposableStack()
        try {
          const boot = await c.disk.copy(p0.disks.boot, meta(name))
          clone.defer(() => c.disk.remove(boot))
          await c.waitForReady(boot, limit())
          const from = await c.image.point(p0, { disk: boot, ...limit() })
          const vm = await c.machine.create({ ...meta(name), from })
          await running(c, vm, clone)
          return await through(c, vm, url => task(url, vm.id))
        } finally { await clone.disposeAsync() }
      },
      close: () => scope.disposeAsync()
    }
  } catch (error) {
    await scope.disposeAsync()
    throw error
  }
}
