// `npm run publish:deweb`: put dist/passport-deweb.html on X Layer DeWEB as index.html of the
// EtchVerifyGate circuit's own container, so the passport is served from chain at <id>-2-<cpu>.tapekit.org.
// Needs the wallet that owns the circuit (the one that ran `npm run tapeout`). Dry run unless --yes.
import { readFileSync } from 'node:fs'
import { planSitePublish, executeSitePublish } from '@taperelay/client'
import { FACTORY, OPENER, SITE_REGISTRY, confirmOrExit, connect, cpuIndex, dewebUrl, okb } from './xlayer.mjs'

const { account, pub, wallet, read, write } = await connect()
if (!process.env.TAPEOUT_CIRCUIT_ID) {
  console.error('Set TAPEOUT_CIRCUIT_ID (from `npm run tapeout`) in .env.')
  process.exit(1)
}
const id = BigInt(process.env.TAPEOUT_CIRCUIT_ID)
const cpu = await read(FACTORY, 'cpuAt', [BigInt(cpuIndex())])
const owner = await read(cpu, 'ownerOf', [id])
if (owner.toLowerCase() !== account.address.toLowerCase()) {
  console.error(`Circuit #${id} is owned by ${owner}, not ${account.address}. Use the owner's DEPLOYER_PRIVATE_KEY.`)
  process.exit(1)
}

const bytes = new Uint8Array(readFileSync(new URL('../dist/passport-deweb.html', import.meta.url)))
const files = [{ path: 'index.html', contentType: 'text/html', bytes }]
const container = await read(OPENER, 'accountOf', [cpu, id])
const opened = await read(OPENER, 'isDeployed', [cpu, id])
const openFee = opened ? 0n : await read(OPENER, 'FEE')

// The site library talks to the chain through { call, send }; send = one confirmed tx from the owner.
const chain = {
  call: async ({ to, data }) => (await pub.call({ to, data })).data ?? '0x',
  async send({ to, data }) {
    const hash = await wallet.sendTransaction({ to, data })
    const r = await pub.waitForTransactionReceipt({ hash })
    if (r.status !== 'success') throw new Error(`site tx reverted: ${hash}`)
  },
}
const plan = await planSitePublish({ chain, registry: SITE_REGISTRY, container, files, fallback: 'index.html' })
confirmOrExit([
  `Container ${container} of circuit #${id} (${opened ? 'open' : `not open yet: open() costs ${okb(openFee)}`})`,
  `index.html ${(bytes.length / 1024).toFixed(1)} KB: ${plan.files[0].reason}, ${plan.txs} transaction(s) to SiteRegistry`,
])

if (!opened) await write(OPENER, 'open', [cpu, id], openFee)
await executeSitePublish({ chain, plan, files, onStep: ({ done, total }) => process.stdout.write(`\r  writing index.html ${done}/${total}`) })
console.log(`\n\nLive: ${dewebUrl(id)}\nSet PASSPORT_BASE_URL=${dewebUrl(id)} so new QR codes point at it.`)
