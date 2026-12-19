#!/usr/bin/env node
/**
 * Build the two artifacts DSH loads:
 *   lib/index.js  — Host plugin (Node ESM, ws bundled, no runtime npm deps)
 *   lib/client.js — Web client bundle in DSH's lazy-CJS module-loader format
 *                   (React is resolved from the page module table, xterm.js and
 *                   its CSS are bundled locally; no CDN or /plugins asset route)
 */
import { readFile, writeFile, mkdir, chmod } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))

await mkdir(path.join(root, 'lib'), { recursive: true })

// Host: bundle ws so a linked local directory needs no npm install at runtime.
await build({
  entryPoints: [path.join(root, 'src/server/index.js')],
  outfile: path.join(root, 'lib/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  minify: false,
  legalComments: 'none',
  external: ['bufferutil', 'utf-8-validate'],
  // `ws` is CommonJS and dynamically requires Node built-ins. An ESM bundle
  // cannot use the generated `__require` shim for those, so give it a real
  // module-scoped require before bundled code runs.
  banner: {
    js: "import { createRequire as __snowCreateRequire } from 'node:module';\nconst require = __snowCreateRequire(import.meta.url);",
  },
  logLevel: 'info',
})
await chmod(path.join(root, 'lib/index.js'), 0o644)

// Client: React is external (provided by DSH's module table). Everything else,
// including xterm.js and its stylesheet, is bundled into the single factory.
const client = await build({
  entryPoints: [path.join(root, 'src/client/index.jsx')],
  outfile: path.join(root, 'lib/client.js'),
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'cjs',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  legalComments: 'none',
  loader: { '.css': 'text' },
  external: ['react', 'react/jsx-runtime'],
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
})

const body = client.outputFiles[0].text
const wrapped = `window.__ModuleLoader__.load({id:${JSON.stringify(pkg.name)},factory:function(require){var module={exports:{}};var exports=module.exports;\n${body}\nreturn module.exports;}});\n`
await writeFile(path.join(root, 'lib/client.js'), wrapped, { mode: 0o644 })
await chmod(path.join(root, 'lib/client.js'), 0o644)
console.log(`built lib/index.js and lib/client.js (${(Buffer.byteLength(wrapped) / 1024).toFixed(0)} KiB client)`)
