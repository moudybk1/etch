// Unit 1 — Mobile Passport. Read-only: X Layer RPC for state + verdict, relay nodes for media.
// Every relay object is checked against its SHA-256 before use. No wallet, no Etch API required
// (the optional scan beacon only exists when the page is served by the Etch server).
import { createPublicClient, http, sha256 } from 'viem'
import { readPassport, serialHashOf, verdictTag } from './etch.js'
import { $, chainName, fmtDate, fmtDateTime, fmtMonth, html, safeUrl, setHtml, short } from './ui.js'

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
const plate = (line) => html`
  <svg class="media-svg" viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg">
    <rect width="400" height="300" fill="#ECE7DC"/>
    <rect x="20" y="20" width="360" height="260" fill="none" stroke="#C8C1B3" stroke-width="1"/>
    <line x1="20" y1="150" x2="380" y2="150" stroke="#DDD6C8" stroke-width="1"/>
    <line x1="200" y1="20" x2="200" y2="280" stroke="#DDD6C8" stroke-width="1"/>
    <circle cx="200" cy="148" r="62" fill="none" stroke="#141412" stroke-width="1.5"/>
    <circle cx="200" cy="148" r="46" fill="none" stroke="#57534E" stroke-width="1"/>
    <text x="34" y="42" fill="#57534E" font-family="monospace" font-size="9.5" letter-spacing="1.2">TAPERELAY ARCHIVAL PLATE</text>
    <text x="34" y="268" fill="#847E73" font-family="monospace" font-size="9">${line}</text>
  </svg>`

const stamp = (cls, label, tag, note, warn, cta) => html`
  <section class="status-stamp state-${cls}" role="status">
    <div class="status-row">
      <span class="status-left">${label.split(' · ').map((line) => html`<span>${line}</span> `)}</span>
      <span class="status-code">${tag}</span>
    </div>
    <div class="status-note">${note}</div>
    ${warn && html`<div class="status-warn">${warn}</div>`}
    ${cta}
  </section>`

const frame = (inner) => html`
  <header class="ledger-top ink">
    <span class="wordmark">ETCH</span>
    <span class="deweb-tag">X LAYER DEWEB · SHA-256</span>
  </header>
  <div class="airgap-strip ink">
    <span>${CFG.apiBase ? 'GATEWAY MIRROR OF THE DEWEB PASSPORT' : 'AIR-GAPPED SANDBOX · 0 WEB2 SERVERS'}</span>
    <span>RPC + TAPERELAY</span>
  </div>
  ${inner}`

const VIEW = {
  1: ['unclaimed', 'VERIFIED AUTHENTIC · UNCLAIMED', 'Genuine physical artifact anchored on X Layer. Break the physical PIN seal on the reverse of your certificate card to claim ownership at zero gas.'],
  2: ['claimed', 'VERIFIED AUTHENTIC · CLAIMED', 'Ownership permanently verified on X Layer. Do not purchase second-hand unless the current owner initiates an official Transfer Ownership handoff.'],
  5: ['alert', 'SECURITY LOCK · BRUTE-FORCE ALERT', 'Claims locked by EtchVerifyGate after 3 invalid attempts. Counterfeit probing was logged on X Layer and dispatched to the brand.'],
  6: ['expired', 'VERIFIED AUTHENTIC · WARRANTY ENDED', 'Genuine artifact with ownership verified on X Layer. Only the brand warranty period has ended.'],
  7: ['alert', 'CERTIFICATE VOIDED BY BRAND', 'This serial was formally revoked by the issuing brand. Do not accept as authentic.'],
}

const claimLink = (mode) => `${safeUrl(CFG.claimUrl)}#serial=${P.serialHash}&mode=${mode}`

function bridge(v) {
  if (v === 7) return ''
  const locked = v === 5 && !P.isClaimed
  const [head, desc, actions] = P.isClaimed
    ? ['Resale & ownership', 'Selling or gifting this item? The current owner hands it over with their Recovery Code. Free, no wallet needed.', html`
        <a class="btn block paper lg" href="${claimLink('transfer')}">Transfer ownership →</a>
        <a class="btn block ghost lg" href="${claimLink('claim')}">I hold a sealed PIN for this item →</a>`]
    : locked
      ? ['First ownership claim', 'Claiming is locked until the issuing brand reviews this certificate.', '']
      : ['First ownership claim', 'Holding the certificate card? Enter its sealed PIN to be recorded as the first owner. Free, no wallet or app needed.', html`
        <a class="btn block paper lg" href="${claimLink('claim')}">Claim ownership (0 gas) →</a>`]
  return html`
    <section class="bridge-panel ink">
      <h2 class="section-head">${head}</h2>
      <p class="section-desc">${desc}</p>
      ${actions}
      <div class="bridge-footnote">
        Immortal guarantee: even if the claim gateway is offline years from now, this passport and its media
        remain verifiable directly from X Layer.
      </div>
    </section>`
}

function timeline() {
  const brand = P.brandInfo.name
  const items = [html`
    <li>
      <div class="tl-date">${fmtDate(P.manufacturedAt)}</div>
      <div class="tl-title">Issued by ${brand}</div>
      <div class="tl-sub">Registry ${short(CFG.registry)} · Circuit gate initialized</div>
    </li>`]
  P.provenance.forEach((r, i) => items.push(html`
    <li>
      <div class="tl-date">${fmtDateTime(r.transferredAt)}</div>
      <div class="tl-title">${i === 0 ? html`Claimed by ${r.toLabel} (0 Gas)` : html`Transferred: ${r.fromLabel} → ${r.toLabel}`}</div>
      <div class="tl-sub">${i === 0 ? 'Sealed PIN verified by EtchVerifyGate · Verdict #011' : 'Secondary resale · owner commitment rotated'}</div>
    </li>`))
  if (!P.isClaimed && !P.isRevoked) items.push(html`
    <li class="pending">
      <div class="tl-date">AWAITING FIRST BUYER</div>
      <div class="tl-title">Sealed Retail Ownership Claim</div>
      <div class="tl-sub">Requires the physical 8-character PIN verified by EtchVerifyGate</div>
    </li>`)
  if (P.isRevoked) items.push(html`
    <li class="void">
      <div class="tl-date">REVOKED</div>
      <div class="tl-title">Certificate voided by ${brand}</div>
      <div class="tl-sub">Circuit verdict locked to #111</div>
    </li>`)
  return items
}

function render() {
  const v = Number(P.verdict)
  if (!P.exists) {
    return setHtml(app, frame(stamp('unknown', 'NO RECORD · UNKNOWN SERIAL', 'VERDICT #000',
      'No passport with this serial exists on X Layer. If this link came from a product certificate, treat the item as unverified.')))
  }
  const [cls, label, note] = VIEW[v] ?? ['unknown', 'UNRECOGNISED VERDICT', 'The circuit returned an unexpected verdict.']
  const a = manifest?.artifact ?? {}
  // The printed serial is only shown if it provably hashes (with the brand wallet) to this passport.
  const serialId = manifest && serialHashOf(P.brand, String(manifest.serialId ?? '')) === P.serialHash ? manifest.serialId : short(P.serialHash)
  const inWarranty = Number(P.warrantyExpiresAt) * 1000 >= Date.now()
  const attempts = Number(P.failedClaimAttempts)
  const warn = P.isClaimed && attempts > 0 && !P.isRevoked
    ? `${attempts} failed claim attempt${attempts > 1 ? 's' : ''} logged on X Layer for this certificate — copies of it may be in circulation.`
    : null
  const owner = P.isRevoked ? 'VOID / REVOKED'
    : P.isClaimed ? `${P.ownerDisplayLabel} (CLAIMED ${fmtDate(P.claimedAt)})`
    : v === 5 ? 'LOCKED PENDING BRAND REVIEW' : 'UNCLAIMED (BRAND SEALED)'
  const media = manifest?.media?.filter((m) => /^(image|video)\//.test(m.mimeType)) ?? []
  const bits = Number(P.inputBits)

  setHtml(app, frame(html`
    ${stamp(cls, label, `VERDICT ${verdictTag(v)}`, note, warn,
      v === 1 && html`<a class="status-cta" href="${claimLink('claim')}"><span>Claim ownership</span><span aria-hidden="true">→</span></a>`)}

    <section class="media-section">
      <div class="media-stage" id="stage">${plate(manifest ? 'NO MEDIA IN MANIFEST' : 'LOADING MANIFEST FROM RELAY…')}</div>
      <div class="media-caption-bar">
        <span id="caption">${media.length ? '' : 'Archival plate'}</span>
        <div class="media-tabs">
          ${media.length > 1 && media.map((m, i) => html`<button class="media-tab" data-media="${i}" aria-label="${m.caption || `Media ${i + 1}`}"><span>${m.mimeType.startsWith('video/') ? 'CLIP' : String(i + 1).padStart(2, '0')}</span></button>`)}
        </div>
      </div>
    </section>

    <section class="artifact-header">
      <h1 class="artifact-title">${P.productName}</h1>
      <div class="artifact-by">${P.brandInfo.name}${P.brandInfo.originLocation && ` · ${P.brandInfo.originLocation}`}</div>
      ${a.archivalNote && html`<p class="artifact-note">${a.archivalNote}</p>`}
    </section>

    <section class="spec-grid">
      <div class="spec-cell"><div class="spec-k">Serial Number</div><div class="spec-v">${serialId}</div></div>
      <div class="spec-cell"><div class="spec-k">Edition</div><div class="spec-v">${a.edition || '—'}</div></div>
      <div class="spec-cell"><div class="spec-k">Material &amp; Weight</div><div class="spec-v">${P.materialSpec || '—'}</div></div>
      <div class="spec-cell"><div class="spec-k">Manufactured</div><div class="spec-v">${fmtDate(P.manufacturedAt)}</div></div>
      <div class="spec-cell"><div class="spec-k">Warranty Status</div><div class="spec-v">${inWarranty ? 'ACTIVE · UNTIL' : 'ENDED ·'} ${fmtMonth(P.warrantyExpiresAt)}</div></div>
      <div class="spec-cell"><div class="spec-k">Current Owner</div><div class="spec-v">${owner}</div></div>
      ${a.artisan && html`<div class="spec-cell"><div class="spec-k">Artisan</div><div class="spec-v">${a.artisan}</div></div>
      <div class="spec-cell"><div class="spec-k">Resale Transfers</div><div class="spec-v">${Number(P.transferCount)}</div></div>`}
    </section>

    ${bridge(v)}

    <section class="provenance-section">
      <h2 class="section-head">Immutable Provenance Ledger</h2>
      <ul class="timeline">${timeline()}</ul>
    </section>

    <details class="proof-drawer">
      <summary>
        <span>On-chain cryptographic proof</span>
        <span class="drawer-toggle"><span class="when-closed">+ Expand</span><span class="when-open">− Close</span></span>
      </summary>
      <div class="proof-body">
        <div class="proof-line"><span>Network</span><span class="proof-val">${chainName(CFG.chainId)}</span></div>
        <div class="proof-line"><span>Registry Contract</span><span class="proof-val"><a href="${safeUrl(CFG.explorer)}/address/${CFG.registry}" target="_blank" rel="noopener">${CFG.registry}</a></span></div>
        <div class="proof-line"><span>Circuit Adapter</span><span class="proof-val">${P.adapterAddr}</span></div>
        <div class="proof-line"><span>TapeOut Processor</span><span class="proof-val">${P.processorAddr}</span></div>
        <div class="proof-line"><span>Circuit ID &amp; Vector</span><span class="proof-val">EtchVerifyGate #${String(P.circuitId)} · bits ${bits.toString(2).padStart(6, '0')} (${bits})</span></div>
        <div class="proof-line"><span>Serial Hash</span><span class="proof-val">${P.serialHash}</span></div>
        <div class="proof-line"><span>Issuing Brand Wallet</span><span class="proof-val">${P.brand}</span></div>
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
  $('caption').textContent = m.caption || `Fig. ${String(i + 1).padStart(2, '0')}`
  setHtml(stage, plate('LOADING · VERIFYING SHA-256…'))
  try {
    const url = await mediaUrl(m)
    if (mediaIdx !== i || !stage.isConnected) return
    const el = document.createElement(m.mimeType.startsWith('video/') ? 'video' : 'img')
    el.src = url
    if (el.tagName === 'VIDEO') Object.assign(el, { controls: true, playsInline: true, muted: true, loop: true, autoplay: true })
    else el.alt = m.caption || 'Artifact photograph'
    stage.replaceChildren(el)
    $('caption').textContent = `${m.caption || ''} · SHA-256 ✓`.replace(/^ · /, '')
  } catch {
    if (mediaIdx === i && stage.isConnected) setHtml(stage, plate('MEDIA UNAVAILABLE · TAP ITS TAB TO RETRY'))
  }
}

async function load() {
  const serial = serialFromHash()
  manifest = null
  if (!serial) {
    return setHtml(app, frame(stamp('unknown', 'NO SERIAL IN LINK', '—', 'Scan the QR code on an Etch certificate card to open its passport.')))
  }
  setHtml(app, frame(stamp('unknown', 'READING X LAYER…', '—', 'Fetching passport state and the circuit verdict directly from the chain.')))
  try {
    P = await readPassport(client, CFG.registry, serial)
  } catch {
    return setHtml(app, frame(html`
      ${stamp('unknown', 'CHAIN UNREACHABLE', '—', 'Could not reach the X Layer RPC. Check your connection and retry.')}
      <section class="bridge-panel ink"><button class="btn block paper lg" data-retry>Retry</button></section>`))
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
