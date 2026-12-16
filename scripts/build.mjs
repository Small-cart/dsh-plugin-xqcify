import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const libDir = resolve(rootDir, 'lib')

const manifest = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'))
if (typeof manifest.name !== 'string' || manifest.name.length === 0) {
  throw new Error('package.json must declare a non-empty string "name"')
}

/**
 * Implicit DeepSeek Harness Web & Desktop module-table externals (PLATFORM_MODULES).
 * These are provided by the host shell at runtime through `window.__ModuleLoader__`.
 */
const CLIENT_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  'zod',
  '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-dockkit',
]

async function build() {
  rmSync(libDir, { recursive: true, force: true })
  mkdirSync(libDir, { recursive: true })

  // 1. Minify client stylesheet for DSH __ModuleLoader__ stylesheet metadata.
  const rawCss = readFileSync(resolve(rootDir, 'src/client/xqcify.css'), 'utf8')
  const { code: minifiedCss } = await esbuild.transform(rawCss, {
    loader: 'css',
    minify: true,
    target: 'es2022',
  })

  // 2. Host plugin entry (`lib/index.js` — pure ESM for Node >= 20, zero runtime dependencies).
  await esbuild.build({
    entryPoints: [resolve(rootDir, 'src/index.ts')],
    outfile: resolve(libDir, 'index.js'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    sourcemap: true,
    sourcesContent: true,
    legalComments: 'none',
  })

  // 3. Browser / Desktop client plugin bundle (`lib/client.js` — DSH __ModuleLoader__.load factory).
  const nodeEnv = process.env.NODE_ENV ?? 'production'
  await esbuild.build({
    entryPoints: [resolve(rootDir, 'src/client/index.ts')],
    outfile: resolve(libDir, 'client.js'),
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    jsx: 'transform',
    sourcemap: true,
    sourcesContent: true,
    legalComments: 'none',
    external: CLIENT_EXTERNALS,
    define: {
      'process.env.NODE_ENV': JSON.stringify(nodeEnv),
    },
    banner: {
      js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;`,
    },
    footer: {
      js: `return module.exports; }, meta: () => ({ stylesheets: { "src/client/xqcify.css": { text: () => ${JSON.stringify(minifiedCss.trim())} } } }) });`,
    },
  })
}

build().catch((error) => {
  console.error('[dsh-plugin-xqcify] build failed:', error)
  process.exitCode = 1
})
