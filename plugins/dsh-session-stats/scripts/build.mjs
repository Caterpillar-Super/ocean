/**
 * Build the dsh-session-stats client half.
 *
 *   src/client/index.jsx  --esbuild (CJS, external react)-->  lib/client.js
 *
 * lib/client.js is a DSH Web client bundle. The shell loads every plugin client
 * through `window.__ModuleLoader__.load({ id, factory })`, and the factory body
 * runs with a CommonJS-ish `require` whose only seed for this plugin is `react`
 * (see SPEC). So the esbuild output must be CJS and `react` must stay external.
 *
 * Output stays unminified on purpose: this file is committed and reviewed in the
 * plugin repo, and the payload is tiny.
 *
 * Usage: node scripts/build.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const entry = path.join(packageRoot, 'src', 'client', 'index.jsx')
const outFile = path.join(packageRoot, 'lib', 'client.js')
const MODULE_ID = 'dsh-session-stats'
const BANNER = `/**
 * dsh-session-stats — DSH Web GUI client bundle.
 *
 * GENERATED FILE — do not edit by hand. Source: src/client/**.
 * Rebuild with: cd plugins/dsh-session-stats && node scripts/build.mjs
 */
`

let esbuild
try {
  esbuild = await import('esbuild')
} catch {
  console.error(
    '[dsh-session-stats] esbuild is not installed. Run:\n' +
      '  cd plugins/dsh-session-stats && npm install --no-save --no-package-lock --no-audit --no-fund esbuild@0.25\n' +
      'then re-run: node scripts/build.mjs',
  )
  process.exit(1)
}

const startedAt = Date.now()
const result = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  // Classic JSX: React.createElement, no react/jsx-runtime import (react is the only external).
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  external: ['react'],
  charset: 'utf8',
  minify: false,
  treeShaking: true,
  legalComments: 'none',
  logLevel: 'silent',
})

const output = result.outputFiles?.[0]
if (output === undefined) {
  console.error('[dsh-session-stats] esbuild produced no output for', entry)
  process.exit(1)
}

/** Indent the CJS body so the generated wrapper stays readable. */
function indent(text) {
  return text
    .replace(/\s+$/, '')
    .split('\n')
    .map((line) => (line === '' ? '' : `      ${line}`))
    .join('\n')
}

const body = indent(output.text)
const bundle = `${BANNER}window.__ModuleLoader__.load({
  id: ${JSON.stringify(MODULE_ID)},
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
${body}
    return module.exports;
  }
});
`

await mkdir(path.dirname(outFile), { recursive: true })
await writeFile(outFile, bundle, 'utf8')

const bytes = statSync(outFile).size
const elapsed = Date.now() - startedAt
console.log(`[dsh-session-stats] wrote ${path.relative(packageRoot, outFile)} (${(bytes / 1024).toFixed(1)} KB) in ${elapsed}ms`)
