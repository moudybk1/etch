// `npm run dev`: local anvil chain (state kept in ./data), registry deployed, pages built, server up.
// Zero config; nothing here touches a real network.
import { networkInterfaces } from 'node:os'
import { KEYS, startLocalChain } from './chain.mjs'

const root = new URL('..', import.meta.url).pathname
const chain = await startLocalChain({ stateFile: `${root}data/anvil-state.json` })
const stop = () => { chain.stop(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

Object.assign(process.env, {
  RPC_URL: chain.rpcUrl,
  REGISTRY_ADDRESS: chain.registry,
  RELAYER_PRIVATE_KEY: KEYS.relayer,
  DEV_BRAND_KEY: KEYS.brand,
  JWT_SECRET: 'local-dev-only-secret',
  IP_HASH_SALT: 'local-dev-only-salt',
  EXPLORER_URL: process.env.EXPLORER_URL ?? 'https://www.oklink.com/xlayer',
  // Spec limits (3 per 15 min) make the wrong-PIN and clone-trap demos impossible to repeat locally.
  RATE_LIMIT_SERIAL: process.env.RATE_LIMIT_SERIAL ?? '30',
  RATE_LIMIT_IP: process.env.RATE_LIMIT_IP ?? '200',
  PORT: process.env.PORT ?? '3210',
})

await import('../build.mjs')
await import('../server.mjs')

const lan = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal)?.address
console.log(`
  Landing page            http://localhost:${process.env.PORT}/
  Issuer Studio + Radar   http://localhost:${process.env.PORT}/studio
  Phone on same Wi-Fi     ${lan ? `http://${lan}:${process.env.PORT}/studio  (open Studio at THIS address so printed QR codes work on the phone)` : '(no LAN address found)'}
`)
