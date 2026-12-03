// Tiny DOM helpers. `html` escapes every interpolated value: product names, owner labels and
// manifest text all come from strangers (any brand, any claimant) and must never become markup.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c])

class Raw { constructor(s) { this.s = s } }
const fmt = (v) => (v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fmt).join('') : esc(v))
export const html = (strings, ...vals) => new Raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? fmt(vals[i]) : ''), ''))
export const setHtml = (el, content) => { el.innerHTML = fmt(content) }
export const $ = (id) => document.getElementById(id)

// --- Language: English or Bahasa Indonesia. ?lang= wins, then the saved choice, then the browser's language.
function pickLang() {
  try {
    const q = new URLSearchParams(location.search).get('lang')
    if (q === 'en' || q === 'id') localStorage.setItem('etch.lang', q)
    return localStorage.getItem('etch.lang') ?? (/^id\b/i.test(navigator.language ?? '') ? 'id' : 'en')
  } catch {
    return 'en'
  }
}
export const LANG = typeof document === 'undefined' ? 'en' : pickLang()
/** Picks the Indonesian or English side of a pair written at the call site. */
export const L = (en, id) => (LANG === 'id' ? id : en)
/** Static markup carries its Indonesian twin next to the English: data-id (text), data-id-html (our own markup),
    data-id-ph (placeholder), data-id-aria (aria-label). Also wires every .lang switch on the page. */
export function applyLang(root = document) {
  for (const b of root.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', b.dataset.lang === LANG)
  if (LANG !== 'id') return
  if (document.documentElement.dataset.idTitle) document.title = document.documentElement.dataset.idTitle
  for (const el of root.querySelectorAll('[data-id]')) el.textContent = el.dataset.id
  for (const el of root.querySelectorAll('[data-id-html]')) el.innerHTML = el.dataset.idHtml
  for (const el of root.querySelectorAll('[data-id-ph]')) el.placeholder = el.dataset.idPh
  for (const el of root.querySelectorAll('[data-id-aria]')) el.setAttribute('aria-label', el.dataset.idAria)
}
const pressed = (l) => `aria-pressed="${l === LANG}"`
export const LANG_SWITCH = `<div class="lang" role="group" aria-label="Language / Bahasa"><button type="button" data-lang="en" lang="en" ${pressed('en')}>EN</button><button type="button" data-lang="id" lang="id" ${pressed('id')}>ID</button></div>`
if (typeof document !== 'undefined') {
  document.documentElement.lang = LANG
  // One listener for every switch, including ones a page re-renders later.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.lang button')
    if (!b) return
    localStorage.setItem('etch.lang', b.dataset.lang)
    const next = location.href.replace(/([?&])lang=(en|id)&?/, '$1').replace(/[?&](#|$)/, '$1')
    if (next === location.href) location.reload() // same URL with a #hash would only scroll, not reload
    else location.replace(next)
  })
}

export const short = (h) => (h ? h.slice(0, 6) + '…' + h.slice(-4) : '')
const d = (secs) => new Date(Number(secs) * 1000)
export const fmtDate = (secs) => d(secs).toLocaleDateString(L('en-GB', 'id-ID'), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase()
export const fmtMonth = (secs) => d(secs).toLocaleDateString(L('en-GB', 'id-ID'), { month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase()
export const fmtDateTime = (secs) => `${fmtDate(secs)} · ${d(secs).toISOString().slice(11, 16)} UTC`
export const networkName = (id) => ({ 196: 'X Layer Mainnet', 195: 'X Layer Testnet', 1952: 'X Layer Testnet', 31337: 'Local Anvil' }[id] ?? 'EVM chain')
export const chainName = (id) => `${networkName(id)} · chain ${id}`
// http(s) only — explorer/passport links are config- or server-provided, but never let a javascript: URL through.
export const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '#')
export const idemKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

// --- Split-flap cells: words wrap as units, each character sits on its own flap -------------------
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const flapHtml = (text) => new Raw(String(text).trim().split(/\s+/)
  .map((w) => `<span class="w">${[...w].map((c) => `<span class="fc">${esc(c)}</span>`).join('')}</span>`).join(''))
/** Shows `text` in `el` (a .flap). Cells whose character changed flip in, staggered left to right. */
export function setFlap(el, text) {
  text = String(text).toUpperCase()
  if (el.dataset.flap === text) return
  const before = [...el.querySelectorAll('.fc')].map((c) => c.textContent)
  const first = !el.dataset.flap
  el.dataset.flap = text
  el.setAttribute('role', 'img')
  el.setAttribute('aria-label', text)
  setHtml(el, flapHtml(text))
  if (first || calm) return
  el.querySelectorAll('.fc').forEach((c, i) => {
    if (before[i] === c.textContent) return
    c.style.animationDelay = `${i * 28}ms`
    c.classList.add('flip')
  })
}
