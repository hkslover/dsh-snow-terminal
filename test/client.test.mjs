import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const clientCode = fs.readFileSync(path.join(root, 'lib/client.js'), 'utf8')

test('client bundle registers one lazy-CJS factory under the package name', () => {
  let registration
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(reg) { registration = reg },
      },
    },
    console,
    navigator: {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      language: 'en-US',
      languages: ['en-US'],
      maxTouchPoints: 0,
    },
    document: {
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null },
      querySelectorAll() { return [] },
      getElementById() { return null },
      createElement() {
        return { style: {}, dataset: {}, appendChild() {}, remove() {}, setAttribute() {}, getContext() { return null } }
      },
      head: { appendChild() {} },
      body: { appendChild() {}, dataset: {}, style: {} },
    },
    HTMLElement: class {},
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame() {},
    cancelAnimationFrame() {},
    queueMicrotask,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance,
  }
  vm.runInNewContext(clientCode, sandbox, { filename: 'lib/client.js' })
  assert.ok(registration, 'bundle did not call window.__ModuleLoader__.load')
  assert.equal(registration.id, pkg.name)
  assert.equal(typeof registration.factory, 'function')

  const react = {
    useSyncExternalStore() {},
    useEffect() {},
    useLayoutEffect() {},
    useRef() {},
    useState() {},
    useCallback() {},
  }
  const jsxRuntime = { jsx() {}, jsxs() {}, Fragment: 'Fragment' }
  const requested = []
  const moduleExports = registration.factory((specifier) => {
    requested.push(specifier)
    if (specifier === 'react') return react
    if (specifier === 'react/jsx-runtime') return jsxRuntime
    throw new Error(`unexpected external request: ${specifier}`)
  })
  assert.deepEqual([...new Set(requested)].sort(), ['react', 'react/jsx-runtime'])
  assert.equal(typeof moduleExports.apply, 'function')
  assert.deepEqual(
    [...moduleExports.inject].sort(),
    ['locale', 'sidebarRight', 'sidebarRightTabs', 'slots', 'theme'],
  )
})

test('client bundle bundles xterm locally and imports no other external module', () => {
  const requires = [...clientCode.matchAll(/\brequire\(["']([^"']+)["']\)/g)].map(match => match[1])
  const unique = [...new Set(requires)].sort()
  assert.deepEqual(unique, ['react', 'react/jsx-runtime'])
  // No CDN or remote script references (xterm's source comments contain
  // upstream GitHub URLs, so check for actual asset hosts rather than any URL).
  assert.equal(/(?:unpkg|jsdelivr|cdnjs|esm\.sh|cdn\.)/i.test(clientCode), false)
  // The built bundle should contain xterm's FitAddon and Terminal implementation.
  assert.ok(clientCode.length > 100_000, 'bundle looks too small to contain xterm.js')
  assert.match(clientCode, /proposeDimensions/)
})

test('client entry has no global key capture and registers a native right-sidebar tab type', () => {
  const entry = fs.readFileSync(path.join(root, 'src/client/index.jsx'), 'utf8')
  const hostLink = fs.readFileSync(path.join(root, 'src/client/host-link.js'), 'utf8')
  const body = fs.readFileSync(path.join(root, 'src/client/SidebarTerminal.jsx'), 'utf8')
  // Ctrl+Backquote belongs to DSH's built-in terminal again; this plugin must
  // not attach a window key listener or declare a shortcut.
  assert.doesNotMatch(entry, /addEventListener\(['"]keydown/)
  assert.doesNotMatch(entry, /aria-keyshortcuts/)
  assert.doesNotMatch(entry, /sidebar\.footer\.action/)
  assert.doesNotMatch(entry, /shell\.bottom/)
  // One native right-sidebar tab per terminal, opened from the guide card
  // ordered directly above the appended "更多工具" card.
  assert.match(entry, /sidebarRightTabs\.register\(/)
  assert.match(entry, /multiple:\s*true/)
  assert.match(entry, /order:\s*100/)
  assert.match(entry, /registerCloseHandler\(/)
  assert.match(entry, /sidebar\.right\.pane\.tab/)
  assert.match(entry, /sidebar\.right\.pane\.tab\.title/)
  assert.match(hostLink, /hostTabIdFromContentId/)
  assert.match(hostLink, /closeTab\(/)
  assert.match(body, /disableStdin/)
  assert.match(body, /data-snow-sidebar-terminal/)
})

test('package manifest declares the bundle, client entry, locales, icon and DSH version', () => {
  assert.equal(pkg.name, 'dsh-snow-terminal')
  assert.deepEqual(pkg.exports['.'], './lib/index.js')
  assert.deepEqual(pkg.exports['./client'], './lib/client.js')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-theme'))
  assert.equal(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-sidebar'), false)
  assert.equal(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-layout'), false)
  assert.ok(pkg.engines.dsh.startsWith('^0.3.0'), 'engines.dsh must target the installed DSH line')
  for (const file of ['lib/index.js', 'lib/client.js', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json']) {
    assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`)
  }
  for (const locale of ['zh', 'en']) {
    const dict = JSON.parse(fs.readFileSync(path.join(root, 'locale', `${locale}.json`), 'utf8'))
    assert.ok(dict.meta.title.length > 0)
    assert.ok(dict.meta.description.length > 0)
  }
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg /)
  assert.ok(Buffer.byteLength(icon) < 256 * 1024)
  const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /name: dsh-snow-terminal/)
  assert.match(patch, /id: snow-terminal/)
})
