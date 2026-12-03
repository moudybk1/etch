// Local anvil chain + registry deployment, shared by `npm run dev` and the e2e test.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, http } from 'viem'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { foundry } from 'viem/chains'

const root = new URL('..', import.meta.url).pathname

// anvil's published test accounts — public knowledge, worthless anywhere but a local chain.
export const KEYS = {
  deployer: '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  relayer: '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  brand: '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a',
}

const artifact = (file, name) => JSON.parse(readFileSync(`${root}contracts/out/${file}/${name}.json`, 'utf8'))

/**
 * Starts anvil (optionally persisting state to `stateFile`) and makes sure the registry is deployed.
 * With `fork` (an X Layer RPC URL) it rehearses the real mainnet path on a local fork instead: npm run tapeout,
 * then contracts/script/DeployXLayer.s.sol wired to the live TapeOut processor. Chain id stays 31337.
 */
export async function startLocalChain({ port = 8645, stateFile = null, fork = null } = {}) {
  execFileSync('forge', ['build'], { cwd: `${root}contracts`, stdio: 'inherit' })
  const args = ['--port', String(port), '--silent', ...(fork ? ['--fork-url', fork, '--chain-id', '31337'] : [])]
  if (stateFile) {
    mkdirSync(`${root}data`, { recursive: true })
    args.push('--state', stateFile)
  }
  const anvil = spawn('anvil', args, { stdio: 'inherit' })
  let exited = false
  anvil.on('exit', () => { exited = true })
  process.on('exit', () => anvil.kill('SIGTERM')) // never leave an orphan chain behind if the parent dies
  const rpcUrl = `http://127.0.0.1:${port}`
  const pub = createPublicClient({ chain: foundry, transport: http(rpcUrl) })
  for (let i = 0; ; i++) {
    // If anvil died (port taken), stop here rather than deploying onto whatever else answers on that port.
    if (exited) throw new Error(`anvil exited on startup — is port ${port} already in use?`)
    try { await pub.getChainId(); break } catch (e) {
      if (i > 50) throw new Error('anvil did not start: ' + e.message)
      await new Promise((r) => setTimeout(r, 100))
    }
  }

  if (fork) return { rpcUrl, ...(await deployOnFork(pub, rpcUrl)), stop: () => anvil.kill('SIGTERM') }

  const deployFile = stateFile ? `${stateFile}.deploy.json` : null
  let registry = deployFile && existsSync(deployFile) ? JSON.parse(readFileSync(deployFile, 'utf8')).registry : null
  if (!registry || !(await pub.getCode({ address: registry }))) {
    const deployer = privateKeyToAccount(KEYS.deployer)
    const wallet = createWalletClient({ account: deployer, chain: foundry, transport: http(rpcUrl) })
    const deploy = async (file, name, ctorArgs = []) => {
      const { abi, bytecode } = artifact(file, name)
      const hash = await wallet.deployContract({ abi, bytecode: bytecode.object, args: ctorArgs })
      return (await pub.waitForTransactionReceipt({ hash })).contractAddress
    }
    // Same wiring as contracts/script/DeployXLayer.s.sol without a TapeOut processor: boolean fallback adapter.
    const adapter = await deploy('TapeOutCircuitAdapter.sol', 'PureBooleanFallbackAdapter')
    registry = await deploy('EtchRegistry.sol', 'EtchRegistry', [privateKeyToAccount(KEYS.relayer).address, adapter, 0n, 0n])
    if (deployFile) writeFileSync(deployFile, JSON.stringify({ registry, adapter }, null, 2))
  }
  return { rpcUrl, registry, stop: () => anvil.kill('SIGTERM') }
}

async function deployOnFork(pub, rpcUrl) {
  // anvil's public dev accounts carry EIP-7702 code on X Layer mainnet and refuse ERC-1155 transistors: use a fresh key.
  const deployer = generatePrivateKey()
  await pub.request({ method: 'anvil_setBalance', params: [privateKeyToAccount(deployer).address, '0x8ac7230489e80000'] }) // 10 OKB
  const env = { ...process.env, XLAYER_RPC_URL: rpcUrl, DEPLOYER_PRIVATE_KEY: deployer, TAPEOUT_CIRCUIT_ID: '' }
  const run = (cmd, args, cwd = root) => {
    const out = execFileSync(cmd, args, { cwd, env, encoding: 'utf8' })
    process.stdout.write(out.replace(/^/gm, '    '))
    return out
  }
  const tape = run('node', ['scripts/tapeout.mjs', '--yes'])
  Object.assign(env, {
    TAPEOUT_PROCESSOR_ADDRESS: /TAPEOUT_PROCESSOR_ADDRESS=(0x\w{40})/.exec(tape)[1],
    TAPEOUT_CIRCUIT_ID: /TAPEOUT_CIRCUIT_ID=(\d+)/.exec(tape)[1],
    RELAYER_PUBLIC_ADDRESS: privateKeyToAccount(KEYS.relayer).address,
  })
  const deploy = run('forge', ['script', 'script/DeployXLayer.s.sol', '--rpc-url', rpcUrl, '--broadcast'], `${root}contracts`)
  return {
    registry: /EtchRegistry deployed on X Layer at: (0x\w{40})/.exec(deploy)[1],
    processor: env.TAPEOUT_PROCESSOR_ADDRESS,
    circuitId: Number(env.TAPEOUT_CIRCUIT_ID),
    env,
  }
}
