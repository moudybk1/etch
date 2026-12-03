// EtchVerifyGate as a TapeOut TAP-02 netlist, plus a reference simulator for it.
// TAP-02: no header; NAND record = 00 | a:u24 | b:u24 (big-endian). Wire 0 = const 0, wire 1 = const 1,
// wires 2..1+nIn = inputs, then each NAND appends one wire. Outputs = the last nOut wires, first one = output bit 0.
// eval(id, bytes) packs bits LSB-first: bit i = (byte[i >> 3] >> (i & 7)) & 1, for inputs and outputs alike.

/** Builds the 20-NAND EtchVerifyGate. Same equations as web/src/gate.js and PureBooleanFallbackAdapter. */
export function etchVerifyGate() {
  const recs = []
  let next = 2 + 6
  const nand = (a, b) => { recs.push([a, b]); return next++ }
  const [E, N, C, P, A, W] = [2, 3, 4, 5, 6, 7]

  const nA = nand(A, A)
  const t1 = nand(N, nA) //            !N | A
  const nt1 = nand(t1, t1)
  const X0 = nand(nt1, C) //           !N | A | !C
  const m = nand(C, P)
  const x = nand(nand(C, m), nand(P, m)) // C ^ P
  const q = nand(nA, x) //             !(!A & (C ^ P))
  const X1 = nand(N, q) //             !N | (!A & (C ^ P))
  const r = nand(nand(P, P), W) //     P | !W
  const s = nand(C, r) //              !(C & (P | !W))
  const X2 = nand(nt1, s) //           !N | A | (C & (P | !W))
  const n0 = nand(E, X0), n1 = nand(E, X1), n2 = nand(E, X2)
  nand(n0, n0); nand(n1, n1); nand(n2, n2) // y0, y1, y2: the last three wires, in output order

  const u24 = (v) => v.toString(16).padStart(6, '0')
  return { hex: '0x' + recs.map(([a, b]) => '00' + u24(a) + u24(b)).join(''), nIn: 6, nOut: 3, gates: recs.length }
}

/** Evaluates a NAND-only TAP-02 netlist the way the processor's eval() does. Returns the output bits as an integer. */
export function simulate(hex, nIn, nOut, input) {
  const b = Buffer.from(hex.replace(/^0x/, ''), 'hex')
  const w = [0, 1, ...Array.from({ length: nIn }, (_, i) => (input >> i) & 1)]
  for (let o = 0; o < b.length; o += 7) {
    if (b[o] !== 0) throw new Error(`op ${b[o]} at byte ${o}: only NAND is simulated`)
    w.push(1 - (w[b.readUIntBE(o + 1, 3)] & w[b.readUIntBE(o + 4, 3)]))
  }
  return w.slice(-nOut).reduce((acc, bit, i) => acc | (bit << i), 0)
}
