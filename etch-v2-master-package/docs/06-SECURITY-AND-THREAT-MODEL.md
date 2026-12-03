# 06 — Security Architecture, Cryptography & STRIDE Threat Model

## 1. Security Design Principles
1. **Zero Custody of Consumer Secrets:** Neither the X Layer blockchain nor Etch's off-chain servers ever see or store a consumer's raw `transferSecret` (Recovery Code). Even a full compromise of Etch's API server cannot steal ownership of claimed physical goods.
2. **Zero Retention of Raw PINs:** Raw 8-character PINs exist only in the brand's local browser during PDF generation and on the physical sealed certificate card. On-chain storage holds only salted `keccak256` commitments.
3. **Verifiable Client Execution:** The Mobile Passport runs inside **X Layer DeWEB (`TapeKit`)**, eliminating DNS hijacking, compromised web servers, and malicious JavaScript injection.
4. **Defense-in-Depth Against Gas Draining:** Gasless relayer endpoints combine off-chain IP/serial sliding-window rate limits with on-chain brute-force locks (`failedClaimAttempts >= 3`).

---

## 2. Cryptographic Primitives & Keyspace Math

### 2.1 One-Time Sealed PIN (`pinRaw`)
* **Alphabet:** Exact 32-character unambiguous uppercase alphanumeric alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ` — 8 digits + 24 letters; excludes visually confusing characters `0`, `O`, `1`, and `I` to eliminate reading mistakes on printed cardstock).
* **Format:** `XXXX-XXXX` (8 characters, normalized by stripping hyphens and uppercasing before hashing).
* **Keyspace:** $32^8 = 1,099,511,627,776$ ($\approx 1.10 \times 10^{12}$ combinations, **40 bits of entropy**).
* **On-Chain Commitment:**
  `pinHash = keccak256(abi.encodePacked(serialHash, normalizedPinRaw, salt32))`
  where `salt32` is a freshly generated cryptographically secure 256-bit random value (`crypto.getRandomValues(new Uint8Array(32))`) stored alongside the passport. This defeats all precomputed rainbow tables and cross-item PIN correlation.

### 2.2 Consumer Ownership Commitment (`ownerCommitment`)
* **Problem:** Everyday buyers have no crypto wallet, yet we must guarantee that Etch's Relayer cannot hijack their passport or forge a resale transfer.
* **Solution:**
  1. When claiming, the buyer's browser generates a 16-character high-entropy Recovery Transfer Code (`ET-XXXX-XXXX-XXXX-XXXX`, 80 bits of entropy).
  2. The browser computes `ownerCommitment = keccak256(abi.encodePacked(serialHash, transferSecret))`.
  3. Only `ownerCommitment` is transmitted to the Relayer and stored on X Layer.
  4. For a future secondary sale, the legitimate owner reveals `currentTransferSecret` alongside a fresh `nextOwnerCommitment` generated for the new buyer. The smart contract verifies `keccak256(serialHash, currentTransferSecret) == p.ownerCommitment` atomically and rotates the commitment in one transaction.

### 2.3 Content Integrity Verification
* **DeWEB Page Integrity:** Every file in `apps/passport-deweb` is verified by `TapeKit` against its on-chain SHA-256 hash prior to browser execution.
* **TapeRelay Media Integrity:** Every media asset listed in `manifest.json` includes its exact `sha256` digest; the client hashes downloaded TapeRelay chunks via Web Crypto API (`crypto.subtle.digest('SHA-256', buffer)`) and rejects tampered chunks.

---

## 3. Comprehensive STRIDE Threat Model

| Category | Specific Threat | Severity | Concrete Mitigation |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Counterfeiter creates a lookalike Web2 site (`etch-verify.xyz`) and prints QR codes pointing to it. | High | Educate buyers on the printed card & UI to confirm the verified `tapekit.org` / `tape://` DeWEB seal and X Layer Explorer link. All real brands link their official DeWEB Container URL on their website/social bio. |
| **Spoofing** | Attacker impersonates an artisan brand to register fake passports. | High | `onlyActiveBrand` + brand verification registry. Each passport's `serialHash = keccak256(brandWallet, serialId)` namespaces serials cryptographically to the issuing wallet so an imposter can never collide with or overwrite a genuine brand's serials. |
| **Tampering** | Attacker modifies a product photo on a storage node to swap a real gemstone photo with a cheaper one. | Medium | `manifest.json` contains exact SHA-256 hashes of every image/video, and the `tapeRelayManifest` ID itself is content-addressed and stored immutably on X Layer. |
| **Repudiation** | A reseller denies having sold or transferred a counterfeit/revoked item. | Medium | Every issuance, first claim, clone attempt, transfer, and revocation emits an immutable timestamped X Layer event (`PassportIssued`, `PassportClaimed`, `OwnershipTransferred`, `AnomalyDetected`, `PassportRevoked`). |
| **Information Disclosure** | Attacker inspects X Layer mempool during `claimPassport()` to steal `_pinRaw` and front-run the claim. | High | `claimPassport()` is protected by `onlyRelayer` (gasless path) so external mempool bots cannot call it directly. For optional wallet-direct claims in future versions, use a 2-step commit-reveal scheme. |
| **Information Disclosure** | Privacy leak of consumer IP addresses in Brand Radar telemetry. | Medium | Backend never writes raw IP addresses to PostgreSQL. Only `SHA-256(ip + rotatingDailySalt)` and coarse `country_code` / `city_approx` headers are stored. |
| **Denial of Service** | Bot spams `/v1/passports/claim` with wrong PINs to drain Relayer OKB balance or intentionally trigger brute-force locks on legitimate items. | High | Multi-layered defense: (1) Edge rate limit: max 3 claim attempts per 15 min per `hash(IP + serialHash)`; (2) Turnstile / Proof-of-Work micro-challenge on API; (3) On-chain lock after 3 failures prevents infinite gas burn; (4) Brand retains ability to reset failed attempts for a verified customer via `resetFailedAttempts()` (post-hackathon / admin helper). |
| **Elevation of Privilege** | Compromised Relayer private key tries to register brands, issue fake passports, or revoke legitimate items. | Critical | Strict role separation in `EtchRegistry.sol`: `relayer` can ONLY invoke `claimPassport()` and `transferOwnership()` (both gated by cryptographic hashes the Relayer does NOT possess). The Relayer cannot issue, modify metadata, or revoke passports. |

---

## 4. Smart Contract Security Audit Checklist (Pre-Mainnet)

- [ ] **Compiler Version:** Pinned pragma `^0.8.24` (native overflow/underflow checks).
- [ ] **Checks-Effects-Interactions (CEI):** All state updates (`isClaimed`, `ownerCommitment`, `failedClaimAttempts`) occur strictly before any external calls or return paths.
- [ ] **Access Control:** Verify `onlyOwner`, `onlyRelayer`, and `onlyActiveBrand` modifiers on every write function; verify `revokePassport` checks `p.brand == msg.sender`.
- [ ] **Zero-Address Checks:** Constructor and setter functions reject `address(0)` for `owner` and `relayer`.
- [ ] **Unbounded Loop Prevention:** `provenanceHistory` grows linearly per resale (typically 1–10 items); never iterate over `provenanceHistory` inside any state-changing function.
- [ ] **Secret Hygiene:** Confirm `RELAYER_PRIVATE_KEY` is stored exclusively in Vercel/server encrypted environment secrets and never prefixed with `NEXT_PUBLIC_`.
- [ ] **Fee Withdrawal Safety:** `withdrawFees()` uses low-level `.call{value: bal}("")` restricted strictly to `onlyOwner`.

---

## 5. Incident Response Runbook
1. **Relayer Key Suspected Leaked:** Immediately call `setRelayer(newSecureRelayerAddress)` from the cold `owner` wallet on X Layer. Rotate `RELAYER_PRIVATE_KEY` in hosting environment and redeploy. Zero issued passports or owner secrets are compromised.
2. **Anomalous Gas Spike Detected:** Trigger API maintenance mode (`RELAYER_ENABLED=false`) via environment flag. DeWEB verification remains 100% online; consumers see graceful retry banner.
3. **Physical Batch Stolen Prior to Retail:** Brand logs into Issuer Studio and invokes `revokePassport(serialHash, "BATCH_STOLEN_IN_TRANSIT")` for affected serials. All stolen units immediately display `REVOKED_VOID` (`111`) upon scan.
