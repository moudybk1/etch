// End-to-end check of the relayer + radar API against a throwaway anvil chain and in-memory DB.
// Run: node test/e2e.mjs   (fails loudly if any claim / clone-trap / transfer / auth rule breaks)
// npm run test:fork: same checks on a local fork of X Layer mainnet, against a freshly taped-out EtchVerifyGate
// on the live TapeOut processor, the real deploy script, and a DeWEB publish into the circuit's container.
import assert from 'node:assert/strict'
import { randomUUID, createHash } from 'node:crypto'
import { createPublicClient, createWalletClient, http, toHex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { foundry } from 'viem/chains'
import { createSiweMessage } from 'viem/siwe'
import { KEYS, startLocalChain } from '../scripts/chain.mjs'
import { commitmentOf, newPin, newRecoveryCode, pinHashOf, registryAbi, serialHashOf } from '../web/src/etch.js'

const PORT = 3999
const chain = await startLocalChain({ port: 8546, fork: process.env.E2E_FORK_URL })
Object.assign(process.env, {
  RPC_URL: chain.rpcUrl, REGISTRY_ADDRESS: chain.registry, RELAYER_PRIVATE_KEY: KEYS.relayer,
  JWT_SECRET: 'test', IP_HASH_SALT: 'test', PGLITE_DIR: 'memory://', PORT: String(PORT),
  RATE_LIMIT_SERIAL: '8', RATE_LIMIT_IP: '100',
})
const { server } = await import('../server.mjs')
const { closeDb } = await import('../db.mjs')

const base = `http://localhost:${PORT}`
const brand = privateKeyToAccount(KEYS.brand)
const pub = createPublicClient({ chain: foundry, transport: http(chain.rpcUrl) })
const wallet = createWalletClient({ account: brand, chain: foundry, transport: http(chain.rpcUrl) })
const tx = async (functionName, args) => pub.waitForTransactionReceipt({ hash: await wallet.writeContract({ address: chain.registry, abi: registryAbi, functionName, args }) })

let token
const api = async (method, path, body, headers = {}) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body instanceof Uint8Array ? body : body && JSON.stringify(body),
  })
  return { status: res.status, body: res.status === 204 ? null : await res.json() }
}
const step = (name) => console.log('  ✓', name)

try {
  // --- health ---
  const health = await api('GET', '/health')
  assert.equal(health.status, 200)
  assert.equal(health.body.relayerStatus, 'HEALTHY')
  if (chain.circuitId) {
    assert.equal(health.body.tapeOutProcessor.toLowerCase(), chain.processor.toLowerCase())
    assert.equal(health.body.verifyCircuitId, chain.circuitId)
  }
  step(chain.circuitId ? `health (live TapeOut processor, circuit #${chain.circuitId})` : 'health')

  // --- brand auth (SIWE) ---
  assert.equal((await api('GET', '/brand/radar')).status, 401)
  const { nonce } = (await api('POST', '/auth/nonce')).body
  const message = createSiweMessage({ address: brand.address, chainId: 31337, domain: `localhost:${PORT}`, nonce, uri: base, version: '1' })
  const signature = await brand.signMessage({ message })
  const wrongSig = await privateKeyToAccount(KEYS.deployer).signMessage({ message })
  assert.equal((await api('POST', '/auth/verify', { message, signature: wrongSig })).status, 401)
  const verified = await api('POST', '/auth/verify', { message, signature })
  assert.equal(verified.status, 201)
  assert.equal((await api('POST', '/auth/verify', { message, signature })).status, 401, 'nonce is single-use')
  token = verified.body.token
  step('SIWE sign-in, bad signature and nonce replay rejected')

  // --- media upload requires a registered brand, then is content-addressed ---
  const photo = new Uint8Array(2048).fill(7)
  assert.equal((await api('POST', '/brand/objects', photo)).status, 403)
  await tx('registerBrand', ['Atelier Perak Nusantara', 'Kotagede, Yogyakarta', '0x0000000000000000000000000000000000000000'])
  const up = await api('POST', '/brand/objects', photo)
  assert.equal(up.status, 201)
  assert.equal(up.body.sha256, createHash('sha256').update(photo).digest('hex'))
  const got = await fetch(`${base}/v1/objects/${up.body.sha256}`)
  assert.equal(got.headers.get('content-type'), 'application/octet-stream')
  assert.deepEqual(new Uint8Array(await got.arrayBuffer()), photo)
  step('object upload + verified read at /v1/objects/<sha256>')

  // --- issue two passports on-chain, index them ---
  const issue = async (serialId) => {
    const serialHash = serialHashOf(brand.address, serialId)
    const pin = newPin()
    const salt = toHex(crypto.getRandomValues(new Uint8Array(32)))
    const receipt = await tx('issuePassport', [serialHash, 'Signet Ring', '925 Silver', up.body.sha256, pinHashOf(serialHash, pin, salt), salt, 1764288000n, 63072000n])
    const indexed = await api('POST', '/brand/passports/index', { serialHash, serialDisplay: serialId, txHash: receipt.transactionHash })
    assert.equal(indexed.status, 201)
    return { serialHash, pin }
  }
  const a = await issue('KTG-SLV-2026-0042')
  const b = await issue('KTG-SLV-2026-0043')
  step('issue + index')

  const claim = (serialHash, pinRaw, secret, key = randomUUID()) =>
    api('POST', '/passports/claim', { serialHash, pinRaw, ownerDisplayLabel: 'A. Wijaya', newOwnerCommitment: commitmentOf(serialHash, secret) }, { 'x-idempotency-key': key })

  // --- validation ---
  assert.equal((await claim(a.serialHash, 'short', 'x')).status, 400)
  assert.equal((await claim('0x' + '11'.repeat(32), a.pin, 'x')).status, 404)
  assert.equal((await api('POST', '/passports/claim', { serialHash: a.serialHash, pinRaw: a.pin, newOwnerCommitment: a.serialHash })).status, 400, 'idempotency key required')
  step('claim validation (bad PIN format, unknown serial, missing idempotency key)')

  // --- wrong PIN → 403, then valid claim (lowercase, hyphenated) → 200, replay is idempotent ---
  const wrongPin = a.pin[0] === '2' ? '3' + a.pin.slice(1) : '2' + a.pin.slice(1)
  const wrong = await claim(a.serialHash, wrongPin, 'x')
  assert.equal(wrong.status, 403)
  assert.equal(wrong.body.error.code, 'WRONG_PIN')
  assert.equal(wrong.body.error.attempts, 1)

  const secret1 = newRecoveryCode()
  const key = randomUUID()
  const typed = (a.pin.slice(0, 4) + '-' + a.pin.slice(4)).toLowerCase()
  const ok = await claim(a.serialHash, typed, secret1, key)
  assert.equal(ok.status, 200)
  assert.equal(ok.body.code, 'CLAIM_APPROVED')
  const replay = await claim(a.serialHash, typed, secret1, key)
  assert.deepEqual(replay, ok, 'same idempotency key replays the stored response, no second tx')
  step('wrong PIN 403 → valid claim 200 → idempotent replay')

  // --- clone trap: any further claim on a claimed passport → 409 ---
  const clone = await claim(a.serialHash, a.pin, 'attacker')
  assert.equal(clone.status, 409)
  assert.equal(clone.body.error.code, 'CLONE_ALERT_DUPLICATE')
  assert.equal(clone.body.error.verdictCode, 4)
  step('clone trap 409 CLONE_ALERT_DUPLICATE')

  // --- brute force on the second passport: 3 wrong PINs lock it, even the right PIN is then refused ---
  const bad = b.pin[0] === '2' ? '3' + b.pin.slice(1) : '2' + b.pin.slice(1)
  assert.equal((await claim(b.serialHash, bad, 'x')).body.error.code, 'WRONG_PIN')
  assert.equal((await claim(b.serialHash, bad, 'x')).body.error.code, 'WRONG_PIN')
  const locked = await claim(b.serialHash, bad, 'x')
  assert.equal(locked.status, 409)
  assert.equal(locked.body.error.code, 'CLONE_ALERT_BRUTEFORCE')
  assert.equal((await claim(b.serialHash, b.pin, 'x')).body.error.code, 'CLONE_ALERT_BRUTEFORCE')
  step('brute-force lock after 3 wrong PINs')

  // --- resale transfer: wrong code 403 (no tx), right code 200 and rotates the commitment ---
  const transfer = (secret, next) =>
    api('POST', '/passports/transfer', { serialHash: a.serialHash, currentTransferSecret: secret, nextOwnerCommitment: commitmentOf(a.serialHash, next), nextOwnerDisplayLabel: 'D. Santoso' }, { 'x-idempotency-key': randomUUID() })
  const secret2 = newRecoveryCode()
  assert.equal((await transfer(newRecoveryCode(), secret2)).body.error.code, 'INVALID_OWNER_SECRET')
  const moved = await transfer(secret1.replaceAll('-', '').toLowerCase(), secret2) // typed sloppily on purpose
  assert.equal(moved.status, 200)
  assert.equal(moved.body.newOwnerLabel, 'D. Santoso')
  assert.equal(moved.body.transferCount, 1)
  assert.equal((await transfer(secret1, newRecoveryCode())).status, 403, 'old recovery code is dead after transfer')
  step('resale transfer + old code invalidated')

  // --- telemetry + radar feed ---
  assert.equal((await api('POST', '/radar/telemetry', { serialHash: a.serialHash, clientSurface: 'DEWEB_MOBILE', verdictObserved: 2 })).status, 204)
  await tx('revokePassport', [b.serialHash, 'STOLEN'])
  assert.equal((await api('POST', '/brand/passports/index', { serialHash: b.serialHash })).body.statusCode, 7)
  assert.equal((await claim(b.serialHash, b.pin, 'x')).body.error.code, 'PASSPORT_REVOKED')

  const feed = (await api('GET', '/brand/radar')).body
  assert.deepEqual(feed.summary, { totalIssued: 2, totalClaimed: 1, totalScans24h: 1, activeCloneAlerts: 3 })
  const types = feed.events.map((e) => e.event_type)
  for (const t of ['WRONG_PIN', 'CLAIM_SUCCESS', 'DUPLICATE_CLAIM', 'BRUTEFORCE_LOCKED', 'OWNERSHIP_TRANSFER', 'SCAN_VIEW', 'PASSPORT_REVOKED']) assert.ok(types.includes(t), `radar has ${t}`)
  assert.equal(feed.events.find((e) => e.event_type === 'DUPLICATE_CLAIM').serial_display, 'KTG-SLV-2026-0042')
  assert.equal((await api('GET', '/brand/radar?severity=CRITICAL')).body.events.length, 3)
  assert.equal((await api('GET', '/brand/passports')).body.passports.length, 2)
  step('telemetry, revocation, radar summary + feed')

  // --- relayer rate limit (8 per serial in this run; passport A has used 7 counted calls) ---
  const statuses = []
  for (let i = 0; i < 3; i++) statuses.push((await claim(a.serialHash, a.pin, 'x')).status)
  assert.ok(statuses.includes(429), `rate limit kicks in, got ${statuses}`)
  step('relayer rate limit 429')

  // --- RPC proxy only forwards allowlisted methods ---
  const rpc = (method) => fetch(`${base}/rpc`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [] }) })
  assert.equal((await (await rpc('eth_chainId')).json()).result, '0x7a69')
  assert.equal((await (await rpc('anvil_setBalance')).json()).error.code, -32601)
  step('rpc proxy allowlist')

  // --- fork only: the passport goes on-chain into the circuit's own DeWEB container ---
  if (chain.circuitId) {
    const { execFileSync } = await import('node:child_process')
    const root = new URL('..', import.meta.url).pathname
    const env = { ...chain.env, REGISTRY_ADDRESS: chain.registry, PUBLIC_RPC_URL: 'https://rpc.xlayer.tech', RELAY_NODES: base, PUBLIC_BASE_URL: base, CHAIN_ID: '196' }
    execFileSync('node', ['build.mjs', '--deweb'], { cwd: root, env })
    const out = execFileSync('node', ['scripts/publish-deweb.mjs', '--yes'], { cwd: root, env, encoding: 'utf8' })
    assert.match(out, /Live: https:\/\/\d+-2-\d+\.tapekit\.org\//) // executeSitePublish reads every byte back before this
    step('DeWEB publish: container opened, index.html written to SiteRegistry and read back')
  }

  console.log('\nALL E2E CHECKS PASSED')
} finally {
  server.close()
  await closeDb()
  chain.stop()
}
