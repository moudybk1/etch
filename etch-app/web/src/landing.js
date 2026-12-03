// Landing page: the live board and the circuit playground both run the real gate logic (gate.js).
// No viem, no network: every row below is labelled sample data, and html`` escapes everything.
import { gate } from './gate.js'
import { $, L, LANG, applyLang, flapHtml, html, setFlap, setHtml } from './ui.js'

applyLang()
if (LANG === 'id') for (const p of document.querySelectorAll('[data-k]')) p.dataset.k = { Today: 'Sekarang', 'With Etch': 'Dengan Etch' }[p.dataset.k] ?? p.dataset.k

// [state tag class, short status, verdict name, one-line meaning]
const VERDICTS = [
  ['tag-info', L('Unknown', 'Tidak dikenal'), 'INVALID_UNKNOWN', L('Nothing with this serial exists on X Layer. Treat the item as unverified.', 'Tidak ada apa pun dengan serial ini di X Layer. Anggap barang ini belum terverifikasi.')],
  ['tag-info', L('Unclaimed', 'Belum diklaim'), 'AUTHENTIC_UNCLAIMED', L('Genuine, and still sealed. The PIN on the card has not been used.', 'Asli, dan masih tersegel. PIN di kartu belum pernah dipakai.')],
  ['tag-ok', L('Claimed', 'Diklaim'), 'AUTHENTIC_CLAIMED', L('Genuine, with an owner on record and the warranty running.', 'Asli, pemiliknya tercatat, dan garansi masih berjalan.')],
  ['tag-ok', L('Claim approved', 'Klaim disetujui'), 'CLAIM_APPROVED', L('First valid PIN claim. Ownership is recorded to this buyer.', 'Klaim PIN pertama yang sah. Kepemilikan dicatat atas nama pembeli ini.')],
  ['tag-crit', 'Clone alert', 'CLONE_ALERT_DUPLICATE', L('A claim on an item that already has an owner. The certificate behind it is likely a copy.', 'Klaim atas barang yang sudah punya pemilik. Sertifikat di baliknya kemungkinan salinan.')],
  ['tag-crit', L('Locked', 'Terkunci'), 'CLONE_ALERT_BRUTEFORCE', L('Three wrong PINs. Claims stay locked until the brand reviews the certificate.', 'Tiga kali PIN salah. Klaim terkunci sampai brand memeriksa sertifikatnya.')],
  ['tag-warn tag-clock', L('Warranty ended', 'Garansi habis'), 'AUTHENTIC_EXPIRED_WARRANTY', L('Genuine and owned. Only the warranty period has ended.', 'Asli dan sudah dimiliki. Hanya masa garansinya yang sudah habis.')],
  ['tag-crit tag-void', L('Voided', 'Dibatalkan'), 'REVOKED_VOID', L('The issuing brand revoked this certificate. Do not accept it as authentic.', 'Brand penerbit membatalkan sertifikat ini. Jangan terima sebagai barang asli.')],
]
const code = (v) => '#' + v.toString(2).padStart(3, '0')
const isAlert = (v) => v === 4 || v === 5 || v === 7

// Headlines on flaps (the text stays in the DOM as the accessible name).
document.querySelectorAll('[data-flap]').forEach((el) => setFlap(el, el.textContent))

// --- the board: sample passports, one of them living through the clone trap ---------------------
const ROWS = [
  { time: '14:02', serial: 'KTG-SLV-2026-0042', item: L('Hand-Forged 925 Filigree Signet Ring', 'Cincin Segel Filigri Perak 925'), demo: true },
  { time: '13:58', serial: 'KTG-LTH-2026-0007', item: L('Hand-Tooled Leather Folio', 'Map Kulit Tatah Tangan'), owner: 'D. Santoso', bits: 0b100111, tx: '0x3fa1…9c02' },
  { time: '13:41', serial: 'BTK-TLS-2026-0113', item: L('Batik Tulis Silk Scarf, Lasem', 'Syal Sutra Batik Tulis Lasem'), owner: '—', bits: 0b100011 },
  { time: '13:20', serial: 'JPR-TEK-2026-0031', item: L('Jepara Teak Relief Panel', 'Panel Ukir Jati Jepara'), owner: '—', bits: 0b110011, tx: '0x8be0…1d47' },
  { time: '12:47', serial: 'KTG-SLV-2024-0388', item: L('Silver Filigree Brooch', 'Bros Filigri Perak Kotagede'), owner: 'R. Hartono', bits: 0b000111, tx: '0x52c9…a7e1' },
  { time: '12:05', serial: 'MLG-WTC-2026-0009', item: L('Automatic Watch, Steel Case', 'Jam Tangan Otomatis, Casing Baja'), owner: '—', bits: 0b100001, tx: '0xd410…63bb' },
]
const STEPS = [
  { bits: 0b100011, owner: '—', tx: null, say: L('A buyer scans the card with a phone camera. Genuine, still sealed: verdict #001.', 'Pembeli memindai kartu dengan kamera ponsel. Asli, masih tersegel: verdict #001.') },
  { bits: 0b101011, owner: 'A. Wijaya', tx: '0x79b9…e0d2', say: L('The buyer scratches the seal and claims with the PIN. The circuit approves: verdict #011, owner recorded on X Layer.', 'Pembeli menggosok segel dan mengklaim dengan PIN. Sirkuit menyetujui: verdict #011, pemilik tercatat di X Layer.') },
  { bits: 0b101111, owner: 'A. Wijaya', tx: '0xec77…7856', say: L('A photocopied QR tries to claim the same ring. The circuit returns #100, the attempt is written on-chain and the brand’s Radar fires.', 'QR hasil fotokopi mencoba mengklaim cincin yang sama. Sirkuit mengembalikan #100, percobaannya tercatat on-chain, dan Radar brand menyala.') },
]

// The verdict's leader line runs to the X Layer tx that produced it (sample hashes).
const status = (v, tx) => html`<span class="tag ${VERDICTS[v][0]}">${VERDICTS[v][1]}</span>${tx && html`<span class="tx mono">tx ${tx}</span>`}`
const row = (r, bits, owner, tx) => {
  const v = gate(bits)
  return html`<li class="${r.demo ? 'demo' : ''} ${isAlert(v) ? 'alert' : ''} ${tx ? 'has-tx' : ''}" data-serial="${r.serial}">
    <span class="c-time mono">${r.time}</span>
    <span class="c-serial mono">${r.serial}</span>
    <span class="c-item">${r.item}</span>
    <span class="c-owner">${owner}</span>
    <span class="c-verdict"><span class="flap ${isAlert(v) ? 'alert' : ''}">${flapHtml(code(v))}</span></span>
    <span class="c-status">${status(v, tx)}</span>
  </li>`
}
setHtml($('boardRows'), ROWS.map((r) => (r.demo ? row(r, STEPS[0].bits, STEPS[0].owner, STEPS[0].tx) : row(r, r.bits, r.owner, r.tx))))
const demoRow = () => $('boardRows').querySelector('.demo')

const BITS = ['E', 'N', 'C', 'P', 'A', 'W']
const BIT_NAMES = L(['exists', 'not revoked', 'claimed', 'PIN submitted', '3 wrong PINs', 'in warranty'], ['ada', 'tidak dibatalkan', 'diklaim', 'PIN dikirim', '3 PIN salah', 'dalam garansi'])
function showBits(bits) {
  setHtml($('demoBits'), BITS.map((b, i) => html`<span class="bit ${(bits >> i) & 1 ? 'on' : ''}" title="${BIT_NAMES[i]}">${b}</span>`))
  $('demoBits').setAttribute('aria-label', `${L('Circuit inputs', 'Input sirkuit')}: ${BITS.map((b, i) => `${BIT_NAMES[i]} ${(bits >> i) & 1 ? L('yes', 'ya') : L('no', 'tidak')}`).join(', ')}`)
}

const stepButtons = [...document.querySelectorAll('[data-step]')]
const stepsEl = document.querySelector('.steps')
const BEAT = 3600 // ms each step stays up while the demo plays itself
let current = 0
let timer
function showStep(i) {
  current = i
  const s = STEPS[i]
  const v = gate(s.bits)
  const li = demoRow()
  li.classList.toggle('alert', isAlert(v))
  li.classList.remove('wash')
  if (isAlert(v)) { void li.offsetWidth; li.classList.add('wash') }
  setFlap(li.querySelector('.c-verdict .flap'), code(v))
  li.querySelector('.c-verdict .flap').classList.toggle('alert', isAlert(v))
  li.querySelector('.c-owner').textContent = s.owner
  li.classList.toggle('has-tx', !!s.tx)
  setHtml(li.querySelector('.c-status'), status(v, s.tx))
  showBits(s.bits)
  $('boardSay').textContent = s.say
  stepButtons.forEach((b, n) => b.setAttribute('aria-pressed', n === i))
}
function stop() {
  clearInterval(timer)
  stepsEl.classList.remove('auto')
  $('boardSay').setAttribute('aria-live', 'polite')
}
function play() {
  stop()
  void stepsEl.offsetWidth // restart the progress bar
  stepsEl.classList.add('auto')
  $('boardSay').setAttribute('aria-live', 'off') // a looping demo must not narrate itself every few seconds
  timer = setInterval(() => document.hidden || showStep((current + 1) % STEPS.length), BEAT)
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
stepsEl.style.setProperty('--beat', BEAT + 'ms')
stepButtons.forEach((b, i) => (b.onclick = () => { stop(); showStep(i) })) // a click takes over from autoplay
$('replay').onclick = () => {
  $('board').scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  if (calm) return showStep(2) // no autoplay: go straight to the catch
  showStep(0)
  play()
}
showStep(0)
if (!calm) play()

// Board clock, like a terminal display
const tick = () => { $('boardClock').textContent = `Live ${new Date().toISOString().slice(11, 16)} UTC` }
tick()
setInterval(tick, 15_000)

// --- circuit playground ----------------------------------------------------------------------
const inputs = [...document.querySelectorAll('[data-bit]')]
setHtml($('verdictList'), VERDICTS.map(([, , name], v) => html`<li data-v="${v}"><span class="mono">${code(v)}</span> ${name}</li>`))
function evaluate() {
  const bits = inputs.reduce((n, el) => n | (el.checked ? 1 << Number(el.dataset.bit) : 0), 0)
  const v = gate(bits)
  $('wireIn').textContent = bits.toString(2).padStart(6, '0')
  $('wireOut').textContent = v.toString(2).padStart(3, '0')
  const out = $('gateCode')
  setFlap(out, code(v))
  out.className = `flap ${isAlert(v) ? 'alert' : v === 2 || v === 3 ? 'ok' : ''}`
  $('gateName').textContent = VERDICTS[v][2]
  $('gateNote').textContent = VERDICTS[v][3]
  $('gateOut').dataset.alert = isAlert(v)
  for (const li of $('verdictList').children) li.setAttribute('aria-current', Number(li.dataset.v) === v)
}
inputs.forEach((el) => (el.onchange = evaluate))
evaluate()

// --- footer: where this deployment's registry lives -------------------------------------------
const cfg = window.__ETCH__
if (cfg?.registry) {
  const a = Object.assign(document.createElement('a'), {
    textContent: `Registry ${cfg.registry.slice(0, 6)}…${cfg.registry.slice(-4)} · chain ${cfg.chainId} ↗`,
    href: /^https?:\/\//i.test(cfg.explorer) ? `${cfg.explorer}/address/${cfg.registry}` : '#',
    target: '_blank', rel: 'noopener',
  })
  $('footProof').append(a)
}
