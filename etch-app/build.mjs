// Bundles each page into ONE self-contained HTML file in dist/ (inline CSS + JS, no external requests).
// `--deweb` additionally bakes the runtime config into dist/passport-deweb.html for upload to X Layer DeWEB.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import qrcode from 'qrcode-generator'

const root = new URL('.', import.meta.url).pathname
const read = (f) => readFileSync(root + f, 'utf8')
mkdirSync(root + 'dist', { recursive: true })

// Extra stylesheets per page, after base.css and before the page's own file.
const PAGES = { passport: [], claim: [], studio: ['card'], landing: ['card'] }
// Fonts are inlined so pages still make no external requests.
const font = (_, f) => { const [pkg, file] = f.split('/'); return `data:font/woff2;base64,${readFileSync(`${root}node_modules/@fontsource/${pkg}/files/${file}.woff2`).toString('base64')}` }
// Landing-only asset.
const specimenQr = () => {
  const qr = qrcode(0, 'H')
  qr.addData('ETCH SPECIMEN. Issue a real passport in Issuer Studio.')
  qr.make()
  return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true })
}

for (const [name, extra] of Object.entries(PAGES)) {
  const out = await build({
    entryPoints: [`web/src/${name}.js`], absWorkingDir: root, bundle: true, minify: true,
    format: 'iife', target: 'es2020', write: false, legalComments: 'none',
  })
  const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script')
  let css = ['base', ...extra, name].map((f) => read(`web/${f}.css`)).join('\n')
  // The passport ships to DeWEB under a 150 KB budget: it keeps only the @font-face lines marked /*P*/,
  // and its codes fall back to the phone's own monospace, the next font in --font-mono.
  if (name === 'passport') css = css.replace(/^@font-face .*\n/gm, (line) => (line.includes('/*P*/') ? line : ''))
  const page = read(`web/${name}.html`).replace('/*CSS*/', () => css).replace('/*JS*/', () => js)
    .replace(/\/\*F:([^*]+)\*\//g, font).replace('/*QR*/', specimenQr)
  writeFileSync(`${root}dist/${name}.html`, page)
  const kb = gzipSync(page).length / 1024
  console.log(`dist/${name}.html  ${kb.toFixed(1)} KB gzipped`)
  if (name === 'passport' && kb > 150) console.warn('  ^ over the 150 KB DeWEB budget')
}

if (process.argv.includes('--deweb')) {
  const env = process.env
  const missing = ['REGISTRY_ADDRESS', 'PUBLIC_RPC_URL', 'RELAY_NODES', 'PUBLIC_BASE_URL', 'CHAIN_ID'].filter((k) => !env[k])
  if (missing.length) {
    console.error(`build:deweb needs ${missing.join(', ')} — the DeWEB file is immutable, so every URL must be absolute and final.`)
    process.exit(1)
  }
  const cfg = {
    chainId: Number(env.CHAIN_ID),
    registry: env.REGISTRY_ADDRESS,
    explorer: env.EXPLORER_URL ?? 'https://www.oklink.com/xlayer',
    rpcUrl: env.PUBLIC_RPC_URL,
    claimUrl: env.PUBLIC_BASE_URL.replace(/\/$/, '') + '/claim',
    relayNodes: env.RELAY_NODES.split(',').map((s) => s.trim()),
    // no apiBase: the DeWEB passport makes zero calls to Etch's servers (no telemetry beacon)
  }
  const page = read('dist/passport.html').replace('/*ETCH_CFG*/null', () => JSON.stringify(cfg).replace(/</g, '\\u003c'))
  writeFileSync(`${root}dist/passport-deweb.html`, page)
  console.log(`dist/passport-deweb.html  ${(gzipSync(page).length / 1024).toFixed(1)} KB gzipped (budget: 150 KB)`)
}
