import { checkpointPanel } from './checkpoint.ts'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import cart from './cart.cjs'
import { join } from 'node:path'
import { expected, type Report, type Run } from './evidence.ts'

const escape = (s: string) => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const amount = (n: number) => (n / 100).toLocaleString('fr-FR') + ' €'
const names = { A: 'Original', B: 'Replay', C: 'Correctif' }
const verdicts = {
  verified: 'Bug reproduit et corrigé', absent: 'Bug initial non confirmé',
  different: 'Replay divergent', unfixed: 'Correctif insuffisant'
}
const icons = {
  brand: '<path d="M7 6h7a6 6 0 1 1 0 12H5m5-4-5 4 5 4M9 2 4 6l5 4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  cross: '<path d="m6 6 12 12M6 18 18 6"/>',
  data: '<ellipse cx="12" cy="5.5" rx="8" ry="3.5"/><path d="M4 5.5v13c0 4.7 16 4.7 16 0v-13M4 12c0 4.7 16 4.7 16 0"/>',
  browser: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20M6 6.5h.2M9 6.5h.2"/>',
  log: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.25M3 12h.25M3 18h.25"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
}
const icon = (id: keyof typeof icons) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`

function lifecycle(r: Report) {
  const a = r.audit
  if (!a?.remaining || !r.checkpoint) return ''
  const rows = [...r.runs, ...r.checkpoint.runs]
  const tag = (id: string) => '<code>' + escape(id.slice(-7)) + '</code>'
  return `<section class="lifecycle">
    <div class="kicker">${r.mode === 'sdk-test' ? 'VIRTAX/TESTING · SIMULATION' : 'VIRTAX · ' + escape(a.build)}</div>
    <h2>Du point de reprise au panier</h2>
    <p>Chaque ligne représente une machine et une copie de disque distinctes. La visite est attribuée par le test lors du premier envoi. D et E retrouvent la visite de A en mémoire.</p>
    <div class="points">${a.captures.map((p,i) => `<div><b>P${i}</b> ${i ? 'Après la remise' : 'Avant la remise'}<small>Capture en ${p.ms} ms · ${tag(p.id)}</small></div>`).join('')}</div>
    <table><thead><tr><th>Depuis</th><th>Machine</th><th>Disque</th><th>Visite</th><th>Prête en</th></tr></thead>
    <tbody>${a.restores.map((v,i) => `<tr><th>P${v.parent === r.point ? 0 : 1} → ${v.branch}</th><td>${tag(v.machine)}</td><td>${tag(v.disk)}</td><td class="${rows[i].visit === rows[0].visit ? 'shared':''}">${tag(rows[i].visit)}</td><td>${v.ms} ms</td></tr>`).join('')}</tbody></table>
    <p>Durée mesurée de la demande de copie à la première réponse HTTP. Les identifiants sont abrégés.</p>
    <div class="inventory">Après nettoyage · ${a.remaining.machines} machine · ${a.remaining.disks} disque · ${a.remaining.points} point</div>
  </section>`
}

function card(run: Run) {
  const e = run.evidence
  const ok = e.api === expected && e.retry === expected && e.ui === expected && e.uses === 1 && e.first === expected
  return `<label class="fork fork${run.name}" for="pick${run.name}">
    <span class="name"><b>${run.name}</b>${names[run.name]}</span>
    <strong>${amount(e.ui)}</strong>
    <span class="status ${ok?'pass':'fail'}">${icon(ok?'check':'cross')}${ok?'Conforme':'Échec'}</span>
  </label>`
}

async function detail(run: Run, dir: string) {
  const {name, evidence:e} = run
  const picture = await readFile(join(dir, name + '.png'), 'base64')
  const steps = [
    ['État initial restauré','GET /cart',e.initial.total],
    ['Première remise','POST /coupon/HIVER20',e.first],
    ['Nouvel envoi dans Chromium','Clic sur « Appliquer »',e.retry],
    ['Vérification du panier','GET /cart',e.api]
  ] as const
  const diff = e.ui - expected
  return `<article class="view view${name}">
    <div class="topline"><h2><i>${name}</i>${names[name]}</h2><span>${icon('clock')} ${run.ms} ms</span></div>
    <div class="columns"><section>
      <h3>${icon('log')} Journal du test</h3>
      <ol>${steps.map(([title,desc,value],i)=>`<li><div>${title}<small>${desc}</small></div><b class="${i>=2 && value!==expected?'red':''}">${amount(value)}</b></li>`).join('')}</ol>
      <div class="delta ${diff?'bad':''}"><span>Attendu <b>${amount(expected)}</b></span><span>Écart affiché <b>${diff<0?'−':diff>0?'+':''}${amount(Math.abs(diff))}</b></span></div>
    </section>
    <section class="shot"><h3>${icon('browser')} Capture Playwright</h3>
      <img width="440" height="356" alt="Panier après le second envoi du code, total de ${amount(e.ui)}" src="data:image/png;base64,${picture}"></section>
    </div>
    <p class="note">${name==='C'?'La variante C active la vérification du coupon déjà utilisé avant le premier envoi.':'Le test envoie le coupon par API, puis le saisit à nouveau dans un navigateur vierge.'}
    Empreinte des mesures <code>${escape(run.fingerprint.slice(0,12))}</code></p>
  </article>`
}

export async function render(r: Report, dir: string) {
  const css = await readFile(new URL('style.css', import.meta.url), 'utf8')
  const script = cart.redeem.toString() + '\n' + await readFile(new URL('manual.js', import.meta.url), 'utf8')
  const hash = createHash('sha256').update(script).digest('base64')
  const [a,b] = r.runs
  const equal = a.fingerprint === b.fingerprint
  const local = r.mode === 'local'
  const simulated = r.mode === 'sdk-test'
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'sha256-${hash}'; style-src 'unsafe-inline'">
  <title>QA Replay · Coupon HIVER20</title><style>${css}</style></head>
  <body><header><div class="wrap"><div class="brand"><span>${icon('brand')}</span>QA Replay</div>
  <div class="mode">${local?'Local · Snapshot simulé':simulated?'SDK Virtax · VM simulée':'Virtax · Point de VM'}</div></div></header>
  <main class="wrap"><div class="kicker">PANIER &nbsp; / &nbsp; TEST 01</div>
  <h1>Un coupon, une seule remise</h1>
  <p>Le code <b>HIVER20</b> doit retirer 20 € du panier, même après deux envois.</p>
  <div class="summary ${r.verdict==='verified'?'':'warn'}"><b>${icon(r.verdict==='verified'?'check':'cross')}${verdicts[r.verdict]}</b>
  <span>Mesures A et B ${equal?'identiques':'différentes'}</span>
  <button id="try" hidden aria-controls="manual" aria-expanded="false">Essayer le bug</button></div>
  <div id="manual" hidden>
    <h2>Essai manuel</h2>
    <p>Les deux paniers reçoivent le même code. Cet essai reste dans le navigateur et ne modifie pas le rapport.</p>
    <div class="twins" aria-live="polite">
      <div>Sans correctif<strong id="original">120 €</strong></div>
      <div>Avec correctif<strong id="patched">120 €</strong></div>
    </div>
    <p id="outcome" role="status">Le panier démarre à 120 €.</p>
    <div class="actions"><button id="apply">Appliquer HIVER20</button><button id="reset">Réinitialiser</button></div>
  </div>
  <fieldset><legend>Comparer les exécutions</legend>
  ${r.runs.map(run=>`<input type="radio" name="branch" id="pick${run.name}" ${run.name==='B'?'checked':''}>`).join('')}
  <div class="tree">
    <div class="root">${icon('data')}<div>Point P0<strong>${amount(a.evidence.initial.total)}</strong></div></div>
    <svg class="lines" viewBox="0 0 800 43" preserveAspectRatio="none" aria-hidden="true"><path d="M400 0V43M400 0V9Q400 20 388 20H145Q133 20 133 32V43M400 9Q400 20 412 20H655Q667 20 667 32V43" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="400" cy="20" r="4" fill="currentColor"/></svg>
    <div class="forks">${r.runs.map(card).join('')}</div>
  </div>
  ${(await Promise.all(r.runs.map(run=>detail(run,dir)))).join('')}
  </fieldset>
  ${await checkpointPanel(r,dir)}
  ${lifecycle(r)}
  ${simulated && r.rpc ? `<details open><summary>Appels du SDK Virtax · simulation locale</summary><p>Le client a créé ${r.rpc['Machine.Create']} machines simulées, capturé ${r.rpc['Machine.Capture']} points et copié ${r.rpc['Disk.Copy']} disques. Les requêtes HTTP ont emprunté ${r.rpc['Inside.Tunnel']} flux de tunnel. Le simulateur confirme le nettoyage des machines, points et disques.</p></details>` : ''}
  <details><summary>Données de l’exécution</summary><p>Montants en centimes. L’empreinte compare l’état de départ, les deux envois, les totaux de l’API et de l’écran, puis le nombre de remises. Les durées et identifiants sont exclus.</p>
  <pre>${escape(JSON.stringify(r,null,2))}</pre></details>
  <footer>${local?'Copie de l’état du panier en mémoire. Aucune VM Virtax utilisée.':simulated?'Client Virtax réel et service virtax/testing. État de la boutique simulé en mémoire.':'Machines issues de deux points Virtax successifs.'}<br>Chromium ${escape(r.browser)} · Playwright ${escape(r.playwright)} · ${escape(r.date.slice(0,16).replace('T',' '))} UTC</footer>
  </main><script>${script}</script></body></html>`
}
