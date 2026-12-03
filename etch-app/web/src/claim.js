// Unit 2 — Claim & Resale Gateway. The Recovery Code is generated HERE, in the buyer's browser;
// only its keccak commitment is sent to the relayer, so Etch's server can never move ownership.
import { createPublicClient, http } from 'viem'
import { HASH_RE, PIN_RE, commitmentOf, formatPin, newRecoveryCode, normalizePin, normalizeSecret, readPassport, verdictTag } from './etch.js'
import { $, L, applyLang, flapHtml, html, idemKey, safeUrl, setHtml, short } from './ui.js'

applyLang()

const CFG = window.__ETCH__
const params = new URLSearchParams(location.hash.slice(1))
const serial = HASH_RE.test(params.get('serial') ?? '') ? params.get('serial').toLowerCase() : null
const client = createPublicClient({ transport: http(CFG.rpcUrl, { batch: true }) })

function switchTab(t) {
  $('tabClaim').setAttribute('aria-selected', t === 'claim')
  $('tabTransfer').setAttribute('aria-selected', t === 'transfer')
  $('panelClaim').classList.toggle('hidden', t !== 'claim')
  $('panelTransfer').classList.toggle('hidden', t !== 'transfer')
}
$('tabClaim').onclick = () => switchTab('claim')
$('tabTransfer').onclick = () => switchTab('transfer')
if (params.get('mode') === 'transfer') switchTab('transfer')
$('returnLink').href = serial ? `${safeUrl(CFG.passportUrl)}#${serial}` : '#'
$('claimPin').oninput = (e) => { e.target.value = formatPin(normalizePin(e.target.value).slice(0, 8)) }

function show(box, kind, content) {
  box.className = `notice ${kind}`
  setHtml(box, content)
  box.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
}

const post = async (path, body, key) => {
  const res = await fetch(CFG.apiBase + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-idempotency-key': key },
    body: JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

const txLink = (b) => b.explorerUrl && html` · <a href="${safeUrl(b.explorerUrl)}" target="_blank" rel="noopener">tx ${short(b.txHash)} ↗</a>`

// Success replaces the form: the Recovery Code is shown once, so nothing else competes with it.
let unsavedCode = false
function finish({ stamp, title, lead, code, body }) {
  setHtml($('done'), html`
    <div class="done-stamp">${stamp}</div>
    <section class="body">
      <h1 class="done-title">${title}</h1>
      <p class="done-lead">${lead}</p>
      <div class="code-box">
        <div class="mono-k">Recovery Code · ${L('shown once', 'hanya tampil sekali')}</div>
        <div class="code-display flap sign" id="recoveryCode" role="img" aria-label="${code}">${flapHtml(code.replace(/-/g, ' '))}</div>
        <div class="code-actions">
          <button class="btn ghost" type="button" data-copy="${code}">${L('Copy code', 'Salin kode')}</button>
          <button class="btn ghost" type="button" data-save="${code}">${L('Save as file', 'Simpan sebagai file')}</button>
        </div>
      </div>
      <p class="fine">${L('Generated in this browser. Only its hash was sent to X Layer, so nobody, including Etch, can recover it for you.', 'Dibuat di browser ini. Hanya hash-nya yang dikirim ke X Layer, jadi tidak ada siapa pun, termasuk Etch, yang bisa memulihkannya untuk Anda.')}</p>
      <p class="fine mono">${L('Recorded on X Layer', 'Tercatat di X Layer')}${txLink(body)}</p>
    </section>`)
  $('flow').classList.add('hidden')
  $('done').classList.remove('hidden')
  $('done').focus()
  $('done').scrollIntoView({ block: 'start', behavior: 'smooth' })
  unsavedCode = true
  loadItem()
}
const codeKept = () => {
  unsavedCode = false
  $('returnLink').classList.remove('outline') // saved: going back is now the main action
}
addEventListener('beforeunload', (e) => { if (unsavedCode) e.preventDefault() })
// iOS Safari shows no beforeunload prompt, so the in-page way out asks too.
$('returnLink').onclick = (e) => {
  if (unsavedCode && !confirm(L('Leave without saving your Recovery Code? It cannot be shown again.', 'Keluar tanpa menyimpan Recovery Code? Kode ini tidak bisa ditampilkan lagi.'))) e.preventDefault()
  else unsavedCode = false
}

function explain(box, r) {
  const e = r.body.error ?? {}
  const left = 3 - (e.attempts ?? 0)
  const views = {
    WRONG_PIN: [left > 0 ? L(`Wrong PIN. ${left} attempt${left === 1 ? '' : 's'} left`, `PIN salah. Sisa ${left} percobaan`) : L('Wrong PIN', 'PIN salah'), L('Check the card and try again. After 3 wrong PINs the certificate locks and only the brand can unlock it.', 'Periksa kartu dan coba lagi. Setelah 3 kali PIN salah, sertifikat terkunci dan hanya brand yang bisa membukanya.')],
    CLONE_ALERT_DUPLICATE: [L('Counterfeit warning: already claimed', 'Peringatan pemalsuan: sudah diklaim'), L('This passport was claimed by someone else before you. If this item was sold to you as new, its certificate may be a copy. The attempt was logged on X Layer and the brand has been alerted.', 'Paspor ini sudah diklaim orang lain sebelum Anda. Jika barang ini dijual kepada Anda sebagai barang baru, sertifikatnya mungkin salinan. Percobaan ini tercatat di X Layer dan brand sudah diberi tahu.')],
    CLONE_ALERT_BRUTEFORCE: [L('Certificate locked', 'Sertifikat terkunci'), L('Claims are locked after 3 wrong PINs. The issuing brand has been alerted and can unlock it for a verified customer.', 'Klaim terkunci setelah 3 kali PIN salah. Brand penerbit sudah diberi tahu dan bisa membukanya untuk pelanggan yang terverifikasi.')],
    RATE_LIMITED: [L('Too many attempts', 'Terlalu banyak percobaan'), L(`Try again in about ${Math.ceil((e.retryAfterSeconds ?? 60) / 60)} minute(s).`, `Coba lagi dalam sekitar ${Math.ceil((e.retryAfterSeconds ?? 60) / 60)} menit.`)],
    INVALID_OWNER_SECRET: [L('Recovery Code not recognised', 'Recovery Code tidak dikenali'), L('It does not match the current owner on X Layer. Check for typos; codes from a previous owner stop working after a transfer.', 'Kode ini tidak cocok dengan pemilik saat ini di X Layer. Periksa salah ketik; kode pemilik sebelumnya tidak berlaku lagi setelah pengalihan.')],
    PASSPORT_REVOKED: [L('Certificate voided', 'Sertifikat dibatalkan'), L('The issuing brand revoked this certificate. It can no longer be claimed or transferred.', 'Brand penerbit membatalkan sertifikat ini. Sertifikat tidak bisa lagi diklaim atau dialihkan.')],
  }
  const [title, text] = views[e.code] ?? [L('Could not complete the request', 'Permintaan tidak bisa diselesaikan'), L(e.message ?? 'Something went wrong. Nothing was changed.', 'Terjadi kesalahan. Tidak ada yang berubah.')]
  show(box, 'alert', html`
    <strong class="notice-title">${title}</strong>${text}
    <div class="notice-meta">HTTP ${r.status} · ${e.code ?? 'ERROR'}${e.verdictCode != null && ` · VERDICT ${verdictTag(e.verdictCode)}`}${txLink(e)}</div>`)
}

// A lost response must not turn into a second on-chain claim (= false clone alert), so the same
// PIN retried after a network failure reuses the same recovery code and idempotency key.
let pendingClaim = null
$('panelClaim').onsubmit = async (ev) => {
  ev.preventDefault()
  const box = $('claimResult')
  const pin = normalizePin($('claimPin').value)
  if (!PIN_RE.test(pin)) return show(box, 'alert', L('Enter the 8-character PIN exactly as printed (it never contains 0, 1, I or O).', 'Masukkan PIN 8 karakter persis seperti tercetak (tidak pernah berisi 0, 1, I, atau O).'))
  if (pendingClaim?.pin !== pin) pendingClaim = { pin, secret: newRecoveryCode(), key: idemKey() }
  const { secret, key } = pendingClaim
  const btn = $('claimBtn')
  btn.disabled = true
  btn.textContent = L('Submitting to X Layer…', 'Mengirim ke X Layer…')
  try {
    const r = await post('/passports/claim', {
      serialHash: serial, pinRaw: pin, ownerDisplayLabel: $('claimAlias').value.trim(), newOwnerCommitment: commitmentOf(serial, secret),
    }, key)
    if (r.status === 200) {
      pendingClaim = null
      return finish({
        stamp: L('Claim approved · verdict #011', 'Klaim disetujui · verdict #011'), title: L('You now own this item.', 'Barang ini sekarang milik Anda.'), code: secret, body: r.body,
        lead: L(html`Recorded on X Layer as <strong>${r.body.ownerDisplayLabel}</strong>. Save the Recovery Code below: it is the only way to
          transfer ownership if you ever sell or gift this item.`, html`Tercatat di X Layer atas nama <strong>${r.body.ownerDisplayLabel}</strong>. Simpan Recovery Code di bawah: hanya kode ini yang bisa
          mengalihkan kepemilikan jika suatu saat Anda menjual atau menghadiahkan barang ini.`),
      })
    }
    explain(box, r)
    if (![429, 503].includes(r.status) && r.body.error?.code !== 'REQUEST_IN_PROGRESS') pendingClaim = null
  } catch {
    show(box, 'alert', L('Network error — nothing was lost. Tap the button again to retry safely.', 'Gangguan jaringan — tidak ada yang hilang. Ketuk tombolnya lagi untuk mencoba ulang dengan aman.'))
  }
  btn.disabled = false
  btn.textContent = L('Claim ownership', 'Klaim kepemilikan')
}

let pendingTransfer = null
$('panelTransfer').onsubmit = async (ev) => {
  ev.preventDefault()
  const box = $('transferResult')
  const current = normalizeSecret($('oldSecret').value)
  if (current.length < 10) return show(box, 'alert', L('Enter the current owner\'s Recovery Code (starts with ET-).', 'Masukkan Recovery Code pemilik saat ini (diawali ET-).'))
  if (pendingTransfer?.current !== current) pendingTransfer = { current, next: newRecoveryCode(), key: idemKey() }
  const { next, key } = pendingTransfer
  const btn = $('transferBtn')
  btn.disabled = true
  btn.textContent = L('Submitting to X Layer…', 'Mengirim ke X Layer…')
  try {
    const r = await post('/passports/transfer', {
      serialHash: serial, currentTransferSecret: current, nextOwnerCommitment: commitmentOf(serial, next), nextOwnerDisplayLabel: $('newAlias').value.trim(),
    }, key)
    if (r.status === 200) {
      pendingTransfer = null
      return finish({
        stamp: L(`Ownership transferred · transfer #${r.body.transferCount}`, `Kepemilikan dialihkan · pengalihan #${r.body.transferCount}`), title: L('Ownership transferred.', 'Kepemilikan dialihkan.'), code: next, body: r.body,
        lead: L(html`Now recorded to <strong>${r.body.newOwnerLabel}</strong>. The previous Recovery Code no longer works.
          Give the new code below to the new owner.`, html`Sekarang tercatat atas nama <strong>${r.body.newOwnerLabel}</strong>. Recovery Code sebelumnya tidak berlaku lagi.
          Berikan kode baru di bawah kepada pemilik baru.`),
      })
    }
    explain(box, r)
    if (![429, 503].includes(r.status) && r.body.error?.code !== 'REQUEST_IN_PROGRESS') pendingTransfer = null
  } catch {
    show(box, 'alert', L('Network error — nothing was lost. Tap the button again to retry safely.', 'Gangguan jaringan — tidak ada yang hilang. Ketuk tombolnya lagi untuk mencoba ulang dengan aman.'))
  }
  btn.disabled = false
  btn.textContent = L('Transfer ownership', 'Alihkan kepemilikan')
}

document.addEventListener('click', (e) => {
  const copy = e.target.closest('[data-copy]')
  if (copy) {
    // navigator.clipboard needs https/localhost; on a LAN http address fall back to selecting the code.
    const done = () => { copy.textContent = L('Copied', 'Tersalin'); codeKept() }
    if (navigator.clipboard) navigator.clipboard.writeText(copy.dataset.copy).then(done, () => {})
    else getSelection().selectAllChildren($('recoveryCode'))
  }
  const save = e.target.closest('[data-save]')
  if (save) {
    const text = L(`Etch ownership Recovery Code\n\n${save.dataset.save}\n\nPassport: ${CFG.passportUrl}#${serial}\nKeep this private. It is the only way to transfer ownership of this item.\n`, `Recovery Code kepemilikan Etch\n\n${save.dataset.save}\n\nPaspor: ${CFG.passportUrl}#${serial}\nRahasiakan kode ini. Hanya kode ini yang bisa mengalihkan kepemilikan barang ini.\n`)
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `etch-recovery-${serial.slice(2, 10)}.txt` })
    a.click()
    URL.revokeObjectURL(a.href)
    codeKept()
  }
})

async function loadItem() {
  const ref = $('itemRef')
  const dead = (label, text) => {
    $('flow').classList.add('hidden')
    setHtml(ref, html`<div class="item-ref-meta"><span class="tag tag-crit">${label}</span></div><p class="hint">${text}</p>`)
  }
  if (!serial) return dead(L('No serial in link', 'Tidak ada serial di tautan'), L('Open this gateway from the passport page of your item.', 'Buka gateway ini dari halaman paspor barang Anda.'))
  try {
    const p = await readPassport(client, CFG.registry, serial)
    if (!p.exists) return dead(L('No record on X Layer', 'Tidak ada catatan di X Layer'), L('This serial does not exist. Treat the item as unverified.', 'Serial ini tidak ada. Anggap barangnya belum terverifikasi.'))
    const [state, tag] = p.isRevoked ? [L('Voided by brand', 'Dibatalkan brand'), 'tag-crit tag-void'] : p.isClaimed ? [L('Claimed', 'Diklaim'), 'tag-ok'] : [L('Unclaimed', 'Belum diklaim'), 'tag-info']
    setHtml(ref, html`
      <h1 class="item-ref-title">${p.productName}</h1>
      <div class="item-ref-by">${p.brandInfo.name}${p.isClaimed && !p.isRevoked && html` · ${L('owned by', 'milik')} ${p.ownerDisplayLabel}`}</div>
      <div class="item-ref-meta"><span class="tag ${tag}">${state}</span><span>Serial ${short(serial)} · verdict ${verdictTag(p.verdict)}</span></div>`)
    if (p.isRevoked) return $('flow').classList.add('hidden')
    // Say what will happen before the buyer types: a second PIN claim is recorded as a clone attempt.
    $('claimNote').classList.toggle('hidden', !p.isClaimed)
    $('claimNote').textContent = L(`Already claimed by ${p.ownerDisplayLabel}. A sealed PIN works once: if this item was sold to you as new, its certificate may be a copy. Buying it second-hand? Use Resale transfer.`, `Sudah diklaim oleh ${p.ownerDisplayLabel}. PIN tersegel hanya berlaku sekali: jika barang ini dijual kepada Anda sebagai barang baru, sertifikatnya mungkin salinan. Membeli bekas? Pakai Pengalihan jual lagi.`)
    $('transferNote').classList.toggle('hidden', p.isClaimed)
    $('transferNote').textContent = L('Not claimed yet. The first owner claims it with the sealed PIN before it can be transferred.', 'Belum diklaim. Pemilik pertama harus mengklaimnya dengan PIN tersegel sebelum bisa dialihkan.')
  } catch {
    setHtml(ref, html`<div class="mono-k">${L('Could not read X Layer', 'Tidak bisa membaca X Layer')}</div><p class="hint">${L('You can still submit; the relayer verifies everything on-chain.', 'Anda tetap bisa mengirim; relayer memverifikasi semuanya di on-chain.')}</p>`)
  }
}

loadItem()
if (serial) navigator.sendBeacon?.(`${CFG.apiBase}/radar/telemetry`, JSON.stringify({ serialHash: serial, clientSurface: 'CLAIM_GATEWAY' }))
