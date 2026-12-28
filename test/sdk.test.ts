import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { verify } from '../src/verify.ts'

test('official virtax/testing control plane + API + Chromium and a complete cleanup', {timeout:90000}, async () => {
  const cwd = await mkdtemp(join(tmpdir(),'qa-sdk-'))
  const {stdout} = await promisify(execFile)(process.execPath,[resolve('src/run.ts'),'--sdk-test'],{
    cwd,timeout:75000,env:{...process.env,VIRTAX_API:'https://unused.invalid',VIRTAX_API_KEY:'credential-must-never-appear'}
  })
  const id = stdout.match(/artifacts[\\/]([0-9a-f]{11})/)?.[1]
  assert.ok(id)
  const dir = join(cwd,'artifacts',id)
  const report = await verify(dir)
  assert.equal(report.mode,'sdk-test')
  assert.equal(report.rpc?.['Machine.Stop'],6)
  assert.equal(report.rpc?.['Point.Remove'],2)
  assert.ok((report.rpc?.['Inside.Tunnel']??0)>=25)
  const html = await readFile(join(dir,'rapport.html'),'utf8')
  assert.match(html,/SDK Virtax · VM simulée/)
  assert.doesNotMatch(html+stdout,/credential-must-never-appear|unused\.invalid/)
})
