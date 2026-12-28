// Build an offline screencast from a verified run and its actual report controls.
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { launch } from '../src/scenario.ts'
import { verify } from '../src/verify.ts'

const [dir, language, preview] = process.argv.slice(2)
if (!dir || !['en','fr'].includes(language)) throw Error('node film/build.ts artifacts/<id> en|fr [stills]')
const report = await verify(dir)
const output = join(dir,'film')
await mkdir(output,{ recursive: true })
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1.5, offline:true })
  await page.setContent(await readFile(join(dir,'rapport.html'),'utf8'))
  await page.addStyleTag({ content: '*{transition:none!important}' })
  const pics: Record<string,string> = {}
  for (const n of ['A','B','C']) {
    await page.locator('.fork'+n).click()
    pics['tree'+n] = (await page.locator('.tree').screenshot()).toString('base64')
    pics['detail'+n] = (await page.locator('.view'+n).screenshot()).toString('base64')
  }
  for(const n of ['A-before','A','D-before','D','E-before','E']) pics[n] = await readFile(join(dir,n+'.png'),'base64')
  await page.close()
  const canvas = await browser.newPage({ offline:true })
  await canvas.setContent('<canvas width="1280" height="720"></canvas>')
  await canvas.addScriptTag({ content: await readFile(new URL('paint.js',import.meta.url),'utf8') })
  await canvas.evaluate(async ({pics,report,language}) => {
    await (window as any).prepare(pics, report, language)
  },{pics,report,language})
  const fps = 24
  const frames = 64*fps
  async function frame(t: number) {
    return Buffer.from(await canvas.evaluate(t => (window as any).draw(t),t), 'base64')
  }
  if (preview === 'stills') {
    for (const t of [3,8,12,16,19,23,27,32,38,44,50,54,60]) {
      await writeFile(join(output,language+'-'+t+'.jpg'),await frame(t))
    }
  } else {
    const file = join(output, 'QA-Replay-'+language+'.mp4')
    const temporary = file + '.' + process.pid + '.mp4'
    const encoder = spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-an','-vcodec','libx264','-threads','2','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',temporary],
      {stdio:['pipe','ignore','inherit']})
    const end = once(encoder, 'close')
    try {
      for(let i=0;i<frames;i++) {
        if (i%(fps*8)===0) console.log(language,i/fps,'s')
        if(!encoder.stdin.write(await frame(i/fps))) await once(encoder.stdin,'drain')
      }
    } finally { encoder.stdin.end() }
    if ((await end)[0]!==0) throw Error('Video encoding failed')
    await rename(temporary,file)
    console.log(file)
  }
} finally { await browser.close() }
