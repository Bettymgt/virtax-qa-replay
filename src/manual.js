// The report builder inlines the same redeem() used by the HTTP fixture.
const get = id => document.getElementById(id)
const toggle = get('try')
const panel = get('manual')
const initial = Object.freeze({ total: 12000, uses: 0, patched: false })
let original, patched, count
function update() {
  get('original').textContent = original.total / 100 + ' €'
  get('patched').textContent = patched.total / 100 + ' €'
  get('original').classList.toggle('red', original.total !== patched.total)
  get('apply').textContent = ['Appliquer HIVER20', 'Renvoyer le code', 'Rejouer les deux envois'][count]
  get('outcome').textContent = [
    'Les deux paniers démarrent à 120 €.',
    'Premier envoi accepté. Renvoie le même code pour tester la remise.',
    'Après deux envois, l’écart entre les paniers est de ' + (patched.total - original.total) / 100 + ' €.'
  ][count]
}
function reset() {
  count = 0
  original = { ...initial }
  patched = { ...initial, patched: true }
  update()
}
function submitCode() {
  redeem(original)
  redeem(patched)
  count++
  update()
}
get('reset').onclick = reset
get('apply').onclick = () => {
  if (count === 2) {
    reset()
    submitCode()
  }
  submitCode()
}
toggle.onclick = () => {
  panel.hidden = !panel.hidden
  toggle.textContent = panel.hidden ? 'Essayer le bug' : 'Fermer l’essai'
  toggle.setAttribute('aria-expanded', String(!panel.hidden))
}
reset()
toggle.hidden = false
