// Shared by the one-time mainnet scripts (tapeout, publish-deweb). Addresses read from the TapeKit kernel
// config shipped in @taperelay/client and checked live on X Layer 2026-12-03.
import { createPublicClient, createWalletClient, defineChain, formatEther, http, parseAbi } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { xLayer } from 'viem/chains'

export const FACTORY = '0x1f09daefa827f02cbb40967cc91b259763760761' // TapeOut CPU factory: cpuAt(i) = circuits contract
export const OPENER = '0x536add8f30f03b69f6fbf29d425a816a0dc50106' //  circuit container (ERC-6551) opener
export const SITE_REGISTRY = '0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6' // DeWEB site files
export const AREA = 2 // X Layer's area code in TapeOut names: <id>.2.<cpu>.tape, host <id>-2-<cpu>.tapekit.org

export const abi = parseAbi([
  'function cpuAt(uint256) view returns (address)',
  'function transistorsContract() view returns (address)',
  'function name() view returns (string)',
  'function TAPEOUT_FEE() view returns (uint256)',
  'function tapeout(bytes netlist, uint32 nIn, uint32 nOut) payable returns (uint256)',
  'function eval(uint256 id, bytes input) view returns (bytes)',
  'function circuitInfo(uint256 id) view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)',
  'function ownerOf(uint256) view returns (address)',
  'event TapedOut(uint256 indexed circuitId, address indexed author, uint32 gateCount, uint32 nState)',
  'function NAND() view returns (uint256)',
  'function balanceOf(address, uint256) view returns (uint256)',
  'function mintPrice() view returns (uint256)',
  'function protocolFee() view returns (uint256)',
  'function mint(uint256 id, uint256 amount) payable',
  'function FEE() view returns (uint256)',
  'function accountOf(address, uint256) view returns (address)',
  'function isDeployed(address, uint256) view returns (bool)',
  'function open(address, uint256) payable',
])

export async function connect() {
  const key = process.env.DEPLOYER_PRIVATE_KEY
  if (!/^0x[0-9a-fA-F]{64}$/.test(key ?? '')) {
    console.error('Set DEPLOYER_PRIVATE_KEY in .env (the wallet that pays and will own the circuit).')
    process.exit(1)
  }
  const transport = http(process.env.XLAYER_RPC_URL || 'https://rpc.xlayer.tech')
  const account = privateKeyToAccount(key)
  // Chain id from the RPC, so the same script also runs against a local fork (test/e2e.mjs with E2E_FORK_URL).
  const chain = defineChain({ ...xLayer, id: await createPublicClient({ transport }).getChainId() })
  const pub = createPublicClient({ chain, transport })
  const wallet = createWalletClient({ account, chain, transport })
  const read = (address, functionName, args = []) => pub.readContract({ address, abi, functionName, args })
  /** Simulates first so a revert costs nothing, then sends and waits. */
  const write = async (address, functionName, args, value = 0n) => {
    const { request, result } = await pub.simulateContract({ account, address, abi, functionName, args, value })
    const hash = await wallet.writeContract(request)
    const receipt = await pub.waitForTransactionReceipt({ hash })
    if (receipt.status !== 'success') throw new Error(`${functionName} reverted: ${hash}`)
    console.log(`  ✓ ${functionName}  https://www.oklink.com/xlayer/tx/${hash}`)
    return { result, receipt }
  }
  return { account, pub, wallet, read, write }
}

export const cpuIndex = () => Number(process.env.TAPEOUT_CPU_INDEX ?? 12)
export const okb = (wei) => `${formatEther(wei)} OKB`
export const dewebUrl = (circuitId, cpu = cpuIndex()) => `https://${circuitId}-${AREA}-${cpu}.tapekit.org/`

/** Mainnet spends real OKB: print the plan and stop unless --yes was passed. */
export function confirmOrExit(lines) {
  console.log(lines.map((l) => '  ' + l).join('\n'))
  if (!process.argv.includes('--yes')) {
    console.log('\nNothing sent. Re-run with --yes to execute.')
    process.exit(0)
  }
}
