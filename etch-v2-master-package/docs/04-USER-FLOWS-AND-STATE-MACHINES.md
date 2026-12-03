# 04 — User Flows, State Machines & Edge-Case Matrix

## 1. Passport Lifecycle State Machine

Every physical artifact registered in Etch follows a strict, deterministic finite state machine enforced jointly by `EtchRegistry.sol` and `EtchVerifyGate`:

```text
                                 [NOT_ISSUED]
                                 Verdict: 000
                                      |
                       issuePassport() by Active Brand
                                      v
                           [AUTHENTIC_UNCLAIMED]
                                 Verdict: 001
                        /             |                   wrong PIN (<3x)   /              |               \  revokePassport()
     (stays 001,      /      valid PIN entered         \  by Brand
      logs Anomaly)  /        via claimPassport()                           |                 v                  v
    wrong PIN (>=3x)|       [AUTHENTIC_CLAIMED]     [REVOKED_VOID]
           v        |     Verdict: 010 (Warranty)    Verdict: 111
  [CLONE_ALERT_     |     Verdict: 110 (Expired)    (Terminal State)
   BRUTEFORCE]      |         |          |
   Verdict: 101     |         |          | duplicate claim attempt
                    |         |          +---------------------------+
                    |  transferOwnership()                           v
                    |  (stays 010/110,                     [CLONE_ALERT_
                    |   transferCount++)                    DUPLICATE]
                    |                                      Verdict: 100
                    |                                      (Event Logged)
```

---

## 2. Detailed Step-by-Step User Flows

### Flow 1: Brand Registration & Container Binding
1. Brand founder opens `https://studio.etch.app`.
2. Clicks **Connect Wallet** (OKX Wallet recommended; MetaMask supported). Network auto-switches to X Layer Mainnet (`196`).
3. Signs SIWE message to establish authenticated studio session.
4. Enters **Brand Name** (e.g., *"Atelier Perak Nusantara"*), **Origin Location** (*"Kotagede, Yogyakarta"*), and **TapeOut Circuit Container Address** (pre-populated or linked via one-click container check).
5. Submits `registerBrand()` transaction on X Layer → confirmed in ~2 seconds → Issuer Studio unlocks.

### Flow 2: Single Product Issuance & Printable Certificate Generation
1. Brand clicks **Issue New Passport**.
2. Fills structured archival fields:
   * Product Title (e.g., *Hand-Forged 925 Sterling Filigree Signet Ring*)
   * Serial Number (`KTG-SLV-2026-0042`) & Edition (`1 of 10`)
   * Material Specification (`925 Sterling Silver, 14.2g, Natural Obsidian`)
   * Artisan Name & Manufacturing Date
   * Warranty Duration (`24 Months`)
3. Drops 2 macro photos (`<250 KB` WebP) and 1 craftsmanship video (`<3 MB` MP4).
4. **Client-Side Cryptography & Storage (Automatic):**
   * Browser computes `serialHash = keccak256(brandAddress, serialId)`.
   * Browser generates 8-char random PIN (`7K9M-2X4P`) using `crypto.getRandomValues()` + unambiguous 32-char Crockford alphabet (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`).
   * Browser generates 32-byte random `salt` and computes `pinHash = keccak256(serialHash, pinRaw, salt)`.
   * Browser computes SHA-256 of each media asset, builds `manifest.json`, and uploads chunks + manifest to **TapeRelay** (`0 gas`).
5. Brand clicks **Mint Immortal Passport** → signs `issuePassport()` transaction on X Layer (`<$0.001` gas).
6. Upon confirmation, Studio displays the **Print Certificate Modal** showing front QR card + back sealed PIN box. Brand clicks **Download Print PDF (85×120mm)** and confirms *"I have printed/saved the sealed PIN."* Browser purges `pinRaw` from memory.

### Flow 3: Zero-Wallet Consumer Verification (The 3-Second Magic Moment)
1. Buyer unboxes physical artifact and points native iPhone or Android camera at the front QR code on the 85×120mm cardstock certificate.
2. Phone opens the permanent **X Layer DeWEB URL** (`https://<container>.tapekit.org/#0x<serialHash>`) directly in Safari/Chrome.
3. TapeKit verifies the page's SHA-256 bundle hash locally.
4. App fetches passport struct + `verifyPassportStatus(serialHash)` from X Layer RPC and loads macro photography + craftsmanship clip from TapeRelay (0 gas, 0 wallet).
5. Buyer immediately sees the archival dossier:
   * Amber/Gold Status Stamp: `VERIFIED AUTHENTIC · UNCLAIMED | CIRCUIT VERDICT #001`
   * Brand name, origin, macro craftsmanship gallery, serial grid, and warranty period.
   * Prominent **Claim First Ownership** seal box at the bottom.

### Flow 4: Gasless First Claim & Self-Custodial Recovery Code
1. Buyer peels/scratches the seal on the back of the physical card revealing `7K9M-2X4P`.
2. Buyer enters `7K9M-2X4P` and optional display name (*"A. Wijaya"*) on the Mobile Passport page, then taps **Claim Ownership (0 Gas)**.
3. **Client-Side Self-Custodial Key Gen:**
   * Buyer's browser generates a random 12-char Recovery Transfer Code (`ET-94F2-K8B1-X3M7`).
   * Browser hashes it locally: `newOwnerCommitment = keccak256(serialHash, transferSecret)`.
   * Only `serialHash`, `pinRaw`, `ownerDisplayLabel`, and `newOwnerCommitment` are sent to `POST /v1/passports/claim`.
4. Relayer validates rate limits and submits `claimPassport()` to X Layer.
5. Smart contract verifies `pinHash`, sets `isClaimed = true`, records `INITIAL_RETAIL_CLAIM` in `provenanceHistory`, and emits `PassportClaimed`.
6. Buyer's screen transitions smoothly to Emerald Green Stamp: `VERIFIED AUTHENTIC · CLAIMED | CIRCUIT VERDICT #010`, and reveals the **One-Time Ownership Recovery Card** with copy/save instructions for future resale.

### Flow 5: The Clone Trap (Counterfeit Detection — Video Demo Climax)
* **Scenario A — Duplicate QR Scan & Claim Attempt:**
  1. Counterfeiter photocopies the front QR card from Product #0042 and ships it with a fake ring.
  2. Victim scans the fake card. Even before entering anything, the passport immediately displays: `ALREADY CLAIMED BY A. WIJAYA ON 06 DEC 2026`.
  3. Victim (or counterfeiter) taps *"Claim / Verify PIN"* and submits a PIN.
  4. `claimPassport()` detects `p.isClaimed == true`, increments `failedClaimAttempts`, emits `AnomalyDetected(serialHash, brand, 2, attempts, ts)`, and returns Verdict `4` (`CLONE_ALERT_DUPLICATE`).
  5. Mobile UI immediately displays the Crimson Alert Banner: **`COUNTERFEIT WARNING — DUPLICATE CLAIM ATTEMPT LOGGED ON X LAYER`**.
  6. Within 3 seconds, the brand's laptop running **Brand Anti-Counterfeit Radar** flashes a `CRITICAL` red row showing the exact product serial, location, timestamp, and X Layer tx link.
* **Scenario B — Guessing Random PINs (Brute-Force):**
  1. Counterfeiter copies an unclaimed QR and tries guessing random PINs.
  2. Attempts 1 & 2 log `AnomalyDetected(WRONG_PIN)` (`WARNING` on Brand Radar).
  3. Attempt 3 triggers `failedClaimAttempts == 3`, emits `AnomalyDetected(BRUTEFORCE_LOCKED)` (`CRITICAL`), and locks the circuit verdict to `5` (`CLONE_ALERT_BRUTEFORCE`).

### Flow 6: Secondary Market Resale Transfer
1. Original owner (*A. Wijaya*) sells the authentic ring to a collector (*D. Santoso*).
2. Owner opens the DeWEB Mobile Passport, taps **Transfer Ownership**, enters their saved `transferSecret` (`ET-94F2-K8B1-X3M7`), and enters the buyer's alias (*D. Santoso*).
3. System generates a fresh one-time `nextTransferSecret` for the buyer, computes `nextOwnerCommitment`, and submits `transferOwnership()` via Relayer.
4. On-chain `provenanceHistory` appends `A. Wijaya → D. Santoso (Secondary Resale)`. The old recovery code is permanently invalidated, and the buyer receives their new Recovery Code.

---

## 3. Edge-Case & Recovery Matrix

| Edge Case | Expected System Behavior |
| :--- | :--- |
| Buyer enters PIN in lowercase or without hyphen (`7k9m2x4p`) | Frontend normalizes input (`trim().toUpperCase()`, auto-formats `XXXX-XXXX`) before hashing/submitting so user typos never waste attempts. |
| Buyer double-taps "Claim Ownership" on slow mobile network | Button immediately enters `disabled / submitting` state with idempotency key; prevents accidental self-triggered `DUPLICATE_CLAIM` alert. |
| Brand tries to reuse an existing Serial Number | Contract reverts with `SERIAL_ALREADY_EXISTS`; Issuer Studio highlights serial field before tx submission via read check. |
| Buyer scans a valid passport whose warranty expired | Circuit returns Verdict `6` (`AUTHENTIC_EXPIRED_WARRANTY`). Item is STILL clearly shown as **Genuine / Authentic**, with only the warranty badge muted to *"Warranty Expired"* (never falsely flagged as counterfeit). |
| Brand revokes a stolen item | Contract sets `isRevoked = true`; Circuit overrides all other states (except non-existent) to Verdict `7` (`REVOKED_VOID`) with clear notice *"Certificate Voided by Issuing Brand."* |
| Mobile user opens DeWEB URL offline / flaky 3G | DeWEB HTML shell loads from Service Worker cache; clear retry button shown for X Layer RPC & TapeRelay fetch. |
