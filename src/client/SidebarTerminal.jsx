/**
 * Right-sidebar Snow terminal: the tab body (one Host PTY per sidebar tab), its
 * live/editable tab title, and the xterm.js view.
 */
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
} from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { MAX_TITLE_LENGTH, normalizeSize, normalizeTitle } from '../shared.js'
import { readXtermAppearance } from './theme.js'
import { SidebarTerminalSession } from './session.js'
import { hostTabIdFromContentId, newHostTabId } from './host-link.js'
import { SnowTerminalIcon } from './icon.jsx'
import { MobileKeyBar, MobilePasteSheet } from './MobileKeyBar.jsx'
import { observeImeCommits } from './ime.js'
import {
  TOUCH_PRIMARY_QUERY,
  applyModifiers,
  barKeySequence,
  consumeModifier,
  deepActiveElement,
  installViewportFit,
  isMobileClient,
  nextModifierState,
  readClipboardText,
  visibleScreenText,
  writeClipboardText,
} from './mobile.js'

const ERROR_KEYS = {
  tab_limit: 'error.tab_limit',
  cwd_missing: 'error.cwd_missing',
  spawn_failed: 'error.spawn_failed',
  shell_not_found: 'error.shell_not_found',
  pty_unavailable: 'error.pty_unavailable',
  already_running: 'error.already_running',
  not_attached: 'error.not_attached',
  invalid_title: 'error.invalid_title',
  input_too_large: 'error.input_too_large',
  write_failed: 'error.write_failed',
  cleanup_failed: 'error.cleanup_failed',
  shutting_down: 'error.shutting_down',
  tab_not_found: 'error.tab_not_found',
  tab_exists: 'error.tab_exists',
  invalid_tab_id: 'error.invalid_tab_id',
  not_running: 'error.not_running',
  unknown_frame: 'error.unknown_frame',
  offline: 'error.offline',
  bad_size: 'error.bad_size',
  bad_frame: 'error.bad_frame',
  internal: 'error.internal',
}

const SIMPLE_ERRORS = new Set([
  'tab_limit', 'cwd_missing', 'shell_not_found', 'pty_unavailable', 'already_running',
  'not_attached', 'invalid_title', 'input_too_large', 'shutting_down', 'tab_not_found',
  'tab_exists', 'invalid_tab_id', 'not_running', 'offline',
])

/** @param {any} t @param {{code: string, message: string}} notice */
function noticeText(t, notice) {
  const key = ERROR_KEYS[notice.code] ?? 'error.generic'
  if (SIMPLE_ERRORS.has(notice.code)) return t(key)
  return t(key, { message: notice.message })
}

/** @param {any} t @param {any} meta */
function exitText(t, meta) {
  if (typeof meta.error === 'string' && meta.error !== '') return t('exitedWithError', { message: meta.error })
  if (meta.exitCode !== null && meta.exitCode !== undefined) return t('exited', { code: meta.exitCode })
  if (typeof meta.exitSignal === 'string' && meta.exitSignal !== '') return t('exitedSignal', { signal: meta.exitSignal })
  return t('exitedUnknown')
}

function DismissIcon() {
  return (
    <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
      <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

/**
 * xterm.js screen + socket sink for one mounted sidebar tab. Remounted whenever
 * the session bumps `terminalEpoch` (after a disconnect), so writes buffered by
 * the old emulator cannot be parsed into the fresh replay.
 */
function SidebarTerminalView({
  session, state, theme, t, visible, controlRef, modifierRef, onModifierConsumed,
}) {
  const hostRef = useRef(null)
  const termRef = useRef(null)
  const fitRef = useRef(null)
  const reportRef = useRef(() => {})
  const readOnly = state.meta === null || state.meta.status !== 'running'
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const modifierStateRef = useRef(modifierRef)
  modifierStateRef.current = modifierRef
  const consumedRef = useRef(onModifierConsumed)
  consumedRef.current = onModifierConsumed
  const controlTargetRef = useRef(controlRef)
  controlTargetRef.current = controlRef

  useEffect(() => {
    const host = hostRef.current
    if (host === null) return undefined
    const appearance = readXtermAppearance(host)
    const term = new Terminal({
      cursorBlink: !readOnly,
      cursorStyle: 'block',
      fontFamily: appearance.fontFamily,
      fontSize: appearance.fontSize,
      theme: appearance.theme,
      scrollback: state.server?.scrollbackLines ?? 5000,
      macOptionIsMeta: true,
      minimumContrastRatio: 4.5,
      allowTransparency: false,
      convertEol: false,
      smoothScrollDuration: 0,
      rightClickSelectsWord: false,
      // Dormant/exited history stays readable, but stdin is disabled until a
      // Restart shell succeeds so keystrokes never disappear silently.
      disableStdin: readOnly,
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host)
    termRef.current = term
    fitRef.current = fit
    // A composition-aware IME can commit text that xterm's deferred textarea
    // diff drops; forward those commits through xterm's own input path.
    const ime = observeImeCommits(term, host, () => !readOnlyRef.current)
    // Clipboard paste is always literal: one pasted character must never be
    // rewritten into Ctrl+char by an armed/locked modifier.
    let bypassModifiers = false
    // A native/OS paste (hardware shortcut, context menu) enters xterm through
    // its own textarea/element paste listeners, not control.paste(). Mark the
    // whole event as literal and use up an armed modifier before that handler
    // synchronously emits onData. Reset in a microtask once dispatch is done.
    const onPasteCapture = () => {
      consumedRef.current?.()
      bypassModifiers = true
      queueMicrotask(() => { bypassModifiers = false })
    }
    host.addEventListener('paste', onPasteCapture, true)

    // Toolbar control surface for the key bar and clipboard actions. Held in
    // the parent so the toolbar (a sibling of the screen) can drive xterm.
    const control = {
      /** Send a key-bar key using the current sticky modifiers and DECCKM. */
      pressKey(key) {
        const mods = modifierStateRef.current?.current ?? { ctrl: 'off', alt: 'off' }
        const sequence = barKeySequence(
          key,
          term.modes?.applicationCursorKeysMode === true,
          { ctrl: mods.ctrl !== 'off', alt: mods.alt !== 'off' },
        )
        // Consume an armed modifier before input reaches onData, so the
        // sequence itself is not modified twice; a locked one stays on.
        consumedRef.current?.()
        try { term.input(sequence, true) } catch { /* emulator may be disposing */ }
      },
      /** Selection if present, else the visible screen (mttyd's mobile fallback). */
      copy() {
        let text = ''
        try { text = term.getSelection() } catch { /* ignore */ }
        if (typeof text !== 'string') text = ''
        if (text !== '') return { text, source: 'selection' }
        let screen = ''
        try { screen = visibleScreenText(term.buffer?.active, term.rows) } catch { /* ignore */ }
        return { text: screen, source: 'screen' }
      },
      /** Insert clipboard/fallback text through xterm (bracketed paste aware). */
      paste(text) {
        if (typeof text !== 'string' || text === '') return
        // Any paste uses up an armed modifier (a locked one stays locked),
        // matching how a multi-character paste behaves through onData.
        consumedRef.current?.()
        bypassModifiers = true
        try { term.paste(text) } catch { /* emulator may be disposing */ } finally { bypassModifiers = false }
      },
      focus() {
        try { term.focus() } catch { /* ignore */ }
      },
      isFocused() {
        try { return deepActiveElement(host.ownerDocument) === term.textarea } catch { return false }
      },
    }
    const target = controlTargetRef.current
    if (target !== null && target !== undefined) target.current = control

    let disposed = false
    let frame = 0
    const report = () => {
      if (disposed || hostRef.current === null) return
      const rect = host.getBoundingClientRect()
      if (rect.width < 20 || rect.height < 20) return
      let dims
      try {
        dims = fit.proposeDimensions()
      } catch {
        dims = undefined
      }
      if (dims === undefined || dims === null) return
      const normalized = normalizeSize(dims.cols, dims.rows)
      if (normalized === null) return
      session.reportDesired(normalized.cols, normalized.rows)
    }
    const schedule = () => {
      if (disposed || frame !== 0) return
      frame = requestAnimationFrame(() => {
        frame = 0
        report()
      })
    }
    reportRef.current = schedule

    let replaying = false
    const sink = {
      reset() {
        try { term.reset() } catch { /* emulator may be disposing */ }
      },
      write(data) {
        if (typeof data !== 'string' || data.length === 0) return
        try { term.write(data) } catch { /* emulator may be disposing */ }
      },
      resize(cols, rows) {
        if (!Number.isSafeInteger(cols) || !Number.isSafeInteger(rows) || cols < 1 || rows < 1) return
        if (term.cols === cols && term.rows === rows) return
        try { term.resize(cols, rows) } catch { /* emulator may be disposing */ }
      },
      /**
       * Replay a Host snapshot. Input (including xterm's automatic replies to
       * device queries found in replayed history) is suppressed until the whole
       * snapshot is parsed, so a running application never receives stale
       * query responses; the alt-screen exit, when needed, follows the replay.
       */
      replay(data, resetAlt) {
        replaying = true
        const finish = () => {
          if (!resetAlt) {
            replaying = false
            return
          }
          try {
            // Only leave the alternate buffer when the snapshot actually put
            // us in it. Writing DECRST 1049 in the normal buffer would restore
            // the saved cursor (often row 1), letting the next shell's startup
            // clear erase the replayed history.
            if (term.buffer.active.type === 'alternate') {
              term.write('\x1b[?1049l\x1b[0m', () => { replaying = false })
            } else {
              replaying = false
            }
          } catch {
            replaying = false
          }
        }
        try {
          if (typeof data !== 'string' || data.length === 0) finish()
          else term.write(data, finish)
        } catch {
          replaying = false
        }
      },
      /**
       * Prepare for a restarted shell's first output without disturbing the
       * normal scrollback: leave the alternate buffer only if we are in it,
       * then start the new prompt on a fresh line. Writing DECRST 1049 on the
       * normal buffer would restore its saved cursor (often row 1) and let the
       * new shell's startup clear erase the old history.
       */
      prepareRestart() {
        try {
          if (term.buffer.active.type === 'alternate') term.write('\x1b[?1049l\x1b[0m\r\n')
          else term.write('\r\n')
        } catch { /* emulator may be disposing */ }
      },
      focus() {
        try { term.focus() } catch { /* ignore */ }
      },
    }
    session.bindTerminal(sink)
    const dataDisposable = term.onData((data) => {
      if (replaying) return
      if (bypassModifiers) { session.sendInput(data); return }
      const mods = modifierStateRef.current?.current ?? { ctrl: 'off', alt: 'off' }
      const mapped = applyModifiers(data, { ctrl: mods.ctrl !== 'off', alt: mods.alt !== 'off' })
      if (mapped.consumed) consumedRef.current?.()
      session.sendInput(mapped.data)
    })
    const observer = new ResizeObserver(schedule)
    observer.observe(host)
    schedule()
    requestAnimationFrame(schedule)
    try {
      document.fonts?.ready?.then(() => { if (!disposed) schedule() }).catch(() => {})
    } catch { /* FontFaceSet may be absent */ }

    return () => {
      disposed = true
      if (frame !== 0) cancelAnimationFrame(frame)
      observer.disconnect()
      host.removeEventListener('paste', onPasteCapture, true)
      dataDisposable.dispose()
      ime.dispose()
      if (target !== null && target !== undefined && target.current === control) target.current = null
      session.unbindTerminal(sink)
      try { term.dispose() } catch { /* ignore */ }
      termRef.current = null
      fitRef.current = null
      reportRef.current = () => {}
    }
  }, [session])

  useLayoutEffect(() => {
    const host = hostRef.current
    const term = termRef.current
    if (host === null || term === null) return
    const appearance = readXtermAppearance(host)
    try {
      term.options.theme = appearance.theme
      if (term.options.fontSize !== appearance.fontSize) term.options.fontSize = appearance.fontSize
      if (term.options.fontFamily !== appearance.fontFamily) term.options.fontFamily = appearance.fontFamily
    } catch { /* emulator may be disposing */ }
    reportRef.current()
  }, [theme])

  useEffect(() => {
    const term = termRef.current
    if (term === null) return
    try {
      term.options.disableStdin = readOnly
      term.options.cursorBlink = !readOnly
    } catch { /* emulator may be disposing */ }
  }, [readOnly])

  useEffect(() => {
    const term = termRef.current
    const lines = state.server?.scrollbackLines
    if (term === null || !Number.isFinite(lines)) return
    try {
      if (term.options.scrollback !== lines) term.options.scrollback = lines
    } catch { /* emulator may be disposing */ }
  }, [state.server?.scrollbackLines])

  useEffect(() => {
    const term = termRef.current
    if (term === null || !visible || !state.attached || state.meta?.status !== 'running') return
    try { term.focus() } catch { /* ignore */ }
  }, [visible, state.attached, state.meta?.status])

  return (
    <div
      ref={hostRef}
      className="snow-term-host"
      data-snow-terminal-host
      data-readonly={readOnly ? 'true' : 'false'}
      aria-label={t('title')}
      aria-readonly={readOnly ? 'true' : 'false'}
    />
  )
}

/**
 * Phone/tablet detection for the touch key bar and viewport fitting. UA
 * detection matches DSH's `isMobileDevice` (incl. iPad in desktop mode);
 * the touch-primary media query also catches phones in desktop-UA mode.
 * A narrow desktop window stays desktop and never shows the touch bar.
 */
function useMobileClient() {
  const [mobile, setMobile] = useState(() => isMobileClient())
  useEffect(() => {
    let query
    try { query = window.matchMedia(TOUCH_PRIMARY_QUERY) } catch { return undefined }
    const update = () => { setMobile(isMobileClient()) }
    query.addEventListener?.('change', update)
    return () => { query.removeEventListener?.('change', update) }
  }, [])
  return mobile
}

/** Keep the terminal root above the visual keyboard while the touch UI is on. */
function useMobileViewport(rootRef, mobile) {
  useEffect(() => {
    if (!mobile) return undefined
    const root = rootRef.current
    if (root === null) return undefined
    return installViewportFit(root)
  }, [mobile])
}

/**
 * One Snow terminal page in the right sidebar. The Host tab id comes from the
 * sidebar tab's contentId, so a restored sidebar layout reattaches the same
 * PTY/history instead of creating a duplicate.
 * @param {{sessionId: string, hostLink: any, useTabInfo: any, useTheme: any, t: any}} props
 */
export function SidebarTerminalBody({ sessionId, hostLink, useTabInfo, useTheme, t }) {
  const { tab } = useTabInfo()
  const theme = useTheme(value => value)
  const hostTabId = useMemo(
    () => hostTabIdFromContentId(tab.contentId) ?? newHostTabId(),
    [tab.contentId],
  )
  const [session] = useState(() => new SidebarTerminalSession({ tabId: hostTabId, sessionId, hostLink }))
  useEffect(() => {
    session.start()
    return () => { session.stop() }
  }, [session])
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot)
  const visible = tab.visible
  const meta = state.meta
  const offline = state.connection !== 'connected'
  const running = meta !== null && meta.status === 'running'
  const inputReady = running && state.attached && !offline
  const canRestart = meta !== null && !running && state.attached && !offline && !state.restarting
  const overlayText = state.connection === 'reconnecting'
    ? t('reconnecting')
    : state.connection === 'connecting'
      ? t('connecting')
      : state.creating ? t('creating') : t('attaching')
  const showMissing = state.missing
  const showCreateError = !showMissing && meta === null && !offline && !state.creating && state.notice !== null
  const showBusy = !showMissing && !showCreateError
    && (meta === null ? (offline || state.creating || state.notice === null) : (!state.attached || offline))
  const showNoticeBar = meta !== null && state.notice !== null
  const showBanner = meta !== null && !running
  const bannerText = meta === null ? '' : meta.status === 'dormant' ? t('dormant') : exitText(t, meta)
  const restartTitle = !canRestart
    ? state.restarting ? t('restarting') : t('restartOffline')
    : undefined

  // ---------------------------------------------------------------------
  // Mobile: touch key bar, sticky modifiers, viewport fit, clipboard.
  // ---------------------------------------------------------------------
  const mobile = useMobileClient()
  const rootRef = useRef(null)
  const controlRef = useRef(null)
  useMobileViewport(rootRef, mobile)

  const [modifiers, setModifiers] = useState({ ctrl: 'off', alt: 'off' })
  const modifiersRef = useRef(modifiers)
  modifiersRef.current = modifiers
  const storeModifiers = useCallback((next) => {
    modifiersRef.current = next
    setModifiers(next)
  }, [])
  const consumeModifiers = useCallback(() => {
    const current = modifiersRef.current
    const next = { ctrl: consumeModifier(current.ctrl), alt: consumeModifier(current.alt) }
    if (next.ctrl !== current.ctrl || next.alt !== current.alt) storeModifiers(next)
  }, [storeModifiers])
  const toggleModifier = useCallback((name) => {
    const current = modifiersRef.current
    storeModifiers({ ...current, [name]: nextModifierState(current[name]) })
  }, [storeModifiers])
  // A dead/reconnecting session must not carry an armed modifier into a new
  // shell; a disconnect also clears a lock.
  useEffect(() => {
    if (inputReady) return
    const current = modifiersRef.current
    if (current.ctrl !== 'off' || current.alt !== 'off') storeModifiers({ ctrl: 'off', alt: 'off' })
  }, [inputReady, storeModifiers])
  // Leaving the page while a one-shot modifier is armed must not make the
  // first character typed on return a control code.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'hidden') return
      const current = modifiersRef.current
      const next = { ctrl: consumeModifier(current.ctrl), alt: consumeModifier(current.alt) }
      if (next.ctrl !== current.ctrl || next.alt !== current.alt) storeModifiers(next)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { document.removeEventListener('visibilitychange', onVisibility) }
  }, [storeModifiers])

  const inputReadyRef = useRef(inputReady)
  inputReadyRef.current = inputReady
  const onKey = useCallback((key) => {
    if (!inputReadyRef.current) return
    controlRef.current?.pressKey(key)
  }, [])

  const [feedback, setFeedback] = useState(null)
  const feedbackTimer = useRef(null)
  const flashFeedback = useCallback((key) => {
    setFeedback(key)
    if (feedbackTimer.current !== null) clearTimeout(feedbackTimer.current)
    feedbackTimer.current = setTimeout(() => {
      feedbackTimer.current = null
      setFeedback(null)
    }, 1900)
  }, [])
  useEffect(() => () => {
    if (feedbackTimer.current !== null) clearTimeout(feedbackTimer.current)
  }, [])

  const [pasteSheetOpen, setPasteSheetOpen] = useState(false)
  const pasteReturnFocusRef = useRef(false)
  const copyBusyRef = useRef(false)
  const pasteBusyRef = useRef(false)
  const pasteIntoTerminal = useCallback((text, refocus) => {
    const control = controlRef.current
    if (!inputReadyRef.current || control === null) return false
    if (typeof text !== 'string' || text === '') return false
    control.paste(text)
    if (refocus) {
      // Clipboard permission prompts / fallbacks can drop focus to the page
      // body. Return it to the terminal then, but never steal it from another
      // control the user deliberately focused while the read was pending.
      const active = deepActiveElement(document)
      if (active === null || active === document.body) control.focus()
    }
    flashFeedback('pasted')
    return true
  }, [flashFeedback])

  const copy = useCallback(async () => {
    if (copyBusyRef.current) return
    const control = controlRef.current
    if (control === null) { flashFeedback('copyFailed'); return }
    copyBusyRef.current = true
    try {
      const focused = control.isFocused()
      let payload
      try { payload = control.copy() } catch { payload = { text: '', source: 'screen' } }
      if (payload === null || typeof payload.text !== 'string' || payload.text === '') {
        flashFeedback('copyEmpty')
        return
      }
      const ok = await writeClipboardText(payload.text)
      // writeClipboardText's execCommand fallback restores its own prior
      // focus. If a permission prompt still leaves focus on the page body,
      // return it to the terminal the user was in; don't steal it otherwise.
      const active = deepActiveElement(document)
      if (focused && controlRef.current === control && (active === null || active === document.body)) {
        control.focus()
      }
      if (!ok) flashFeedback('copyFailed')
      else flashFeedback(payload.source === 'screen' ? 'copiedScreen' : 'copied')
    } finally {
      copyBusyRef.current = false
    }
  }, [flashFeedback])

  const paste = useCallback(async () => {
    const control = controlRef.current
    if (control === null || pasteBusyRef.current) return
    pasteBusyRef.current = true
    const refocus = control.isFocused()
    try {
      let text
      try {
        text = await readClipboardText()
      } catch {
        // No async clipboard (permission denied, insecure context, older iOS):
        // let the user paste into a sheet textarea with the OS menu instead.
        if (controlRef.current === control) {
          pasteReturnFocusRef.current = refocus
          setPasteSheetOpen(true)
        }
        return
      }
      if (typeof text !== 'string' || text === '') { flashFeedback('pasteEmpty'); return }
      // The terminal may have closed/remounted while the clipboard prompt was up.
      if (controlRef.current !== control || !inputReadyRef.current) { flashFeedback('pasteFailed'); return }
      if (!pasteIntoTerminal(text, refocus)) flashFeedback('pasteFailed')
    } finally {
      pasteBusyRef.current = false
    }
  }, [flashFeedback, pasteIntoTerminal])

  const sendPasteSheet = useCallback((text) => {
    const restore = pasteReturnFocusRef.current
    // Move focus to xterm before the sheet textarea unmounts: a timer after
    // unmount has lost the user gesture on iOS and would not reopen the keyboard.
    if (restore) controlRef.current?.focus()
    setPasteSheetOpen(false)
    if (!pasteIntoTerminal(text, false)) flashFeedback('pasteFailed')
  }, [flashFeedback, pasteIntoTerminal])

  const closePasteSheet = useCallback(() => {
    if (pasteReturnFocusRef.current) controlRef.current?.focus()
    setPasteSheetOpen(false)
  }, [])

  // A sheet cannot outlive its terminal or the touch UI.
  useEffect(() => {
    if (mobile && meta !== null && inputReady) return
    if (pasteSheetOpen) setPasteSheetOpen(false)
  }, [mobile, meta, inputReady, pasteSheetOpen])

  const showKeyBar = mobile && meta !== null && !showMissing && !showCreateError
  const canCopy = meta !== null && !offline

  return (
    <section
      ref={rootRef}
      className="snow-term-root"
      data-snow-sidebar-terminal
      data-snow-mobile={mobile ? 'true' : undefined}
      data-snow-tab-id={hostTabId}
      aria-label={t('title')}
    >
      {showNoticeBar && (
        <div className="snow-term-notice" role="alert">
          <span className="snow-term-notice-text">{noticeText(t, state.notice)}</span>
          {!state.attached && (
            <button type="button" className="snow-term-action" onClick={() => session.retry()}>
              {t('retry')}
            </button>
          )}
          <button
            type="button"
            className="snow-term-notice-close"
            aria-label={t('dismiss')}
            title={t('dismiss')}
            onClick={() => session.dismissNotice()}
          >
            <DismissIcon />
          </button>
        </div>
      )}
      {showBanner && (
        <div className="snow-term-banner" data-snow-terminal-banner={meta.status} role="status">
          <span className="snow-term-banner-text">{bannerText}</span>
          <button
            type="button"
            className="snow-term-action"
            disabled={!canRestart}
            title={restartTitle}
            onClick={() => session.restart()}
          >
            {state.restarting ? t('restarting') : t('restart')}
          </button>
        </div>
      )}
      {state.truncated && state.attached && meta !== null && (
        <div className="snow-term-truncated" role="status">{t('truncated')}</div>
      )}
      <div className="snow-term-screen">
        <SidebarTerminalView
          key={`${hostTabId}:${state.terminalEpoch}`}
          session={session}
          state={state}
          theme={theme}
          t={t}
          visible={visible}
          controlRef={controlRef}
          modifierRef={modifiersRef}
          onModifierConsumed={consumeModifiers}
        />
        {showMissing && (
          <div className="snow-term-empty" role="status">
            <p className="snow-term-empty-title">{t('closedTitle')}</p>
            <p className="snow-term-empty-hint">{t('closedHint')}</p>
            <button type="button" className="snow-term-action" onClick={() => session.retry()}>
              {t('reopen')}
            </button>
          </div>
        )}
        {showCreateError && (
          <div className="snow-term-empty" role="alert">
            <p className="snow-term-empty-title">{noticeText(t, state.notice)}</p>
            <button type="button" className="snow-term-action" onClick={() => session.retry()}>
              {t('retry')}
            </button>
          </div>
        )}
        {showBusy && (
          <div className="snow-term-overlay" role="status">
            <span className="snow-term-spinner" aria-hidden="true" />
            <span>{overlayText}</span>
          </div>
        )}
      </div>
      {showKeyBar && (
        <MobileKeyBar
          t={t}
          modifiers={modifiers}
          canInput={inputReady}
          canCopy={canCopy}
          canPaste={inputReady}
          feedback={feedback === null ? null : t(feedback)}
          onKey={onKey}
          onToggleModifier={toggleModifier}
          onCopy={copy}
          onPaste={paste}
        />
      )}
      {mobile && pasteSheetOpen && meta !== null && (
        <MobilePasteSheet t={t} onSend={sendPasteSheet} onClose={closePasteSheet} />
      )}
    </section>
  )
}

/**
 * Live tab-strip title for a Snow terminal. Shows the Host tab title ("Terminal
 * N" or a user rename) from the control connection; double-click on the chip
 * opens an inline rename editor, mirroring DSH's built-in terminal tab.
 * @param {{useTabInfo: any, hostLink: any, t: any}} props
 */
export function SidebarTerminalTitle({ useTabInfo, hostLink, t }) {
  const { tab } = useTabInfo()
  const hostTabId = useMemo(() => hostTabIdFromContentId(tab.contentId) ?? '', [tab.contentId])
  const fallback = t('launcherLabel')
  const title = useSyncExternalStore(
    hostLink.titles.subscribe,
    () => (hostTabId === '' ? undefined : hostLink.titles.getSnapshot().get(hostTabId)) ?? fallback,
  )
  const [editing, setEditing] = useState(false)
  const labelRef = useRef(null)
  const inputRef = useRef(null)
  const cancelled = useRef(false)

  useLayoutEffect(() => {
    if (editing) return
    const chip = labelRef.current?.closest('[data-dockkit-tab], [data-dockkit-float-grip]')
    const begin = (event) => {
      if (hostTabId === '') return
      event.stopPropagation()
      cancelled.current = false
      setEditing(true)
    }
    chip?.addEventListener('dblclick', begin)
    return () => { chip?.removeEventListener('dblclick', begin) }
  }, [editing, hostTabId])

  useLayoutEffect(() => {
    if (!editing) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  const commit = (value) => {
    setEditing(false)
    if (cancelled.current || hostTabId === '') return
    const next = normalizeTitle(value)
    if (next !== null && next !== title) hostLink.renameTab(hostTabId, next)
  }

  return (
    <>
      <SnowTerminalIcon size={16} />
      {editing ? (
        <input
          ref={inputRef}
          className="snow-term-title-input"
          defaultValue={title}
          maxLength={MAX_TITLE_LENGTH}
          aria-label={t('renameTab')}
          spellCheck={false}
          autoComplete="off"
          onPointerDown={(event) => { event.stopPropagation() }}
          onClick={(event) => { event.stopPropagation() }}
          onDoubleClick={(event) => { event.stopPropagation() }}
          onBlur={(event) => { commit(event.currentTarget.value) }}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            if (event.key === 'Escape') {
              cancelled.current = true
              event.currentTarget.blur()
            } else if (event.key === 'Enter') {
              event.currentTarget.blur()
            }
          }}
        />
      ) : (
        <span ref={labelRef} className="snow-term-title" title={title}>{title}</span>
      )}
    </>
  )
}
