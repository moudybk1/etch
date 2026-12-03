// Unit 3 — Issuer Studio (issue + print card) and Brand Anti-Counterfeit Radar.
// The brand's own wallet signs registerBrand / issuePassport / revoke; the server never holds a brand key.
// The sealed PIN and salt are generated here and never leave this page except as a salted hash on-chain.
import { createPublicClient, createWalletClient, custom, defineChain, getAddress, http, isAddress, sha256, toHex, zeroAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { createSiweMessage } from 'viem/siwe'
import qrcode from 'qrcode-generator'
import { VERDICT_NAMES, formatPin, newPin, pinHashOf, readBrand, registryAbi, serialHashOf, verdictTag } from './etch.js'
import { $, L, applyLang, chainName, fmtDate, networkName, html, safeUrl, setFlap, setHtml, short } from './ui.js'

applyLang()

const CFG = window.__ETCH__
const CHUNK = 1024 * 1024 // relay object size limit (TapeRelay chunk)
const chain = defineChain({
  id: CFG.chainId,
  name: networkName(CFG.chainId),
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: [CFG.rpcUrl] } },
})
const pub = createPublicClient({ chain, transport: http(CFG.rpcUrl), pollingInterval: 1_000 }) // viem's 4 s default made every tx feel slow

let address, account, wallet, token, brand
const errText = (e) => e?.shortMessage ?? e?.message ?? String(e)

function status(el, kind, content) {
  el.classList.remove('hidden', 'ok', 'error')
  if (kind) el.classList.add(kind)
  setHtml(el, content)
}

/** Native <dialog> confirm for the two irreversible actions. Resolves null on cancel/Esc, else true (or the typed reason). */
function ask({ title, body, ok, danger = false, input = null }) {
  const d = $('dlg')
  $('dlgTitle').textContent = title
  $('dlgBody').textContent = body
  $('dlgOk').textContent = ok
  $('dlgOk').classList.toggle('danger', danger)
  $('dlgField').classList.toggle('hidden', input == null)
  Object.assign($('dlgInput'), { value: input ?? '', required: input != null })
  d.returnValue = ''
  d.showModal()
  return new Promise((r) => d.addEventListener('close', () => r(d.returnValue === 'ok' ? $('dlgInput').value.trim() || true : null), { once: true }))
}

// --- wallet, SIWE session ------------------------------------------------------------------------
async function ensureChain(eth) {
  const hexId = toHex(CFG.chainId)
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexId }] })
  } catch (e) {
    if (e.code !== 4902 && !/unrecognized|not been added/i.test(e.message ?? '')) throw e
    await eth.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId: hexId, chainName: chain.name, nativeCurrency: chain.nativeCurrency, rpcUrls: [CFG.rpcUrl], blockExplorerUrls: [CFG.explorer] }],
    })
  }
}

async function connect(kind) {
  if (kind === 'dev') {
    account = privateKeyToAccount(CFG.devKey)
    address = account.address
    wallet = createWalletClient({ account, chain, transport: http(CFG.rpcUrl) })
  } else {
    const eth = window.okxwallet ?? window.ethereum
    if (!eth) throw new Error(L('No wallet found. Install OKX Wallet or MetaMask, then reload this page.', 'Wallet tidak ditemukan. Pasang OKX Wallet atau MetaMask, lalu muat ulang halaman ini.'))
    const [a] = await eth.request({ method: 'eth_requestAccounts' })
    await ensureChain(eth)
    address = account = getAddress(a)
    wallet = createWalletClient({ account, chain, transport: custom(eth) })
    eth.on?.('accountsChanged', () => location.reload())
  }
  sessionStorage.setItem('etch.wallet', kind)
  await signIn()
  await enter()
}

async function signIn() {
  const slot = `etch.jwt.${address}`
  const saved = sessionStorage.getItem(slot)
  try {
    if (saved && JSON.parse(atob(saved.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp > Date.now() / 1000 + 60) return (token = saved)
  } catch {}
  const { nonce } = await api('POST', '/auth/nonce')
  const message = createSiweMessage({
    address, chainId: CFG.chainId, domain: location.host, uri: location.origin, version: '1', nonce,
    statement: L('Sign in to Etch Issuer Studio. This does not cost gas.', 'Masuk ke Etch Issuer Studio. Ini tidak memakai gas.'),
  })
  const signature = await wallet.signMessage({ account, message })
  token = null
  token = (await api('POST', '/auth/verify', { message, signature })).token
  sessionStorage.setItem(slot, token)
}

async function api(method, path, body) {
  const raw = body instanceof Uint8Array
  const res = await fetch(CFG.apiBase + path, {
    method,
    headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ? body : body && JSON.stringify(body),
  })
  const data = await res.json()
  if (res.status === 401 && token) {
    sessionStorage.removeItem(`etch.jwt.${address}`)
    location.reload()
  }
  if (!res.ok) throw new Error(data.error?.message ?? `${L('Request failed', 'Permintaan gagal')} (${res.status})`)
  return data
}

async function tx(functionName, args, value) {
  const hash = await wallet.writeContract({ address: CFG.registry, abi: registryAbi, functionName, args, value, account, chain })
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(L('Transaction reverted on-chain.', 'Transaksi gagal (revert) di on-chain.'))
  return hash
}

// --- gate: connect -> register brand -> studio ---------------------------------------------------
function showGate() {
  $('gateTitle').textContent = L('Connect your brand wallet', 'Hubungkan wallet brand Anda')
  setHtml($('gateBody'), html`
    <p>${L(`Passports are issued by your own wallet on ${chainName(CFG.chainId)}. Buyers never need one.`, `Paspor diterbitkan oleh wallet Anda sendiri di ${chainName(CFG.chainId)}. Pembeli tidak pernah butuh wallet.`)}</p>
    <button class="btn block paper lg" data-connect="injected">${L('Connect OKX Wallet / MetaMask', 'Hubungkan OKX Wallet / MetaMask')}</button>
    ${CFG.devKey && html`<button class="btn block ghost lg" data-connect="dev">${L('Use local dev wallet (anvil test key)', 'Pakai wallet dev lokal (kunci uji anvil)')}</button>`}`)
}

async function enter() {
  $('accountName').textContent = short(address)
  $('accountSub').textContent = chain.name
  $('signOut').classList.remove('hidden')
  brand = await readBrand(pub, CFG.registry, address)
  if (!brand.isActive) {
    $('gateTitle').textContent = L('Register your brand on X Layer', 'Daftarkan brand Anda di X Layer')
    $('gateStatus').classList.add('hidden')
    return setHtml($('gateBody'), html`
      <p>${L(`One transaction from ${short(address)}. Your brand name and origin appear on every passport you issue.`, `Satu transaksi dari ${short(address)}. Nama dan asal brand Anda tampil di setiap paspor yang Anda terbitkan.`)}</p>
      <form id="regForm" class="form-grid" autocomplete="off">
        <div class="form-full"><label for="rName">${L('Brand name', 'Nama brand')}</label><input id="rName" required maxlength="120" placeholder="Atelier Perak Nusantara" /></div>
        <div class="form-full"><label for="rOrigin">${L('Origin location', 'Lokasi asal')}</label><input id="rOrigin" required maxlength="160" placeholder="Kotagede, Yogyakarta" /></div>
        <div class="form-full"><label for="rContainer">${L('TapeOut circuit container address', 'Alamat container sirkuit TapeOut')} <span class="opt">· ${L('optional', 'opsional')}</span></label><input id="rContainer" class="mono" placeholder="0x…" spellcheck="false" /></div>
        <div class="form-full"><button class="btn block paper lg" id="regBtn" type="submit">${L('Register brand', 'Daftarkan brand')}</button></div>
      </form>`)
  }
  $('gate').classList.add('hidden')
  $('nav').classList.remove('hidden')
  $('cBrand').textContent = `${brand.name} · ${brand.originLocation}`
  $('accountName').textContent = brand.name
  $('accountSub').textContent = `${short(address)} · ${chain.name}`
  showTab('issue')
  poll() // so the Radar tab can flag unseen alerts while the brand is on the Issue tab
}

$('gate').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-connect]')
  if (!btn) return
  status($('gateStatus'), '', L('Waiting for wallet…', 'Menunggu wallet…'))
  try {
    await connect(btn.dataset.connect)
    $('gateStatus').classList.add('hidden')
  } catch (err) {
    status($('gateStatus'), 'error', errText(err))
  }
})
$('signOut').onclick = () => {
  sessionStorage.clear()
  location.reload()
}
$('gate').addEventListener('submit', async (e) => {
  e.preventDefault()
  const container = $('rContainer').value.trim()
  if (container && !isAddress(container)) return status($('gateStatus'), 'error', L('Container address must be a valid 0x address (or leave it empty).', 'Alamat container harus alamat 0x yang valid (atau kosongkan).'))
  $('regBtn').disabled = true
  status($('gateStatus'), '', L('Confirm registerBrand() in your wallet…', 'Konfirmasi registerBrand() di wallet Anda…'))
  try {
    await tx('registerBrand', [$('rName').value.trim(), $('rOrigin').value.trim(), container || zeroAddress])
    await enter()
  } catch (err) {
    status($('gateStatus'), 'error', errText(err))
    $('regBtn').disabled = false
  }
})

// --- tabs -----------------------------------------------------------------------------------------
let radarOn = false
function showTab(tab) {
  radarOn = tab === 'radar'
  $('tabIssue').classList.toggle('hidden', tab !== 'issue')
  $('tabRadar').classList.toggle('hidden', tab !== 'radar')
  $('navIssue').setAttribute('aria-selected', tab === 'issue')
  $('navRadar').setAttribute('aria-selected', tab === 'radar')
  if (radarOn) poll()
}
$('navIssue').onclick = () => showTab('issue')
$('navRadar').onclick = () => showTab('radar')

// --- TAB 1: issue + print --------------------------------------------------------------------------
const field = (id) => $(id).value.trim()
function syncCard() {
  $('cTitle').textContent = field('fTitle') || L('Artifact title', 'Judul barang')
  $('cSerial').textContent = field('fSerial') || '—'
  $('cSerialFoot').textContent = `NO. ${field('fSerial') || '—'}`
  $('cEdition').textContent = `${L('EDITION', 'EDISI')} ${field('fEdition') || '—'}`
  $('cMaterial').textContent = field('fMaterial') || '—'
  $('cDate').textContent = $('fDate').value ? fmtDate(Date.parse($('fDate').value) / 1000) : '—'
  $('cWarranty').textContent = `${$('fWarranty').value} ${L('MONTHS', 'BULAN')}`
}
// Show which photo was picked: a wrong hero image is permanent once minted.
function syncThumbs() {
  for (const id of ['fHero', 'fDetail']) {
    const row = $(id).parentElement
    const old = row.querySelector('.thumb')
    if (old) {
      URL.revokeObjectURL(old.src)
      old.remove()
    }
    const f = $(id).files[0]
    if (f) row.append(Object.assign(document.createElement('img'), { className: 'thumb', alt: '', src: URL.createObjectURL(f) }))
  }
}
$('issueForm').addEventListener('change', syncThumbs)
$('fDate').value = new Date().toISOString().slice(0, 10)
$('issueForm').addEventListener('input', syncCard)
syncCard()

/** Phone photos are several MB; the passport must load fast on 4G. Downscale to <=1600px WebP (JPEG where WebP encoding is missing). */
async function prepImage(file) {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) })
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
  const encode = (type, quality) => new Promise((r) => canvas.toBlob(r, type, quality))
  let blob = await encode('image/webp', 0.82)
  if (blob?.type !== 'image/webp') blob = await encode('image/jpeg', 0.85)
  return blob
}

/** Uploads one file as <=1 MiB content-addressed objects and returns its manifest entry. */
async function uploadMedia(blob, role, caption) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks = []
  for (let o = 0; o < bytes.length; o += CHUNK) chunks.push((await api('POST', '/brand/objects', bytes.subarray(o, o + CHUNK))).sha256)
  return { role, mimeType: blob.type, relayKey: chunks[0], chunks, byteLength: bytes.length, sha256: sha256(bytes).slice(2), caption }
}

let unsavedPin = false
addEventListener('beforeunload', (e) => { if (unsavedPin) e.preventDefault() })

$('issueForm').addEventListener('submit', async (e) => {
  e.preventDefault()
  const out = $('issueStatus')
  const lines = []
  const log = (kind, line) => { lines.push(line); status(out, kind, lines.map((l) => html`<div>${l}</div>`)) }
  $('mintBtn').disabled = true
  $('mintBtn').textContent = 'Minting…'
  try {
    const serialId = field('fSerial')
    const serialHash = serialHashOf(address, serialId)
    const existing = await pub.readContract({ address: CFG.registry, abi: registryAbi, functionName: 'passports', args: [serialHash] })
    if (existing[1] !== zeroAddress) throw new Error(L(`Serial ${serialId} already exists on-chain for this brand. Use a new serial number.`, `Serial ${serialId} sudah ada di on-chain untuk brand ini. Pakai nomor seri baru.`))
    const clip = $('fClip').files[0]
    if (clip && clip.size > 8 * CHUNK) throw new Error(L('Craftsmanship clip is larger than 8 MB. Trim or compress it (the passport loads it over mobile data).', 'Klip proses pembuatan lebih dari 8 MB. Potong atau kompres dulu (paspor memuatnya lewat data seluler).'))

    log('', L('Preparing and uploading media to the relay…', 'Menyiapkan dan mengunggah media ke relay…'))
    const media = [await uploadMedia(await prepImage($('fHero').files[0]), 'hero_macro', L('Hero photo', 'Foto utama'))]
    if ($('fDetail').files[0]) media.push(await uploadMedia(await prepImage($('fDetail').files[0]), 'detail_hallmark', L('Detail and hallmark', 'Detail dan cap')))
    if (clip) media.push(await uploadMedia(clip, 'craftsmanship_clip', L('Craft clip', 'Klip pembuatan')))

    const manifest = {
      schemaVersion: '1.0.0', serialId, serialHash,
      brand: { name: brand.name, location: brand.originLocation, wallet: address, containerAddress: brand.containerAddress },
      artifact: {
        title: field('fTitle'), edition: field('fEdition'), materials: field('fMaterial').split(/\s*[·,]\s*/).filter(Boolean),
        ...(field('fArtisan') && { artisan: field('fArtisan') }), manufacturedDate: $('fDate').value,
        ...(field('fNote') && { archivalNote: field('fNote') }),
      },
      media,
    }
    const manifestId = (await api('POST', '/brand/objects', new TextEncoder().encode(JSON.stringify(manifest)))).sha256
    log('', L(`Manifest ${short(manifestId)} stored (${media.length} media file${media.length > 1 ? 's' : ''}, SHA-256 addressed).`, `Manifest ${short(manifestId)} tersimpan (${media.length} file media, beralamat SHA-256).`))

    // Sealed PIN: exists only in this tab and on the printed card. On-chain: keccak(serialHash, pin, salt).
    const pin = newPin()
    const salt = toHex(crypto.getRandomValues(new Uint8Array(32)))
    const fee = await pub.readContract({ address: CFG.registry, abi: registryAbi, functionName: 'issuanceFeeWei' })
    log('', L('Confirm issuePassport() in your wallet…', 'Konfirmasi issuePassport() di wallet Anda…'))
    const txHash = await tx('issuePassport', [
      serialHash, field('fTitle'), field('fMaterial'), manifestId, pinHashOf(serialHash, pin, salt), salt,
      BigInt(Math.floor(Date.parse($('fDate').value) / 1000)), BigInt(Number($('fWarranty').value) * 2629746),
    ], fee)

    // From here the passport exists on-chain: show the PIN first, whatever else happens.
    const url = `${CFG.passportUrl}#${serialHash}`
    const qr = qrcode(0, 'H')
    qr.addData(url)
    qr.make()
    $('cQr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
    $('cPin').textContent = formatPin(pin)
    $('cPin').classList.remove('pin-pending')
    unsavedPin = true
    setHtml($('mintNote'), html`<strong class="notice-title">${L('Minted. Print the card now.', 'Berhasil di-mint. Cetak kartunya sekarang.')}</strong>
      ${L('The PIN exists only on this page and cannot be shown again.', 'PIN hanya ada di halaman ini dan tidak bisa ditampilkan lagi.')}
      <div class="notice-meta"><a href="${safeUrl(url)}" target="_blank" rel="noopener">${L('Open passport', 'Buka paspor')} ↗</a> ·
      <a href="${safeUrl(CFG.explorer)}/tx/${txHash}" target="_blank" rel="noopener">Tx ${short(txHash)} ↗</a></div>`)
    $('afterMint').classList.remove('hidden')
    $('previewHint').classList.add('hidden')
    $('issueForm').querySelectorAll('input, select, textarea').forEach((el) => (el.disabled = true))
    $('mintBtn').textContent = L('Minted', 'Sudah di-mint')
    $('previewCard').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    await api('POST', '/brand/passports/index', { serialHash, serialDisplay: serialId, txHash }).catch((err) => log('', L(`Radar indexing failed (${errText(err)}); it will index on first scan.`, `Indeks Radar gagal (${errText(err)}); akan terindeks saat pemindaian pertama.`)))
    log('ok', L('Minted. The card on the right is ready to print.', 'Berhasil di-mint. Kartu di kanan siap dicetak.'))
  } catch (err) {
    log('error', errText(err))
    $('mintBtn').disabled = false
    $('mintBtn').textContent = L('Mint passport on X Layer', 'Mint paspor di X Layer')
  }
})

$('printBtn').onclick = () => print()
$('purgeBtn').onclick = async () => {
  if (!(await ask({
    title: L('Erase the sealed PIN?', 'Hapus PIN tersegel?'),
    body: L('The PIN will be removed from this page and cannot be shown again. Only continue once the card is printed or saved as PDF.', 'PIN akan dihapus dari halaman ini dan tidak bisa ditampilkan lagi. Lanjutkan hanya jika kartu sudah dicetak atau disimpan sebagai PDF.'),
    ok: L('Erase PIN & issue next', 'Hapus PIN & terbitkan berikutnya'),
  }))) return
  unsavedPin = false
  $('cPin').textContent = L('PENDING MINT', 'MENUNGGU MINT')
  $('cPin').classList.add('pin-pending')
  setHtml($('cQr'), html`<div class="qr-pending">${L('LIVE QR', 'QR LIVE')}<br/>${L('AFTER MINT', 'SETELAH MINT')}</div>`)
  $('afterMint').classList.add('hidden')
  $('previewHint').classList.remove('hidden')
  $('issueStatus').classList.add('hidden')
  $('issueForm').querySelectorAll('input, select, textarea').forEach((el) => (el.disabled = false))
  for (const id of ['fSerial', 'fHero', 'fDetail', 'fClip']) $(id).value = ''
  $('mintBtn').disabled = false
  $('mintBtn').textContent = L('Mint passport on X Layer', 'Mint paspor di X Layer')
  syncCard()
  syncThumbs()
  $('fSerial').focus()
}

// --- TAB 2: radar ------------------------------------------------------------------------------------
let lastSeenId = null
let alertsOnly = false
const flashUntil = new Map()
const EVENT = {
  SCAN_VIEW: [L('Passport scanned', 'Paspor dipindai'), 'tag-info'],
  CLAIM_SUCCESS: [L('Ownership claimed', 'Kepemilikan diklaim'), 'tag-ok'],
  OWNERSHIP_TRANSFER: [L('Ownership transferred', 'Kepemilikan dialihkan'), 'tag-ok'],
  WRONG_PIN: [L('Wrong PIN entered', 'PIN salah dimasukkan'), 'tag-warn'],
  PASSPORT_REVOKED: [L('Certificate revoked', 'Sertifikat dibatalkan'), 'tag-warn tag-void'],
  DUPLICATE_CLAIM: [L('Clone alert · duplicate claim', 'Clone alert · klaim ganda'), 'tag-crit'],
  BRUTEFORCE_LOCKED: [L('Clone alert · PIN lock', 'Clone alert · PIN terkunci'), 'tag-crit'],
}
const STATUS = { 1: [L('Unclaimed', 'Belum diklaim'), 'tag-info'], 2: [L('Claimed', 'Diklaim'), 'tag-ok'], 4: ['Clone alert', 'tag-crit'], 5: [L('Locked', 'Terkunci'), 'tag-crit'], 6: [L('Warranty ended', 'Garansi habis'), 'tag-warn tag-clock'], 7: [L('Revoked', 'Dibatalkan'), 'tag-crit tag-void'] }
const stamp = (iso) => String(iso).replace('T', ' ').slice(0, 19)
const verdictCell = (v) => (v == null ? '—' : `${verdictTag(v)} ${VERDICT_NAMES[v]}`)
const seenSlot = () => `etch.seenAlerts.${address}`

for (const [id, on] of [['fltAll', false], ['fltAlerts', true]]) {
  $(id).onclick = () => {
    alertsOnly = on
    $('fltAll').setAttribute('aria-pressed', !on)
    $('fltAlerts').setAttribute('aria-pressed', on)
    poll()
  }
}

async function poll() {
  if (!token || !brand?.isActive) return
  let feed, list
  try {
    ;[feed, list] = await Promise.all([api('GET', '/brand/radar?limit=100'), api('GET', '/brand/passports')])
  } catch (err) {
    $('radarClock').classList.add('off')
    return ($('radarClock').textContent = `${L('Offline', 'Offline')} · ${errText(err)}`)
  }
  const s = feed.summary
  // Counters sit on flaps and tick when an event lands.
  for (const [id, n] of [['kpiIssued', s.totalIssued], ['kpiClaimed', s.totalClaimed], ['kpiScans', s.totalScans24h], ['kpiAlerts', s.activeCloneAlerts]]) {
    setFlap($(id), String(n).padStart(2, '0'))
  }
  $('kpiAlertCard').classList.toggle('danger', s.activeCloneAlerts > 0)
  $('radarClock').classList.remove('off')
  $('radarClock').textContent = `Live · ${L('updated', 'diperbarui')} ${new Date().toISOString().slice(11, 19)} UTC`

  // Alerts that arrived while the brand was not looking at the Radar show as a count on its tab.
  if (radarOn) localStorage.setItem(seenSlot(), s.activeCloneAlerts)
  const unseen = s.activeCloneAlerts - Number(localStorage.getItem(seenSlot()) ?? 0)
  $('navAlerts').textContent = unseen
  $('navAlerts').classList.toggle('hidden', unseen <= 0)
  $('navAlerts').setAttribute('aria-label', L(`${unseen} new alert${unseen === 1 ? '' : 's'}`, `${unseen} peringatan baru`))

  const now = Date.now()
  for (const e of feed.events) if (lastSeenId != null && e.id > lastSeenId && e.severity === 'CRITICAL') flashUntil.set(e.id, now + 8000)
  if (feed.events.length) lastSeenId = Math.max(lastSeenId ?? 0, feed.events[0].id)
  else lastSeenId ??= 0

  const events = alertsOnly ? feed.events.filter((e) => e.severity !== 'INFO') : feed.events
  setHtml($('radarBody'), events.length ? events.map((e) => {
    const [label, tag] = EVENT[e.event_type] ?? [e.event_type, 'tag-info']
    const crit = e.severity === 'CRITICAL'
    return html`
    <tr class="${crit ? 'crit' : ''} ${flashUntil.get(e.id) > now ? 'flash-new' : ''}">
      <td class="mono">${stamp(e.created_at)}</td>
      <td class="mono">${e.serial_display}</td>
      <td class="nowrap"><span class="tag ${tag}">${label}</span></td>
      <td class="mono">${verdictCell(e.verdict_code)}</td>
      <td>${[e.city_approx, e.country_code].filter(Boolean).join(', ') || '—'}</td>
      <td class="mono">${e.tx_hash ? html`<a href="${safeUrl(CFG.explorer)}/tx/${e.tx_hash}" target="_blank" rel="noopener">${short(e.tx_hash)} ↗</a>` : html`<span class="sub">${L('Read-only scan', 'Pindai saja')}</span>`}</td>
    </tr>` }) : html`<tr><td colspan="6" class="empty">${alertsOnly
      ? html`<strong>${L('No alerts', 'Belum ada peringatan')}</strong>${L('Wrong PINs, clone attempts and revocations will be listed here.', 'PIN salah, percobaan clone, dan pembatalan akan tercantum di sini.')}`
      : html`<strong>${L('No activity yet', 'Belum ada aktivitas')}</strong>${L('Scans, claims and clone alerts appear here within 3 seconds.', 'Pemindaian, klaim, dan clone alert muncul di sini dalam 3 detik.')}`}</td></tr>`)

  $('ledgerCount').textContent = list.passports.length ? `${list.passports.length} ${L('issued', 'diterbitkan')}` : ''
  setHtml($('ledgerBody'), list.passports.length ? list.passports.map((p) => {
    const [label, tag] = STATUS[p.status_code] ?? [VERDICT_NAMES[p.status_code] ?? L('Unknown', 'Tidak dikenal'), 'tag-info']
    return html`
    <tr>
      <td class="mono">${p.serial_display}</td>
      <td>${p.product_name}</td>
      <td class="nowrap"><span class="tag ${tag}">${verdictTag(p.status_code)} ${label}</span></td>
      <td class="nowrap">${p.owner_display_label ?? '—'}</td>
      <td class="num">${p.failed_attempts}</td>
      <td class="actions">
        <a class="btn sm outline" href="${safeUrl(p.deweb_url)}" target="_blank" rel="noopener">${L('Passport', 'Paspor')} ↗</a>
        ${p.failed_attempts > 0 && p.status_code !== 7 && html`<button class="btn sm outline" data-reset="${p.serial_hash}">${L('Reset lock', 'Buka kunci')}</button>`}
        ${p.status_code !== 7 && html`<button class="btn sm outline danger" data-revoke="${p.serial_hash}" data-serial="${p.serial_display}">${L('Revoke', 'Batalkan')}</button>`}
      </td>
    </tr>` }) : html`<tr><td colspan="6" class="empty"><strong>${L('No passports issued yet', 'Belum ada paspor diterbitkan')}</strong>${L('Issue your first one from the Issue & print card tab.', 'Terbitkan yang pertama dari tab Terbitkan & cetak kartu.')}</td></tr>`)
}
// 3 s on the Radar tab; every 15 s elsewhere, only to keep the tab's unseen-alert count fresh.
let tick = 0
setInterval(() => { if (!document.hidden && (radarOn || ++tick % 5 === 0)) poll() }, 3000)

$('ledgerBody').addEventListener('click', async (e) => {
  const revokeBtn = e.target.closest('[data-revoke]')
  const revoke = revokeBtn?.dataset.revoke
  const reset = e.target.closest('[data-reset]')?.dataset.reset
  if (!revoke && !reset) return
  const out = $('ledgerStatus')
  try {
    if (revoke) {
      const reason = await ask({
        title: L(`Revoke ${revokeBtn.dataset.serial}?`, `Batalkan ${revokeBtn.dataset.serial}?`),
        body: L('This is permanent. Every scan of this certificate will show it as void, and it can never be claimed or transferred again.', 'Ini permanen. Setiap pemindaian sertifikat ini akan menampilkannya sebagai batal, dan tidak bisa diklaim atau dialihkan lagi.'),
        ok: L('Revoke certificate', 'Batalkan sertifikat'), danger: true, input: 'STOLEN_IN_TRANSIT',
      })
      if (reason == null) return
      status(out, '', L('Confirm revokePassport() in your wallet…', 'Konfirmasi revokePassport() di wallet Anda…'))
      const txHash = await tx('revokePassport', [revoke, String(reason).slice(0, 120)])
      await api('POST', '/brand/passports/index', { serialHash: revoke, txHash })
    } else {
      status(out, '', L('Confirm resetFailedAttempts() in your wallet…', 'Konfirmasi resetFailedAttempts() di wallet Anda…'))
      await tx('resetFailedAttempts', [reset])
      await api('POST', '/brand/passports/index', { serialHash: reset })
    }
    out.classList.add('hidden')
    poll()
  } catch (err) {
    status(out, 'error', errText(err))
  }
})

// --- boot ---------------------------------------------------------------------------------------------
showGate()
;(async () => {
  const kind = sessionStorage.getItem('etch.wallet')
  try {
    if (kind === 'dev' && CFG.devKey) await connect('dev')
    else if (kind === 'injected' && (await (window.okxwallet ?? window.ethereum)?.request({ method: 'eth_accounts' }))?.length) await connect('injected')
  } catch {}
})()
