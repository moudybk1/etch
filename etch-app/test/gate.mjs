// The landing page's in-browser circuit and the TAP-02 netlist we tape out must both agree with
// the blueprint's 64 machine-verified vectors.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gate } from '../web/src/gate.js'
import { etchVerifyGate, simulate } from '../scripts/netlist.mjs'

const { vectors } = JSON.parse(readFileSync(new URL('./gate-vectors.json', import.meta.url)))
assert.equal(vectors.length, 64)
const net = etchVerifyGate()
for (const v of vectors) {
  assert.equal(gate(v.inputInt), v.expectedVerdictInt, `input ${v.inputBin} should be ${v.expectedVerdictName}`)
  assert.equal(simulate(net.hex, net.nIn, net.nOut, v.inputInt), v.expectedVerdictInt, `netlist: input ${v.inputBin}`)
}
console.log(`gate: 64/64 vectors match (JS gate + ${net.gates}-NAND TAP-02 netlist)`)
