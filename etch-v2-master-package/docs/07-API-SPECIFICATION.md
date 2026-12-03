# 07 — REST API & Gasless Relayer Specification

**Base URL:** `https://studio.etch.app/api/v1`  
**Formal Schema:** See `api/openapi.yaml` (OpenAPI 3.1.0).  
**Content-Type:** `application/json; charset=utf-8`

---

## 1. Authentication & Security Headers

| Endpoint Group | Authentication Mechanism | Rate Limit Policy |
| :--- | :--- | :--- |
| **Public Health** (`/health`) | None | 60 req / min / IP |
| **Consumer Gasless Endpoints** (`/passports/claim`, `/passports/transfer`) | Stateless + `X-Idempotency-Key` (UUID v4) + optional Turnstile token | **3 req / 15 min** per `hash(IP + serialHash)`; max 15 req / hr / IP |
| **Passive Scan Telemetry** (`/radar/telemetry`) | None (fire-and-forget beacon) | 30 req / min / IP |
| **Brand Studio & Radar** (`/brand/*`) | **SIWE (Sign-In With Ethereum)** Bearer JWT signed by brand's X Layer wallet (`Authorization: Bearer <jwt>`) | 120 req / min / wallet |

---

## 2. Standard Error Envelope

All non-2xx responses conform to a deterministic error schema:
```json
{
  "ok": false,
  "error": {
    "code": "CLONE_ALERT_DUPLICATE",
    "message": "This passport was already claimed. Duplicate claim attempt logged on X Layer.",
    "verdictCode": 4,
    "txHash": "0x33a1...09fe",
    "retryAfterSeconds": null
  }
}
```

### Canonical HTTP Status Codes
* `200 OK` — Action succeeded (verification, valid claim, valid transfer, data fetch).
* `201 Created` — New passport indexed or SIWE session created.
* `400 Bad Request` — Malformed `serialHash`, invalid PIN format, missing required field.
* `401 Unauthorized` — Missing, expired, or invalid SIWE Bearer token.
* `403 Forbidden` — Wrong PIN (`WRONG_PIN`), invalid transfer secret (`INVALID_OWNER_SECRET`), or revoked passport (`PASSPORT_REVOKED`).
* `404 Not Found` — `serialHash` does not exist on X Layer.
* `409 Conflict` — Clone Trap triggered (`CLONE_ALERT_DUPLICATE` or `CLONE_ALERT_BRUTEFORCE`).
* `429 Too Many Requests` — Relayer rate limit exceeded (`Retry-After` header included).
* `503 Service Unavailable` — X Layer RPC unreachable or Relayer OKB balance below safety threshold.

---

## 3. Endpoint Reference

### 3.1 `GET /v1/health`
Monitors API uptime, database connectivity, X Layer RPC block height, and Relayer OKB gas balance.
* **Response `200 OK`:**
```json
{
  "ok": true,
  "network": "xlayer-mainnet",
  "chainId": 196,
  "latestBlock": 18422910,
  "registryContract": "0x...",
  "tapeOutProcessor": "0x...",
  "verifyCircuitId": 42,
  "relayerAddress": "0x...",
  "relayerBalanceOkb": "0.4821",
  "relayerStatus": "HEALTHY"
}
```

### 3.2 `POST /v1/auth/nonce` & `POST /v1/auth/verify` (SIWE Brand Auth)
1. `POST /v1/auth/nonce` returns `{ "nonce": "8f3c...9a12", "expiresAt": "..." }`.
2. Brand signs standard EIP-4361 SIWE message with OKX Wallet on Chain ID `196`.
3. `POST /v1/auth/verify` verifies signature via `viem.verifyMessage()`, issues a 24-hour HS256 JWT scoped to `walletAddress`.

### 3.3 `POST /v1/passports/claim` (Gasless Consumer First Claim)
Executes `EtchRegistry.claimPassport()` on X Layer on behalf of a zero-wallet buyer and logs the resulting state/anomaly to PostgreSQL immediately.
* **Headers:** `X-Idempotency-Key: <uuid-v4>`
* **Request Body:**
```json
{
  "serialHash": "0x8a4f9012e8b34d5f1c7a9012e8b34d5f1c7a9012e8b34d5f1c7a9012e8b3c91b",
  "pinRaw": "7K9M-2X4P",
  "ownerDisplayLabel": "A. Wijaya",
  "newOwnerCommitment": "0x55cd81aa...91aa"
}
```
* **Server Processing Steps:**
  1. Validate `serialHash` (32-byte hex), normalize `pinRaw` (`strip hyphens, uppercase, match /^[2-9A-HJ-NP-Z]{8}$/`), sanitize `ownerDisplayLabel` (max 40 printable ASCII/UTF-8 chars).
  2. Check `relayer_rate_limits` for `hash(ip + serialHash)`. Reject `429` if exceeded.
  3. Perform read-only check on X Layer (`passports(serialHash)`): reject `404` if brand is `address(0)`; reject `403` if `isRevoked`.
  4. Send signed `claimPassport(...)` tx to X Layer Mainnet and await 1 confirmation (~1–2s).
  5. Inspect emitted events (`PassportClaimed` vs. `AnomalyDetected`).
  6. Write event immediately into `radar_events` and update `passports_index.status_code`.
  7. Return `200` (`CLAIM_APPROVED`), `403` (`WRONG_PIN`), or `409` (`CLONE_ALERT_DUPLICATE` / `CLONE_ALERT_BRUTEFORCE`).

### 3.4 `POST /v1/passports/transfer` (Gasless Secondary Market Resale)
Executes `EtchRegistry.transferOwnership()` without forcing either seller or buyer to install a wallet.
* **Request Body:**
```json
{
  "serialHash": "0x8a4f...c91b",
  "currentTransferSecret": "ET-94F2-K8B1-X3M7",
  "nextOwnerCommitment": "0x77ef...44bc",
  "nextOwnerDisplayLabel": "D. Santoso"
}
```
* **Response `200 OK`:**
```json
{
  "ok": true,
  "txHash": "0xab12...ff01",
  "transferCount": 1,
  "newOwnerLabel": "D. Santoso",
  "explorerUrl": "https://www.oklink.com/xlayer/tx/0xab12...ff01"
}
```

### 3.5 `POST /v1/radar/telemetry` (Privacy-Preserving Scan Beacon)
Called asynchronously (non-blocking) when a buyer loads the Mobile Passport (or opens the claim gateway) so the brand sees real-time scan activity on Brand Radar.
* **Request Body:**
```json
{
  "serialHash": "0x8a4f...c91b",
  "clientSurface": "DEWEB_MOBILE",
  "verdictObserved": 1
}
```
* **Response:** `204 No Content`. (Server extracts coarse `CF-IPCountry` / `x-vercel-ip-city` headers and hashes IP with daily rotating salt.)

### 3.6 `POST /v1/brand/passports/index` (SIWE Protected)
Called by Issuer Studio immediately after `issuePassport()` confirms on X Layer so the passport appears instantaneously in Brand Studio & Radar without waiting for background block polling.

### 3.7 `GET /v1/brand/passports` (SIWE Protected)
Returns paginated list of all passports issued by the authenticated brand wallet with live status counts and quick links to DeWEB and OKLink.

### 3.8 `GET /v1/brand/radar` (SIWE Protected)
Returns summary counters (`totalIssued`, `totalClaimed`, `totalScans24h`, `activeCloneAlerts`) and chronological anomaly/scan feed. Supports `?severity=CRITICAL&limit=50` and lightweight 3-second polling for live demo responsiveness.
