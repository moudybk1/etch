# Etch — Complete Master Blueprint & Engineering Package
**Hackathon:** X Layer Build X Series — TapeOut Accelerate (Oct 16 – Dec 7, 2026)  
**Target Direction:** Apps / Online Services (Real-World Assets & Web2 Mass Adoption)  
**Name Meaning:** *In craft, etching carves a permanent mark into metal. In silicon tape-out, etching imprints deterministic logic onto a chip.*
**Core Thesis:** *Immortal Proof of Origin for Physical Goods — Zero Server, Zero Wallet, Zero 404.*

---

## Executive Overview

**Etch** solves two structural failures in physical product authentication—**Web2 Link Rot (`404 Not Found`)** when brands stop paying hosting bills, and **Copy-Paste QR Counterfeiting** where counterfeiters photocopy one legitimate QR code onto hundreds of fake units—while eliminating Web3 onboarding friction for everyday buyers.

Every product passport lives permanently on **X Layer DeWEB (`TapeKit`)**, serves high-resolution provenance media (macro photography & craftsmanship clips) gas-free via **TapeRelay**, verifies authenticity and counterfeit-clone anomalies through a deterministic **TapeOut Circuit (`EtchVerifyGate`)**, and anchors ownership & resale provenance on **X Layer Mainnet**.

---

## Package Directory & Contents

### 1. Product, Architecture & Strategy Documentation (`docs/`)
| File | Description |
| :--- | :--- |
| `docs/01-SYSTEM-BLUEPRINT-AND-ARCHITECTURE.md` | Full two-layer architecture (*Immortal Layer* vs. *Brand Ops Layer*), X Layer + TapeOut + TapeRelay integration, zero-server survivability, and scaling roadmap. |
| `docs/02-PRD-PRODUCT-REQUIREMENTS-DOCUMENT.md` | Complete PRD: problem analysis, personas, 18 functional requirements with Gherkin acceptance criteria, non-functional targets, unit economics, GTM, and competitive moat. |
| `docs/03-MVP-SCOPE-AND-6-DAY-EXECUTION-PLAN.md` | Strict MoSCoW MVP scope, day-by-day engineering schedule (Dec 2–7, 2026), technical risk register with fallbacks, and post-hackathon milestone plan for staged prize payouts. |
| `docs/04-USER-FLOWS-AND-STATE-MACHINES.md` | End-to-end user journeys for all 6 scenarios (issuance, zero-wallet scan, gasless claim, clone trap, secondary resale transfer, revocation) + state machine & edge cases. |
| `docs/05-TAPEOUT-CIRCUIT-SPECIFICATION.md` | Complete hardware/logic specification for `EtchVerifyGate` (6-bit input, 3-bit verdict), Boolean algebra, NAND-gate reduction, and full 64-row truth table. |
| `docs/06-SECURITY-AND-THREAT-MODEL.md` | STRIDE threat model, PIN entropy & salting math, zero-knowledge-style commitment for gasless recovery, anti-bruteforce & anti-frontrunning defenses, and audit checklist. |
| `docs/07-API-SPECIFICATION.md` | Full REST API specification for Issuer Studio, Brand Anti-Counterfeit Radar, and the Gasless Consumer Relayer (auth, payloads, status codes, rate limits). |
| `docs/08-DATABASE-AND-DATA-SCHEMAS.md` | PostgreSQL DDL schema, indexing strategy, event indexer synchronization design, Solidity storage layout, and TapeRelay manifest JSON schema. |
| `docs/09-DESIGN-SYSTEM-ARCHIVAL-PROVENANCE.md` | Complete **Anti-AI-Slop** design system (*Swiss Horological Certificate & Museum Dossier*): forbidden patterns, color/type/spacing tokens, component specs, and 85x120mm print card layout. |
| `docs/10-QA-TESTING-RUNBOOK-AND-SUBMISSION-KIT.md` | 20-case QA matrix, production deployment runbook, ready-to-paste Google Form submission copy, 3-minute split-screen video demo script & shot list, and Judge Q&A cheat sheet. |

### 2. Ready-to-Use Code, Schemas & Prototypes
| Folder / File | Description |
| :--- | :--- |
| `contracts/src/TapeOutCircuitAdapter.sol` | **V2 Hardened:** Pluggable `IEtchCircuitAdapter` + `TapeOutCircuitAdapter` + `PureBooleanFallbackAdapter` decoupling `EtchRegistry` from X Layer processor ABI variations. |
| `contracts/src/EtchRegistry.sol` | **V2 Hardened:** Circuit-enforced Solidity `0.8.24` registry where `EtchVerifyGate` actively governs both read-only verification AND `claimPassport()` state transitions. |
| `contracts/test/EtchRegistry.t.sol` | Comprehensive Foundry test suite covering issuance, valid claims, clone trap detection, brute-force locking, transfers, revocation, and all 64 circuit vectors. |
| `contracts/script/DeployXLayer.s.sol` | Foundry deployment script configured for X Layer Mainnet (Chain ID `196`). |
| `contracts/foundry.toml` | Foundry configuration with X Layer RPC and OKLink verifier settings. |
| `circuit/etch_verify_gate.blif` | Valid BLIF netlist implementing the exact 6-input, 3-output `EtchVerifyGate` logic. |
| `circuit/test_vectors.json` | All 64 exhaustive test vectors (`0` through `63`) verified programmatically against the circuit logic. |
| `api/openapi.yaml` | Complete OpenAPI 3.1.0 specification for all backend and gasless relayer endpoints. |
| `database/schema.sql` | Ready-to-run PostgreSQL schema with tables, indexes, views, and operational constraints. |
| `database/taperelay-manifest.schema.json` | Strict JSON Schema validating TapeRelay product media manifests (+ example JSON). |
| `design/archival-tokens.css` | Production CSS variables and editorial utility styles for the *Archival Provenance* design system. |
| `design/mobile-passport-prototype.html` | **Unit 1 (Air-Gapped DeWEB):** Zero outbound Web2 `fetch()` calls; reads X Layer + TapeRelay natively and links cleanly to the Claim Gateway. |
| `design/claim-gateway-prototype.html` | **Unit 2 (Claim & Resale Gateway):** Single lightweight page for 8-char PIN entry, local self-custodial Recovery Code generation, Clone Trap testing, and resale transfer. |
| `design/studio-radar-prototype.html` | **Unit 3 (2-Tab Issuer Studio & Radar):** Consolidated desktop app (Tab 1: Issue & Print 85×120mm Card; Tab 2: Live Brand Anti-Counterfeit Radar). |
| `design/printable-certificate-card.html` | Print-ready 85mm × 120mm physical certificate card (front QR + back sealed PIN box) with crop marks for your physical demo prop. |
| `config/.env.example` | Complete environment configuration template for X Layer Mainnet, TapeOut, TapeRelay, Relayer, and PostgreSQL. |

---

## Quick Start (Day 1 Checklist)
1. Open `design/mobile-passport-prototype.html` in a browser to inspect the exact *Archival Provenance* mobile UX and test the Clone Trap interaction immediately.
2. Open `design/printable-certificate-card.html` in Chrome/Safari and print at 100% scale on 310gsm warm ivory cardstock to prepare your physical demo prop.
3. Read `docs/03-MVP-SCOPE-AND-6-DAY-EXECUTION-PLAN.md` and `docs/10-QA-TESTING-RUNBOOK-AND-SUBMISSION-KIT.md` to lock your daily milestones ahead of the **Dec 7, 2026 23:59 UTC** deadline.
4. Run Foundry tests against `contracts/` and verify your TapeOut `Processor Address` and `Circuit ID` from the official TapeOut X Layer documentation/Telegram channel before deploying to X Layer Mainnet.
