// Unit 1 — Mobile Passport. Read-only: X Layer RPC for state + verdict, relay nodes for media.
// Every relay object is checked against its SHA-256 before use. No wallet, no Etch API required
// (the optional scan beacon only exists when the page is served by the Etch server).
import { createPublicClient, http, sha256 } from 'viem'
import { readPassport, serialHashOf, verdictTag } from './etch.js'
import { $, L, LANG_SWITCH, applyLang, chainName, flapHtml, fmtDate, fmtDateTime, fmtMonth, html, safeUrl, setHtml, short } from './ui.js'

const CFG = window.__ETCH__
const client = createPublicClient({ transport: http(CFG.rpcUrl, { batch: true }) })
const app = $('app')
let P = null
let manifest = null
let mediaIdx = 0
const blobUrls = new Map()

const serialFromHash = () => (/0x[a-fA-F0-9]{64}/.exec(location.hash)?.[0] ?? '').toLowerCase()
const hex64 = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)

async function relayGet(digest) {
  if (!hex64(digest)) throw new Error('bad object id')
  for (const node of CFG.relayNodes) {
    try {
      const r = await fetch(`${node}/v1/objects/${digest}`)
      if (!r.ok) continue
      const bytes = new Uint8Array(await r.arrayBuffer())
      if (sha256(bytes).slice(2) === digest) return bytes // a node returning other bytes is skipped
    } catch {}
  }
  throw new Error('object unavailable on all relay nodes')
}

async function mediaUrl(m) {
  if (!blobUrls.has(m.sha256)) {
    const parts = []
    for (const c of m.chunks ?? [m.relayKey]) parts.push(await relayGet(c))
    const type = /^(image|video)\/[\w.+-]+$/.test(m.mimeType) ? m.mimeType : 'application/octet-stream'
    const blob = new Blob(parts, { type })
    if (sha256(new Uint8Array(await blob.arrayBuffer())).slice(2) !== m.sha256) throw new Error('file hash mismatch')
    blobUrls.set(m.sha256, URL.createObjectURL(blob))
  }
  return blobUrls.get(m.sha256)
}

// --- view fragments ------------------------------------------------------------------------------
// Older manifests carry dossier-style captions ("Fig. 01 — Macro elevation"); show the plain part.
const captionOf = (m, i) => String(m.caption || '').replace(/^fig\.?\s*\d+\s*[—–-]\s*/i, '').replace(/^(macro elevation|hero photo)$/i, L('Hero photo', 'Foto utama')).replace(/^detail and hallmark$/i, L('Detail and hallmark', 'Detail dan cap')).replace(/^craft clip$/i, L('Craft clip', 'Klip pembuatan')) || `${L('Photo', 'Foto')} ${i + 1}`
const ARR = html`<svg class="arr" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const plate = (line) => html`
  <svg class="media-svg" viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="300" fill="#111726"/>
    <rect x="20" y="20" width="360" height="260" rx="8" fill="none" stroke="#263049" stroke-width="1"/>
    <circle cx="200" cy="140" r="54" fill="none" stroke="#34405C" stroke-width="1.5"/>
    <path d="M176 140l16 15 32-32" fill="none" stroke="#FFD400" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="200" y="240" text-anchor="middle" fill="#A9B2C6" font-family="Barlow Condensed, sans-serif" font-weight="700" font-size="14" letter-spacing="1.5">${line}</text>
  </svg>`

const stamp = (cls, label, tag, note, warn, cta) => html`
  <section class="status-stamp state-${cls}" role="status">
    <div class="status-row">
      <span class="vglyph" aria-hidden="true"></span>
      <span class="status-left">${label.split(' · ').map((line) => html`<span>${line}</span> `)}</span>
      ${tag.startsWith('VERDICT ')
        ? html`<span class="status-code"><span class="k">Verdict</span><span class="flap">${flapHtml(tag.slice(8))}</span></span>`
        : html`<span class="status-code">${tag}</span>`}
    </div>
    <div class="status-note">${note}</div>
    ${warn && html`<div class="status-warn">${warn}</div>`}
    ${cta}
  </section>`

const frame = (inner) => html`
  <header class="ledger-top">
    <span class="wordmark">ETCH</span>
    <span class="top-right"><span class="deweb-tag">${L('Product passport', 'Paspor produk')}</span>${html([LANG_SWITCH])}</span>
  </header>
  <div class="airgap-strip">
    <span>${CFG.apiBase ? L('Mirror of the DeWEB passport', 'Cermin paspor DeWEB') : L('On X Layer DeWEB', 'Di X Layer DeWEB')}</span>
    <span>${L('Live from X Layer', 'Langsung dari X Layer')}</span>
  </div>
  ${inner}`

const VIEW = {
  1: ['unclaimed', L('VERIFIED AUTHENTIC · UNCLAIMED', 'TERVERIFIKASI ASLI · BELUM DIKLAIM'), L('Genuine physical artifact anchored on X Layer. Break the physical PIN seal on the reverse of your certificate card to claim ownership at zero gas.', 'Barang fisik asli yang tercatat di X Layer. Gosok segel PIN di bagian belakang kartu sertifikat untuk mengklaim kepemilikan tanpa biaya gas.')],
  2: ['claimed', L('VERIFIED AUTHENTIC · CLAIMED', 'TERVERIFIKASI ASLI · SUDAH DIKLAIM'), L('Ownership permanently verified on X Layer. Do not purchase second-hand unless the current owner initiates an official Transfer Ownership handoff.', 'Kepemilikan terverifikasi permanen di X Layer. Jangan membeli bekas kecuali pemilik saat ini melakukan pengalihan kepemilikan resmi.')],
  5: ['alert', L('SECURITY LOCK · BRUTE-FORCE ALERT', 'KUNCI KEAMANAN · PERCOBAAN PIN BERULANG'), L('Claims locked by EtchVerifyGate after 3 invalid attempts. Counterfeit probing was logged on X Layer and dispatched to the brand.', 'Klaim dikunci EtchVerifyGate setelah 3 percobaan salah. Upaya pemalsuan tercatat di X Layer dan diteruskan ke brand.')],
  6: ['expired', L('VERIFIED AUTHENTIC · WARRANTY ENDED', 'TERVERIFIKASI ASLI · GARANSI HABIS'), L('Genuine artifact with ownership verified on X Layer. Only the brand warranty period has ended.', 'Barang asli dengan kepemilikan terverifikasi di X Layer. Hanya masa garansi brand yang sudah habis.')],
  7: ['alert', L('CERTIFICATE VOIDED BY BRAND', 'SERTIFIKAT DIBATALKAN BRAND'), L('This serial was formally revoked by the issuing brand. Do not accept as authentic.', 'Serial ini resmi dibatalkan oleh brand penerbit. Jangan terima sebagai barang asli.')],
}

const claimLink = (mode) => `${safeUrl(CFG.claimUrl)}#serial=${P.serialHash}&mode=${mode}`

function bridge(v) {
  if (v === 7) return ''
  const locked = v === 5 && !P.isClaimed
  const [head, desc, actions] = P.isClaimed
    ? [L('Resale & ownership', 'Jual lagi & kepemilikan'), L('Selling or gifting this item? The current owner hands it over with their Recovery Code. Free, no wallet needed.', 'Mau menjual atau menghadiahkan barang ini? Pemilik saat ini menyerahkannya dengan Recovery Code. Gratis, tanpa wallet.'), html`
        <a class="btn block paper lg" href="${claimLink('transfer')}">${L('Transfer ownership', 'Alihkan kepemilikan')} ${ARR}</a>
        <a class="btn block ghost lg" href="${claimLink('claim')}">${L('I hold a sealed PIN for this item', 'Saya punya PIN tersegel untuk barang ini')} ${ARR}</a>`]
    : locked
      ? [L('First ownership claim', 'Klaim kepemilikan pertama'), L('Claiming is locked until the issuing brand reviews this certificate.', 'Klaim terkunci sampai brand penerbit memeriksa sertifikat ini.'), '']
      : [L('First ownership claim', 'Klaim kepemilikan pertama'), L('Holding the certificate card? Enter its sealed PIN to be recorded as the first owner. Free, no wallet or app needed.', 'Memegang kartu sertifikatnya? Masukkan PIN tersegelnya untuk tercatat sebagai pemilik pertama. Gratis, tanpa wallet atau aplikasi.'), html`
        <a class="btn block paper lg" href="${claimLink('claim')}">${L('Claim ownership (0 gas)', 'Klaim kepemilikan (0 gas)')} ${ARR}</a>`]
  return html`
    <section class="bridge-panel ink">
      <h2 class="section-head">${head}</h2>
      <p class="section-desc">${desc}</p>
      ${actions}
      <div class="bridge-footnote">${L('Immortal guarantee: even if the claim gateway is offline years from now, this passport and its media remain verifiable directly from X Layer.', 'Jaminan abadi: bahkan jika gateway klaim mati bertahun-tahun dari sekarang, paspor ini beserta medianya tetap bisa diverifikasi langsung dari X Layer.')}</div>
    </section>`
}

function timeline() {
  const brand = P.brandInfo.name
  const items = [html`
    <li>
      <div class="tl-date">${fmtDate(P.manufacturedAt)}</div>
      <div class="tl-title">${L('Issued by', 'Diterbitkan oleh')} ${brand}</div>
      <div class="tl-sub">Registry ${short(CFG.registry)} · ${L('Circuit gate initialized', 'Gerbang sirkuit diinisialisasi')}</div>
    </li>`]
  P.provenance.forEach((r, i) => items.push(html`
    <li>
      <div class="tl-date">${fmtDateTime(r.transferredAt)}</div>
      <div class="tl-title">${i === 0 ? html`${L('Claimed by', 'Diklaim oleh')} ${r.toLabel} (0 Gas)` : html`${L('Transferred', 'Dialihkan')}: ${r.fromLabel} → ${r.toLabel}`}</div>
      <div class="tl-sub">${i === 0 ? L('Sealed PIN verified by EtchVerifyGate · Verdict #011', 'PIN tersegel diverifikasi EtchVerifyGate · Verdict #011') : L('Secondary resale · owner commitment rotated', 'Jual lagi · komitmen pemilik diganti')}</div>
    </li>`))
  if (!P.isClaimed && !P.isRevoked) items.push(html`
    <li class="pending">
      <div class="tl-date">${L('AWAITING FIRST BUYER', 'MENUNGGU PEMBELI PERTAMA')}</div>
      <div class="tl-title">${L('Sealed ownership claim', 'Klaim kepemilikan tersegel')}</div>
      <div class="tl-sub">${L('Requires the physical 8-character PIN verified by EtchVerifyGate', 'Butuh PIN fisik 8 karakter yang diverifikasi EtchVerifyGate')}</div>
    </li>`)
  if (P.isRevoked) items.push(html`
    <li class="void">
      <div class="tl-date">${L('REVOKED', 'DIBATALKAN')}</div>
      <div class="tl-title">${L('Certificate voided by', 'Sertifikat dibatalkan oleh')} ${brand}</div>
      <div class="tl-sub">${L('Circuit verdict locked to #111', 'Verdict sirkuit terkunci di #111')}</div>
    </li>`)
  return items
}

function render() {
  const v = Number(P.verdict)
  if (!P.exists) {
    return setHtml(app, frame(stamp('unknown', L('NO RECORD · UNKNOWN SERIAL', 'TIDAK ADA CATATAN · SERIAL TIDAK DIKENAL'), 'VERDICT #000',
      L('No passport with this serial exists on X Layer. If this link came from a product certificate, treat the item as unverified.', 'Tidak ada paspor dengan serial ini di X Layer. Jika tautan ini berasal dari sertifikat produk, anggap barangnya belum terverifikasi.'))))
  }
  const [cls, label, note] = VIEW[v] ?? ['unknown', L('UNRECOGNISED VERDICT', 'VERDICT TIDAK DIKENALI'), L('The circuit returned an unexpected verdict.', 'Sirkuit mengembalikan verdict yang tidak terduga.')]
  const a = manifest?.artifact ?? {}
  // The printed serial is only shown if it provably hashes (with the brand wallet) to this passport.
  const serialId = manifest && serialHashOf(P.brand, String(manifest.serialId ?? '')) === P.serialHash ? manifest.serialId : short(P.serialHash)
  const inWarranty = Number(P.warrantyExpiresAt) * 1000 >= Date.now()
  const attempts = Number(P.failedClaimAttempts)
  const warn = P.isClaimed && attempts > 0 && !P.isRevoked
    ? L(`${attempts} failed claim attempt${attempts > 1 ? 's' : ''} logged on X Layer for this certificate — copies of it may be in circulation.`, `${attempts} percobaan klaim gagal tercatat di X Layer untuk sertifikat ini — salinannya mungkin beredar.`)
    : null
  const owner = P.isRevoked ? L('VOID / REVOKED', 'BATAL / DICABUT')
    : P.isClaimed ? `${P.ownerDisplayLabel} (${L('CLAIMED', 'DIKLAIM')} ${fmtDate(P.claimedAt)})`
    : v === 5 ? L('LOCKED PENDING BRAND REVIEW', 'TERKUNCI, MENUNGGU PEMERIKSAAN BRAND') : L('UNCLAIMED (BRAND SEALED)', 'BELUM DIKLAIM (DISEGEL BRAND)')
  const media = manifest?.media?.filter((m) => /^(image|video)\//.test(m.mimeType)) ?? []
  const bits = Number(P.inputBits)

  setHtml(app, frame(html`
    ${stamp(cls, label, `VERDICT ${verdictTag(v)}`, note, warn,
      v === 1 && html`<a class="btn block lg status-cta" href="${claimLink('claim')}">${L('Claim ownership · free', 'Klaim kepemilikan · gratis')} <svg class="arr" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>`)}

    <section class="media-section">
      <div class="media-stage" id="stage">${plate(manifest ? L('NO MEDIA IN MANIFEST', 'TIDAK ADA MEDIA DI MANIFEST') : L('LOADING MANIFEST FROM RELAY…', 'MEMUAT MANIFEST DARI RELAY…'))}</div>
      <div class="media-caption-bar">
        <span id="caption">${media.length ? '' : L('No photo yet', 'Belum ada foto')}</span>
        <div class="media-tabs">
          ${media.length > 1 && media.map((m, i) => html`<button class="media-tab" data-media="${i}" aria-label="${captionOf(m, i)}"><span>${m.mimeType.startsWith('video/') ? 'CLIP' : String(i + 1).padStart(2, '0')}</span></button>`)}
        </div>
      </div>
    </section>

    <section class="artifact-header">
      <h1 class="artifact-title">${P.productName}</h1>
      <div class="artifact-by">${P.brandInfo.name}${P.brandInfo.originLocation && ` · ${P.brandInfo.originLocation}`}</div>
      ${a.archivalNote && html`<p class="artifact-note">${a.archivalNote}</p>`}
    </section>

    <section class="spec-grid">
      <div class="spec-cell"><div class="spec-k">${L('Serial number', 'Nomor seri')}</div><div class="spec-v">${serialId}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Edition', 'Edisi')}</div><div class="spec-v">${a.edition || '—'}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Material & weight', 'Bahan & berat')}</div><div class="spec-v">${P.materialSpec || '—'}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Manufactured', 'Dibuat')}</div><div class="spec-v">${fmtDate(P.manufacturedAt)}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Warranty', 'Garansi')}</div><div class="spec-v">${inWarranty ? L('ACTIVE · UNTIL', 'AKTIF · SAMPAI') : L('ENDED ·', 'HABIS ·')} ${fmtMonth(P.warrantyExpiresAt)}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Current owner', 'Pemilik saat ini')}</div><div class="spec-v">${owner}</div></div>
      ${a.artisan && html`<div class="spec-cell"><div class="spec-k">${L('Artisan', 'Perajin')}</div><div class="spec-v">${a.artisan}</div></div>
      <div class="spec-cell"><div class="spec-k">${L('Resale transfers', 'Pengalihan')}</div><div class="spec-v">${Number(P.transferCount)}</div></div>`}
    </section>

    ${bridge(v)}

    <section class="provenance-section">
      <h2 class="section-head">${L('Ownership history', 'Riwayat kepemilikan')}</h2>
      <ul class="timeline">${timeline()}</ul>
    </section>

    <details class="proof-drawer">
      <summary>
        <span>${L('On-chain cryptographic proof', 'Bukti kriptografis on-chain')}</span>
        <span class="drawer-toggle"><span class="when-closed">+ ${L('Expand', 'Buka')}</span><span class="when-open">− ${L('Close', 'Tutup')}</span></span>
      </summary>
      <div class="proof-body">
        <div class="proof-line"><span>${L('Network', 'Jaringan')}</span><span class="proof-val">${chainName(CFG.chainId)}</span></div>
        <div class="proof-line"><span>Registry Contract</span><span class="proof-val"><a href="${safeUrl(CFG.explorer)}/address/${CFG.registry}" target="_blank" rel="noopener">${CFG.registry}</a></span></div>
        <div class="proof-line"><span>Circuit Adapter</span><span class="proof-val">${P.adapterAddr}</span></div>
        <div class="proof-line"><span>TapeOut Processor</span><span class="proof-val">${P.processorAddr}</span></div>
        <div class="proof-line"><span>Circuit ID &amp; Vector</span><span class="proof-val">EtchVerifyGate #${String(P.circuitId)} · bits ${bits.toString(2).padStart(6, '0')} (${bits})</span></div>
        <div class="proof-line"><span>Serial Hash</span><span class="proof-val">${P.serialHash}</span></div>
        <div class="proof-line"><span>${L('Issuing brand wallet', 'Wallet brand penerbit')}</span><span class="proof-val">${P.brand}</span></div>
        <div class="proof-line"><span>Container (ERC-6551)</span><span class="proof-val">${P.brandInfo.containerAddress}</span></div>
        <div class="proof-line"><span>Relay Manifest</span><span class="proof-val">${P.tapeRelayManifest}${manifest ? ' (SHA-256 OK)' : ''}</span></div>
      </div>
    </details>`))

  if (media.length) showMedia(Math.min(mediaIdx, media.length - 1), media)
}

async function showMedia(i, media) {
  mediaIdx = i
  const m = media[i]
  const stage = $('stage')
  document.querySelectorAll('.media-tab').forEach((b, n) => b.setAttribute('aria-pressed', n === i))
  $('caption').textContent = captionOf(m, i)
  setHtml(stage, plate(L('LOADING · VERIFYING SHA-256…', 'MEMUAT · MEMVERIFIKASI SHA-256…')))
  try {
    const url = await mediaUrl(m)
    if (mediaIdx !== i || !stage.isConnected) return
    const el = document.createElement(m.mimeType.startsWith('video/') ? 'video' : 'img')
    el.src = url
    if (el.tagName === 'VIDEO') Object.assign(el, { controls: true, playsInline: true, muted: true, loop: true, autoplay: true })
    else el.alt = captionOf(m, i)
    stage.replaceChildren(el)
    setHtml($('caption'), html`${captionOf(m, i)} <span class="sha-ok">${L('SHA-256 verified', 'SHA-256 terverifikasi')}</span>`)
  } catch {
    if (mediaIdx === i && stage.isConnected) setHtml(stage, plate(L('MEDIA UNAVAILABLE · TAP ITS TAB TO RETRY', 'MEDIA TIDAK TERSEDIA · KETUK TAB-NYA UNTUK COBA LAGI')))
  }
}

async function load() {
  const serial = serialFromHash()
  manifest = null
  if (!serial) {
    return setHtml(app, frame(stamp('unknown', L('NO SERIAL IN LINK', 'TIDAK ADA SERIAL DI TAUTAN'), '—', L('Scan the QR code on an Etch certificate card to open its passport.', 'Pindai kode QR di kartu sertifikat Etch untuk membuka paspornya.'))))
  }
  setHtml(app, frame(stamp('unknown', L('READING X LAYER…', 'MEMBACA X LAYER…'), '—', L('Fetching passport state and the circuit verdict directly from the chain.', 'Mengambil status paspor dan verdict sirkuit langsung dari chain.'))))
  try {
    P = await readPassport(client, CFG.registry, serial)
  } catch {
    return setHtml(app, frame(html`
      ${stamp('unknown', L('CHAIN UNREACHABLE', 'CHAIN TIDAK TERJANGKAU'), '—', L('Could not reach the X Layer RPC. Check your connection and retry.', 'Tidak bisa menghubungi RPC X Layer. Periksa koneksi lalu coba lagi.'))}
      <section class="bridge-panel ink"><button class="btn block paper lg" data-retry>${L('Retry', 'Coba lagi')}</button></section>`))
  }
  render()
  if (!P.exists) return
  // Optional scan beacon for Brand Radar. Absent from the DeWEB build (no apiBase), keeping that file air-gapped.
  if (CFG.apiBase) navigator.sendBeacon?.(`${CFG.apiBase}/radar/telemetry`, JSON.stringify({ serialHash: serial, clientSurface: 'DEWEB_MOBILE', verdictObserved: Number(P.verdict) }))
  try {
    const parsed = JSON.parse(new TextDecoder().decode(await relayGet(P.tapeRelayManifest)))
    if (serialFromHash() !== serial) return
    manifest = parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    manifest = {}
  }
  render()
}

app.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-media]')
  if (tab) showMedia(Number(tab.dataset.media), manifest.media.filter((m) => /^(image|video)\//.test(m.mimeType)))
  if (e.target.closest('[data-retry]')) load()
})
addEventListener('hashchange', load)
// Coming back from the claim gateway (bfcache) must show the fresh on-chain state.
addEventListener('pageshow', (e) => e.persisted && load())
load()
