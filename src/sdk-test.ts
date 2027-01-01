// The official control-plane fake models disks, points and machines but boots no
// OS. Supply a loopback store per simulated VM and implement its Inside.Tunnel.
import { connect as tcp, type Socket } from 'node:net'
import { connect } from 'virtax'
import { control } from 'virtax/testing'
import { strict as assert } from 'node:assert'
import { captureLab, type GuestHooks } from './virtax.ts'
import { loopback } from './local.ts'
import type { Point } from './evidence.ts'
import cart from './cart.cjs'
import { nodeImage } from './audit.ts'

type Guest = { port: number; state: ReturnType<typeof cart.fresh>; server: ReturnType<typeof cart.storefront> }
type Message = { start?: {machine:string;port:{port:number}}; chunk?: {bytes: Buffer; ended?:boolean} }

export async function sdkTestPoint(run: string): Promise<Point> {
  const guests = new Map<string,Guest>()
  const snapshots = new Map<string,string>()
  const hooks: GuestHooks = {
    async start(id, from) {
      if (from && !snapshots.has(from)) throw Error('Missing local snapshot')
      const state = from ? JSON.parse(snapshots.get(from)!) : cart.fresh()
      const server = cart.storefront(state)
      const port = Number(new URL(await loopback(server)).port)
      guests.set(id,{state,server,port})
    },
    capture(id, point) {
      snapshots.set(point,JSON.stringify(guests.get(id)!.state))
    },
    async stop(id) {
      const guest = guests.get(id)
      if (guest) await guest.server[Symbol.asyncDispose]()
      guests.delete(id)
    }
  }
  const fake = await control({address:'127.0.0.1',handlers:{
    'Inside.Tunnel': call => new Promise<void>((resolve,reject) => {
      let socket: Socket | undefined
      function finish() { socket?.destroy(); resolve() }
      call.once('cancelled',finish)
      call.once('error',finish)
      call.on('data',(msg: Message) => {
        if (msg.start) {
          const guest = guests.get(msg.start.machine)
          if (socket || !guest || msg.start.port.port !== 8080) return reject(Error('Unexpected guest or port'))
          // The port in the RPC can never select an arbitrary network target.
          socket = tcp(guest.port,'127.0.0.1')
          socket.on('data',bytes => call.write({bytes}))
          socket.once('error',reject)
          socket.once('end',()=>{call.write({ended:true});finish()})
        } else if (msg.chunk?.ended) socket?.end()
        else if (msg.chunk?.bytes) socket?.write(msg.chunk.bytes)
      })
      call.once('end',()=>socket ? socket.end() : finish())
    })
  }})
  async function cleanup() {
    try { for(const id of guests.keys()) await hooks.stop(id) }
    finally { snapshots.clear(); await fake.close() }
  }
  try {
    const client = await connect({endpoint:'qa-replay.invalid',apiKey:'local-test-only'})
    const source = await captureLab(client,nodeImage,run,hooks)
    const rpc: Record<string,number> = {}
    return {
      ...source, mode:'sdk-test', rpc,
      async close() {
        try {
          await source.close()
          for (const {method} of fake.server.calls) rpc[method] = (rpc[method] ?? 0) + 1
          assert.equal(fake.state.machines.size,0)
          assert.equal(fake.state.disks.size,0)
          assert.equal(fake.state.points.size,0)
          assert.equal(guests.size,0)
        } finally { await cleanup() }
      }
    }
  } catch (error) { await cleanup(); throw error }
}
