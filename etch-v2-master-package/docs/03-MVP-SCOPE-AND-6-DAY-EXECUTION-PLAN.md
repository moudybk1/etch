# 03 — MVP Scope, 6-Day Execution Plan & Risk Register

## 1. Deadline & Submission Window
* **Official Provisional Deadline:** Monday, **December 7, 2026 at 23:59 UTC** (**Tuesday, December 8, 2026 at 06:59 WIB**).
* **Internal Hard Freeze Target:** Monday, **December 7, 2026 at 22:00 WIB** (9-hour safety buffer before UTC cutoff).

---

## 2. Strict MoSCoW MVP Scope

### MUST HAVE (Non-Negotiable for Submission)
1. **Verified `EtchRegistry.sol` deployed on X Layer Mainnet** with real transactions (Brand Registration, >=2 Issued Passports, 1 Successful Claim, 1 Clone Alert, 1 Ownership Transfer).
2. **Compiled & Deployed `EtchVerifyGate` TapeOut Circuit** with real `Processor Contract Address` and `Circuit ID` linked inside the contract and displayed on the passport footer.
3. **Live `Mobile Passport Viewer` deployed on X Layer DeWEB (`TapeKit`)** using the *Archival Provenance* design system, loading cleanly on a physical smartphone with zero wallet extensions.
4. **Live TapeRelay Media Integration** loading at least 2 macro photographs + 1 short craftsmanship video clip per sample artifact directly inside the DeWEB passport.
5. **Working Gasless Claim + Clone Trap End-to-End** via the Relayer API (`POST /v1/passports/claim`) feeding real-time alerts to the **Brand Anti-Counterfeit Radar** table.
6. **Physical Demo Prop** (1 real physical item—e.g., silver ring/pendant, watch, or artisan piece—paired with a freshly printed 85×120mm Etch certificate card) recorded live in the **3-minute split-screen demo video**.

### SHOULD HAVE (Include if Ahead of Schedule on Day 4–5)
* Printable PDF export button inside Issuer Studio (`jspdf` or print stylesheet).
* Secondary resale ownership transfer UI working live inside the Mobile Passport.
* Two sample passports pre-seeded for judges in the submission form (1 Unclaimed with public test PIN, 1 Already Claimed to test the Clone Trap).

### WON'T HAVE IN MVP (Explicitly Deferred to Post-Hackathon Milestones)
* Physical NFC chip encoding (NTAG 424 DNA).
* Fiat Stripe checkout for brands (use X Layer OKB/USDT or demo issuance mode).
* Multi-user team roles / enterprise RBAC / Shopify plugin.
* AI-based fraud scoring heatmaps.

---

## 2.5 Consolidated 3-Unit Production Scope (5.5-Day Hard Freeze)
To eliminate multi-page frontend bloat and guarantee polished delivery before **Dec 7, 23:59 UTC**, the entire UI surface is consolidated into **3 lean units** (each already prototyped in `design/`):
1. **Unit 1 — `passport-deweb`** (`< 150 KB` gzipped single-file HTML on X Layer DeWEB): Air-gapped read-only verification + TapeRelay media viewer + provenance timeline + deep-link button to Unit 2.
2. **Unit 2 — `claim-gateway`** (1 mobile page at `claim.etch.app`): 8-char PIN claim + local self-custodial `ET-XXXX` Recovery Code + Clone Trap trigger + Resale Transfer tab.
3. **Unit 3 — `studio-web`** (1 desktop page with **strictly 2 tabs** at `studio.etch.app`): Tab 1 = *Issue Passport & Print 85×120mm Card*; Tab 2 = *Live Brand Anti-Counterfeit Radar* (3-second auto-refresh).

## 3. Day-by-Day 5.5-Day Execution Schedule (Wed Dec 2 Afternoon – Mon Dec 7, 2026)

### Day 1 — Wednesday, Dec 2: Infrastructure Lock & Protocol Verification
**Goal:** Eliminate all unknown unknowns with X Layer, TapeOut, and TapeRelay before building UI.
* **[Morning / 2h]** Join official TapeOut Accelerate Telegram group; confirm exact X Layer Mainnet addresses for TapeOut `Processor`, `TapeKit` DeWEB upload CLI/tool, and active `TapeRelay` Alpha nodes (`relay1`–`relay5`). Fund 2 X Layer wallets with small OKB (1 deployer/brand wallet, 1 gasless relayer wallet).
* **[Afternoon / 3h]** Initialize Foundry repo (`contracts/`). Load `EtchRegistry.sol` and `EtchRegistry.t.sol`. Run `forge test -vvv` until 100% of unit & 64-vector tests pass locally.
* **[Evening / 3h]** Run `circuit/etch_verify_gate.blif` through TapeOut's circuit tooling (`TapeOut Build` / `Forgeout` / official canvas) to tape out `EtchVerifyGate` on X Layer and record the official `Processor Address` and `Circuit ID`. Execute one standalone Node.js test uploading & fetching a 200 KB WebP photo via `@taperelay/client`.
* **Day 1 Exit Gate:** Local Foundry tests pass 100%; TapeRelay upload/read works; X Layer wallets funded; official TapeOut circuit specs verified.

### Day 2 — Thursday, Dec 3: Mainnet Contract Deploy & Relayer API
**Goal:** Freeze the on-chain backend and database so Days 3–4 are pure product & UX velocity.
* **[Morning / 3h]** Update `ITapeOutProcessor` interface in `EtchRegistry.sol` to match the verified X Layer TapeOut processor ABI. Deploy `EtchRegistry` to X Layer Mainnet using `DeployXLayer.s.sol` and verify source code on OKLink Explorer.
* **[Afternoon / 3h]** Provision free PostgreSQL database (Supabase or Neon) and execute `database/schema.sql`. Scaffold `apps/studio-web` (Next.js App Router + TypeScript).
* **[Evening / 3h]** Build core API routes: `POST /api/v1/passports/claim`, `POST /api/v1/passports/transfer`, `POST /api/v1/radar/telemetry`, and `GET /api/v1/brand/radar`. Test full claim & Clone Trap lifecycle via `curl`/Postman against X Layer Mainnet.
* **Day 2 Exit Gate:** Verified contract live on X Layer Mainnet; gasless claim and duplicate-claim `AnomalyDetected` events confirmed on OKLink and stored in PostgreSQL.

### Day 3 — Friday, Dec 4: DeWEB Mobile Passport & TapeRelay Media
**Goal:** Ship the star deliverable—the immortal Mobile Passport on X Layer DeWEB.
* **[Morning / 3h]** Scaffold `apps/passport-deweb` (Vite + Preact + `vite-plugin-singlefile`). Port `design/archival-tokens.css` and `design/mobile-passport-prototype.html` into live components wired to X Layer read-only RPC (`viem`).
* **[Afternoon / 3h]** Wire `@taperelay/client` to fetch `manifest.json` + macro images + craftsmanship clip with SHA-256 verification and smooth progressive loading states. Wire Claim Box & Transfer Drawer to the Relayer API.
* **[Evening / 3h]** Build single-file HTML output (`npm run build`), verify bundle size `< 150 KB` gzipped and zero external CDN requests, and **deploy to X Layer DeWEB** inside your TapeOut Circuit Container. Test opening the live DeWEB URL on your physical smartphone over 4G!
* **Day 3 Exit Gate:** Live DeWEB URL opens cleanly on a real phone browser without a wallet, displaying real X Layer state and TapeRelay media.

### Day 4 — Saturday, Dec 5: Issuer Studio, Printable Card & Brand Radar
**Goal:** Complete the B2B brand workflow and live counterfeit monitoring dashboard.
* **[Morning / 3h]** Build **Issuer Studio** (`apps/studio-web`): OKX Wallet connect (`wagmi`/`viem`), Brand Registration card, and Passport Issuance Wizard (client-side PIN/salt generation, TapeRelay upload, `issuePassport()` tx).
* **[Afternoon / 3h]** Wire **Printable Certificate Card** preview + print/PDF export (QR automatically bound to `https://<your-deweb-url>/#0x<serialHash>`).
* **[Evening / 3h]** Build **Brand Anti-Counterfeit Radar** (`/radar` page) in matching *Archival Provenance* editorial styling: summary KPIs, live passport ledger, and 3-second polling/SSE feed that flashes new `CRITICAL` clone alerts with OKLink tx links. Deploy `studio-web` to Vercel.
* **Day 4 Exit Gate:** Complete end-to-end loop works in production (Studio Issue → Print QR → Phone Scan DeWEB → Claim → Clone Trap → Laptop Radar Alert).

### Day 5 — Sunday, Dec 6: Physical Prop Production, QA & Polish
**Goal:** Transform a working prototype into an unforgettable physical-digital demonstration.
* **[Morning / 3h]** Choose your physical artifact (e.g., handcrafted silver ring/pendant, mechanical watch, or artisan collectible). Shoot 2 crisp macro photos (natural daylight on textured linen/stone) + 1 clean 8-second craftsmanship/detail video clip.
* **[Afternoon / 3h]** Mint 3 real passports on X Layer Mainnet:
  1. `DEMO-LIVE-01`: Unclaimed — printed on real 310gsm cardstock for your video recording.
  2. `JUDGE-TEST-01`: Unclaimed — keep untouched so judges can test claiming live with the test PIN in your submission form.
  3. `JUDGE-CLONE-01`: Pre-claimed — so judges can immediately trigger the Clone Trap without needing a fresh item.
* **[Evening / 3h]** Execute the full 20-case QA checklist (`docs/10-QA-TESTING-RUNBOOK-AND-SUBMISSION-KIT.md`), including **QA-03 (Zero-Server Resilience Test)**. Fix every visual or latency rough edge.
* **Day 5 Exit Gate:** Printed physical card scans in `< 1 second`, zero console errors, all 20 QA tests green.

### Day 6 — Monday, Dec 7: Video Production, GitHub Polish & Early Submission
**Goal:** Produce a winning 3-minute demo video and submit hours ahead of deadline.
* **[Morning / 4h]** Record split-screen demo footage (clean desk lighting, physical camera filming your hand scanning the card next to the artifact + crisp 1080p phone/laptop screen capture). Record clear English voiceover and edit tightly to **2:45 – 2:58** (strictly under 3:00).
* **[Afternoon / 3h]** Polish public GitHub repo (`README.md`, architecture diagram, verified contract addresses, live DeWEB URL, test PINs for judges). Upload demo video (YouTube Unlisted/Public + backup link).
* **[Evening / 2h]** Fill out official X Layer TapeOut Accelerate Google Form using prepared copy from `docs/10`. Double-check every address, link, and wallet field. **Submit by 22:00 WIB.**

---

## 4. Technical Risk Register & Fallback Plans

| Risk | Probability | Impact | Concrete Mitigation / Fallback |
| :--- | :--- | :--- | :--- |
| **TapeRelay Alpha node downtime or slow video streaming** | Medium | High | Keep images under 250 KB WebP and video under 3 MB MP4; configure automatic multi-node fallback (`relay1`–`relay5`); include graceful poster image fallback if video chunk stalls. |
| **TapeOut Processor ABI differs slightly from draft interface** | Medium | High | Lock exact ABI on **Day 1 Morning** via official Telegram/docs. Keep `verifyPassportStatus()` modular with an adapter contract or exact bit-packing wrapper. |
| **DeWEB sandbox blocks external API call from `passport-deweb` to Relayer** | High | Critical | **Verify Day 3 immediately!** TapeKit's strict DeWEB kernel blocks off-chain fetches inside the sandbox. **Clean Architectural Solution:** Reading authenticity + TapeRelay media runs 100% natively inside DeWEB (zero off-chain calls); clicking *"Claim Ownership / Transfer"* either uses TapeRelay's native gas-free messaging channel to notify the Relayer OR opens a deep link to `https://claim.etch.app/?serial=0x...` (explicitly labeled as the optional gasless convenience gateway, while verification remains 100% immortal on DeWEB). |
| **Camera fails to focus on printed QR during live video** | Low | Medium | Print QR at minimum **38mm × 38mm** with error correction level `H`, high contrast (`#141412` on `#FDFCF9`), and quiet zone >= 5mm on matte (non-glossy!) cardstock so studio lights don't cause glare. |
| **Relayer wallet runs out of OKB gas** | Low | Medium | Pre-fund Relayer with `0.5 OKB` (enough for thousands of X Layer txs) and add low-balance warning in `/api/v1/health`. |

---

## 5. Post-Hackathon Staged Milestone Plan (For Prize Payout Negotiations)
Per official Terms & Conditions Section 6, prizes are paid in stages as winning teams grow their projects with X Layer and TapeOut. Present this 90-day roadmap proactively during Demo Day:
* **Stage 1 (Days 1–30):** Onboard 3 real artisan/indie brand pilot partners (150+ real physical products tagged on X Layer Mainnet); publish open-source `@etch/verify-sdk`.
* **Stage 2 (Days 31–60):** Launch cryptographic NFC (NTAG 424 DNA) tap support, Telegram/Discord Brand Radar alert bots, and automated **FabX DeWEB Acceleration** integration so popular brand passports earn ecosystem weight.
* **Stage 3 (Days 61–90):** Launch self-serve USDT/OKB billing, Shopify/WooCommerce issuance plugin, and EU Digital Product Passport (DPP) JSON-LD export targeting 2,500+ active physical passports on X Layer.
