import { readFile } from 'node:fs/promises'
import { createServer, isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'
import { type Audit, pinnedNode } from './audit.ts'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Client, OciMachine, OciPoint } from 'virtax'
import { loopback, seed } from './local.ts'
import type { Branch, Point, Source, Task } from './evidence.ts'

export function guestArgs(fixture: string, port = 8080) {
  return ['--input-type=commonjs', '-e', fixture +
    "\nconst guest = storefront(fresh()).listen(" + port + ", '127.0.0.1', () => process.send?.(guest.address().port))"]
}

export function labOptions(env: NodeJS.ProcessEnv) {
  if (env.QA_LAB !== 'personal') throw Error('Set QA_LAB=personal only for a dedicated personal lab')
  const endpoint = env.VIRTAX_API ?? ''
  // The documented single-node service speaks plaintext on 7400. Only
  // accept that form on the actual lab host and with a separate opt-in.
  const local = env.QA_SAME_HOST === '1' && isIPv4(endpoint) &&
    Object.values(networkInterfaces()).flat().some(n => n?.address === endpoint)
  const tls = /^https:\/\/(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]{0,62}\/?$/.test(endpoint)
  if ((!tls && !local) || !env.VIRTAX_API_KEY?.trim()) throw Error('Trusted HTTPS or explicit same-host endpoint and lab key required')
  if (!env.QA_IMAGE?.match(pinnedNode))
    throw Error('QA_IMAGE must pin the official Node image by digest')
  return { endpoint, apiKey: env.VIRTAX_API_KEY.trim(), image: env.QA_IMAGE }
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
export type GuestHooks = {
  start(id: string, from?: string): Promise<void>
  capture(id: string, point: string): void
  stop(id: string): Promise<void>
}

async function running(c: Client, vm: OciMachine, stack: AsyncDisposableStack, hooks?: GuestHooks, from?: string) {
  stack.defer(async () => {
    if ((await c.machine.get(vm)).phase !== 'stopped') {
      const result = await c.machine.stop(vm, { wait: true, ...limit() })
      if (!('arrived' in result)) throw Error('Could not stop ' + vm.id)
    }
    // Disks are tracked separately, even when machine creation fails.
    await c.machine.remove(vm)
    await hooks?.stop(vm.id)
  })
  await c.machine.until(vm, 'running', limit())
  await hooks?.start(vm.id,from)
}

async function waitForStore(url: string) {
  for (let i = 0; i < 30; i++) {
    const ready = await fetch(url + '/cart', { signal: AbortSignal.timeout(1500) }).catch(() => null)
    if (ready?.ok) {
      await ready.json()
      return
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

export async function captureLab(c: Client, image: string, run: string, hooks?: GuestHooks): Promise<Point> {
  const scope = new AsyncDisposableStack()
  scope.defer(() => c.close())
  const meta = (role: string) => ({ name: 'qa-' + run + '-' + role, labels: { replay: run } })
  async function inventory() {
    const filter = { labels: { replay: run } }
    const [machines, disks, points] = await Promise.all([
      c.machine.list(filter), c.disk.list(filter), c.point.list(filter)
    ])
    return { machines: machines.length, disks: disks.length, points: points.length }
  }
  try {
    const { build, rules } = await c.cluster.version()
    if (!build || (build === 'fake') !== Boolean(hooks)) throw Error('Wrong backend for the selected mode')
    if (Object.values(await inventory()).some(Boolean)) throw Error('Run label already in use')
    const audit: Audit = { build, rules, captures: [], restores: [] }
    // LIFO places these checks after all resource releases but before close.
    scope.defer(async () => {
      audit.remaining = await inventory()
      if (Object.values(audit.remaining).some(Boolean)) throw Error('Check lab resources with replay=' + run)
    })
    const fixture = await readFile(new URL('./cart.cjs', import.meta.url), 'utf8')
    const disk = await c.disk.fromImage(image, meta('source'))
    scope.defer(() => c.disk.remove(disk))
    const from = await c.image.oci(disk, limit())
    const source = new AsyncDisposableStack()
    // Hold each point until the end of the suite, even after its source VM is gone.
    async function capture(vm: OciMachine, name: string): Promise<OciPoint> {
      const start = performance.now()
      const pending = await c.machine.capture(vm, meta(name))
      scope.defer(() => c.point.remove(pending))
      const ready = await c.waitForReady(pending, limit())
      if (!ready.ready || ready.doubtful || ready.failed || !ready.disks.boot || ready.of !== vm.id)
        throw Error('Unusable point ' + ready.id)
      audit.captures.push({ id: ready.id, of: ready.of, frozen: ready.disks.boot, ms: Math.round(performance.now()-start) })
      hooks?.capture(vm.id,ready.id)
      return ready
    }
    let point: OciPoint
    try {
      // The guest needs no network adapter. Its only listener is on loopback.
      const vm = await c.machine.create({ ...meta('source'), from,
        command: ['/usr/local/bin/node'], args: guestArgs(fixture) })
      await running(c, vm, source, hooks)
      await through(c, vm, async url => { await waitForStore(url); await seed(url) })
      point = await capture(vm, 'p0')
    } finally { await source.disposeAsync() }
    function resume(parent: OciPoint): Source {
      return { id: parent.id, async fork<T>(name: Branch, task: Task<T>) {
        if (scope.disposed) throw Error('Point closed')
        const start = performance.now()
        const clone = new AsyncDisposableStack()
        try {
          const boot = await c.disk.copy(parent.disks.boot, meta(name))
          clone.defer(() => c.disk.remove(boot))
          const writable = await c.waitForReady(boot, limit())
          if (!writable.ready || writable.frozen || writable.doubtful || writable.lost || boot.id === parent.disks.boot)
            throw Error('Unusable copy ' + boot.id)
          const from = await c.image.point(parent, { disk: boot, ...limit() })
          const vm = await c.machine.create({ ...meta(name), from })
          await running(c, vm, clone, hooks, parent.id)
          return await through(c, vm, async url => {
            // Retry reads while the tunnel is coming up. Never retry a submission.
            await waitForStore(url)
            audit.restores.push({ branch: name, parent: parent.id, disk: boot.id, machine: vm.id, ms: Math.round(performance.now()-start) })
            return task(url, vm.id, async () => resume(await capture(vm, 'after-' + name)))
          })
        } finally { await clone.disposeAsync() }
      } }
    }
    return { ...resume(point), mode: hooks ? 'sdk-test' : 'virtax', image, audit, close: () => scope.disposeAsync() }
  } catch (error) {
    await scope.disposeAsync()
    throw error
  }
}
