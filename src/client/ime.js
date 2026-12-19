/**
 * Deliver input-method commits that xterm.js leaves unsent.
 *
 * Adapted from DeepSeek Harness's built-in terminal client
 * (`@deepseek-ai/dsh-client-ui-sidebar-terminal/src/client/terminal-ime.ts`,
 * MIT, Copyright (c) 2026 DeepSeek). A composition-aware IME reports every
 * key as keyCode 229 and inserts the composed character afterwards; when
 * xterm's deferred helper-textarea diff runs before the text lands, the
 * commit can be dropped (xtermjs/xterm.js#5835). Only a commit that follows
 * such a key is considered, and only if the emulator sent nothing carrying
 * its text since that key, so text xterm already sent is never repeated.
 */

/** xterm.js reports this keyCode for every key of a composition-aware IME. */
const COMPOSITION_KEY_CODE = 229

/**
 * @param {import('@xterm/xterm').Terminal} terminal
 * @param {HTMLElement} container element above the emulator's textarea so
 *   these capture listeners run before xterm's own input listeners
 * @param {() => boolean} [shouldDeliver] return false while stdin is disabled
 * @returns {{dispose: () => void}}
 */
export function observeImeCommits(terminal, container, shouldDeliver = () => true) {
  let disposed = false
  let forwarding = false
  let sent = 0
  let pending = 0
  /** Delivery count when the current keystroke reported a composition key. */
  let typed
  /** Data the emulator sent while a commit was undecided, in delivery order. */
  const delivered = []

  const data = terminal.onData((payload) => {
    if (forwarding) return
    sent += 1
    if (pending > 0) delivered.push({ at: sent, data: payload })
  })

  // The marker covers one keystroke: from keydown until keyup.
  const keydown = (event) => {
    // xterm.js reports input-method keys only through the deprecated keyCode.
    typed = event.keyCode === COMPOSITION_KEY_CODE ? sent : undefined
  }
  const keyup = () => { typed = undefined }
  const commit = (event) => {
    const mark = typed
    const text = event.data
    if (mark === undefined || event.isComposing || event.inputType !== 'insertText'
      || typeof text !== 'string' || text === '') return
    pending += 1
    setTimeout(() => {
      pending -= 1
      const handled = delivered.some(entry => entry.at > mark && entry.data.includes(text))
      if (pending === 0) delivered.length = 0
      if (disposed || handled || !shouldDeliver()) return
      forwarding = true
      try { terminal.input(text, true) } finally { forwarding = false }
    }, 0)
  }

  container.addEventListener('keydown', keydown, { capture: true })
  container.addEventListener('keyup', keyup, { capture: true })
  container.addEventListener('input', commit, { capture: true })

  return {
    dispose() {
      disposed = true
      container.removeEventListener('keydown', keydown, { capture: true })
      container.removeEventListener('keyup', keyup, { capture: true })
      container.removeEventListener('input', commit, { capture: true })
      data.dispose()
    },
  }
}
