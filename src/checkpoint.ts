import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { checkContinuations, type Report } from './evidence.ts'

export async function checkpointPanel(report: Report, dir: string) {
  const cp = report.checkpoint
  if (!cp) return ''
  checkContinuations(report.runs, cp)
  const receipt = report.runs[0].receipt
  if (!/^[0-9a-f-]{36}$/.test(receipt)) throw Error('Invalid receipt format')
  const cards = await Promise.all(cp.runs.map(async run => {
    const before = await readFile(join(dir, run.name + '-before.png'), 'base64')
    const after = await readFile(join(dir, run.name + '.png'), 'base64')
    return `<div class="compare">
      <div><h3>${run.name} · ${run.name === 'D' ? 'Sans correctif' : 'Avec correctif'}</h3>
      <b class="before">100 €</b><b class="after">${run.evidence.ui / 100} €</b></div>
      <img class="before" alt="Panier restauré, coupon déjà utilisé" src="data:image/png;base64,${before}">
      <img class="after" alt="Après la nouvelle tentative, total de ${run.evidence.ui/100} €" src="data:image/png;base64,${after}">
      <small>Reçu ${receipt.slice(0,8)} · ${run.ms} ms</small>
    </div>`
  }))
  return `<fieldset class="checkpoint" id="checkpoint">
    <legend>Reprise depuis P1</legend>
    <div class="kicker">POINT P1 &nbsp; / &nbsp; APRÈS LA PREMIÈRE REMISE</div>
    <h2>Rejouer le dernier clic</h2>
    <p>Le panier de A contient déjà une remise. Les copies D et E reprennent son reçu <code>${receipt.slice(0,8)}</code> sans réémettre la première requête. Seule E active le correctif.</p>
    <input type="radio" name="moment" id="before">
    <input type="radio" name="moment" id="after" checked>
    <div class="switch"><label for="before">Avant le clic</label><label for="after">Après le clic</label></div>
    <div class="pair">${cards.join('')}</div>
    <p class="finding">Les résultats de D et E correspondent à ceux des parcours complets A et C, à partir de la seconde tentative.</p>
  </fieldset>`
}
