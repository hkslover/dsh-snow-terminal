/**
 * Mobile/touch terminal helpers: sticky modifiers, touch key sequences,
 * visual-viewport keyboard fitting, visible-screen text, and clipboard.
 *
 * Key sequences and sticky Ctrl/Alt semantics are adapted from
 * GoogleCloudPlatform/scion (web/src/components/terminal/terminal-keys.ts,
 * Apache-2.0); the copy-current-screen fallback and paste-sheet pattern come
 * from JeremiahM37/mttyd (MIT). See THIRD_PARTY_NOTICES.md.
 */

/** Primary pointer is a finger (phone/tablet without mouse/trackpad). */
export const TOUCH_PRIMARY_QUERY = '(hover: none) and (pointer: coarse)'

/**
 * Detect a phone/tablet from the browser's UA (same rule as DSH's own
 * `isMobileDevice`, including iPad in desktop mode) or from a touch-primary
 * pointer. A narrow desktop window is intentionally not mobile.
 * @param {any} [win]
 * @param {any} [nav]
 */
export function isMobileClient(win = globalThis.window, nav = globalThis.navigator) {
  const userAgent = typeof nav?.userAgent === 'string' ? nav.userAgent : ''
  const platform = typeof nav?.platform === 'string' ? nav.platform : ''
  const maxTouchPoints = Number.isFinite(nav?.maxTouchPoints) ? nav.maxTouchPoints : 0
  if (/Android|iPhone|iPad|iPod/i.test(userAgent)) return true
  if (platform === 'MacIntel' && maxTouchPoints > 1) return true
  try {
    return typeof win?.matchMedia === 'function' && win.matchMedia(TOUCH_PRIMARY_QUERY).matches === true
  } catch {
    return false
  }
}

/** Visual-viewport shortfall that is a keyboard rather than URL-bar chrome. */
export const KEYBOARD_MIN_INSET_PX = 150

/** A late visual-viewport change (e.g. iOS AutoFill bar) is caught this long after. */
export const KEYBOARD_SETTLE_MS = 400

/** Delay before refitting, so a keyboard slide produces one PTY resize, not many. */
export const FIT_DEBOUNCE_MS = 100

export const MOBILE_HEIGHT_VAR = '--snow-mobile-height'

/** Modifier lifecycle: tap once to arm, again to lock, again to turn off. */
export function nextModifierState(state) {
  return state === 'off' ? 'armed' : state === 'armed' ? 'locked' : 'off'
}

/** Clear an armed modifier after use; a locked one stays on. */
export function consumeModifier(state) {
  return state === 'armed' ? 'off' : state
}

/**
 * The control code for Ctrl plus one typed character, or null if it has none.
 * Follows xterm.js 5.5 plus the usual xterm/VT mappings for remaining keys.
 * @param {string} char
 * @returns {string | null}
 */
export function ctrlCode(char) {
  if (/^[a-zA-Z]$/.test(char)) return String.fromCharCode(char.toUpperCase().charCodeAt(0) - 64)
  if (char === ' ' || char === '@' || char === '2') return '\x00'
  if (char === '[') return '\x1b'
  if (char === '\\') return '\x1c'
  if (char === ']') return '\x1d'
  if (char === '^') return '\x1e'
  if (char === '_') return '\x1f'
  if (/^[3-7]$/.test(char)) return String.fromCharCode(0x1b + Number(char) - 3)
  if (char === '/') return '\x1f'
  if (char === '8' || char === '?') return '\x7f'
  if (char === '\x7f') return '\b'
  return null
}

export const BAR_KEYS = [
  'escape', 'up', 'down', 'left', 'right', 'tab', 'backtab',
  'home', 'end', 'pageup', 'pagedown',
]

const CURSOR_FINAL = {
  up: 'A', down: 'B', right: 'C', left: 'D', home: 'H', end: 'F',
}
const TILDE_CODE = { pageup: 5, pagedown: 6 }

/** xterm modifier parameter: 1 + Shift(1) + Alt(2) + Ctrl(4). */
function modifierParam(mods) {
  return 1 + (mods.alt ? 2 : 0) + (mods.ctrl ? 4 : 0)
}

/**
 * Byte sequence for one key-bar key. Arrows and Home/End follow DECCKM
 * (application cursor keys) when unmodified; modified keys use the standard
 * CSI 1 ; mod X form. Esc/Tab/Shift+Tab get an ESC prefix under Alt, and are
 * unchanged by Ctrl.
 * @param {string} key
 * @param {boolean} applicationCursor
 * @param {{ctrl?: boolean, alt?: boolean}} [mods]
 */
export function barKeySequence(key, applicationCursor, mods = {}) {
  const ctrl = mods.ctrl === true
  const alt = mods.alt === true
  const modified = ctrl || alt
  const cursorFinal = CURSOR_FINAL[key]
  if (cursorFinal !== undefined) {
    if (modified) return `\x1b[1;${modifierParam({ ctrl, alt })}${cursorFinal}`
    return `${applicationCursor ? '\x1bO' : '\x1b['}${cursorFinal}`
  }
  const tildeCode = TILDE_CODE[key]
  if (tildeCode !== undefined) {
    return modified ? `\x1b[${tildeCode};${modifierParam({ ctrl, alt })}~` : `\x1b[${tildeCode}~`
  }
  const base = key === 'escape' ? '\x1b' : key === 'tab' ? '\t' : '\x1b[Z'
  return alt ? `\x1b${base}` : base
}

const BRACKETED_PASTE_START = '\x1b[200~'

/**
 * Apply sticky modifiers to one xterm `onData` payload.
 *
 * Only a single code point is modified. Longer user input (paste, dictation,
 * IME word) uses the modifier up unchanged; xterm's own ESC-led replies leave
 * it armed; a bracketed paste counts as user input.
 * @param {string} data
 * @param {{ctrl?: boolean, alt?: boolean}} mods
 * @returns {{data: string, consumed: boolean}}
 */
export function applyModifiers(data, mods) {
  const ctrl = mods.ctrl === true
  const alt = mods.alt === true
  if (data === '' || (!ctrl && !alt)) return { data, consumed: false }
  const first = data.codePointAt(0)
  const oneCodePoint = first !== undefined && data.length === (first > 0xffff ? 2 : 1)
  if (!oneCodePoint) {
    return {
      data,
      consumed: data.startsWith(BRACKETED_PASTE_START) || !data.startsWith('\x1b'),
    }
  }
  const base = ctrl ? (ctrlCode(data) ?? data) : data
  return { data: alt ? `\x1b${base}` : base, consumed: true }
}

/**
 * Read visible screen text from an xterm buffer (used when Copy is pressed
 * without an explicit selection). Trailing blank lines are dropped.
 * @param {any} buffer xterm `term.buffer.active`
 * @param {number} rows
 */
export function visibleScreenText(buffer, rows) {
  if (buffer === null || typeof buffer !== 'object') return ''
  if (!Number.isFinite(rows) || rows <= 0) return ''
  const startY = Number.isFinite(buffer.viewportY) ? buffer.viewportY : 0
  const lines = []
  for (let y = startY; y < startY + rows; y++) {
    const line = typeof buffer.getLine === 'function' ? buffer.getLine(y) : undefined
    if (line === undefined || line === null) continue
    if (typeof line.translateToString === 'function') lines.push(line.translateToString(true))
    else if (typeof line.text === 'string') lines.push(line.text)
  }
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop()
  return lines.join('\n')
}

/** Deepest focused element, crossing open shadow roots. */
export function deepActiveElement(doc = globalThis.document) {
  if (doc === null || doc === undefined) return null
  let element = doc.activeElement
  while (element?.shadowRoot?.activeElement) element = element.shadowRoot.activeElement
  return element ?? null
}

const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'email', 'url', 'tel', 'password', 'number',
])

/** Whether the focused element takes typed text (and so raises a keyboard). */
export function isEditableFocused(doc = globalThis.document) {
  const element = deepActiveElement(doc)
  if (element === null) return false
  if (element.tagName === 'TEXTAREA') return true
  if (element.tagName === 'INPUT') return TEXT_INPUT_TYPES.has(element.type)
  return element.isContentEditable === true
}

/**
 * Height the terminal root may occupy without running behind the on-screen
 * keyboard or bottom browser chrome. `null` means the natural height already
 * fits. `rootTop`, `parentBottom` and `visualBottom` are in the same CSS-pixel
 * coordinate space (layout viewport).
 *
 * The parent's bottom is the natural extent (the DSH sidebar tab body); the
 * visual viewport's bottom is the last visible pixel above the keyboard.
 * The root may be clamped down to a very small (or zero) height when the
 * keyboard covers almost the whole viewport. Keeping the root no taller than
 * the visible area matters more than a minimum height: any extra height is
 * behind the keyboard and would only push the key bar out of view.
 * @param {{rootTop: number, parentBottom: number, visualBottom: number}} input
 * @returns {{height: number, naturalHeight: number} | null}
 */
export function computeViewportFit({ rootTop, parentBottom, visualBottom }) {
  if (![rootTop, parentBottom, visualBottom].every(Number.isFinite)) return null
  const naturalHeight = Math.round(parentBottom - rootTop)
  if (naturalHeight <= 0) return null
  if (visualBottom >= parentBottom - 0.5) return null
  const available = Math.max(0, Math.round(visualBottom - rootTop))
  return { height: Math.min(naturalHeight, available), naturalHeight }
}

/**
 * The ancestor that owns the terminal's flex height. The slot seat between
 * the plugin root and DSH's `.tabBody` is `display: contents` and has a 0x0
 * box, so measure/observe the first ancestor with a real layout box instead.
 * @param {HTMLElement} root
 * @param {Window} win
 * @returns {HTMLElement | null}
 */
export function findLayoutParent(root, win = globalThis.window) {
  let node = root?.parentElement ?? null
  const getStyle = typeof win?.getComputedStyle === 'function'
    ? (el) => win.getComputedStyle(el)
    : null
  for (let depth = 0; node !== null && depth < 40; depth += 1, node = node.parentElement) {
    let display = ''
    try {
      display = getStyle !== null ? getStyle(node).display : ''
    } catch { /* detached or cross-origin node */ }
    if (display !== 'contents') return node
  }
  return null
}

/**
 * Fit the terminal root above the visual keyboard and expose keyboard state.
 * The root stays in normal flex flow; only its height is limited. DSH's
 * sidebar tab body supplies the natural height, and visualViewport is the
 * ground truth on iOS Safari (overlay keyboard) and Android Chrome
 * (visual-viewport resize). Android's layout-resize mode already shrinks the
 * tab body, so no explicit fit is needed there.
 *
 * Sets on the root while active:
 *   style --snow-mobile-height: <n>px and data-snow-viewport-fit="true"
 *   data-snow-keyboard="open" while the visual keyboard is up.
 * @param {HTMLElement} root
 * @param {Window} [win]
 * @returns {() => void} disposer
 */
export function installViewportFit(root, win = globalThis.window) {
  if (root === null || root === undefined || win === null || win === undefined) return () => {}
  const doc = root.ownerDocument ?? win.document
  const parent = findLayoutParent(root, win)
  if (parent === null || doc === undefined) return () => {}

  let disposed = false
  let raf = 0
  /** @type {ReturnType<typeof setTimeout> | null} */
  let debounceTimer = null
  /** @type {ReturnType<typeof setTimeout> | null} */
  let settleTimer = null
  let appliedHeight = null
  let keyboardOpen = false

  const clearFit = () => {
    if (appliedHeight === null) return
    root.style.removeProperty(MOBILE_HEIGHT_VAR)
    root.removeAttribute('data-snow-viewport-fit')
    appliedHeight = null
  }
  const setFit = (height) => {
    if (appliedHeight === height) return
    root.style.setProperty(MOBILE_HEIGHT_VAR, `${height}px`)
    root.setAttribute('data-snow-viewport-fit', 'true')
    appliedHeight = height
  }

  const measure = () => {
    if (disposed) return
    const rootRect = root.getBoundingClientRect()
    const parentRect = parent.getBoundingClientRect()
    if (rootRect.width < 20 || parentRect.height < 20) return
    const vv = win.visualViewport
    const zoomed = vv !== null && vv !== undefined && Number.isFinite(vv.scale)
      && Math.abs(vv.scale - 1) > 0.01
    const visualBottom = vv !== null && vv !== undefined && Number.isFinite(vv.height)
      ? vv.offsetTop + vv.height
      : win.innerHeight
    // Pinch zoom now owns the viewport; don't fight it or misread it as a keyboard.
    const fit = zoomed ? null : computeViewportFit({
      rootTop: rootRect.top,
      parentBottom: parentRect.bottom,
      visualBottom,
    })
    if (fit === null) clearFit()
    else setFit(fit.height)

    const inset = vv !== null && vv !== undefined && Number.isFinite(vv.height) && !zoomed
      ? win.innerHeight - vv.height
      : 0
    const nextKeyboard = inset > KEYBOARD_MIN_INSET_PX && isEditableFocused(doc)
    if (nextKeyboard !== keyboardOpen) {
      keyboardOpen = nextKeyboard
      if (keyboardOpen) root.setAttribute('data-snow-keyboard', 'open')
      else root.removeAttribute('data-snow-keyboard')
      scheduleSettle()
    }
  }

  const run = () => {
    if (disposed || raf !== 0) return
    raf = win.requestAnimationFrame(() => {
      raf = 0
      measure()
    })
  }
  /** Debounced run, so a keyboard slide yields one fit instead of many. */
  function schedule(delay = 0) {
    if (disposed) return
    if (delay > 0) {
      if (debounceTimer !== null) win.clearTimeout(debounceTimer)
      debounceTimer = win.setTimeout(() => {
        debounceTimer = null
        run()
      }, delay)
      return
    }
    run()
  }
  function scheduleSettle() {
    if (disposed) return
    if (settleTimer !== null) win.clearTimeout(settleTimer)
    settleTimer = win.setTimeout(() => {
      settleTimer = null
      run()
    }, KEYBOARD_SETTLE_MS)
  }

  const onViewport = () => { schedule(FIT_DEBOUNCE_MS) }
  const onWindowResize = () => {
    schedule(FIT_DEBOUNCE_MS)
    scheduleSettle()
  }
  const onFocus = () => {
    schedule(FIT_DEBOUNCE_MS)
    scheduleSettle()
  }

  const vv = win.visualViewport
  vv?.addEventListener?.('resize', onViewport)
  vv?.addEventListener?.('scroll', onViewport)
  win.addEventListener('resize', onWindowResize)
  win.addEventListener('orientationchange', onWindowResize)
  doc.addEventListener('focusin', onFocus, true)
  doc.addEventListener('focusout', onFocus, true)

  let observer = null
  if (typeof win.ResizeObserver === 'function') {
    observer = new win.ResizeObserver(() => { schedule(FIT_DEBOUNCE_MS) })
    observer.observe(parent)
    observer.observe(root)
  }

  run()
  scheduleSettle()

  return () => {
    disposed = true
    if (raf !== 0) win.cancelAnimationFrame(raf)
    raf = 0
    if (debounceTimer !== null) win.clearTimeout(debounceTimer)
    debounceTimer = null
    if (settleTimer !== null) win.clearTimeout(settleTimer)
    settleTimer = null
    vv?.removeEventListener?.('resize', onViewport)
    vv?.removeEventListener?.('scroll', onViewport)
    win.removeEventListener('resize', onWindowResize)
    win.removeEventListener('orientationchange', onWindowResize)
    doc.removeEventListener('focusin', onFocus, true)
    doc.removeEventListener('focusout', onFocus, true)
    observer?.disconnect()
    clearFit()
    root.removeAttribute('data-snow-keyboard')
  }
}

/**
 * Write text to the clipboard, with the execCommand fallback used on
 * non-secure contexts and older iOS.
 * @param {string} text
 * @param {any} [env]
 */
export async function writeClipboardText(text, env = globalThis) {
  if (typeof text !== 'string' || text === '') return false
  const clipboard = env?.navigator?.clipboard
  if (typeof clipboard?.writeText === 'function') {
    try {
      await clipboard.writeText(text)
      return true
    } catch { /* fall back to execCommand */ }
  }
  try {
    const doc = env?.document
    if (doc === null || doc === undefined || typeof doc.execCommand !== 'function') return false
    if (doc.body === null || doc.body === undefined) return false
    const previous = deepActiveElement(doc)
    const area = doc.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;top:-9999px;left:-9999px;opacity:0'
    doc.body.appendChild(area)
    let ok = false
    try {
      area.select()
      if (typeof area.setSelectionRange === 'function') area.setSelectionRange(0, text.length)
      ok = doc.execCommand('copy') === true
    } finally {
      area.remove()
      // The temporary textarea stole focus from whatever was focused before
      // (xterm's textarea, the DSH composer, etc.); put it back.
      if (previous !== null && previous !== doc.body && previous !== deepActiveElement(doc)
        && previous.isConnected !== false && typeof previous.focus === 'function') {
        try { previous.focus({ preventScroll: true }) } catch { /* focus may be disallowed */ }
      }
    }
    return ok
  } catch {
    return false
  }
}

/**
 * Read text from the clipboard; rejects when the browser denies or does not
 * provide the async Clipboard API, so the caller can offer its paste sheet.
 * @param {any} [env]
 * @returns {Promise<string>}
 */
export async function readClipboardText(env = globalThis) {
  const clipboard = env?.navigator?.clipboard
  if (typeof clipboard?.readText !== 'function') throw new Error('clipboard read unavailable')
  return await clipboard.readText()
}
