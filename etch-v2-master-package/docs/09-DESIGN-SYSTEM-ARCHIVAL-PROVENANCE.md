# 09 — Design System: "Archival Provenance" (Strict Anti-AI-Slop Spec)

## 1. Visual Thesis: Swiss Horological Certificate meets Museum Dossier

Crypto hackathon entries almost universally suffer from **"AI Slop Dark-Mode Syndrome"**—indigo/purple neon gradients on `#0B0F19`, glassy translucent cards, bouncy pill badges, generic rounded Bento grids, and emoji-stuffed headings.

**Etch rejects every cliché of AI-generated Web3 templates.** Because Etch authenticates real physical heirlooms—hand-forged silver, independent watches, fine art, and collector editions—its interface must carry the quiet authority of a **Patek Philippe Archive Extract**, a **Sotheby's Provenance Dossier**, and **Swiss International Typographic Style**.

---

## 2. Strict Anti-AI-Slop Prohibitions (Non-Negotiable)

| Forbidden AI-Slop Pattern | Why It Kills Credibility | Etch Editorial Standard |
| :--- | :--- | :--- |
| Dark navy/black + purple/cyan neon gradients | Screams generic crypto template; looks untrustworthy to physical retail shoppers. | Warm museum archival paper (`#F6F4EE`) + crisp cotton white (`#FDFCF9`) + carbon ink (`#141412`). |
| Glassmorphism (`backdrop-filter: blur`) & glowing orbs | Distracts from product photography; cheapens luxury items. | Flat, tactile paper surfaces separated by razor-sharp `1px solid #D6D0C4` hairline rules. |
| Large border-radius (`rounded-2xl` / `rounded-3xl`) everywhere | Looks playful/toy-like instead of authoritative. | Sharp editorial geometry: `0px` on document frames/tables, `2px` maximum on inputs/buttons. |
| Rainbow/pastel icon circles & emojis in UI labels | Visual noise; unprofessional for authentic certificates. | Geometric 8×8px solid status squares, crisp hairline typography, zero emojis in UI chrome. |
| Generic marketing buzzwords (*"Revolutionizing Web3..."*) | Instant judge fatigue. | Direct archival copy: serial numbers, weights, dates, SHA-256 digests, and plain-English verdicts. |

---

## 3. Color Palette & Semantic Verification Tokens

All tokens are implemented in `design/archival-tokens.css`.

### 3.1 Archival Surface & Ink System
| Token | Hex | Usage | Contrast vs. Ink |
| :--- | :--- | :--- | :--- |
| `--bg-archival` | `#F6F4EE` | Primary page canvas (warm rag paper) | 16.5:1 (`#141412`) |
| `--bg-card` | `#FDFCF9` | Certificate container, table body, modal card | 18.1:1 (`#141412`) |
| `--bg-inset` | `#ECE8DF` | Cryptographic proof drawer, code blocks, metadata tint | 14.8:1 (`#141412`) |
| `--ink-primary` | `#141412` | Primary headings, serial numbers, primary CTA fill | — |
| `--ink-secondary` | `#57534E` | Field labels, secondary descriptions, provenance notes | 7.1:1 on `#FDFCF9` |
| `--ink-muted` | `#847E73` | Captions, dividers, secondary timestamps | 4.1:1 (large/mono) |
| `--border-hairline` | `#D6D0C4` | All interior grid lines, table borders, card edges | — |
| `--border-strong` | `#141412` | Document header rule, active input focus, CTA border | — |

### 3.2 Semantic Verification States (Reserved Strictly for Circuit Verdicts)
Color appears **only** in product photography and the official Circuit Verdict Status Stamp—making state changes (Unclaimed → Claimed → Clone Alert) unmistakable in under 0.3 seconds:
* **VERIFIED & CLAIMED (`010` / `011`):** Bg `#EAF4EE` · Ink `#0F5132` · Rule `#198754`
* **AUTHENTIC · UNCLAIMED (`001`):** Bg `#FDF6E3` · Ink `#7C4D00` · Rule `#C48B17`
* **COUNTERFEIT / CLONE ALERT (`100` / `101` / `111`):** Bg `#FCEAEA` · Ink `#991B1B` · Rule `#DC2626`
* **WARRANTY EXPIRED — STILL AUTHENTIC (`110`):** Bg `#F1F2EA` · Ink `#3F4D2A` · Rule `#6B7B4E`
* **UNKNOWN RECORD (`000`):** Bg `#EFECE6` · Ink `#44403C` · Rule `#78716C`

---

## 4. Typography System

* **Display / Artifact Title (`--font-editorial`):** `'Instrument Serif', 'Newsreader', 'Iowan Old Style', 'Georgia', serif`
  * Artifact Title: `30px` mobile / `36px` desktop, weight `400`, line-height `1.12`, letter-spacing `-0.015em`.
* **Interface Body (`--font-ui`):** `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
  * Body copy: `14px`–`15px`, weight `400/500`, line-height `1.55`.
* **Technical Ledger & Labels (`--font-mono`):** `'IBM Plex Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace`
  * Micro uppercase labels: `10.5px`–`11px`, uppercase, `letter-spacing: 0.09em`, weight `500`.
  * Serial numbers, PINs, hashes, Circuit IDs: `12.5px`–`13px`, `font-variant-numeric: tabular-nums`.

> **DeWEB Sandbox Note:** Inside `apps/passport-deweb`, do NOT fetch Google Fonts from external CDNs so TapeKit never flags external requests. The native fallback pair (`'Iowan Old Style', 'Georgia', serif` + `'SFMono-Regular', Menlo, monospace` + `-apple-system`) preserves the exact museum-certificate dignity at **0 KB font payload**. On `studio-web` (Next.js off-chain portal), load `Instrument Serif`, `Plus Jakarta Sans`, and `IBM Plex Mono` via `next/font`.

---

## 5. Core Component Specifications

### 5.1 Archival Status Stamp Bar
* Full-width horizontal band directly beneath the top ledger header.
* Left side: solid `8×8px` square indicator (no pulsing neon dots—solid geometric mark; crimson solid square on Clone Alert) + uppercase monospace verdict label (`VERIFIED AUTHENTIC · UNCLAIMED`).
* Right side: monospace circuit tag (`VERDICT #001`).
* Below bar (only when `CLONE_ALERT` or `REVOKED`): crisp 2-line plain-English consumer instruction explaining why the item should not be trusted without an authorized transfer.

### 5.2 Media Dossier Frame (TapeRelay Viewer)
* Fixed `4:3` aspect ratio container, `1px solid #D6D0C4` border, `0px` radius, neutral `#EAE6DD` background while loading.
* Bottom hairline caption bar inside frame showing: Left = caption (`Fig. 01 — Hallmark 925 Macro Detail`), Right = interactive frame switcher (`01 / 02 / CLIP`) + subtle `TAPERELAY SHA-256` micro-tag.

### 5.3 Tabular Metadata Ledger
* Strict 2- or 3-column CSS Grid using `gap: 1px; background: #D6D0C4; border: 1px solid #D6D0C4;` so every cell is separated by razor-sharp `1px` rules with `#FDFCF9` cell fills.
* Every cell contains: `10.5px` uppercase mono label on top, `13px` crisp value beneath.

### 5.4 Sealed Ownership Claim Box
* Appears cleanly when Verdict is `001` (`AUTHENTIC_UNCLAIMED`) or expandable via *"Verify / Attempt Claim"* for demonstrating the Clone Trap on claimed items.
* PIN Input: Centered large monospace input (`20px`, `letter-spacing: 0.18em`, uppercase auto-hyphenated `XXXX-XXXX`), sharp `2px` border, `52px` height.
* Primary CTA Button: Full-width, `48px` height, `#141412` background, `#FDFCF9` uppercase monospace text (`CLAIM OWNERSHIP · 0 GAS`), `2px` radius, zero shadow.

### 5.5 Brand Anti-Counterfeit Radar (Desktop Studio)
* Uses the **exact same warm archival palette** (consistency across mobile + desktop makes the split-screen video demo look cohesive and unmistakable).
* Top row: 4-column hairline KPI strip (`ISSUED PASSPORTS`, `CLAIMED BY BUYERS`, `24H VERIFICATIONS`, `ACTIVE CLONE ALERTS` — crimson ink only when `> 0`).
* Main ledger table: crisp `1px` horizontal rows, monospace timestamps, severity stamps (`INFO`, `WARNING`, `CRITICAL` in crisp solid border tags), direct OKLink tx link on every on-chain event.

---

## 6. Physical Printed Certificate Card Specification (85 mm × 120 mm)

See ready-to-print file: `design/printable-certificate-card.html`.
* **Paper Stock:** Uncoated matte warm ivory **300–350 gsm** cardstock (e.g., Concorde / Mohawk Eggshell / Art Carton Matte — avoid glossy laminate to prevent phone camera glare during filming).
* **Dimensions:** `85 mm × 120 mm` portrait with `3 mm` bleed & hairline crop marks.
* **Front Side:**
  * Top archival header: `ETCH` (left) · `ARCHIVAL CERTIFICATE` (right) over a `1px` black rule.
  * Artifact title in editorial serif + Brand name & origin in uppercase mono.
  * Centered `40 mm × 40 mm` high-contrast QR code (`#141412` on `#FDFCF9`, ECC Level `H`, generous `5 mm` quiet zone).
  * Bottom instruction: `POINT PHONE CAMERA TO VERIFY · NO APP OR WALLET REQUIRED` + `IMMORTAL ON X LAYER DEWEB`.
* **Back Side:**
  * Top: Serial Number, Edition, Material Spec, and Manufacturing Date in a 2×2 hairline ledger.
  * Center: **SEALED OWNERSHIP PIN** recessed box (`46 mm × 18 mm`) printing `7K9M-2X4P` inside—designed to be covered by a standard `45×15mm` metallic silver scratch-off sticker (or folded paper seal for filming).
  * Bottom: Plain-English 3-step guide (*1. Scan front QR → 2. Reveal PIN → 3. Claim Ownership at Zero Cost*) + Clone Protection notice.
