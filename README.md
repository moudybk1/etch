# Etch

**Proof of origin for physical goods that outlives the brand's servers.** Built for X Layer Build X Series: TapeOut Accelerate.

A printed card with a QR code and a sealed PIN goes with each handmade piece, watch or collectible. Scanning it opens a passport that is stored on X Layer DeWEB, so it never turns into a 404. The buyer claims ownership without a wallet and without paying gas. When someone photocopies the QR onto fakes, every extra claim attempt is logged on-chain and appears on the brand's live Radar.

## How it works

| Layer | What it does |
| :-- | :-- |
| **X Layer mainnet**: `EtchRegistry` | Passport registry, salted PIN commitments, owner commitments, resale history, `AnomalyDetected` events |
| **TapeOut circuit**: `EtchVerifyGate` | 6 inputs, 3 outputs, 20 NAND gates. Its verdict decides every claim inside `claimPassport()`, through the processor's live `eval()` |
| **X Layer DeWEB** | Hosts the Mobile Passport as one HTML file inside the circuit's own ERC-6551 container. Reads chain state directly, with no Etch server in between |
| **TapeRelay-style media** | Content-addressed macro photos and craft clips; every byte is checked against its SHA-256 before it is shown |
| **Gasless relayer + Radar** | Sends claims and transfers on the buyer's behalf, and streams clone alerts to the brand |

A buyer's recovery code is generated in their browser. Only its hash goes on-chain, so neither Etch nor the relayer can move ownership.

## Repository

| Folder | Contents |
| :-- | :-- |
| [`etch-app/`](etch-app/) | The working app: contracts, server, the four pages, the tapeout and deploy scripts, tests. **Start here:** [etch-app/README.md](etch-app/README.md) |
| [`etch-v2-master-package/`](etch-v2-master-package/) | The design blueprint: PRD, architecture, circuit spec, threat model, API spec, design system, QA runbook |

## Try it locally

Requires Node 22 and [Foundry](https://getfoundry.sh).

```bash
cd etch-app
npm install
npm run dev
```

This starts a local chain and serves the landing page at `http://localhost:3210`. Every page is in English and Bahasa Indonesia: the EN / ID switch in the top bar, defaulting to the browser's language (`?lang=id` forces Indonesian). Studio is at `/studio`: choose **Use local dev wallet**, register a brand, issue a passport, open it, then claim it with the PIN on the card.

```bash
npm test            # Foundry (9 tests, all 64 circuit vectors), netlist 64/64, 12-step API e2e
npm run test:fork   # the full mainnet path on a local fork of X Layer: real tapeout, deploy, DeWEB publish
```

## Live deployment

To be filled in after the mainnet deploy ([runbook](etch-app/README.md#run-against-x-layer-mainnet)).

| | |
| :-- | :-- |
| EtchRegistry | — |
| TapeOut processor / circuit ID | — |
| Circuit container (ERC-6551) | — |
| DeWEB passport | — |
| Issuer Studio + Radar | — |
| Demo video | — |

**For judges:** `JUDGE-TEST-01` (unclaimed, test PIN: —) and `JUDGE-CLONE-01` (already claimed, so it triggers the clone trap). Links will be added here.

## License

[MIT](LICENSE)
