// EtchVerifyGate (docs/05 of the blueprint): six facts about a passport in, one of eight verdicts out.
// These are the circuit's three minimized output equations; test/gate.mjs checks all 64 input vectors.
// Bit order (LSB first): E exists, N not revoked, C claimed, P claim in progress, A 3 wrong PINs, W in warranty.
export function gate(bits) {
  const [E, N, C, P, A, W] = [0, 1, 2, 3, 4, 5].map((i) => !!((bits >> i) & 1))
  const y2 = E && (!N || A || (C && (P || !W)))
  const y1 = E && (!N || (!A && C !== P))
  const y0 = E && (!N || A || !C)
  return (y2 ? 4 : 0) | (y1 ? 2 : 0) | (y0 ? 1 : 0)
}
