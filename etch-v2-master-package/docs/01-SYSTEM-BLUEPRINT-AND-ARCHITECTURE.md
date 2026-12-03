# 01 — System Blueprint & Technical Architecture

## 1. Architectural Philosophy: Two-Layer Separation of Concerns

Most "blockchain product authentication" attempts fail for one of two opposite reasons:
1. **Over-centralized Web2 wrappers** where the QR points to `https://startup-domain.com/item/123`—if the startup shuts down or forgets to renew DNS, every physical product certificate turns into a permanent `404 Not Found`.
2. **Over-engineered Web3 dApps** that force non-crypto buyers to install a browser wallet, bridge gas tokens, and sign transactions just to check whether a silver ring or limited-edition watch is real.

**Etch** solves both by splitting the system cleanly into two decoupled layers:

### Layer A: The Immortal Layer (100% On-Chain & Protocol-Native — Zero Server Dependency)
Everything required to prove a product is genuine, display its photographic craftsmanship evidence, and verify its ownership history lives permanently on **X Layer + TapeOut + TapeRelay**:
* **X Layer DeWEB (`TapeKit`)**: Hosts the static, single-file `Mobile Passport Viewer` bundle inside a brand-owned **TapeOut Circuit Container (ERC-6551)**. Every byte of the HTML/CSS/JS is SHA-256 verified directly inside the buyer's standard mobile browser. No DNS, no Vercel/AWS bill, no possible link rot.
* **TapeRelay (X Layer Mainnet)**: Stores high-resolution macro photos, artisan hallmark close-ups, PDF certificates, and short craftsmanship videos split into 1 MiB SHA-256-verified chunks. Uploads and reads require **zero gas** and work directly in a standard mobile browser without a wallet.
* **TapeOut Deterministic Circuit (`EtchVerifyGate`)**: Encodes the immutable verification rules (6-bit state input → 3-bit verdict output). Any wallet, explorer, or third-party verifier can independently evaluate a passport's state using the public `Processor Address` and `Circuit ID`.
* **X Layer Smart Contract (`EtchRegistry.sol`)**: Stores the compact cryptographic state per product (`serialHash`, `pinHash`, `salt`, `tapeRelayManifest`, `ownerCommitment`, `warrantyExpiresAt`, `failedClaimAttempts`, `isClaimed`, `isRevoked`) and emits immutable `AnomalyDetected` events.

> **Survivability Guarantee:** Even if Etch Labs disappears permanently and every off-chain server is shut down, any buyer 20 years from now can still scan the QR code on their physical item, load the verified DeWEB passport in a normal browser, view the macro photos from TapeRelay, and mathematically confirm authenticity from X Layer.

### Layer B: The Brand Ops Layer (B2B SaaS & Gasless UX Enhancer)
The off-chain layer exists purely to remove consumer friction and deliver commercial B2B intelligence that brands happily pay a monthly subscription for:
* **Issuer Studio Web App**: Brand onboarding, batch/single issuance wizard, client-side PIN/salt generation, TapeRelay media uploader, and printable 85×120mm PDF certificate generator.
* **Gasless Consumer Relayer**: Allows non-crypto buyers to claim their physical item using the 8-character scratch-off PIN (and later transfer ownership during resale) with **0 gas and 0 wallet installation**, while strictly preserving self-custodial security through client-generated commitment hashes.
* **Brand Anti-Counterfeit Radar**: Indexes `AnomalyDetected` events from X Layer alongside privacy-preserving scan telemetry (country/city approximation + salted daily IP hash) to alert brands in real time when a counterfeit QR clone is being scanned or brute-forced.

---

## 2. End-to-End Architecture Diagram

```text
====================================================================================
                          PHYSICAL WORLD (REAL-WORLD ASSET)
  [Physical Artifact: Silver Craft / Watch / Art] + [Printed 85x120mm Certificate]
     |-- Front: High-contrast QR -> https://<container>.tapekit.org/#0x<serialHash>
     |-- Back:  Scratch-off Sealed Box -> 8-Char One-Time PIN (e.g. 7K9M-2X4P)
====================================================================================
                     |                                           |
     (1) Scan QR via standard                         (2) Enter 8-Char PIN on
         iOS/Android camera                               Mobile Passport page
                     v                                           v
+---------------------------------------------+   +--------------------------------+
|       IMMORTAL LAYER (NO SERVER NEEDED)     |   |   BRAND OPS LAYER (B2B SAAS)   |
|                                             |   |                                |
|  [X Layer DeWEB via TapeKit Gateway]        |   |  [Etch Relayer & API]    |
|   - Single-file bundle (<150 KB gzipped)    |   |   - POST /v1/passports/claim   |
|   - Browser verifies SHA-256 content hash   |-->|   - Rate-limit + Nonce guard   |
|   - Read-only RPC calls to X Layer (0 gas)  |   |   - Pays <$0.001 OKB gas       |
|         |                         |         |   |               |                |
|         v                         v         |   +---------------|----------------+
|  [X Layer Mainnet]         [TapeRelay]      |                   | (Signed Tx)
|  EtchRegistry.sol    (X Layer Nodes)  |                   v
|   - Structs & Provenance   - manifest.json  |<------------------+
|   - AnomalyDetected logs   - Macro photos   |
|         |                  - Craft clips    |   +--------------------------------+
|         v                  - 0 gas reads    |   |  [Event Indexer & PostgreSQL]  |
|  [TapeOut Processor]                        |-->|   - Indexes AnomalyDetected    |
|  EtchVerifyGate Circuit                   |   |   - Tracks scan geolocation    |
|   - 6-bit input -> 3-bit Verdict Code       |   |   - Feeds Brand Radar UI       |
+---------------------------------------------+   +--------------------------------+
                                                                  ^
                                                                  | (SIWE Auth)
                                                  +--------------------------------+
                                                  |   [Issuer Studio & Radar UI]   |
                                                  |   - Register Brand & Container |
                                                  |   - Issue Passports + Print PDF|
                                                  |   - Live Clone Trap Alerts     |
                                                  +--------------------------------+
```

---

## 3. Deep Integration with X Layer & TapeOut Ecosystem

| Ecosystem Capability | How Etch Uses It | Verification Proof for Judges |
| :--- | :--- | :--- |
| **X Layer Mainnet (Chain ID 196)** | Hosts `EtchRegistry.sol` for sub-cent passport issuance, instant claim finality, and transparent provenance history. | Verified contract address on OKLink X Layer Explorer + real mainnet transactions. |
| **TapeOut Circuit (`EtchVerifyGate`)** | Evaluates 6 binary state flags into a canonical 3-bit verification verdict (`000`–`111`), standardizing counterfeit & warranty detection across any client. | Official `Processor Contract Address`, `Circuit ID`, BLIF netlist, and 64/64 passing test vectors. |
| **TapeOut Circuit Container (ERC-6551)** | Each brand's DeWEB passport storefront/viewer is owned by a Circuit Container NFT rather than a mutable EOA, making the certificate infrastructure transferable and censorship-resistant. | On-chain `containerAddress` bound to `Brand` struct in `EtchRegistry`. |
| **X Layer DeWEB (`TapeKit`)** | Delivers the `Mobile Passport Viewer` directly from on-chain state without Web2 hosting or DNS risk. | Live clickable `tapekit.org` / `tape://` URL that opens cleanly on mobile browsers without wallets. |
| **TapeRelay (Nov 2026 Mainnet Release)** | Solves DeWEB's large-file constraint by storing macro product photos and craftsmanship proof videos (leveraging the 5 GiB free test tier per circuit) with client-side SHA-256 chunk verification and zero gas per view. | Real `tapeRelayManifest` IDs stored on-chain and rendered live inside the DeWEB Mobile Passport. |

---

## 4. Network & Performance Engineering

### 4.1 DeWEB Single-File Bundle Budget
Because DeWEB reads application code straight from chain state, bundle bloat ruins both deployment cost and mobile load speed. Etch enforces a strict **Hard Performance Budget**:
* **Target Framework:** Preact + Vite + `vite-plugin-singlefile` + minimal `viem` (tree-shaken public client only — no wallet connectors needed for read/gasless mode).
* **Maximum Uncompressed HTML:** `<= 280 KB` (`<= 95 KB` gzipped).
* **Fonts Strategy:** System editorial fallback stack (`'Newsreader', 'Georgia', serif` and `'IBM Plex Mono', ui-monospace, monospace`) with optional lightweight subset or graceful offline fallback so DeWEB sandbox isolation (`no off-chain requests`) never breaks typography!
  > **Critical DeWEB Technical Detail:** TapeKit's sandboxed DeWEB kernel blocks or flags arbitrary third-party CDN calls (like Google Fonts CDN). Therefore, the DeWEB Mobile Passport **must NOT depend on external CDN fonts or scripts**. Use refined native/inlined typography (`Georgia` / `Iowan Old Style` / `Charter` / `ui-monospace`) or self-hosted WOFF2 subsets only if within budget, ensuring **zero blocked off-chain requests** in TapeKit!
* **Media Optimization for TapeRelay:**
  * Hero macro image: WebP, `1200×900` (4:3), quality `82`, target `120–250 KB`.
  * Detail / hallmark image: WebP, `1200×900`, target `120–250 KB`.
  * Craftsmanship clip: H.264 MP4 (no audio track or lightweight AAC), 720p, 6–10 seconds, target `1.5–4.0 MB` (2–4 TapeRelay chunks, instant progressive playback).

### 4.2 V2 Hardened Fix: Air-Gapped DeWEB Sandbox Isolation (Zero Outbound Web2 Calls)
TapeKit's security kernel strictly blocks arbitrary outbound Web2 `fetch()` requests from inside a DeWEB site. To guarantee **100% sandbox compliance** without sacrificing zero-wallet UX, Etch enforces a strict architectural split:
1. **Unit 1 (`apps/passport-deweb` on X Layer DeWEB):** Makes **ZERO Web2 API calls** (`fetch()` to `api.etch.app` is banned). It exclusively reads on-chain state from X Layer RPC and loads SHA-256 verified media chunks from TapeRelay.
2. **Unit 2 (`claim.etch.app` — Gasless Claim & Resale Gateway):** Triggered via a standard browser navigation hyperlink (`<a href="https://claim.etch.app/#serial=0x...">`)—which never violates Service Worker fetch sandboxes. Once the buyer completes their gasless PIN claim or secondary resale transfer, a one-click *"Return to Immortal DeWEB Passport"* link brings them back to the live updated X Layer state.
3. **Judge Demo Advantage:** Disabling `claim.etch.app` during live QA proves visually that the DeWEB passport remains 100% alive, verifiable, and immune to server shutdowns.

### 4.3 Resilience & Graceful Degradation Matrix
| Failure Scenario | System Behavior | User Impact |
| :--- | :--- | :--- |
| **Etch API / Relayer Down** | Mobile Passport DeWEB still reads X Layer RPC + TapeRelay directly. Claim button switches to fallback message *"Gasless relayer temporarily busy — connect OKX Wallet to claim directly or retry shortly."* | Verification & media display remain **100% operational**. |
| **Single TapeRelay Node Slow** | Client falls back automatically across configured official nodes (`relay1`–`relay5`). | Seamless failover within 1.5s. |
| **Primary X Layer RPC Throttled** | Client rotates through ordered fallback RPC array (`rpc.xlayer.tech`, OKX backup RPCs). | Uninterrupted read-only verification. |
| **Camera Scans Malformed Hash** | Circuit returns Verdict `000` (`INVALID_UNKNOWN`); UI displays calm archival notice *"No Matching Record on X Layer."* | Clear, non-alarmist error state. |

---

## 5. Post-Hackathon Scaling Architecture (Staged Prize Milestones)
Because X Layer TapeOut Accelerate distributes prize funds in stages tied to ongoing development milestones:
1. **Milestone 1 (Month 1–2): Self-Serve Multi-Brand Factory & NTAG 424 DNA NFC Support** — Pair printed QR cards with cryptographic tap-to-verify NFC chips that generate dynamic CMAC codes on every tap.
2. **Milestone 2 (Month 3–4): Direct Wallet-Optional Passkeys (WebAuthn / EIP-7702 / Smart Accounts)** — Upgrade recovery transfer codes into seamless FaceID/TouchID passkey ownership without exposing seed phrases.
3. **Milestone 3 (Month 5–6): EU Digital Product Passport (DPP) Compliance Export & Shopify/WooCommerce Plugin** — Enable export-oriented craft, jewelry, and apparel merchants to mint Etch passports automatically upon order fulfillment, paired with **FabX DeWEB Acceleration** incentives.
