// Etch server: gasless relayer, Brand Radar API, content-addressed media store, and the three pages.
// One process, node:http. API shape follows etch-v2-master-package/docs/07-API-SPECIFICATION.md.
import http from 'node:http'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import {
  createPublicClient, createWalletClient, defineChain, formatEther, getAddress, http as rpc,
  parseEventLogs, verifyMessage, zeroHash,
} from 'viem'
import { privateKeyToAccount, nonceManager } from 'viem/accounts'
import { parseSiweMessage, validateSiweMessage } from 'viem/siwe'
import { q } from './db.mjs'
import {
  HASH_RE, PIN_RE, VERDICT_NAMES, commitmentOf, normalizePin, normalizeSecret, readBrand,
  readPassport, registryAbi, serialHashOf,
} from './web/src/etch.js'

// --- Config ------------------------------------------------------------------------------
const env = process.env
const need = (k) => env[k] || (console.error(`Missing required env ${k} (see .env.example)`), process.exit(1))

const RPC_URL = need('RPC_URL')
const REGISTRY = getAddress(need('REGISTRY_ADDRESS'))
const JWT_SECRET = need('JWT_SECRET')
const IP_SALT = need('IP_HASH_SALT')
const relayer = privateKeyToAccount(need('RELAYER_PRIVATE_KEY'), { nonceManager })
const EXPLORER = env.EXPLORER_URL ?? 'https://www.oklink.com/xlayer'
const LIMIT_SERIAL = Number(env.RATE_LIMIT_SERIAL ?? 3) // claims per 15 min per IP+serial (docs/07 §1)
const LIMIT_IP = Number(env.RATE_LIMIT_IP ?? 15) // claims per hour per IP
const MAX_OBJECT = 1024 * 1024 // TapeRelay chunk size: 1 MiB

const probe = createPublicClient({ transport: rpc(RPC_URL) })
const chainId = await probe.getChainId()
const chain = defineChain({
  id: chainId,
  name: chainId === 196 ? 'X Layer Mainnet' : `Chain ${chainId}`,
  nativeCurrency: { name: 'OKB', symbol: 'OKB', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
})
const pub = createPublicClient({ chain, transport: rpc(RPC_URL), pollingInterval: 1_000 }) // default 4 s made every claim wait on the poll, not the chain
const wallet = createWalletClient({ account: relayer, chain, transport: rpc(RPC_URL) })
const registry = { address: REGISTRY, abi: registryAbi }

// verifyPassportDetailed answers for any serial, so the zero hash tells us the live circuit wiring.
const [, , adapterAddr, processorAddr, circuitId] = await pub.readContract({ ...registry, functionName: 'verifyPassportDetailed', args: [zeroHash] })
const onChainRelayer = await pub.readContract({ ...registry, functionName: 'relayer' })
if (onChainRelayer.toLowerCase() !== relayer.address.toLowerCase()) {
  console.warn(`WARNING: RELAYER_PRIVATE_KEY is ${relayer.address} but the registry's relayer is ${onChainRelayer}. Claims will revert until setRelayer() is called.`)
}

// Optional mirror of every uploaded object to real TapeRelay nodes (developer key, trk1_…).
// NOT yet exercised against live nodes — needs your container's key; reads already use TapeRelay's path.
let tape = null
if (env.TAPERELAY_KEY) {
  const t = await import('@taperelay/client')
  tape = { client: t.createClient(), auth: t.developerKeyAuth(env.TAPERELAY_KEY), servers: t.serversOfKey(env.TAPERELAY_KEY) }
}

// --- Small helpers -----------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message)
    Object.assign(this, { status, code, extra })
  }
}
const errorBody = (code, message, extra = {}) => ({ ok: false, error: { code, message, verdictCode: null, txHash: null, retryAfterSeconds: null, ...extra } })
const sha = (s) => createHash('sha256').update(s).digest('hex')
const now = () => Math.floor(Date.now() / 1000)
const isoOrNull = (secs) => (secs ? new Date(Number(secs) * 1000).toISOString() : null)
const short = (h) => h.slice(0, 6) + '…' + h.slice(-4)
const cleanLabel = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 40)

function send(res, status, body, headers = {}) {
  const data = body == null ? '' : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...headers,
  })
  res.end(data)
}

async function readBody(req, max) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > max) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', `Body exceeds ${max} bytes.`)
    chunks.push(c)
  }
  return Buffer.concat(chunks)
}
async function json(req) {
  try {
    return JSON.parse(await readBody(req, 16384)) ?? {}
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(400, 'BAD_JSON', 'Request body must be valid JSON.')
  }
}
const hash32 = (v, field) => {
  if (typeof v !== 'string' || !HASH_RE.test(v)) throw new HttpError(400, 'BAD_REQUEST', `${field} must be a 32-byte 0x hex string.`)
  return v.toLowerCase()
}

// X-Forwarded-* is only honoured when TRUST_PROXY=true; otherwise anyone could spoof their way past rate limits.
const trustProxy = env.TRUST_PROXY === 'true'
const clientIp = (req) => (trustProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress || 'unknown'
const baseUrl = (req) => env.PUBLIC_BASE_URL?.replace(/\/$/, '') ?? `${(trustProxy && req.headers['x-forwarded-proto']) || 'http'}://${req.headers.host}`

function publicConfig(req) {
  const base = baseUrl(req)
  return {
    chainId,
    registry: REGISTRY,
    explorer: EXPLORER,
    rpcUrl: env.PUBLIC_RPC_URL ?? base + '/rpc',
    apiBase: base + '/api/v1',
    claimUrl: base + '/claim',
    passportUrl: env.PASSPORT_BASE_URL ?? base + '/p',
    relayNodes: env.RELAY_NODES ? env.RELAY_NODES.split(',').map((s) => s.trim()) : [base],
    // Well-known anvil key, only ever handed out on a local dev chain, so Studio works without a wallet extension.
    devKey: chainId === 31337 ? env.DEV_BRAND_KEY : undefined,
  }
}

/** Fixed-window counter in relayer_rate_limits; throws 429 once `max` is exceeded. */
async function rateLimit(key, max, windowSec) {
  const [r] = await q(
    `INSERT INTO relayer_rate_limits (key_hash, attempt_count, window_start) VALUES ($1, 1, NOW())
     ON CONFLICT (key_hash) DO UPDATE SET
       attempt_count = CASE WHEN relayer_rate_limits.window_start < NOW() - $2::int * INTERVAL '1 second' THEN 1 ELSE relayer_rate_limits.attempt_count + 1 END,
       window_start  = CASE WHEN relayer_rate_limits.window_start < NOW() - $2::int * INTERVAL '1 second' THEN NOW() ELSE relayer_rate_limits.window_start END
     RETURNING attempt_count, CEIL(EXTRACT(EPOCH FROM window_start + $2::int * INTERVAL '1 second' - NOW()))::int AS retry`,
    [sha(key), windowSec],
  )
  if (r.attempt_count > max) {
    throw new HttpError(429, 'RATE_LIMITED', 'Too many attempts. Please wait before trying again.', { retryAfterSeconds: Math.max(1, r.retry) })
  }
}
const relayerLimits = async (req, serialHash) => {
  const ip = clientIp(req)
  await rateLimit(`serial:${ip}:${serialHash}`, LIMIT_SERIAL, 15 * 60)
  await rateLimit(`ip:${ip}`, LIMIT_IP, 60 * 60)
}

// --- JWT (HS256) for SIWE brand sessions -----------------------------------------------------
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const hmac = (data) => createHmac('sha256', JWT_SECRET).update(data).digest()
const issueJwt = (sub) => {
  const data = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, exp: now() + 86400 })}`
  return `${data}.${hmac(data).toString('base64url')}`
}
/** Returns the authenticated brand wallet (lowercase) or throws 401. */
async function brandAuth(req) {
  const [h, p, s] = (/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '').split('.')
  const sig = Buffer.from(s ?? '', 'base64url')
  const want = hmac(`${h}.${p}`)
  let claims
  try {
    claims = sig.length === want.length && timingSafeEqual(sig, want) ? JSON.parse(Buffer.from(p, 'base64url')) : null
  } catch {}
  if (!claims || claims.exp < now()) throw new HttpError(401, 'UNAUTHORIZED', 'Missing, expired, or invalid session. Sign in again.')
  await rateLimit(`brand:${claims.sub}`, 120, 60)
  return claims.sub
}

// --- Index + radar writes ---------------------------------------------------------------------
/** Bring passports_index up to chain truth for one serial. Chain is the source; client fields are only hints. */
async function syncPassport(req, serialHash, { serialDisplay = null, txHash = null } = {}) {
  const p = await readPassport(pub, REGISTRY, serialHash)
  if (!p.exists) throw new HttpError(404, 'PASSPORT_NOT_FOUND', 'No passport with this serial exists on X Layer.')
  const brand = p.brand.toLowerCase()
  await q(
    `INSERT INTO brands (wallet_address, name, origin_location, container_address) VALUES ($1, $2, $3, $4)
     ON CONFLICT (wallet_address) DO UPDATE SET name = $2, origin_location = $3, container_address = $4, updated_at = NOW()`,
    [brand, p.brandInfo.name.slice(0, 120), p.brandInfo.originLocation.slice(0, 160), p.brandInfo.containerAddress.toLowerCase()],
  )
  const [prev] = await q('SELECT status_code FROM passports_index WHERE serial_hash = $1', [serialHash])
  await q(
    `INSERT INTO passports_index (serial_hash, serial_display, brand_wallet, product_name, material_spec, tape_relay_manifest, deweb_url,
        status_code, owner_display_label, failed_attempts, transfer_count, tx_hash_issue, warranty_expires_at, claimed_at)
     VALUES ($1, COALESCE($2, $3), $4, $5, $6, $7, $8, $9, $10, $11, $12, COALESCE($13, ''), $14, $15)
     ON CONFLICT (serial_hash) DO UPDATE SET
        serial_display = COALESCE($2, passports_index.serial_display),
        tx_hash_issue = COALESCE($13, passports_index.tx_hash_issue),
        status_code = $9, owner_display_label = $10, failed_attempts = $11, transfer_count = $12, claimed_at = $15`,
    [
      serialHash, serialDisplay, short(serialHash), brand, p.productName.slice(0, 180), p.materialSpec.slice(0, 240),
      p.tapeRelayManifest, `${publicConfig(req).passportUrl}#${serialHash}`, p.verdict, p.ownerDisplayLabel.slice(0, 80) || null,
      p.failedClaimAttempts, p.transferCount, txHash, isoOrNull(p.warrantyExpiresAt), isoOrNull(p.claimedAt),
    ],
  )
  return { p, brand, prevStatus: prev?.status_code }
}

async function recordEvent(req, serialHash, brand, type, severity, { txHash = null, verdict = null } = {}) {
  const h = req.headers
  let city = h['x-vercel-ip-city'] ?? null
  try { city = city && decodeURIComponent(city) } catch {}
  await q(
    `INSERT INTO radar_events (serial_hash, brand_wallet, event_type, severity, country_code, city_approx, ip_hash, user_agent_short, tx_hash, verdict_code)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      serialHash, brand, type, severity,
      (h['cf-ipcountry'] ?? h['x-vercel-ip-country'] ?? null)?.slice(0, 8) ?? null,
      city?.slice(0, 64) ?? null,
      sha(clientIp(req) + IP_SALT + new Date().toISOString().slice(0, 10)), // daily-rotating, raw IP never stored
      (h['user-agent'] ?? '').slice(0, 120), txHash, verdict,
    ],
  )
}

/** Replays the stored response for a repeated X-Idempotency-Key so a double-tap never becomes a false clone alert. */
async function idempotent(req, scope, fn) {
  const header = req.headers['x-idempotency-key']
  if (typeof header !== 'string' || !/^[0-9a-f-]{16,64}$/i.test(header)) throw new HttpError(400, 'BAD_REQUEST', 'X-Idempotency-Key header (UUID) is required.')
  const key = sha(`${scope}:${header}`)
  await q(`DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '1 day'`)
  const fresh = await q('INSERT INTO idempotency_keys (key) VALUES ($1) ON CONFLICT DO NOTHING RETURNING key', [key])
  if (!fresh.length) {
    const [r] = await q('SELECT status, body FROM idempotency_keys WHERE key = $1', [key])
    if (r?.body) return [r.status, JSON.parse(r.body)]
    throw new HttpError(409, 'REQUEST_IN_PROGRESS', 'This request is already being processed.')
  }
  try {
    const out = await fn()
    await q('UPDATE idempotency_keys SET status = $2, body = $3 WHERE key = $1', [key, out[0], JSON.stringify(out[1])])
    return out
  } catch (e) {
    // ponytail: a failure after the tx was broadcast (receipt timeout) also lands here and allows a retry.
    // Persist "sent, hash=…" before waiting for the receipt if that ever shows up in practice.
    await q('DELETE FROM idempotency_keys WHERE key = $1', [key])
    throw e
  }
}

async function relay(functionName, args) {
  if (env.RELAYER_ENABLED === 'false') throw new HttpError(503, 'RELAYER_DISABLED', 'Gasless relayer is in maintenance mode. Verification remains available.')
  try {
    const hash = await wallet.writeContract({ ...registry, functionName, args })
    const receipt = await pub.waitForTransactionReceipt({ hash })
    if (receipt.status !== 'success') throw new Error('transaction reverted')
    return { hash, logs: parseEventLogs({ abi: registryAbi, logs: receipt.logs }) }
  } catch (e) {
    console.error(`relay ${functionName} failed:`, e.shortMessage ?? e.message)
    throw new HttpError(503, 'CHAIN_ERROR', `X Layer transaction failed: ${e.shortMessage ?? e.message}`)
  }
}

// --- Handlers ---------------------------------------------------------------------------------
async function health(req, res) {
  const [latestBlock, balance] = await Promise.all([pub.getBlockNumber(), pub.getBalance({ address: relayer.address })])
  await q('SELECT 1')
  send(res, 200, {
    ok: true,
    network: chainId === 196 ? 'xlayer-mainnet' : `chain-${chainId}`,
    chainId,
    latestBlock: Number(latestBlock),
    registryContract: REGISTRY,
    circuitAdapter: adapterAddr,
    tapeOutProcessor: processorAddr,
    verifyCircuitId: Number(circuitId),
    relayerAddress: relayer.address,
    relayerBalanceOkb: Number(formatEther(balance)).toFixed(4),
    relayerStatus: env.RELAYER_ENABLED === 'false' ? 'DISABLED' : balance < 10n ** 16n ? 'LOW_BALANCE' : 'HEALTHY',
    tapeRelayMirror: tape ? tape.servers : null,
  })
}

async function authNonce(req, res) {
  await rateLimit(`nonce:${clientIp(req)}`, 60, 60)
  await q('DELETE FROM auth_nonces WHERE expires_at < NOW()')
  const nonce = randomBytes(16).toString('hex') // auth_nonces.nonce is VARCHAR(64); viem's default nonce is 96 chars
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString()
  await q('INSERT INTO auth_nonces (nonce, expires_at) VALUES ($1, $2)', [nonce, expiresAt])
  send(res, 200, { nonce, expiresAt })
}

async function authVerify(req, res) {
  const { message, signature } = await json(req)
  const denied = new HttpError(401, 'UNAUTHORIZED', 'Invalid signature or expired nonce.')
  if (typeof message !== 'string' || typeof signature !== 'string') throw denied
  const m = parseSiweMessage(message)
  const domain = new URL(baseUrl(req)).host
  if (!m.address || !m.nonce || m.chainId !== chainId || !validateSiweMessage({ message: m, domain, nonce: m.nonce })) throw denied
  if (!(await verifyMessage({ address: m.address, message, signature }).catch(() => false))) throw denied
  const wallet_ = m.address.toLowerCase()
  const used = await q(
    'UPDATE auth_nonces SET used_at = NOW(), wallet_address = $2 WHERE nonce = $1 AND used_at IS NULL AND expires_at > NOW() RETURNING nonce',
    [m.nonce, wallet_],
  )
  if (!used.length) throw denied
  send(res, 201, { ok: true, token: issueJwt(wallet_), walletAddress: wallet_, expiresInSeconds: 86400 })
}

async function claim(req, res) {
  const b = await json(req)
  const serialHash = hash32(b.serialHash, 'serialHash')
  const commitment = hash32(b.newOwnerCommitment, 'newOwnerCommitment')
  const pin = normalizePin(b.pinRaw)
  if (!PIN_RE.test(pin)) throw new HttpError(400, 'INVALID_PIN_FORMAT', 'PIN must be 8 characters from the card (letters and digits, no 0, 1, I or O).')
  const label = cleanLabel(b.ownerDisplayLabel)

  const [status, body] = await idempotent(req, `claim:${serialHash}`, async () => {
    await relayerLimits(req, serialHash)
    const before = await readPassport(pub, REGISTRY, serialHash)
    if (!before.exists) throw new HttpError(404, 'PASSPORT_NOT_FOUND', 'No passport with this serial exists on X Layer.')
    if (before.isRevoked) throw new HttpError(403, 'PASSPORT_REVOKED', 'Certificate voided by the issuing brand.', { verdictCode: 7 })

    const { hash, logs } = await relay('claimPassport', [serialHash, pin, commitment, label])
    const { p, brand } = await syncPassport(req, serialHash)
    const explorerUrl = `${EXPLORER}/tx/${hash}`

    if (logs.some((l) => l.eventName === 'PassportClaimed')) {
      await recordEvent(req, serialHash, brand, 'CLAIM_SUCCESS', 'INFO', { txHash: hash, verdict: 3 })
      return [200, { ok: true, code: 'CLAIM_APPROVED', verdictCode: 3, txHash: hash, explorerUrl, ownerDisplayLabel: p.ownerDisplayLabel, claimedAt: isoOrNull(p.claimedAt) }]
    }
    const a = logs.find((l) => l.eventName === 'AnomalyDetected')?.args
    if (!a) throw new HttpError(503, 'CHAIN_ERROR', 'Transaction confirmed without a recognised registry event.')
    const extra = { verdictCode: a.circuitVerdict, txHash: hash, explorerUrl, attempts: a.totalFailedAttempts }
    if (a.anomalyType === 1) {
      await recordEvent(req, serialHash, brand, 'WRONG_PIN', 'WARNING', { txHash: hash, verdict: a.circuitVerdict })
      return [403, errorBody('WRONG_PIN', `Invalid PIN (attempt ${a.totalFailedAttempts} of 3). Logged on X Layer.`, extra)]
    }
    if (a.anomalyType === 2) {
      await recordEvent(req, serialHash, brand, 'DUPLICATE_CLAIM', 'CRITICAL', { txHash: hash, verdict: a.circuitVerdict })
      return [409, errorBody('CLONE_ALERT_DUPLICATE', 'This passport was already claimed. Duplicate claim attempt logged on X Layer.', extra)]
    }
    await recordEvent(req, serialHash, brand, 'BRUTEFORCE_LOCKED', 'CRITICAL', { txHash: hash, verdict: a.circuitVerdict })
    return [409, errorBody('CLONE_ALERT_BRUTEFORCE', 'Claims are locked after 3 invalid attempts. The issuing brand has been alerted.', extra)]
  })
  send(res, status, body)
}

async function transfer(req, res) {
  const b = await json(req)
  const serialHash = hash32(b.serialHash, 'serialHash')
  const nextCommitment = hash32(b.nextOwnerCommitment, 'nextOwnerCommitment')
  const secret = normalizeSecret(b.currentTransferSecret)
  if (secret.length < 6 || secret.length > 64) throw new HttpError(400, 'BAD_REQUEST', 'currentTransferSecret is required.')
  const label = cleanLabel(b.nextOwnerDisplayLabel)

  const [status, body] = await idempotent(req, `transfer:${serialHash}`, async () => {
    await relayerLimits(req, serialHash)
    const before = await readPassport(pub, REGISTRY, serialHash)
    if (!before.exists) throw new HttpError(404, 'PASSPORT_NOT_FOUND', 'No passport with this serial exists on X Layer.')
    if (before.isRevoked) throw new HttpError(403, 'PASSPORT_REVOKED', 'Certificate voided by the issuing brand.', { verdictCode: 7 })
    if (!before.isClaimed) throw new HttpError(403, 'INVALID_TRANSFER_STATE', 'This passport has not been claimed yet, so there is no owner to transfer from.')
    // Checked here first so a wrong code costs the relayer no gas; the contract re-checks it atomically.
    if (commitmentOf(serialHash, secret) !== before.ownerCommitment) {
      throw new HttpError(403, 'INVALID_OWNER_SECRET', 'Recovery code does not match the on-chain owner commitment.')
    }
    const { hash } = await relay('transferOwnership', [serialHash, secret, nextCommitment, label])
    const { p, brand } = await syncPassport(req, serialHash)
    await recordEvent(req, serialHash, brand, 'OWNERSHIP_TRANSFER', 'INFO', { txHash: hash, verdict: p.verdict })
    return [200, { ok: true, txHash: hash, transferCount: p.transferCount, newOwnerLabel: p.ownerDisplayLabel, explorerUrl: `${EXPLORER}/tx/${hash}` }]
  })
  send(res, status, body)
}

async function telemetry(req, res) {
  const b = await json(req) // sendBeacon posts text/plain; the body is JSON either way
  const serialHash = hash32(b.serialHash, 'serialHash')
  await rateLimit(`telemetry:${clientIp(req)}`, 30, 60)
  let [row] = await q('SELECT brand_wallet FROM passports_index WHERE serial_hash = $1', [serialHash])
  if (!row) row = { brand_wallet: (await syncPassport(req, serialHash)).brand } // throws 404 for unknown serials
  const verdict = Number.isInteger(b.verdictObserved) && b.verdictObserved >= 0 && b.verdictObserved <= 7 ? b.verdictObserved : null
  await recordEvent(req, serialHash, row.brand_wallet, 'SCAN_VIEW', 'INFO', { verdict })
  send(res, 204, null, { 'access-control-allow-origin': '*' })
}

async function uploadObject(req, res) {
  const brand = await brandAuth(req)
  if (!(await readBrand(pub, REGISTRY, brand)).isActive) throw new HttpError(403, 'BRAND_NOT_REGISTERED', 'Register your brand on X Layer before uploading media.')
  const bytes = await readBody(req, MAX_OBJECT)
  if (!bytes.length) throw new HttpError(400, 'BAD_REQUEST', 'Empty object.')
  const digest = sha(bytes)
  // ponytail: no per-brand storage quota; add one before opening registration to strangers.
  await q('INSERT INTO relay_objects (sha256, bytes, uploaded_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [digest, bytes, brand])
  let mirrored = []
  if (tape) {
    const results = await Promise.allSettled(tape.servers.map((s) => tape.client.upload(s, tape.auth, bytes)))
    mirrored = tape.servers.map((server, i) => ({ server, ok: results[i].status === 'fulfilled', error: results[i].reason?.message }))
  }
  send(res, 201, { ok: true, sha256: digest, byteLength: bytes.length, mirrored })
}

async function getObject(req, res, digest) {
  const [row] = await q('SELECT bytes FROM relay_objects WHERE sha256 = $1', [digest])
  if (!row) return send(res, 404, errorBody('NOT_FOUND', 'Object not found.'), { 'access-control-allow-origin': '*' })
  // Always octet-stream: uploaded bytes must never render as a page on this origin.
  send(res, 200, Buffer.from(row.bytes), {
    'content-type': 'application/octet-stream',
    'cache-control': 'public, max-age=31536000, immutable',
    'access-control-allow-origin': '*',
  })
}

async function indexPassport(req, res) {
  const wallet_ = await brandAuth(req)
  const b = await json(req)
  const serialHash = hash32(b.serialHash, 'serialHash')
  // Only keep the human serial if it provably hashes to this passport.
  const serialDisplay = typeof b.serialDisplay === 'string' && b.serialDisplay.length <= 64 && serialHashOf(wallet_, b.serialDisplay) === serialHash ? b.serialDisplay : null
  const txHash = typeof b.txHash === 'string' && HASH_RE.test(b.txHash) ? b.txHash.toLowerCase() : null
  const before = await readPassport(pub, REGISTRY, serialHash)
  if (before.exists && before.brand.toLowerCase() !== wallet_) throw new HttpError(403, 'NOT_ISSUING_BRAND', 'This passport was issued by a different brand wallet.')
  const { p, brand, prevStatus } = await syncPassport(req, serialHash, { serialDisplay, txHash })
  if (p.isRevoked && prevStatus !== undefined && prevStatus !== 7) {
    await recordEvent(req, serialHash, brand, 'PASSPORT_REVOKED', 'WARNING', { txHash, verdict: 7 })
  }
  send(res, prevStatus === undefined ? 201 : 200, { ok: true, serialHash, statusCode: p.verdict, verdict: VERDICT_NAMES[p.verdict] })
}

async function listPassports(req, res) {
  const wallet_ = await brandAuth(req)
  const passports = await q(
    `SELECT serial_hash, serial_display, product_name, status_code, owner_display_label, failed_attempts, transfer_count,
            deweb_url, tx_hash_issue, warranty_expires_at, issued_at, claimed_at
     FROM passports_index WHERE brand_wallet = $1 ORDER BY issued_at DESC LIMIT 200`,
    [wallet_],
  )
  send(res, 200, { ok: true, passports })
}

async function radar(req, res, url) {
  const wallet_ = await brandAuth(req)
  const severity = ['INFO', 'WARNING', 'CRITICAL'].includes(url.searchParams.get('severity')) ? url.searchParams.get('severity') : null
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit')) || 50))
  const [summary] = await q(
    `SELECT
       (SELECT COUNT(*)::int FROM passports_index WHERE brand_wallet = $1) AS "totalIssued",
       (SELECT COUNT(*)::int FROM passports_index WHERE brand_wallet = $1 AND claimed_at IS NOT NULL) AS "totalClaimed",
       (SELECT COUNT(*)::int FROM radar_events WHERE brand_wallet = $1 AND event_type = 'SCAN_VIEW' AND created_at >= NOW() - INTERVAL '24 hours') AS "totalScans24h",
       (SELECT COUNT(*)::int FROM radar_events WHERE brand_wallet = $1 AND severity = 'CRITICAL') AS "activeCloneAlerts"`,
    [wallet_],
  )
  const events = await q(
    `SELECT e.id::int AS id, e.serial_hash, p.serial_display, e.event_type, e.severity, e.verdict_code, e.country_code, e.city_approx, e.tx_hash, e.created_at
     FROM radar_events e JOIN passports_index p USING (serial_hash)
     WHERE e.brand_wallet = $1 AND ($2::text IS NULL OR e.severity = $2)
     ORDER BY e.id DESC LIMIT $3`,
    [wallet_, severity, limit],
  )
  send(res, 200, { ok: true, summary, events })
}

// Same-origin JSON-RPC passthrough so phones on the LAN (and wallets) can reach the chain the server uses.
// Allowlisted: reads + raw tx submission only — never node admin/cheat methods. Anything else gets the
// standard -32601 "method not found" so clients (viem, wallets) fall back the way they would on a real node.
const RPC_METHODS = new Set([
  'eth_chainId', 'net_version', 'web3_clientVersion', 'eth_syncing', 'eth_blockNumber', 'eth_call', 'eth_getBalance', 'eth_getCode',
  'eth_getStorageAt', 'eth_getTransactionCount', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber',
  'eth_getBlockByHash', 'eth_getLogs', 'eth_estimateGas', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'eth_sendRawTransaction',
])
async function rpcProxy(req, res) {
  await rateLimit(`rpc:${clientIp(req)}`, 600, 60)
  let calls
  try { calls = JSON.parse(await readBody(req, 256 * 1024)) } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(400, 'BAD_JSON', 'Invalid JSON-RPC payload.')
  }
  const batch = Array.isArray(calls)
  const list = batch ? calls : [calls]
  const allowed = list.filter((c) => RPC_METHODS.has(c?.method))
  let results = []
  if (allowed.length) {
    const upstream = await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(batch ? allowed : allowed[0]) })
    results = [await upstream.json()].flat()
  }
  const out = list.map((c) => (RPC_METHODS.has(c?.method)
    ? results.find((r) => r.id === c.id) ?? { jsonrpc: '2.0', id: c.id ?? null, error: { code: -32603, message: 'No response from upstream' } }
    : { jsonrpc: '2.0', id: c?.id ?? null, error: { code: -32601, message: 'Method not found' } }))
  send(res, 200, batch ? out : out[0], { 'access-control-allow-origin': '*' })
}

async function page(req, res, name) {
  const htmlText = await readFile(new URL(`./dist/${name}.html`, import.meta.url), 'utf8')
  const cfg = JSON.stringify(publicConfig(req)).replace(/</g, '\\u003c')
  send(res, 200, htmlText.replace('/*ETCH_CFG*/null', () => cfg), { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
}

// --- Router -----------------------------------------------------------------------------------
const api = {
  'GET /health': health,
  'POST /auth/nonce': authNonce,
  'POST /auth/verify': authVerify,
  'POST /passports/claim': claim,
  'POST /passports/transfer': transfer,
  'POST /radar/telemetry': telemetry,
  'POST /brand/objects': uploadObject,
  'POST /brand/passports/index': indexPassport,
  'GET /brand/passports': listPassports,
  'GET /brand/radar': radar,
}
const pages = { '/': 'landing', '/studio': 'studio', '/claim': 'claim', '/p': 'passport' }

export async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = url.pathname.replace(/(.)\/$/, '$1')
    if (req.method === 'OPTIONS') {
      return send(res, 204, null, { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST' })
    }
    if (path.startsWith('/api/v1/')) {
      const fn = api[`${req.method} ${path.slice(7)}`]
      if (!fn) throw new HttpError(404, 'NOT_FOUND', 'Unknown endpoint.')
      return await fn(req, res, url)
    }
    const object = /^\/v1\/objects\/([a-f0-9]{64})$/.exec(path)
    if (object && req.method === 'GET') return await getObject(req, res, object[1])
    if (path === '/rpc' && req.method === 'POST') return await rpcProxy(req, res)
    if (pages[path] && req.method === 'GET') return await page(req, res, pages[path])
    throw new HttpError(404, 'NOT_FOUND', 'Not found.')
  } catch (e) {
    if (res.headersSent) return res.end()
    if (e instanceof HttpError) {
      const retry = e.extra.retryAfterSeconds
      return send(res, e.status, errorBody(e.code, e.message, e.extra), retry ? { 'retry-after': String(retry) } : {})
    }
    console.error(e)
    send(res, 500, errorBody('INTERNAL_ERROR', 'Unexpected server error.'))
  }
}

export const server = http.createServer(handler)
const PORT = Number(env.PORT ?? 3000)
server.listen(PORT, env.HOST ?? '0.0.0.0', () => {
  console.log(`Etch listening on http://localhost:${PORT}  (chain ${chainId}, registry ${REGISTRY}, relayer ${relayer.address})`)
})
