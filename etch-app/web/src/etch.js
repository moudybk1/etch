// Shared by the server and all three pages: registry ABI + the exact hashing rules
// EtchRegistry.sol enforces. Pure viem, no DOM, no Node APIs.
import { parseAbi, keccak256, encodePacked, zeroAddress } from 'viem'

export const registryAbi = parseAbi([
  'struct TransferRecord { string fromLabel; string toLabel; uint64 transferredAt; bytes32 txNoteHash; }',
  'function relayer() view returns (address)',
  'function verifyCircuitId() view returns (uint256)',
  'function issuanceFeeWei() view returns (uint256)',
  'function brands(address) view returns (string name, string originLocation, address containerAddress, bool isActive, uint64 registeredAt)',
  'function passports(bytes32) view returns (bytes32 serialHash, address brand, string productName, string materialSpec, string tapeRelayManifest, bytes32 pinHash, bytes32 salt, bytes32 ownerCommitment, string ownerDisplayLabel, uint64 manufacturedAt, uint64 warrantyExpiresAt, uint64 claimedAt, uint16 transferCount, uint8 failedClaimAttempts, bool isClaimed, bool isRevoked)',
  'function getProvenance(bytes32) view returns (TransferRecord[])',
  'function verifyPassportDetailed(bytes32) view returns (uint8 verdict, uint256 inputBits, address adapterAddr, address processorAddr, uint256 circuitId)',
  'function registerBrand(string name, string originLocation, address containerAddress)',
  'function issuePassport(bytes32 serialHash, string productName, string materialSpec, string tapeRelayManifest, bytes32 pinHash, bytes32 salt, uint64 manufacturedAt, uint64 warrantyDurationSeconds) payable',
  'function revokePassport(bytes32 serialHash, string reason)',
  'function resetFailedAttempts(bytes32 serialHash)',
  'function claimPassport(bytes32 serialHash, string normalizedPinRaw, bytes32 newOwnerCommitment, string ownerDisplayLabel) returns (uint8)',
  'function transferOwnership(bytes32 serialHash, string currentTransferSecret, bytes32 nextOwnerCommitment, string nextOwnerDisplayLabel)',
  'event PassportClaimed(bytes32 indexed serialHash, address indexed brand, string ownerDisplayLabel, uint64 claimedAt, uint8 circuitVerdict)',
  'event OwnershipTransferred(bytes32 indexed serialHash, address indexed brand, string fromLabel, string toLabel, uint16 transferCount)',
  'event AnomalyDetected(bytes32 indexed serialHash, address indexed brand, uint8 anomalyType, uint8 totalFailedAttempts, uint8 circuitVerdict, uint64 timestamp)',
])

export const VERDICT_NAMES = [
  'INVALID_UNKNOWN', 'AUTHENTIC_UNCLAIMED', 'AUTHENTIC_CLAIMED', 'CLAIM_APPROVED',
  'CLONE_ALERT_DUPLICATE', 'CLONE_ALERT_BRUTEFORCE', 'AUTHENTIC_EXPIRED_WARRANTY', 'REVOKED_VOID',
]
export const verdictTag = (v) => '#' + Number(v).toString(2).padStart(3, '0')

// --- PIN & recovery code (docs/06 §2): 32-char unambiguous alphabet -------------------
export const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const PIN_RE = /^[2-9A-HJ-NP-Z]{8}$/
export const HASH_RE = /^0x[a-fA-F0-9]{64}$/

// 256 % 32 === 0, so masking a random byte is unbiased.
const randomChars = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b & 31]).join('')
export const newPin = () => randomChars(8)
export const normalizePin = (s) => String(s ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase()
export const formatPin = (p) => (p.length > 4 ? p.slice(0, 4) + '-' + p.slice(4) : p)

const groups = (s) => s.match(/.{1,4}/g)?.join('-') ?? ''
export const newRecoveryCode = () => 'ET-' + groups(randomChars(16)) // 80 bits
// Canonical form is what gets hashed on-chain, so typing it without hyphens or in lowercase still works.
export const normalizeSecret = (s) => 'ET-' + groups(String(s ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase().replace(/^ET/, ''))

// --- Commitments: must match abi.encodePacked in EtchRegistry.sol ----------------------
export const serialHashOf = (brand, serialId) => keccak256(encodePacked(['address', 'string'], [brand, serialId]))
export const pinHashOf = (serialHash, pin, salt) => keccak256(encodePacked(['bytes32', 'string', 'bytes32'], [serialHash, pin, salt]))
export const commitmentOf = (serialHash, secret) => keccak256(encodePacked(['bytes32', 'string'], [serialHash, secret]))

// viem returns multi-output getters as positional arrays; name them from the ABI.
const named = (fn, values) => {
  const outs = registryAbi.find((x) => x.type === 'function' && x.name === fn).outputs
  return Object.fromEntries(outs.map((o, i) => [o.name, values[i]]))
}

export async function readBrand(client, address, wallet) {
  return named('brands', await client.readContract({ address, abi: registryAbi, functionName: 'brands', args: [wallet] }))
}

/** Everything the chain knows about one passport, plus the live circuit verdict. */
export async function readPassport(client, address, serialHash) {
  const call = (functionName, args) => client.readContract({ address, abi: registryAbi, functionName, args })
  const [p, d, provenance] = await Promise.all([
    call('passports', [serialHash]),
    call('verifyPassportDetailed', [serialHash]),
    call('getProvenance', [serialHash]),
  ])
  const passport = named('passports', p)
  const detail = named('verifyPassportDetailed', d)
  const exists = passport.brand !== zeroAddress
  return {
    ...passport,
    ...detail,
    exists,
    provenance,
    brandInfo: exists ? await readBrand(client, address, passport.brand) : null,
  }
}
