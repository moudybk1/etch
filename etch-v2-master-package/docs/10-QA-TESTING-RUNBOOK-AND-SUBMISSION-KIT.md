# 10 — QA Testing Matrix, Deployment Runbook, Demo Script & Submission Kit

## 1. Comprehensive 20-Case QA Test Matrix

| ID | Category | Test Scenario | Pass Criteria |
| :--- | :--- | :--- | :--- |
| **QA-01** | Contract | `forge test` — Brand registration & duplicate serial rejection | Reverts with `SERIAL_ALREADY_EXISTS` on duplicate; succeeds on unique serial. |
| **QA-02** | Contract | `forge test` — All 64 `EtchVerifyGate` input vectors | 64/64 exact matches against `circuit/test_vectors.json`. |
| **QA-03** | Resilience | **Zero-Server Survivability Test** — Stop Next.js API completely, open DeWEB URL on phone | Authenticity status, metadata, provenance, and TapeRelay photos STILL render 100%. |
| **QA-04** | Claim | Valid 8-char PIN entered in lowercase without hyphen (`7k9m2x4p`) | Normalized automatically; `PassportClaimed` emitted on X Layer; status becomes `010`. |
| **QA-05** | Security | Verify raw Recovery Transfer Code never appears in network payload | Browser DevTools confirms only 32-byte `newOwnerCommitment` hash is POSTed. |
| **QA-06** | Clone Trap | Claim attempt on already-claimed passport | Returns HTTP `409`, emits `AnomalyDetected(type=2)`, UI shows Crimson Clone Warning. |
| **QA-07** | Clone Trap | 3 consecutive wrong PIN attempts on unclaimed passport | Attempts 1–2 return `403` (`WARNING`); Attempt 3 locks verdict to `5` (`CRITICAL`). |
| **QA-08** | Brand Radar | Trigger QA-06 on phone while watching laptop Brand Radar | New `CRITICAL` row appears on laptop within 5 seconds with valid OKLink tx link. |
| **QA-09** | Transfer | Valid secondary resale transfer with saved Recovery Code | `transferCount` increments, `provenanceHistory` appends entry, old code rejected on retry. |
| **QA-10** | Revocation | Brand calls `revokePassport()` on an item | Next scan immediately displays `REVOKED_VOID` (`111`) regardless of prior claim state. |
| **QA-11** | DeWEB | Bundle size audit of `apps/passport-deweb/dist/index.html` | Single-file HTML `< 280 KB` uncompressed (`< 150 KB` gzipped), `0` external CDN calls. |
| **QA-12** | Mobile UX | Load DeWEB URL over 4G on iOS Safari & Android Chrome | Core verdict & hero macro photo visible in `< 3.0 seconds`; zero horizontal overflow at `375px`. |
| **QA-13** | TapeRelay | Verify SHA-256 check on fetched media chunks | Valid chunk renders cleanly; artificially corrupted test chunk triggers integrity warning. |
| **QA-14** | Print Prop | Scan physical 85×120mm printed card under room light at 15–25cm | Native camera detects QR in `< 1 second` without glare or manual zoom. |
| **QA-15** | Rate Limit | Fire 5 rapid claim requests from same IP for same serial | Request #4 returns `429 Too Many Requests` without spending Relayer OKB gas. |
| **QA-16** | Role Guard | Attempt calling `issuePassport()` or `revokePassport()` from Relayer key | Reverts strictly (`BRAND_NOT_REGISTERED` / `NOT_ISSUING_BRAND`). |
| **QA-17** | Expiry | Fast-forward block timestamp past `warrantyExpiresAt` in Foundry | Verdict transitions cleanly from `010` to `110` (`AUTHENTIC_EXPIRED_WARRANTY`). |
| **QA-18** | Studio UI | Brand connects wrong network (e.g., Ethereum Mainnet) | Studio prompts one-click switch to X Layer Mainnet (Chain ID `196`). |
| **QA-19** | Explorer | Click OKLink links inside Mobile Passport & Brand Radar | Opens verified contract / exact tx hash cleanly on X Layer OKLink Explorer. |
| **QA-20** | Judge Demo | Verify pre-seeded `JUDGE-TEST-01` (Unclaimed) and `JUDGE-CLONE-01` (Claimed) | Both URLs live, accurate, and documented with exact test PIN in submission form. |

---

## 2. Production Deployment Runbook (Step-by-Step)

1. **Circuit Tape-Out (X Layer Mainnet):**
   * Load `circuit/etch_verify_gate.blif` into TapeOut tooling, verify 64/64 vectors against `circuit/test_vectors.json`, tape out to X Layer Mainnet, record `TAPEOUT_PROCESSOR_ADDRESS` and `TAPEOUT_CIRCUIT_ID`.
2. **Smart Contract Deployment (Foundry):**
   ```bash
   cd contracts
   forge test -vvv
   forge script script/DeployXLayer.s.sol:DeployXLayer      --rpc-url https://rpc.xlayer.tech      --broadcast --verify
   ```
   Record `REGISTRY_CONTRACT_ADDRESS`.
3. **Database Initialization:**
   * Execute `database/schema.sql` in Supabase / Neon PostgreSQL.
4. **DeWEB Mobile Passport Build & Upload:**
   * Update `apps/passport-deweb/.env` with mainnet `REGISTRY_CONTRACT_ADDRESS`, `TAPEOUT_PROCESSOR_ADDRESS`, `TAPEOUT_CIRCUIT_ID`, and `RELAYER_API_URL`.
   * Run `npm run build` → confirm single-file bundle size → upload into your X Layer **TapeOut Circuit Container** via `TapeKit` / `TapeCode` DeWEB uploader. Record live `DEWEB_BASE_URL`.
5. **Issuer Studio & Gasless Relayer Deploy (Vercel):**
   * Set all environment variables from `config/.env.example` (keep `RELAYER_PRIVATE_KEY` server-only).
   * Deploy `apps/studio-web` to Vercel → confirm `GET /api/v1/health` returns `relayerStatus: "HEALTHY"`.
6. **Seed Demo & Judge Passports:**
   * Register brand (`Atelier Perak Nusantara`) on X Layer Mainnet.
   * Mint `DEMO-LIVE-01`, `JUDGE-TEST-01`, and `JUDGE-CLONE-01` (pre-claim `JUDGE-CLONE-01`).

---

## 3. 3-Minute Demo Video Shot List & Full English Voiceover Script
**Target Runtime:** `2:48` (strictly under the 3:00 recommendation).  
**Format:** Crisp 1080p split-screen during live physical scan (Left: real camera filming hand + physical artifact + printed 85×120mm certificate card; Right: synchronized 1080p screen capture of phone & laptop Brand Radar).

### Scene-by-Scene Shot List & Script

* **[0:00 – 0:22] HOOK — THE 404 TRAGEDY**
  * *Visual:* Close-up of scanning a generic Web2 luxury/craft QR code → phone browser displays a dead **`404 Not Found`** page. Quick cut to the physical handcrafted artifact beside the Etch warm-ivory archival certificate card.
  * *Voiceover:* *"Physical heirlooms last fifty years—but Web2 QR certificates die the moment a brand stops paying its server bill. And static QR codes have an even bigger flaw: a counterfeiter can photocopy one real code onto a thousand fake units. In craftsmanship, to etch is to carve a permanent mark into metal. In silicon, etching imprints logic onto a chip. Meet Etch: immortal proof of origin for physical goods, built natively on X Layer DeWEB, TapeRelay, and TapeOut circuits."*

* **[0:22 – 0:55] ACT 1 — BRAND ISSUANCE & TAPERELAY MEDIA**
  * *Visual:* Clean capture of **Issuer Studio** on desktop. Brand enters serial `KTG-SLV-2026-0042`, drops 2 macro hallmark photos + 1 craftsmanship video clip. Show upload progress to **TapeRelay (0 gas)**, click **Mint Immortal Passport** on X Layer, show generated 85×120mm front QR + back sealed PIN card.
  * *Voiceover:* *"In Issuer Studio, an artisan workshop registers a single handcrafted piece. Macro photos and a craftsmanship video upload directly to TapeRelay with zero gas fees, verified chunk-by-chunk with SHA-256. The browser generates a one-time salted PIN—never stored in plaintext—and commits the record to X Layer for a fraction of a cent, producing a print-ready archival certificate card."*

* **[0:55 – 1:38] ACT 2 — ZERO-WALLET PHYSICAL SCAN & GASLESS CLAIM (THE WOW MOMENT)**
  * *Visual:* **Split-Screen.** Left camera: hand holds an everyday smartphone, opens the native camera app, scans the printed QR card sitting right next to the real physical silver piece. Right screen: X Layer DeWEB passport loads in under two seconds (no wallet extension, no login). Hand peels the sealed PIN sticker on the back of the card, types `7K9M-2X4P`, taps **Claim Ownership (0 Gas)**. Status stamp turns Emerald Green (`VERDICT #010`) and issues the self-custodial Recovery Code.
  * *Voiceover:* *"Now watch what the buyer experiences. Using nothing but a standard phone camera—zero wallet, zero app download, zero gas—the QR opens an immutable X Layer DeWEB passport that can never go 404. High-resolution macro proof streams straight from TapeRelay. Next, the buyer breaks the physical PIN seal and claims first ownership gas-free. Our TapeOut circuit evaluates the proof deterministically, updates the X Layer ledger, and hands the buyer a self-custodial recovery code for future resale."*

* **[1:38 – 2:10] ACT 3 — THE CLONE TRAP & LIVE BRAND RADAR**
  * *Visual:* **Split-Screen.** Left: pick up a second "photocopied fake" QR card and scan it on the phone. Page immediately warns `ALREADY CLAIMED`. Attempt entering a PIN → Crimson Banner flashes **`COUNTERFEIT WARNING · CIRCUIT VERDICT #100`**. Right screen: laptop showing **Brand Anti-Counterfeit Radar** immediately flashes a red **`CRITICAL — DUPLICATE CLAIM`** row with location and OKLink transaction hash.
  * *Voiceover:* *"Here is how Etch defeats copy-paste counterfeiters. Suppose a counterfeiter photocopies this QR onto fake goods. The moment a buyer scans the clone, they immediately see it was already claimed. If anyone tries to claim it again—or brute-forces the PIN—our EtchVerifyGate circuit returns a Clone Alert verdict, logging an immutable anomaly on X Layer that fires in real time on the brand's Anti-Counterfeit Radar."*

* **[2:10 – 2:32] ACT 4 — TAPEOUT ARCHITECTURE & SECONDARY RESALE**
  * *Visual:* Expand the **On-Chain Proof Drawer** on the phone highlighting X Layer Contract Address, TapeOut Processor Address, Circuit ID, and Container Address; quick flash of a 1-click **Transfer Ownership** updating the Provenance Timeline.
  * *Voiceover:* *"Every piece of verification is anchored on X Layer: our 6-input EtchVerifyGate circuit, our ERC-6551 DeWEB container, and gas-free TapeRelay media. Even if Etch shuts down twenty years from now, every certificate remains 100% verifiable forever—including peer-to-peer resale transfers."*

* **[2:32 – 2:55] CLOSING — BUSINESS MODEL & X LAYER GROWTH**
  * *Visual:* Clean archival slide displaying unit economics (`$1 One-Time / Passport · >99% Margin` + `$49/mo Brand Radar SaaS`) and final lockup: `ETCH — IMMORTAL ON X LAYER`.
  * *Voiceover:* *"Our business model is simple and immediate: brands pay one dollar once per physical product for eternal authenticity—no recurring server bills—plus forty-nine dollars a month for live Brand Anti-Counterfeit Radar. Every physical craft, watch, or collectible tagged with Etch brings everyday Web2 buyers straight onto X Layer with zero friction. Thank you."*

---

## 4. Ready-to-Paste Google Form Submission Copy

### Project Title
`Etch — Immortal Proof of Origin for Physical Goods (X Layer DeWEB + TapeRelay + Circuit)`

### Short Product Description (What It Solves)
> Etch eliminates Web2 certificate link rot (`404 Not Found`) and copy-paste QR counterfeiting for physical goods—such as handcrafted jewelry, independent watches, fine art, and collector editions—without forcing everyday shoppers to install a crypto wallet.
>
> Every product passport is permanently hosted on **X Layer DeWEB (`TapeKit`)** inside a brand-owned **TapeOut Circuit Container**, streams high-resolution macro proof and craftsmanship videos gas-free via **TapeRelay**, and validates authenticity, single-use physical PIN claims, counterfeit clone attempts, and warranty status through our deterministic 6-input **TapeOut Circuit (`EtchVerifyGate`)** anchored on **X Layer Mainnet**.

### Target Users & Go-To-Market Strategy
> * **Primary Beachhead:** Independent artisan workshops (e.g., export-grade silver jewelry & craft studios), micro-brand watchmakers, fine art galleries, and limited-edition apparel labels producing 50–5,000 high-value physical items/year.
> * **Secondary Market & Export Tailwind:** Collectors trading pre-owned goods peer-to-peer, plus export merchants preparing for the EU Digital Product Passport (DPP) mandate.
> * **Distribution:** Direct pilot partnerships with artisan/craft guilds and indie brands (onboarding initial physical collections with print-ready 85×120mm certificate cards), followed by self-serve Shopify/WooCommerce issuance plugins and open-source verification widgets.

### Revenue Model & Why Users Pay and Retain
> 1. **Pay-Per-Passport ($1.00 one-time per physical unit, settled in USDT/OKB on X Layer):** Brands gladly pay $1 once to guarantee eternal, zero-maintenance proof of origin—replacing expensive recurring Web2 anti-counterfeit contracts while generating >99% gross transaction margin on X Layer.
> 2. **Brand Anti-Counterfeit Radar ($49/month SaaS):** Once hundreds of tagged physical products are in circulation, brands retain their monthly subscription for real-time clone alerts (`AnomalyDetected` on X Layer), cross-region scan telemetry, and warranty/resale analytics.
> 3. **Enterprise / Export DPP Tier ($299/month + bulk unit pricing):** API/CSV batch issuance, cryptographic NFC provisioning, and DPP compliance exports.

### TapeOut & X Layer Ecosystem Capabilities Used
> * **X Layer Mainnet (`EtchRegistry.sol`):** Immutable product registry, salted PIN commitments, secondary-market provenance ledger, and on-chain `AnomalyDetected` events.
> * **TapeOut Circuit (`EtchVerifyGate`):** Minimal 6-input, 3-output deterministic logic circuit (<22 NAND gates) returning canonical verdicts (`INVALID_UNKNOWN`, `AUTHENTIC_UNCLAIMED`, `AUTHENTIC_CLAIMED`, `CLAIM_APPROVED`, `CLONE_ALERT_DUPLICATE`, `CLONE_ALERT_BRUTEFORCE`, `AUTHENTIC_EXPIRED_WARRANTY`, `REVOKED_VOID`).
> * **X Layer DeWEB (`TapeKit` + ERC-6551 Container):** Hosts the self-contained (<150 KB) Mobile Passport Viewer directly from chain state with SHA-256 verification and zero server dependency.
> * **TapeRelay (X Layer Mainnet):** Stores high-resolution macro photography and craftsmanship clips gas-free with SHA-256 chunk verification, readable directly in standard mobile browsers without a wallet.

### On-Chain Addresses & Live Links *(Fill Prior to Submit)*
* **Live DeWEB Mobile Passport (Unclaimed Judge Test):** `https://<container>.tapekit.org/#<JUDGE_TEST_01_HASH>` (Test PIN: `<XXXX-XXXX>`)
* **Live DeWEB Mobile Passport (Claimed Clone-Trap Test):** `https://<container>.tapekit.org/#<JUDGE_CLONE_01_HASH>`
* **Issuer Studio & Brand Radar URL:** `https://studio.etch.app`
* **X Layer Registry Contract Address:** `0x...`
* **TapeOut Processor Contract Address:** `0x...`
* **TapeOut Circuit ID:** `#...`
* **Circuit Container Address (ERC-6551):** `0x...`
* **Demo Video URL (< 3 min):** `https://youtu.be/...`
* **GitHub Repository:** `https://github.com/.../etch`

---

## 5. Offline Demo Day Judge Q&A Cheat Sheet

* **Q1: "Isn't physical QR authentication just a 2021 NFT idea?"**
  * *Answer:* "2021 NFT projects failed for two exact reasons: they forced retail buyers to install wallets, and their off-chain links rotted to 404. Etch requires zero wallets—just a native phone camera—and uses X Layer DeWEB plus TapeRelay so the verification web app AND high-resolution craftsmanship photos survive permanently without any server bill."
* **Q2: "Why use a TapeOut Circuit instead of pure Solidity `if/else`?"**
  * *Answer:* "In Etch, `EtchVerifyGate` is not a decorative view—it is the literal on-chain execution gatekeeper. Inside `EtchRegistry.claimPassport()`, the contract calls our pluggable `TapeOutCircuitAdapter` to evaluate the 6-bit state vector on the TapeOut circuit, and state transitions only proceed if the circuit outputs `011` (`CLAIM_APPROVED`). At the same time, any third-party marketplace or verifier can audit the exact 6-bit vector and `Circuit ID` via `verifyPassportDetailed()` without trusting Etch's frontend or backend."
* **Q3: "What happens if a counterfeiter copies the QR code onto 500 fake products?"**
  * *Answer:* "The front QR is read-only. First ownership requires a unique 8-character PIN (over 1 trillion combinations, individually salted) hidden behind a physical seal on the back. Once the real buyer claims it, every copied QR immediately displays 'Already Claimed,' and any attempt to re-claim or guess the PIN triggers an on-chain `CLONE_ALERT` that lights up the brand's Radar in real time."
* **Q4: "If the Relayer is centralized, can Etch steal a buyer's passport?"**
  * *Answer:* "No. During a gasless claim, the buyer's browser generates their Recovery Transfer Code locally and sends only its cryptographic hash (`ownerCommitment`) to X Layer. Even if our API server is compromised or shut down permanently, neither Etch nor an attacker can transfer ownership—and read-only verification on DeWEB continues working forever."
