// Tiny DOM helpers. `html` escapes every interpolated value: product names, owner labels and
// manifest text all come from strangers (any brand, any claimant) and must never become markup.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c])

class Raw { constructor(s) { this.s = s } }
const fmt = (v) => (v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(fmt).join('') : esc(v))
export const html = (strings, ...vals) => new Raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? fmt(vals[i]) : ''), ''))
export const setHtml = (el, content) => { el.innerHTML = fmt(content) }
export const $ = (id) => document.getElementById(id)

export const short = (h) => (h ? h.slice(0, 6) + '…' + h.slice(-4) : '')
const d = (secs) => new Date(Number(secs) * 1000)
export const fmtDate = (secs) => d(secs).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase()
export const fmtMonth = (secs) => d(secs).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase()
export const fmtDateTime = (secs) => `${fmtDate(secs)} · ${d(secs).toISOString().slice(11, 16)} UTC`
export const chainName = (id) => ({ 196: 'X Layer Mainnet', 195: 'X Layer Testnet', 1952: 'X Layer Testnet', 31337: 'Local Anvil (dev)' }[id] ?? 'EVM Chain') + ` (Chain ID ${id})`
// http(s) only — explorer/passport links are config- or server-provided, but never let a javascript: URL through.
export const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : '#')
export const idemKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
