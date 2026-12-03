# Etch — app

Working implementation of the Etch v2 package (`../etch-v2-master-package`): contracts, gasless relayer + Radar API, and the three UI units.

| Unit | URL | What |
| :-- | :-- | :-- |
| Landing page | `/` | What Etch is, with a clone-trap demo and circuit playground running the real gate logic |
| Issuer Studio + Radar | `/studio` | Brand wallet registers, issues passports, prints the 85×120mm card, watches live alerts |
| Mobile Passport | `/p#0x<serialHash>` | Read-only verification straight from the chain + SHA-256-verified media |
| Claim Gateway | `/claim#serial=0x…` | Zero-wallet PIN claim, clone trap, resale transfer |

## Run locally (zero config)

```bash
npm install
npm run dev
```

Starts a local anvil chain (state kept in `data/`), deploys the registry, serves everything on `http://localhost:3210` (landing page at `/`, Studio at `/studio`).
In Studio choose **Use local dev wallet**, register a brand, issue a passport, open its passport link, claim with the PIN shown on the card.
To scan with a phone on the same Wi-Fi, open Studio at the LAN address the script prints, so the QR points somewhere the phone can reach.

## Test

```bash
npm test        # local: 9 Foundry tests (incl. 64 circuit vectors), JS gate + TAP-02 netlist 64/64, 12-step e2e
npm run test:fork   # same e2e on a local fork of X Layer mainnet: real tapeout, real deploy script, real DeWEB publish
```

The e2e covers SIWE, upload, claim, wrong PIN, clone trap, brute-force lock, transfer, revocation, radar and rate limits. `test:fork` spends nothing: it tapes EtchVerifyGate out on the live TapeOut processor inside a local fork, deploys with `contracts/script/DeployXLayer.s.sol`, runs every claim through the real `eval()`, and writes the passport into the circuit's DeWEB container.

## Run against X Layer mainnet

Needs: Node 22, Foundry, two plain EOA wallets (not smart / EIP-7702 wallets; the deployer must be able to receive ERC-1155 transistors). Deployer ≈ 0.1 OKB, relayer ≈ 0.05 OKB.

1. `cp .env.example .env`; fill `DEPLOYER_PRIVATE_KEY`, `RELAYER_PRIVATE_KEY` + `RELAYER_PUBLIC_ADDRESS`, `JWT_SECRET` and `IP_HASH_SALT` (`openssl rand -hex 32` each).
2. **Tape out the circuit** (≈ 0.002 OKB): `npm run tapeout` shows the cost, `npm run tapeout -- --yes` mints 20 NAND transistors, calls `tapeout(netlist, 6, 3)` on TapeOut CPU #12 and checks all 64 vectors with the live `eval()`. Copy the printed `TAPEOUT_*` lines into `.env`.
3. **Deploy the registry**: `npm run deploy` (add `-- --verify` with `OKLINK_API_KEY` to verify on OKLink). Copy the printed EtchRegistry address into `REGISTRY_ADDRESS`.
4. **Host the server** with a stable public HTTPS URL and set `PUBLIC_BASE_URL` to it (any Node 22 host; `DATABASE_URL` for Postgres, or leave empty for embedded PGlite on one machine). `npm start`, then check `GET /api/v1/health`: `relayerStatus: HEALTHY`, your processor and circuit id.
5. **Publish the passport on DeWEB** (≈ 0.08 OKB to open the container once, then gas): set `PUBLIC_RPC_URL=https://rpc.xlayer.tech`, `RELAY_NODES=<PUBLIC_BASE_URL>`, `CHAIN_ID=196`, then `npm run publish:deweb` and `npm run publish:deweb -- --yes`. Set `PASSPORT_BASE_URL` to the printed `https://<id>-2-12.tapekit.org/` and restart the server so new QR codes point at it.
6. **Real test**: in Studio connect OKX Wallet / MetaMask, register the brand, issue `DEMO-LIVE-01`, `JUDGE-TEST-01` and `JUDGE-CLONE-01` with real photos, print the cards, scan with a phone, claim, then claim `JUDGE-CLONE-01` twice to fire the clone trap on Radar.

The DeWEB file is immutable: when `PUBLIC_BASE_URL` or `RELAY_NODES` change, run step 5 again.

## Layout

- `contracts/` — from the package, plus `via_ir = true` (the registry does not compile without it), tests for QA-01/16/17, and `TapeOutCircuitAdapter` calling the live processor ABI `eval(uint256,bytes) returns (bytes)` (checked on mainnet).
- `scripts/netlist.mjs` — EtchVerifyGate as a 20-NAND TapeOut TAP-02 netlist + simulator (matches live `eval()` on 6 existing mainnet circuits); `scripts/tapeout.mjs`, `scripts/publish-deweb.mjs` — the one-time mainnet steps.
- `server.mjs` — API per `docs/07`, relayer, `/v1/objects/<sha256>` media store, `/rpc` allowlisted proxy, page serving.
- `web/` — the landing page and the three app pages (ported from `design/*.html`); `web/src/etch.js` holds the ABI + hashing rules shared with the server; `web/base.css` holds the design tokens, buttons and notices shared by all three pages.
- `db/schema.sql` — package schema + `relay_objects`, `idempotency_keys`, `radar_events.verdict_code`.

## Known limits

- **TapeOut** contracts are in their test period, upgradeable and unaudited (their own notice). If `eval()` ever changes, swap the adapter with `setCircuitAdapter()`; the registry stays.
- **TapeRelay mirror**: setting `TAPERELAY_KEY` mirrors uploads to your relay nodes (plain upload, no claim step). Not yet run against live nodes; media is always served from this server's `/v1/objects/<sha256>` too.
- No background chain indexer: Radar is fed by the relayer and Studio. Passports issued outside Studio appear on their first scan or claim.
