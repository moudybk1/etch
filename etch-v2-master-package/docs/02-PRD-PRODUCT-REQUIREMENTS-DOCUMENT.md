# 02 — Product Requirements Document (PRD)

## 1. Document Metadata
* **Product Name:** Etch
* **Version:** 1.0 (Hackathon MVP Specification)
* **Target Event:** X Layer TapeOut Accelerate (Build X Series)
* **Owner:** Etch Founding Team
* **Target Launch:** December 7, 2026 (23:59 UTC)

---

## 2. Problem Statement & Market Opportunity

### 2.1 The Three Unsolved Problems in Physical Provenance
1. **The 404 Link Rot Crisis:** Independent artisans, luxury workshops, watchmakers, art galleries, and limited-edition apparel labels increasingly attach QR codes to certificates of authenticity. Every Web2 QR solution suffers from a fatal dependency: *the certificate dies the day the brand or SaaS vendor stops paying for hosting/DNS.* A handcrafted heirloom or collectible lasts 50+ years; average SaaS startups last less than 5.
2. **Trivial QR Cloning (*Copy-Paste Counterfeiting*):** Static Web2 URLs and basic blockchain NFT metadata links can be photographed from one genuine box and printed onto 1,000 counterfeit units. Without a single-use cryptographic seal and on-chain anomaly detection, buyers cannot tell whether the QR they just scanned is original or copied.
3. **Catastrophic Web3 Friction:** Legacy crypto authentication projects (VeChain-era trackers, NFT-gated certificates) demand app downloads, wallet extensions, seed phrases, and gas tokens. Real-world shoppers standing in a boutique or unboxing a gift abandon any flow requiring more than 5 seconds and a native phone camera.

### 2.2 Market Timing (Why 2026 + X Layer + TapeOut?)
* **Regulatory Tailwind:** The European Union's **Digital Product Passport (DPP)** framework (under ESPR) is driving global exporters of textiles, jewelry, collectibles, and artisan goods toward verifiable lifecycle records.
* **Infrastructure Readiness:** X Layer's sub-cent fees paired with **DeWEB** (zero-hosting permanence) and the November 2026 release of **TapeRelay** (zero-gas, zero-wallet large-file storage up to 5 GiB per circuit) make it economically viable for the first time to charge **$1 once for eternal authenticity**.

---

## 3. Target User Personas

| Persona | Profile | Primary Pain Point | Core Need from Etch |
| :--- | :--- | :--- | :--- |
| **P1: Independent Artisan / Brand Founder** | Silver jewelry workshop, watch micro-brand, fine art studio, or limited-drop streetwear label (50–5,000 units/year). | Knockoffs erode brand trust; Web2 anti-counterfeit SaaS charges $300+/mo forever; worried certificates will break if vendor shuts down. | Mint permanent, museum-grade digital passports in 60 seconds, print physical QR+PIN cards, and receive instant counterfeit alerts. |
| **P2: Everyday Retail Buyer (Web2 Native)** | Buys a physical craft/collectible online or in-store. Owns zero crypto and has no wallet app. | Unsure if item is authentic; hates downloading apps or creating accounts. | Point native phone camera at card → confirm authenticity in <3 seconds → scratch off PIN and claim ownership with zero gas. |
| **P3: Secondary Market Collector / Reseller** | Buys/sells pre-owned watches, silverwork, art, or sneakers peer-to-peer. | Paper certificates are easily forged; needs proof seller actually owns the authentic unit and warranty status. | Scan item to inspect full provenance chain and receive verifiable ownership transfer in 10 seconds. |

---

## 4. Functional Requirements & Acceptance Criteria

### Module A — Brand Onboarding & Issuer Studio
* **FR-01 (Wallet Authentication):** Brands connect via OKX Wallet or MetaMask on X Layer Mainnet (Chain ID 196) and authenticate backend actions using Sign-In With Ethereum (SIWE).
  * *AC:* Given a brand on the wrong network, when they click "Connect Wallet," then the app prompts an automatic switch to X Layer (`0xC4` / `196`) before enabling issuance.
* **FR-02 (Brand Registration & Container Binding):** Brands register their display name, origin location (e.g., *"Kotagede, Yogyakarta"*), and TapeOut Circuit Container address on-chain via `registerBrand()`.
  * *AC:* Registration emits `BrandRegistered`, persists on X Layer, and unlocks the Issuance Wizard.
* **FR-03 (Passport Issuance Wizard):** Brands enter `serialId`, `productName`, `edition`, `materialSpec`, `weight`, `artisanName`, `manufacturedDate`, `warrantyMonths`, and upload 1–3 macro images + optional short craftsmanship video.
  * *AC:* Client generates a cryptographically random 8-character PIN (Crockford-like unambiguous alphabet) and 32-byte salt, uploads media + `manifest.json` to TapeRelay, computes `serialHash` and `pinHash` locally, and submits `issuePassport()` to X Layer.
* **FR-04 (Raw PIN Zero-Retention Policy):** The raw 8-character PIN is NEVER transmitted to Etch's database or stored in plaintext on-chain.
  * *AC:* After `issuePassport()` confirms, the browser immediately prompts PDF card download/printing and warns the brand that the PIN cannot be recovered once the tab closes.
* **FR-05 (Printable Certificate Card Generator):** Studio generates an exact **85 mm × 120 mm** double-sided printable PDF/HTML layout containing the high-contrast DeWEB QR code on the front and the sealed 8-character PIN box on the back.
  * *AC:* Scanning the generated QR with iOS Camera or Android Google Lens resolves directly to the live DeWEB Mobile Passport URL for that exact `serialHash`.

### Module B — Zero-Wallet Mobile Passport (X Layer DeWEB)
* **FR-06 (Instant Read-Only Verification):** Scanning the QR opens the DeWEB Mobile Passport in a standard mobile browser with zero wallet prompts, zero login walls, and zero gas fees.
  * *AC:* Page loads core verification status in `< 3.0 seconds` over 4G and renders exact verdict from `verifyPassportStatus(serialHash)`.
* **FR-07 (Deterministic Circuit Verdict Display):** The top archival status stamp displays the canonical verdict from `EtchVerifyGate` (`AUTHENTIC_UNCLAIMED`, `AUTHENTIC_CLAIMED`, `CLONE_ALERT_DUPLICATE`, `CLONE_ALERT_BRUTEFORCE`, `AUTHENTIC_EXPIRED_WARRANTY`, `REVOKED_VOID`, or `INVALID_UNKNOWN`).
  * *AC:* Every verdict state renders its exact color token, binary circuit verdict code, and actionable consumer guidance.
* **FR-08 (TapeRelay Media Dossier):** The passport fetches `manifest.json` and renders all macro photos and craftsmanship clips directly from TapeRelay with SHA-256 chunk integrity verification.
  * *AC:* Switching between gallery frames and playing the craftsmanship clip requires zero blockchain transactions.
* **FR-09 (On-Chain Cryptographic Proof Drawer):** Expandable technical ledger displays X Layer Contract Address, TapeOut Processor Address, Circuit ID, Container Address, Serial Hash, TapeRelay Manifest ID, and OKLink Explorer link.
  * *AC:* Judges and power users can click straight through to OKLink X Layer Explorer to verify every claim independently.

### Module C — Gasless Consumer Claim, Clone Trap & Resale Provenance
* **FR-10 (Gasless First-Time Claim):** For `AUTHENTIC_UNCLAIMED` passports, the buyer enters their 8-character PIN from the physical card and optional display alias (e.g., *"A. Wijaya"*).
  * *AC:* Browser generates a random `transferSecret` (Recovery Code), sends `pinRaw` + `keccak256(serialHash, transferSecret)` to `POST /v1/passports/claim`, and receives confirmed X Layer transaction hash within 5 seconds.
* **FR-11 (Self-Custodial Recovery Code Delivery):** Immediately upon successful claim, the UI displays the buyer's one-time **Ownership Recovery Code** (e.g., `ET-94F2-K8B1-X3M7`) with "Copy Code" and "Save Receipt Image" actions.
  * *AC:* The raw Recovery Code never leaves the buyer's browser during claim; only its hash (`ownerCommitment`) is stored on X Layer.
* **FR-12 (Clone Trap — Duplicate Claim Detection):** If any user attempts to claim an already-claimed passport (simulating a counterfeiter photocopying the QR onto fake goods), the contract increments `failedClaimAttempts`, emits `AnomalyDetected(DUPLICATE_CLAIM)`, and returns Verdict `4` (`CLONE_ALERT_DUPLICATE`).
  * *AC:* Mobile screen immediately escalates to a high-contrast crimson **Counterfeit Warning Banner**, and Brand Radar logs a `CRITICAL` alert within 5 seconds.
* **FR-13 (Clone Trap — Brute-Force PIN Lock):** If wrong PINs are entered 3 times cumulatively, the contract emits `AnomalyDetected(BRUTEFORCE_LOCKED)` and shifts the circuit verdict to `5` (`CLONE_ALERT_BRUTEFORCE`).
  * *AC:* Subsequent claim attempts are blocked both at the Relayer and at the smart contract level until reviewed by the issuing brand.
* **FR-14 (Secondary Market Ownership Transfer):** A legitimate owner can initiate resale transfer by entering their `transferSecret` and the buyer's new display alias; the buyer's browser (or transfer handoff flow) generates a fresh `nextOwnerCommitment`.
  * *AC:* `transferOwnership()` increments `transferCount`, appends a permanent entry to `provenanceHistory`, and invalidates the old owner's transfer secret.

### Module D — Brand Anti-Counterfeit Radar & Management
* **FR-15 (Real-Time Anomaly Feed):** Issuer Studio's Radar tab displays all `SCAN_VIEW`, `WRONG_PIN`, `DUPLICATE_CLAIM`, and `BRUTEFORCE_LOCKED` events with severity tags (`INFO`, `WARNING`, `CRITICAL`), approximate city/country, timestamp, and X Layer tx link.
  * *AC:* During live demo, triggering a Clone Trap on a mobile phone causes a new `CRITICAL` row to appear in the laptop Radar table within 5 seconds (via 3s polling or SSE).
* **FR-16 (Passport Revocation):** Issuing brands can revoke a passport (e.g., item stolen before sale or manufacturing defect) via `revokePassport(serialHash, reason)`.
  * *AC:* Circuit verdict immediately changes to `7` (`REVOKED_VOID`) across all future scans.
* **FR-17 (Zero-Server Verification Guarantee):** Turning off the Etch API server must NOT break read-only passport loading, circuit status evaluation, or TapeRelay media display.
  * *AC:* Verified explicitly in QA test `QA-03`.
* **FR-18 (Demo Telemetry Privacy):** Passive scan beacons hash visitor IPs with a rotating daily salt (`SHA-256(ip + dailySalt)`) and never store raw IP addresses or personal tracking cookies.

---

## 5. Non-Functional Requirements (NFRs)

| Category | Requirement | Target Metric |
| :--- | :--- | :--- |
| **Performance** | DeWEB Mobile Passport Time-to-Interactive on 4G | `< 3.0 seconds` |
| **Bundle Size** | Single-file DeWEB HTML bundle (`apps/passport-deweb`) | `< 150 KB gzipped` |
| **Cost Efficiency** | Total on-chain cost per passport issued on X Layer | `< $0.005 USD` |
| **Security** | PIN brute-force keyspace + per-item salt | `32^8` (> 1.09 trillion combinations) |
| **Compatibility** | Native browser support without extensions | iOS Safari 16+, Android Chrome 115+, Desktop Chromium |
| **Sandbox Purity** | External third-party trackers/CDNs inside DeWEB bundle | `0` (100% self-contained for TapeKit sandbox) |

---

## 6. Commercial Model, Unit Economics & Go-To-Market

### 6.1 Pricing Architecture
| Tier | Price | Included Features | Target Customer |
| :--- | :--- | :--- | :--- |
| **Pay-Per-Passport** | **$1.00 one-time / unit** (payable in USDT/OKB on X Layer) | Permanent DeWEB passport, TapeRelay media hosting, on-chain X Layer registry, printable QR+PIN PDF, lifetime zero-wallet consumer verification. | Artisans, micro-brands, limited drops (10–500 units). |
| **Brand Radar Pro** | **$49 / month** | Real-time Anti-Counterfeit Radar, cross-region clone alerts (Telegram/Email webhooks), scan analytics, warranty claim dashboard, custom brand container badge. | Growing indie brands, watchmakers, galleries, exporters. |
| **Enterprise / Export DPP** | **$299 / month + volume passport pricing ($0.35/unit)** | Bulk CSV/API issuance, Shopify/ERP webhook sync, EU DPP compliance schema export, dedicated TapeRelay pinning nodes, NTAG 424 NFC provisioning. | Medium/large luxury, jewelry, apparel & craft exporters. |

### 6.2 Unit Economics (Why Brands Pay & Retain)
* **Gross Margin per Passport:** Revenue `$1.00` minus X Layer gas (`~$0.001`) and Relayer subsidy for 1st claim (`~$0.001`) = **>99% direct transaction margin** (TapeRelay alpha storage is free up to 5 GiB/circuit; post-alpha storage pinning costs `<$0.02/item/decade`).
* **Customer Retention Moat:** Once a brand ships 1,000 physical products carrying Etch cards, their customers continuously scan those items over years. The brand retains the **$49/mo Brand Radar** subscription to protect brand equity from counterfeiters and capture secondary-market collector insights.

### 6.3 Competitive Differentiation Matrix
| Feature | Web2 QR SaaS (e.g., Certilogo / ScanTrust) | Legacy Crypto NFTs (2021-style) | Circuit Passport / Zhen (TapeOut Ecosystem) | **Etch** |
| :--- | :--- | :--- | :--- | :--- |
| **Survives if Vendor Shuts Down?** | No (404 Link Rot) | Metadata often breaks (dead IPFS/API) | On-chain circuit metadata only | **Yes (DeWEB + X Layer + TapeRelay)** |
| **Zero-Wallet Consumer UX?** | Yes | No (needs wallet/gas) | Crypto-native users | **Yes (Native Camera -> Browser -> Gasless PIN)** |
| **High-Res Physical Media Proof?** | Paid cloud hosting forever | Expensive / broken links | No | **Yes (Gas-free TapeRelay 1 MiB chunks)** |
| **Deterministic Clone Trap Circuit?** | Proprietary black-box server | None | Checks circuit authenticity only | **Yes (`EtchVerifyGate` on TapeOut)** |
| **Target Market** | Enterprise only ($10k+/yr) | Speculators | TapeOut circuit traders | **Artisans, Indie Brands, Collectibles & RWA** |
