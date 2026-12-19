/**
 * Mobile-only terminal controls: a persistent touch key bar docked above the
 * on-screen keyboard, plus the clipboard paste fallback sheet.
 *
 * Buttons keep xterm's hidden textarea focused by cancelling `mousedown` (not
 * `pointerdown`: WebKit cancels the tap's click when pointerdown is
 * prevented). The bar keys and sticky Ctrl/Alt behavior follow the design
 * borrowed from Scion's touch key bar; Copy without a selection copies the
 * visible screen and the paste sheet fallback follow mttyd. See
 * THIRD_PARTY_NOTICES.md.
 */
import { useLayoutEffect, useRef, useState } from 'react'

const KEY_DEFS = [
  { key: 'escape', label: 'Esc', aria: 'keyEscAria' },
  { key: 'up', label: '↑', aria: 'keyUpAria' },
  { key: 'down', label: '↓', aria: 'keyDownAria' },
  { key: 'left', label: '←', aria: 'keyLeftAria' },
  { key: 'right', label: '→', aria: 'keyRightAria' },
  { key: 'tab', label: 'Tab', aria: 'keyTabAria' },
  { modifier: 'ctrl', label: 'Ctrl', aria: 'keyCtrlAria' },
  { modifier: 'alt', label: 'Alt', aria: 'keyAltAria' },
  { key: 'backtab', label: '⇧Tab', aria: 'keyShiftTabAria' },
  { key: 'home', label: 'Home', aria: 'keyHomeAria' },
  { key: 'end', label: 'End', aria: 'keyEndAria' },
  { key: 'pageup', label: 'PgUp', aria: 'keyPageUpAria' },
  { key: 'pagedown', label: 'PgDn', aria: 'keyPageDownAria' },
]

function keepFocus(event) {
  // Keeps the on-screen keyboard open while a toolbar button is tapped.
  event.preventDefault()
}

/**
 * @param {{
 *   t: (key: string) => string,
 *   modifiers: {ctrl: 'off'|'armed'|'locked', alt: 'off'|'armed'|'locked'},
 *   canInput: boolean,
 *   canCopy: boolean,
 *   canPaste: boolean,
 *   feedback: string | null,
 *   onKey: (key: string) => void,
 *   onToggleModifier: (name: 'ctrl'|'alt') => void,
 *   onCopy: () => void,
 *   onPaste: () => void,
 * }} props
 */
export function MobileKeyBar({
  t, modifiers, canInput, canCopy, canPaste, feedback,
  onKey, onToggleModifier, onCopy, onPaste,
}) {
  return (
    <div className="snow-term-keybar-wrap" data-snow-keybar-wrap>
      {feedback !== null && (
        <div className="snow-term-keybar-toast" role="status" aria-live="polite">
          {feedback}
        </div>
      )}
      <div
        className="snow-term-keybar"
        data-snow-keybar
        role="group"
        aria-label={t('keybarLabel')}
      >
        <div className="snow-term-keybar-keys">
          {KEY_DEFS.map(entry => {
            if (entry.modifier !== undefined) {
              const state = modifiers[entry.modifier] ?? 'off'
              const active = state !== 'off'
              return (
                <button
                  key={entry.modifier}
                  type="button"
                  className={`snow-term-key snow-term-key-modifier is-${state}`}
                  data-snow-key={entry.modifier}
                  data-state={state}
                  tabIndex={-1}
                  aria-label={t(entry.aria)}
                  aria-pressed={active}
                  aria-disabled={!canInput}
                  title={t(entry.aria)}
                  onMouseDown={keepFocus}
                  onContextMenu={event => event.preventDefault()}
                  onClick={() => { if (canInput) onToggleModifier(entry.modifier) }}
                >
                  {entry.label}
                </button>
              )
            }
            return (
              <button
                key={entry.key}
                type="button"
                className="snow-term-key"
                data-snow-key={entry.key}
                tabIndex={-1}
                aria-label={t(entry.aria)}
                aria-disabled={!canInput}
                title={t(entry.aria)}
                onMouseDown={keepFocus}
                onContextMenu={event => event.preventDefault()}
                onClick={() => { if (canInput) onKey(entry.key) }}
              >
                {entry.label}
              </button>
            )
          })}
        </div>
        <div className="snow-term-keybar-actions">
          <button
            type="button"
            className="snow-term-key snow-term-key-action"
            data-snow-key="copy"
            tabIndex={-1}
            aria-label={t('keyCopy')}
            aria-disabled={!canCopy}
            onMouseDown={keepFocus}
            onContextMenu={event => event.preventDefault()}
            onClick={() => { if (canCopy) onCopy() }}
          >
            {t('keyCopy')}
          </button>
          <button
            type="button"
            className="snow-term-key snow-term-key-action"
            data-snow-key="paste"
            tabIndex={-1}
            aria-label={t('keyPaste')}
            aria-disabled={!canPaste}
            onMouseDown={keepFocus}
            onContextMenu={event => event.preventDefault()}
            onClick={() => { if (canPaste) onPaste() }}
          >
            {t('keyPaste')}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Fallback when the async Clipboard API cannot be read (permission denied,
 * insecure context, older browser). The user long-presses the textarea to
 * paste with the OS menu, then taps Send.
 * @param {{t: (key: string) => string, onSend: (text: string) => void, onClose: () => void}} props
 */
export function MobilePasteSheet({ t, onSend, onClose }) {
  const [text, setText] = useState('')
  const inputRef = useRef(null)

  // Focus during commit, not on a timer: this runs while the tap that opened
  // the sheet is still a user gesture, so iOS can raise the keyboard.
  useLayoutEffect(() => {
    const input = inputRef.current
    if (input === null) return
    try { input.focus({ preventScroll: true }) } catch { input.focus() }
  }, [])

  const send = () => {
    if (text === '') return
    onSend(text)
  }

  return (
    <div
      className="snow-term-paste-mask"
      data-snow-paste-sheet
      onClick={onClose}
    >
      <div
        className="snow-term-paste"
        role="dialog"
        aria-modal="true"
        aria-label={t('pasteSheetTitle')}
        onClick={event => event.stopPropagation()}
      >
        <p className="snow-term-paste-title">{t('pasteSheetTitle')}</p>
        <p className="snow-term-paste-hint">{t('pasteSheetHint')}</p>
        <textarea
          ref={inputRef}
          className="snow-term-paste-input"
          value={text}
          rows={3}
          aria-label={t('pasteSheetInput')}
          placeholder={t('pasteSheetPlaceholder')}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={event => setText(event.target.value)}
          onKeyDown={event => {
            event.stopPropagation()
            if (event.key === 'Escape') onClose()
          }}
        />
        <div className="snow-term-paste-actions">
          <button
            type="button"
            className="snow-term-action"
            data-snow-paste-cancel
            onClick={onClose}
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            className="snow-term-action snow-term-action-primary"
            data-snow-paste-send
            aria-disabled={text === ''}
            onClick={send}
          >
            {t('pasteSheetSend')}
          </button>
        </div>
      </div>
    </div>
  )
}
