# 08 — Database Schema, On-Chain Storage & TapeRelay Data Model

## 1. Data Ownership Boundaries

| Data Domain | Source of Truth | Storage Location | Survives Server Shutdown? |
| :--- | :--- | :--- | :--- |
| Product Authenticity, Serial Hash, PIN Hash, Salt, Claim Status, Warranty, Provenance Chain, Anomaly Count | **On-Chain (Immutable)** | X Layer Mainnet (`EtchRegistry.sol`) | **YES (100%)** |
| Verification Rules & Verdict Logic | **On-Chain (Deterministic)** | TapeOut Circuit (`EtchVerifyGate`) | **YES (100%)** |
| High-Res Macro Photos, Craftsmanship Video, Metadata Manifest | **Decentralized Content-Addressed** | TapeRelay (X Layer Mainnet Nodes) | **YES (100%)** |
| Mobile Verification UI | **On-Chain Static App** | X Layer DeWEB (`TapeKit` Container) | **YES (100%)** |
| Brand Radar Feed, Geo-Scan Telemetry, Relayer Rate Limits | **Operational Cache** | PostgreSQL (Supabase / Neon) | No (non-critical SaaS add-on) |

---

## 2. On-Chain Storage Layout & Gas Packing (`EtchRegistry.sol`)

To keep X Layer issuance and claim costs well below `$0.001`:
* The `Passport` struct packs all fixed-size temporal and status fields (`uint64 manufacturedAt`, `uint64 warrantyExpiresAt`, `uint64 claimedAt`, `uint16 transferCount`, `uint8 failedClaimAttempts`, `bool isClaimed`, `bool isRevoked`) tightly into **just 2 EVM storage slots** (total 224 + 32 = 256 bits across slots!).
* Heavy descriptive text (craftsmanship notes, multi-photo captions, edition specs) is stored off-contract inside TapeRelay's `manifest.json` while keeping only the minimal human-readable title, material summary, and `tapeRelayManifest` pointer on-chain.
* All anomaly monitoring feeds rely on **indexed Solidity Events** (`AnomalyDetected(bytes32 indexed serialHash, address indexed brand, ...)`), which cost a fraction of storage writes while remaining permanently verifiable in X Layer logs.

---

## 3. PostgreSQL Schema Overview (See `database/schema.sql`)

### Tables
1. **`brands`**: Caches brand display profile, origin location, and bound ERC-6551 Circuit Container address synced from `BrandRegistered`.
2. **`passports_index`**: Indexed mirror of issued passports (`serial_hash` PK, `serial_display`, `brand_wallet`, `product_name`, `tape_relay_manifest`, `deweb_url`, `status_code`, `tx_hash_issue`, `issued_at`, `claimed_at`, `failed_attempts`).
3. **`radar_events`**: Append-only chronological telemetry & security alert log powering the **Brand Anti-Counterfeit Radar** (`event_type`, `severity`, `country_code`, `city_approx`, `ip_hash`, `user_agent_short`, `tx_hash`, `created_at`).
4. **`relayer_rate_limits`**: Sliding-window abuse protection per `SHA-256(ip + serial_hash)`.
5. **`auth_nonces`**: Single-use expiring nonces for Brand SIWE login.

### Materialized / SQL Views
* **`v_brand_radar_summary`**: Instant aggregated KPIs per brand (`total_issued`, `total_claimed`, `critical_alerts`, `scans_last_24h`, `last_alert_at`) for the Brand Radar header bar.

### Synchronization Architecture (Hybrid Push + Pull)
* **Fast Path (Zero Demo Latency):** Whenever Issuer Studio mints a passport or the Relayer executes `claimPassport()` / `transferOwnership()`, the API immediately upserts the confirmed receipt into PostgreSQL—guaranteeing `< 2 seconds` end-to-end appearance on the laptop Brand Radar during the live video demo.
* **Reconciliation Path:** A lightweight cron/script (`scripts/sync-xlayer-events.ts`) periodically queries `eth_getLogs` from the last synced block on X Layer to capture any direct on-chain transactions (such as `revokePassport()` or direct wallet interactions) so PostgreSQL never drifts from chain state.

---

## 4. TapeRelay Manifest Data Schema

Every issued physical artifact produces one immutable JSON manifest uploaded to TapeRelay (full JSON Schema in `database/taperelay-manifest.schema.json`). Key invariants:
* Every media entry MUST specify `role` (`hero_macro` | `detail_hallmark` | `craftsmanship_clip` | `certificate_pdf`), `mimeType`, `relayKey`, `byteLength`, and `sha256`.
* Client verifier validates `sha256` of every fetched asset before rendering it into the DOM, displaying a verified `MEDIA SHA-256 MATCH` indicator in the technical proof drawer.
