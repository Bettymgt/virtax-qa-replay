// The same self-contained, intentionally faulty storefront runs locally and in the guest.
const http = require('node:http')
const fresh = () => ({ total: 0, uses: 0, patched: false })
// Shared with the offline manual demo. The initial version accepts duplicates.
function redeem(state) {
  if (state.patched && state.uses > 0) return
  state.total -= 2000
  state.uses++
}
function storefront(state) {
  return http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Connection', 'close')
    if (req.method === 'GET' && req.url === '/') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      return res.end(page)
    }
    res.setHeader('Content-Type', 'application/json')
    switch (req.method + ' ' + req.url) {
      case 'GET /cart': break
      case 'POST /seed':
        if (state.total !== 0) { res.statusCode = 409; break }
        state.total = 12000
        break
      case 'POST /patch':
        state.patched = true
        break
      case 'POST /coupon/HIVER20':
        if (!state.total) { res.statusCode = 409; break }
        // Generated once inside the running guest. No disk or external store.
        if (state.uses === 0) {
          // A guest RNG can be cloned too. The caller also stamps the *first*
          // request from outside the guest, after P0, and never resends it.
          const visit = req.headers['x-qa-visit']
          if (typeof visit === 'string' && /^[a-f0-9-]{36}$/.test(visit)) state.visit = visit
          state.receipt = require('node:crypto').randomUUID({disableEntropyCache:true})
        }
        redeem(state)
        break
      default:
        res.statusCode = 404
        return res.end('{}')
    }
    res.end(JSON.stringify(state))
  })
}
const page = `<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Refuge · Panier</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px 28px;background:#fffdfa;color:#213731;font:16px Arial,sans-serif}
header,section,footer,form{display:flex;align-items:center;justify-content:space-between}
header{font-weight:bold;font-size:20px;letter-spacing:-.7px}small{font:13px Arial;color:#596c67;letter-spacing:0}
section{margin:19px 0;gap:15px}section div{flex:1;line-height:1.55}svg{border-radius:12px;background:#e8ebe1}
form{gap:7px}input,button{padding:12px;border:1px solid #cdd1cb;border-radius:8px;font:15px Arial}
input{flex:1;min-width:0;background:white;letter-spacing:1.8px}button{background:#154c40;color:#fff;border-color:#154c40;font-weight:bold}
p{font-size:14px;color:#356454}footer{margin-top:17px;border-top:1px solid #d5dad6;padding-top:14px;font-weight:bold}
output{font-size:25px}body{max-width:560px;margin:auto}
</style>
<header>▲ refuge<small>Mon panier (1)</small></header>
<section><svg width="86" height="82" viewBox="0 0 86 82" aria-label="Sac à dos">
<ellipse cx="43" cy="72" rx="26" ry="3" fill="#ced4c6"/>
<rect x="36" y="9" width="14" height="16" rx="5" fill="none" stroke="#264838" stroke-width="4"/>
<rect x="18" y="35" width="50" height="31" rx="6" fill="#456952"/>
<rect x="21" y="15" width="44" height="56" rx="11" fill="#244837"/>
<rect x="21" y="15" width="44" height="25" rx="10" fill="#59836c"/>
<path d="M29 22v23m28-23v23" stroke="#112f27" stroke-width="4"/>
<path d="M27 36h5m22 0h5" stroke="#eda46e" stroke-width="4"/>
<rect x="26" y="47" width="34" height="20" rx="5" fill="#426951"/>
<path d="M30 52h26M40 25h6" stroke="#ffd19e" stroke-width="2"/></svg>
<div><b>Sac Horizon</b><br><small>Sapin · 24 litres</small></div><b>120 €</b></section>
<form><input aria-label="Code promo" required placeholder="Code promo"><button disabled>Appliquer</button></form>
<p aria-live="polite"></p><footer>Total <output></output></footer>
<script>
const button = document.querySelector('button')
function render(cart){
  document.querySelector('output').textContent = cart.total / 100 + ' €'
  document.querySelector('p').textContent = cart.uses ? 'HIVER20 · ' + cart.uses + (cart.uses === 1 ? ' remise' : ' remises') + ' de 20 €' : 'Aucune remise'
  button.disabled = false
}
fetch('/cart').then(r=>r.json()).then(render)
document.querySelector('form').onsubmit = async e => {
  e.preventDefault()
  button.disabled = true
  const code = document.querySelector('input').value
  const res = await fetch('/coupon/' + encodeURIComponent(code), {method:'POST'})
  if (res.ok) render(await res.json())
  else {document.querySelector('p').textContent = 'Code inconnu';button.disabled = false}
}
</script></html>`
module.exports = { storefront, fresh, redeem }
if (require.main === module) storefront(fresh()).listen(8080, '127.0.0.1')
