// Landing page: the clone-trap demo and the circuit playground both run the real gate logic (gate.js).
// No viem, no network: every string below is static, so innerHTML here never carries outside input.
import { gate } from './gate.js'

const $ = (id) => document.getElementById(id)
const VERDICTS = [
  ['unknown', 'No record · unknown serial', 'INVALID_UNKNOWN', 'Nothing with this serial exists on X Layer. Treat the item as unverified.'],
  ['unclaimed', 'Verified authentic · unclaimed', 'AUTHENTIC_UNCLAIMED', 'Genuine, and still sealed. The PIN on the card has not been used.'],
  ['claimed', 'Verified authentic · claimed', 'AUTHENTIC_CLAIMED', 'Genuine, with an owner on record and the warranty running.'],
  ['claimed', 'Claim approved', 'CLAIM_APPROVED', 'First valid PIN claim. Ownership is recorded to this buyer.'],
  ['alert', 'Clone alert · duplicate claim', 'CLONE_ALERT_DUPLICATE', 'A claim on an item that already has an owner. The certificate behind it is likely a copy.'],
  ['alert', 'Security lock · brute-force alert', 'CLONE_ALERT_BRUTEFORCE', 'Three wrong PINs. Claims stay locked until the brand reviews the certificate.'],
  ['expired', 'Verified authentic · warranty ended', 'AUTHENTIC_EXPIRED_WARRANTY', 'Genuine and owned. Only the warranty period has ended.'],
  ['alert', 'Certificate voided by brand', 'REVOKED_VOID', 'The issuing brand revoked this certificate. Do not accept it as authentic.'],
]
const tag = (v) => '#' + v.toString(2).padStart(3, '0')

function stamp(el, v) {
  if (el.dataset.v === String(v)) return
  const first = el.dataset.v === undefined
  const [state, label, , note] = VERDICTS[v]
  el.dataset.v = v
  el.dataset.state = state
  el.innerHTML = `<div class="stamp-row"><span class="stamp-label">${label}</span><span class="stamp-code">Verdict ${tag(v)}</span></div><p class="stamp-note">${note}</p>`
  if (first) return
  el.classList.remove('press')
  void el.offsetWidth // restart the ink animation
  el.classList.add('press')
}

// --- hero: three moments in one certificate's life, each just a different 6-bit input ---------
const STEPS = [
  { bits: 0b100011, owner: 'Unclaimed · brand sealed', fails: '0', radar: 'Scan logged' },
  { bits: 0b101011, owner: 'A. Wijaya', fails: '0', radar: 'Claim recorded' },
  { bits: 0b101111, owner: 'A. Wijaya', fails: '1', radar: 'CRITICAL · brand alerted' },
]
const stepButtons = [...document.querySelectorAll('[data-step]')]
const stepsEl = document.querySelector('.steps')
const BEAT = 3800 // ms each step stays up while the demo plays itself
let current = 0
let timer
function showStep(i) {
  current = i
  const s = STEPS[i]
  const v = gate(s.bits)
  stamp($('heroStamp'), v)
  $('heroOwner').textContent = s.owner
  $('heroFails').textContent = s.fails
  $('heroRadar').textContent = s.radar
  $('heroRadar').classList.toggle('crit', VERDICTS[v][0] === 'alert')
  stepButtons.forEach((b, n) => b.setAttribute('aria-pressed', n === i))
}
function stop() {
  clearInterval(timer)
  stepsEl.classList.remove('auto')
  $('heroPhone').setAttribute('aria-live', 'polite')
}
function play() {
  stop()
  void stepsEl.offsetWidth // restart the progress bar
  stepsEl.classList.add('auto')
  $('heroPhone').setAttribute('aria-live', 'off') // a looping demo must not narrate itself every few seconds
  timer = setInterval(() => document.hidden || showStep((current + 1) % STEPS.length), BEAT)
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
stepsEl.style.setProperty('--beat', BEAT + 'ms')
stepButtons.forEach((b, i) => (b.onclick = () => { stop(); showStep(i) })) // a click takes over from autoplay
$('replay').onclick = () => {
  $('specimen').scrollIntoView({ block: 'center' })
  if (calm) return showStep(2) // no autoplay: go straight to the catch
  showStep(0)
  play()
}
showStep(0)
if (!calm) play()

// --- circuit playground ----------------------------------------------------------------------
const inputs = [...document.querySelectorAll('[data-bit]')]
$('verdictList').innerHTML = VERDICTS.map(([, , name], v) => `<li data-v="${v}">${tag(v)} ${name}</li>`).join('')
function evaluate() {
  const bits = inputs.reduce((n, el) => n | (el.checked ? 1 << Number(el.dataset.bit) : 0), 0)
  const v = gate(bits)
  $('wireIn').textContent = bits.toString(2).padStart(6, '0')
  $('wireOut').textContent = v.toString(2).padStart(3, '0')
  stamp($('gateStamp'), v)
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
