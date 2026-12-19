import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  KEYBOARD_MIN_INSET_PX,
  applyModifiers,
  barKeySequence,
  computeViewportFit,
  consumeModifier,
  ctrlCode,
  findLayoutParent,
  isMobileClient,
  nextModifierState,
  readClipboardText,
  visibleScreenText,
  writeClipboardText,
} from '../src/client/mobile.js'
import { observeImeCommits } from '../src/client/ime.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('mobile detection follows phone/tablet UA or touch-primary pointer, not narrow desktops', () => {
  const coarse = { matchMedia: () => ({ matches: true }) }
  const fine = { matchMedia: () => ({ matches: false }) }
  assert.equal(isMobileClient(fine, { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 }), true)
  assert.equal(isMobileClient(fine, { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', platform: 'Linux armv8l', maxTouchPoints: 5 }), true)
  // iPad in desktop mode: MacIntel + multiple touch points (matches DSH isMobileDevice).
  assert.equal(isMobileClient(fine, { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), true)
  // Phone/tablet in desktop-UA mode: touch-primary media query catches it.
  assert.equal(isMobileClient(coarse, { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux x86_64', maxTouchPoints: 5 }), true)
  // Desktop (also a narrow desktop window) stays desktop.
  assert.equal(isMobileClient(fine, { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }), false)
  assert.equal(isMobileClient(undefined, { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)', platform: 'Linux', maxTouchPoints: 0 }), false)
})

test('sticky modifiers cycle off -> armed -> locked -> off and only armed clears on use', () => {
  assert.equal(nextModifierState('off'), 'armed')
  assert.equal(nextModifierState('armed'), 'locked')
  assert.equal(nextModifierState('locked'), 'off')
  assert.equal(consumeModifier('armed'), 'off')
  assert.equal(consumeModifier('locked'), 'locked')
  assert.equal(consumeModifier('off'), 'off')
})

test('ctrlCode follows xterm/VT mappings for letters, symbols, digits and Backspace', () => {
  assert.equal(ctrlCode('c'), '\x03')
  assert.equal(ctrlCode('C'), '\x03')
  assert.equal(ctrlCode('a'), '\x01')
  assert.equal(ctrlCode('z'), '\x1a')
  assert.equal(ctrlCode(' '), '\x00')
  assert.equal(ctrlCode('@'), '\x00')
  assert.equal(ctrlCode('2'), '\x00')
  assert.equal(ctrlCode('['), '\x1b')
  assert.equal(ctrlCode('\\'), '\x1c')
  assert.equal(ctrlCode(']'), '\x1d')
  assert.equal(ctrlCode('^'), '\x1e')
  assert.equal(ctrlCode('_'), '\x1f')
  assert.equal(ctrlCode('/'), '\x1f')
  assert.equal(ctrlCode('3'), '\x1b')
  assert.equal(ctrlCode('8'), '\x7f')
  assert.equal(ctrlCode('?'), '\x7f')
  assert.equal(ctrlCode('\x7f'), '\b')
  for (const char of ['0', '1', '9', '|', '~', 'é', '\r']) assert.equal(ctrlCode(char), null)
})

test('barKeySequence follows DECCKM and standard modifier parameters', () => {
  const CTRL = { ctrl: true, alt: false }
  const ALT = { ctrl: false, alt: true }
  const BOTH = { ctrl: true, alt: true }
  assert.equal(barKeySequence('up', false), '\x1b[A')
  assert.equal(barKeySequence('up', true), '\x1bOA')
  assert.equal(barKeySequence('down', false), '\x1b[B')
  assert.equal(barKeySequence('down', true), '\x1bOB')
  assert.equal(barKeySequence('left', false), '\x1b[D')
  assert.equal(barKeySequence('left', true), '\x1bOD')
  assert.equal(barKeySequence('right', false), '\x1b[C')
  assert.equal(barKeySequence('right', true), '\x1bOC')
  assert.equal(barKeySequence('home', false), '\x1b[H')
  assert.equal(barKeySequence('home', true), '\x1bOH')
  assert.equal(barKeySequence('end', false), '\x1b[F')
  assert.equal(barKeySequence('end', true), '\x1bOF')
  assert.equal(barKeySequence('pageup', false), '\x1b[5~')
  assert.equal(barKeySequence('pageup', true), '\x1b[5~')
  assert.equal(barKeySequence('pagedown', false), '\x1b[6~')

  assert.equal(barKeySequence('up', false, CTRL), '\x1b[1;5A')
  assert.equal(barKeySequence('up', true, CTRL), '\x1b[1;5A')
  assert.equal(barKeySequence('left', false, ALT), '\x1b[1;3D')
  assert.equal(barKeySequence('right', true, BOTH), '\x1b[1;7C')
  assert.equal(barKeySequence('home', false, CTRL), '\x1b[1;5H')
  assert.equal(barKeySequence('end', false, ALT), '\x1b[1;3F')
  assert.equal(barKeySequence('pageup', false, CTRL), '\x1b[5;5~')
  assert.equal(barKeySequence('pagedown', false, ALT), '\x1b[6;3~')

  assert.equal(barKeySequence('escape', false), '\x1b')
  assert.equal(barKeySequence('escape', false, ALT), '\x1b\x1b')
  assert.equal(barKeySequence('escape', false, CTRL), '\x1b')
  assert.equal(barKeySequence('tab', false), '\t')
  assert.equal(barKeySequence('tab', false, ALT), '\x1b\t')
  assert.equal(barKeySequence('tab', false, CTRL), '\t')
  assert.equal(barKeySequence('backtab', false), '\x1b[Z')
  assert.equal(barKeySequence('backtab', false, ALT), '\x1b\x1b[Z')
})

test('applyModifiers maps one typed code point and passes longer input unchanged', () => {
  const CTRL = { ctrl: true, alt: false }
  const ALT = { ctrl: false, alt: true }
  const BOTH = { ctrl: true, alt: true }
  assert.deepEqual(applyModifiers('c', CTRL), { data: '\x03', consumed: true })
  assert.deepEqual(applyModifiers('b', ALT), { data: '\x1bb', consumed: true })
  assert.deepEqual(applyModifiers('x', BOTH), { data: '\x1b\x18', consumed: true })
  assert.deepEqual(applyModifiers('\x7f', CTRL), { data: '\b', consumed: true })
  assert.deepEqual(applyModifiers('\x7f', ALT), { data: '\x1b\x7f', consumed: true })
  assert.deepEqual(applyModifiers('1', CTRL), { data: '1', consumed: true })
  assert.deepEqual(applyModifiers('🙂', ALT), { data: '\x1b🙂', consumed: true })
  assert.deepEqual(applyModifiers('🙂x', ALT), { data: '🙂x', consumed: true })
  assert.deepEqual(applyModifiers('', CTRL), { data: '', consumed: false })
  assert.deepEqual(applyModifiers('c', { ctrl: false, alt: false }), { data: 'c', consumed: false })
  // Pastes, dictation and IME words use the modifier up unchanged.
  assert.deepEqual(applyModifiers('ls', CTRL), { data: 'ls', consumed: true })
  assert.deepEqual(applyModifiers('pasted text', ALT), { data: 'pasted text', consumed: true })
  // Bracketed paste is user input; xterm's own ESC-led replies leave it armed.
  assert.deepEqual(applyModifiers('\x1b[200~ls\x1b[201~', CTRL), { data: '\x1b[200~ls\x1b[201~', consumed: true })
  assert.deepEqual(applyModifiers('\x1b[1;1R', CTRL), { data: '\x1b[1;1R', consumed: false })
  assert.deepEqual(applyModifiers('\x1b[I', ALT), { data: '\x1b[I', consumed: false })
})

test('visibleScreenText copies the viewport, trimming trailing blank rows only', () => {
  const rows = [
    'first line   ',
    'second line',
    '',
    '   ',
    'prompt $',
    'below viewport',
  ]
  const buffer = {
    viewportY: 1,
    getLine(y) {
      if (y < 0 || y >= rows.length) return undefined
      return { translateToString: (trim) => trim ? rows[y].replace(/\s+$/, '') : rows[y] }
    },
  }
  // Rows: second line, blank, "   " -> trailing blank rows are dropped.
  assert.equal(visibleScreenText(buffer, 3), 'second line')
  assert.equal(visibleScreenText(buffer, 2), 'second line')
  // The visible prompt row is kept and the row below viewport is excluded.
  assert.equal(visibleScreenText(buffer, 4), 'second line\n\n\nprompt $')
  assert.equal(visibleScreenText(buffer, 5), 'second line\n\n\nprompt $\nbelow viewport')
  assert.equal(visibleScreenText(null, 5), '')
  assert.equal(visibleScreenText(buffer, 0), '')
})

test('computeViewportFit caps the root at the visual bottom and leaves room to spare alone', () => {
  // No keyboard / no inset: natural height untouched.
  assert.equal(computeViewportFit({ rootTop: 48, parentBottom: 844, visualBottom: 844 }), null)
  // Keyboard overlays the layout viewport: root ends at the keyboard's top.
  assert.deepEqual(computeViewportFit({ rootTop: 48, parentBottom: 844, visualBottom: 500 }), { height: 452, naturalHeight: 796 })
  // A short parent (floating/split pane) ends above the keyboard anyway.
  assert.equal(computeViewportFit({ rootTop: 48, parentBottom: 420, visualBottom: 500 }), null)
  // Bottom browser chrome counts as an inset; the bar stays above it.
  assert.deepEqual(computeViewportFit({ rootTop: 48, parentBottom: 844, visualBottom: 790 }), { height: 742, naturalHeight: 796 })
  // Sub-pixel noise does not flip fit on and off.
  assert.equal(computeViewportFit({ rootTop: 48, parentBottom: 844, visualBottom: 843.8 }), null)
  // An extremely short visible slice clamps to what is actually above the
  // keyboard (never taller, so the key bar cannot be pushed behind it).
  assert.deepEqual(computeViewportFit({ rootTop: 200, parentBottom: 844, visualBottom: 230 }), {
    height: 30,
    naturalHeight: 644,
  })
  // Keyboard covering the root's top edge: no visible part remains.
  assert.deepEqual(computeViewportFit({ rootTop: 200, parentBottom: 844, visualBottom: 100 }), {
    height: 0,
    naturalHeight: 644,
  })
  assert.equal(computeViewportFit({ rootTop: 844, parentBottom: 844, visualBottom: 500 }), null)
  assert.equal(computeViewportFit({ rootTop: Number.NaN, parentBottom: 844, visualBottom: 500 }), null)
  assert.ok(KEYBOARD_MIN_INSET_PX > 0)
})

test('findLayoutParent skips display:contents slot seats to the real flex parent', () => {
  const layout = { tag: 'tabBody' }
  const seat = { tag: 'slot', parentElement: layout }
  const root = { tag: 'root', parentElement: seat }
  const styles = new Map([[seat, { display: 'contents' }], [layout, { display: 'flex' }]])
  const win = { getComputedStyle: (el) => styles.get(el) ?? { display: 'block' } }
  assert.equal(findLayoutParent(root, win), layout)

  // No computed style (or a plain parent with a layout box) falls back to the direct parent.
  const direct = { tag: 'direct', parentElement: null }
  const child = { tag: 'child', parentElement: direct }
  assert.equal(findLayoutParent(child, {}), direct)
  assert.equal(findLayoutParent({ parentElement: null }, win), null)
})

test('clipboard helpers use the async API and fall back to execCommand', async () => {
  let written = null
  const ok = await writeClipboardText('hello', {
    navigator: { clipboard: { writeText: async (text) => { written = text } } },
  })
  assert.equal(ok, true)
  assert.equal(written, 'hello')

  let fallback = null
  const area = {
    value: '',
    style: { cssText: '' },
    setAttribute() {},
    select() {},
    setSelectionRange() {},
    remove() { fallback = 'removed' },
  }
  const doc = {
    body: {
      appendChild(node) { fallback = node },
    },
    createElement() { return area },
    execCommand(command) { fallback = command; return true },
  }
  const denied = await writeClipboardText('fallback', {
    navigator: { clipboard: { writeText: async () => { throw new Error('denied') } } },
    document: doc,
  })
  assert.equal(denied, true)
  assert.equal(fallback, 'removed')
  assert.equal(area.value, 'fallback')

  assert.equal(await writeClipboardText('', { navigator: {} }), false)
  assert.equal(await writeClipboardText('x', { navigator: {}, document: {} }), false)

  // The execCommand fallback's temporary textarea must hand focus back to
  // whatever was focused before (xterm's textarea, the DSH composer, ...).
  let restored = 0
  let active = null
  const previous = {
    isConnected: true,
    focus(options) { if (options?.preventScroll === true) restored += 1 },
  }
  const focusDoc = {
    activeElement: previous,
    body: { appendChild() {} },
    createElement() {
      return {
        value: '',
        style: { cssText: '' },
        setAttribute() {},
        select() { active = this; focusDoc.activeElement = this },
        setSelectionRange() {},
        remove() { focusDoc.activeElement = null },
      }
    },
    execCommand(command) { return command === 'copy' },
  }
  const restoredOk = await writeClipboardText('focus', { navigator: {}, document: focusDoc })
  assert.equal(restoredOk, true)
  assert.equal(restored, 1)
  assert.equal(active.value, 'focus')

  assert.equal(await readClipboardText({ navigator: { clipboard: { readText: async () => 'pasted' } } }), 'pasted')
  await assert.rejects(() => readClipboardText({ navigator: {} }), /clipboard read unavailable/)
})

test('IME commit fallback forwards an unsent commit, but never duplicates xterm delivery', async () => {
  const calls = []
  const listeners = new Set()
  const terminal = {
    onData(listener) {
      listeners.add(listener)
      return { dispose() { listeners.delete(listener) } }
    },
    input(text, user) { calls.push([text, user]) },
    emit(data) { for (const listener of [...listeners]) listener(data) },
  }
  const container = new EventTarget()
  const event = (type, props = {}) => {
    const ev = new Event(type)
    for (const [key, value] of Object.entries(props)) Object.defineProperty(ev, key, { value })
    return ev
  }
  const tick = () => new Promise(resolve => setTimeout(resolve, 5))
  const keydown = () => container.dispatchEvent(event('keydown', { keyCode: 229 }))
  const input = (data) => container.dispatchEvent(event('input', { data, isComposing: false, inputType: 'insertText' }))

  const observer = observeImeCommits(terminal, container)
  keydown()
  input('你')
  await tick()
  assert.deepEqual(calls, [['你', true]])

  // xterm itself sent the commit since the composition key: do not repeat it.
  calls.length = 0
  keydown()
  input('你')
  terminal.emit('你')
  await tick()
  assert.deepEqual(calls, [])

  // A composition event or non-insert event is not a commit.
  calls.length = 0
  keydown()
  input('好')
  await tick()
  assert.deepEqual(calls, [['好', true]])
  calls.length = 0
  container.dispatchEvent(event('keydown', { keyCode: 65 }))
  input('x')
  await tick()
  assert.deepEqual(calls, [])

  // Disabled stdin: nothing forwarded.
  observer.dispose()
  const disabled = observeImeCommits(terminal, container, () => false)
  keydown()
  input('停')
  await tick()
  assert.deepEqual(calls, [])
  disabled.dispose()
})

test('client source wires the mobile bar, viewport fit, IME fallback and focus-preserving buttons', () => {
  const entry = fs.readFileSync(path.join(root, 'src/client/index.jsx'), 'utf8')
  const body = fs.readFileSync(path.join(root, 'src/client/SidebarTerminal.jsx'), 'utf8')
  const keys = fs.readFileSync(path.join(root, 'src/client/MobileKeyBar.jsx'), 'utf8')
  const mobile = fs.readFileSync(path.join(root, 'src/client/mobile.js'), 'utf8')
  const css = fs.readFileSync(path.join(root, 'src/client/styles.css'), 'utf8')
  const clientCode = fs.readFileSync(path.join(root, 'lib/client.js'), 'utf8')
  const locales = fs.readFileSync(path.join(root, 'src/client/locales.js'), 'utf8')

  // Entry still registers no global shortcut / no bottom panel.
  assert.doesNotMatch(entry, /addEventListener\(['"]keydown/)
  assert.match(entry, /sidebarRightTabs\.register\(/)
  assert.match(body, /useMobileClient\(\)/)
  assert.match(body, /installViewportFit\(/)
  assert.match(body, /data-snow-viewport-fit|installViewportFit/)
  assert.match(body, /observeImeCommits\(/)
  assert.match(body, /applyModifiers\(/)
  assert.match(body, /writeClipboardText\(/)
  assert.match(body, /readClipboardText\(/)
  assert.match(body, /visibleScreenText\(/)
  assert.match(body, /bypassModifiers/)
  assert.match(body, /data-snow-mobile/)
  assert.match(body, /MobileKeyBar/)
  assert.match(body, /MobilePasteSheet/)
  // Focus must stay on xterm's textarea: mousedown preventDefault, never
  // pointerdown (WebKit cancels the click when pointerdown is prevented).
  assert.match(keys, /onMouseDown=\{keepFocus\}/)
  assert.doesNotMatch(keys, /onPointerDown/)
  assert.match(keys, /aria-pressed/)
  assert.match(keys, /data-snow-keybar/)
  assert.match(keys, /data-snow-paste-sheet/)
  assert.match(keys, /tabIndex/)
  // No synthetic keyboard events or manual bracketed-paste wrapping.
  assert.doesNotMatch(keys, /dispatchEvent\(new (KeyboardEvent|TouchEvent)/)
  assert.doesNotMatch(keys, /\\x1b\[200~/)
  assert.match(mobile, /computeViewportFit/)
  assert.match(mobile, /visualViewport/)
  assert.match(mobile, /TOUCH_PRIMARY_QUERY/)
  assert.match(css, /xterm-helper-textarea/)
  assert.match(css, /font-size:\s*16px/)
  assert.match(css, /env\(safe-area-inset-bottom/)
  assert.match(css, /data-snow-viewport-fit/)
  assert.match(css, /data-snow-keyboard/)
  for (const key of ['keyEscAria', 'keyUpAria', 'keyDownAria', 'keyCopy', 'keyPaste', 'pasteSheetHint']) {
    assert.match(locales, new RegExp(`\\b${key}:`))
  }
  // Built bundle contains the mobile UI strings and hooks.
  for (const marker of ['data-snow-keybar', 'data-snow-keybar-wrap', 'data-snow-paste-sheet', 'data-snow-mobile']) {
    assert.ok(clientCode.includes(marker), `bundle missing ${marker}`)
  }
  assert.ok(clientCode.includes('visualViewport'))
})
