// Optional test using the real SDK's in-memory control plane. No Virtax host or account.
// The fake does not run Linux, so this covers the control protocol, not guest HTTP.
import { strict as assert } from 'node:assert'
import { control } from 'virtax/testing'
import { connect, type OciMachine, type OciPoint } from 'virtax'

const service = await control({address:'127.0.0.1'})
try {
  const c = await connect({endpoint:'qa-replay.invalid',apiKey:'local-fake-only'})
  try {
    const image = await c.image.oci('docker.io/library/node:24-bookworm-slim')
    const owned = [image.disk]
    const create = async (parent?: OciPoint) => {
      if (!parent) return c.machine.create({from:image,command:['/usr/local/bin/node'],args:['-v']})
      const disk = await c.disk.copy(parent.disks.boot)
      owned.push(disk.id)
      await c.waitForReady(disk)
      return c.machine.create({from:await c.image.point(parent,{disk})})
    }
    const finish = async (vm: OciMachine) => {
      assert.ok('arrived' in await c.machine.stop(vm,{wait:true}))
      await c.machine.remove(vm)
      return vm
    }
    const capture = async (vm: OciMachine) => {
      await c.machine.until(vm,'running')
      const pending = await c.machine.capture(vm,{name:'qa-test'})
      const point = await c.waitForReady(pending)
      assert.ok(point.ready && point.disks.boot)
      return point
    }
    const source = await create()
    const p0 = await capture(source)
    await finish(source)
    const a = await create(p0)
    const p1 = await capture(a)
    await finish(a)
    assert.notEqual(p0.id,p1.id)
    const instances = new Set([source.id,a.id])
    for(const parent of [p0,p0,p1,p1]) {
      const fork = await create(parent)
      await c.machine.until(fork,'running')
      instances.add(fork.id)
      await finish(fork)
    }
    assert.equal(instances.size,6)
    await c.point.remove(p1)
    await c.point.remove(p0)
    for (const disk of owned) await c.disk.remove(disk)
    assert.equal((await c.disk.list()).length,0)
    assert.equal((await c.machine.list()).length,0)
    assert.equal((await c.point.list()).length,0)
    console.log('SDK contract OK • local virtax/testing only')
  } finally { await c.close() }
} finally { await service.close() }
