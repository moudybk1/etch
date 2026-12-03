// `npm run tapeout`: tape out EtchVerifyGate on a TapeOut CPU on X Layer mainnet and prove it on-chain.
// 1. buys the NAND transistors the netlist burns, 2. tapeout(netlist, 6, 3), 3. eval() all 64 vectors live.
// With TAPEOUT_CIRCUIT_ID already set it only re-runs step 3. Dry run unless --yes.
import { parseEventLogs, toHex } from 'viem'
import { etchVerifyGate } from './netlist.mjs'
import { FACTORY, OPENER, abi, confirmOrExit, connect, cpuIndex, dewebUrl, okb } from './xlayer.mjs'
import { gate } from '../web/src/gate.js'

const { account, pub, read, write } = await connect()
const net = etchVerifyGate()
const idx = cpuIndex()
const cpu = await read(FACTORY, 'cpuAt', [BigInt(idx)])
console.log(`CPU #${idx} "${await read(cpu, 'name')}" at ${cpu}\nWallet ${account.address}  balance ${okb(await pub.getBalance({ address: account.address }))}`)

let id = process.env.TAPEOUT_CIRCUIT_ID ? BigInt(process.env.TAPEOUT_CIRCUIT_ID) : null
if (id === null) {
  const transistors = await read(cpu, 'transistorsContract')
  const NAND = await read(transistors, 'NAND')
  const [have, price, protocolFee, tapeoutFee] = await Promise.all([
    read(transistors, 'balanceOf', [account.address, NAND]), read(transistors, 'mintPrice'),
    read(transistors, 'protocolFee'), read(cpu, 'TAPEOUT_FEE'),
  ])
  const need = BigInt(net.gates) > have ? BigInt(net.gates) - have : 0n
  const mintValue = need ? need * price + protocolFee : 0n // verified by eth_call: n * mintPrice + protocolFee
  confirmOrExit([
    `\nEtchVerifyGate: ${net.gates} NAND gates, 6 inputs, 3 outputs`,
    need ? `mint ${need} NAND transistors: ${okb(mintValue)}` : `NAND transistors: have ${have}, enough`,
    `tapeout fee: ${okb(tapeoutFee)}`,
    `total ≈ ${okb(mintValue + tapeoutFee)} + gas`,
  ])
  if (need) await write(transistors, 'mint', [NAND, need], mintValue)
  const { result, receipt } = await write(cpu, 'tapeout', [net.hex, net.nIn, net.nOut], tapeoutFee)
  id = parseEventLogs({ abi, logs: receipt.logs, eventName: 'TapedOut' })[0]?.args.circuitId ?? result
}

// Prove the live circuit, not our simulation of it.
const info = await read(cpu, 'circuitInfo', [id])
let ok = 0
for (let i = 0; i < 64; i++) {
  const out = await read(cpu, 'eval', [id, toHex(i, { size: 1 })])
  if ((parseInt(out.slice(2, 4) || '0', 16) & 7) === gate(i)) ok++
  else console.error(`  ✗ input ${i.toString(2).padStart(6, '0')}: chain says ${out}, expected ${gate(i)}`)
}
if (ok !== 64) {
  console.error(`\nCircuit #${id} matched ${ok}/64 vectors. Do NOT deploy with it.`)
  process.exit(1)
}
console.log(`
Circuit #${id} on CPU #${idx}: ${info[3]} gates, ${info[2]} latches, eval() matches 64/64 vectors.
Owner ${await read(cpu, 'ownerOf', [id])}
Container (ERC-6551) ${await read(OPENER, 'accountOf', [cpu, id])}  — DeWEB host ${dewebUrl(id, idx)}

Put these in .env:
TAPEOUT_PROCESSOR_ADDRESS=${cpu}
TAPEOUT_CIRCUIT_ID=${id}
TAPEOUT_CPU_INDEX=${idx}`)
