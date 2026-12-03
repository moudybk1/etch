# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary (confirmed): hackathon judges** of X Layer Build X Series: TapeOut Accelerate (deadline 2026-12-07 23:59 UTC). They open the landing page and the live demo, watch a 3-minute split-screen video, and decide within seconds whether this is a credible, modern product built natively on X Layer, TapeOut, DeWEB and TapeRelay.
- Product users the judges evaluate on behalf of: artisan and indie brands issuing passports in Issuer Studio and watching the Radar (desktop); buyers scanning a printed QR with a phone camera, with no wallet, then claiming with a sealed PIN (mobile).

## Product Purpose

Etch gives each physical item (handcrafted jewelry, watches, art, collector editions) a passport that cannot 404 and cannot be copy-pasted. Passports are read straight from X Layer, hosted on X Layer DeWEB, media verified by SHA-256; first ownership needs a one-time PIN from the physical card; every duplicate or brute-force claim is logged on-chain and fires on the brand's Radar. Success for this round: judges understand the mechanism and want to click into the app.

## Positioning

The clone trap: copying the QR does not copy ownership, and the attempt itself becomes on-chain evidence. A TapeOut circuit (EtchVerifyGate, 20 NAND gates, live `eval()`) decides every claim, and the passport lives on DeWEB inside that circuit's own container, so verification survives Etch shutting down. Zero wallet, zero gas for buyers.

## Operating Context

- Surfaces: landing `/` (pitch + live demo of the clone trap and the circuit), Issuer Studio `/studio` (tab 1 issue + print the 85×120 mm card, tab 2 Radar with 3 s refresh), Mobile Passport `/p#0x…` (read-only, also shipped as one file to DeWEB under a 150 KB gzip budget, zero external fonts/requests), Claim Gateway `/claim` (PIN claim, recovery code, resale transfer).
- Demo flow judges see: Studio issue → print card → phone scan → claim → photocopied QR → clone alert on Radar.
- Pages are single self-contained HTML files built by esbuild (`build.mjs`), no framework; fonts inlined.

## Capabilities and Constraints

- Verdict vocabulary is fixed: #000 INVALID_UNKNOWN, #001 AUTHENTIC_UNCLAIMED, #010 AUTHENTIC_CLAIMED, #011 CLAIM_APPROVED, #100 CLONE_ALERT_DUPLICATE, #101 CLONE_ALERT_BRUTEFORCE, #110 AUTHENTIC_EXPIRED_WARRANTY, #111 REVOKED_VOID.
- Passport page must stay within the DeWEB budget (single file, < 150 KB gzipped, inline CSS/JS only; gateway CSP allows https connect, inline script).
- The printed card must scan reliably: QR at least 38 mm, high contrast, quiet zone.

## Brand Commitments

- Name **Etch** and its terms are binding (confirmed): EtchVerifyGate, verdict codes, Clone Trap, Recovery Code, Radar, Issuer Studio, Passport, sealed PIN.
- Everything else about the look, layout and copy may change (confirmed). The current archival-paper look was judged too vintage, cluttered, static, and not reading as a modern Web3 / X Layer product (confirmed).

## Evidence on Hand

- Working end-to-end app on a local chain; full mainnet path rehearsed on a fork (tapeout, deploy, DeWEB publish).
- No real customers, partners, testimonials, metrics or prices exist. The blueprint's pricing ($1/passport, $49/mo Radar) is a proposed model, not traction; never present it as adoption.
- No real product photography yet (user will shoot the physical prop); demo media must be labeled as sample.

## Product Principles

1. Show the mechanism, don't describe it: the clone trap and the circuit verdict are the story.
2. Buyers never meet crypto: no wallet, no gas, no jargon on buyer surfaces.
3. Every trust claim is checkable on-chain (tx links, circuit id, contract address).
4. The chain is the source of truth; Etch's server is a convenience.

## Accessibility & Inclusion

Mobile pages are used one-handed in shops and at home on phones; tap targets and contrast must hold up outdoors. Respect reduced motion.
