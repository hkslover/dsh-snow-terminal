/** Pure constants and validators shared by the Host and Client bundles. */
export const WS_PATH = '/snow-terminal/ws'
export const PROTOCOL_VERSION = 1

export const DEFAULT_COLS = 80
export const DEFAULT_ROWS = 24
export const MIN_COLS = 20
export const MIN_ROWS = 3
export const MAX_COLS = 500
export const MAX_ROWS = 200

/** Maximum title length in Unicode code points. */
export const MAX_TITLE_LENGTH = 120
/** Maximum characters accepted in one input frame. */
export const MAX_INPUT_CHARS = 128 * 1024
export const DEFAULT_SCROLLBACK_LINES = 5000
export const DEFAULT_MAX_TABS = 16
export const TAB_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/**
 * Coerce and clamp terminal dimensions. Missing values fall back to 80x24;
 * supplied non-integers are invalid. Both the Host and Client use this so they
 * agree on the grid bounds before a server-authoritative size arrives.
 * @param {unknown} cols
 * @param {unknown} rows
 * @returns {{cols: number, rows: number} | null}
 */
export function normalizeSize(cols, rows) {
  if (cols === undefined && rows === undefined) return { cols: DEFAULT_COLS, rows: DEFAULT_ROWS }
  if (!Number.isSafeInteger(cols) || !Number.isSafeInteger(rows)) return null
  return {
    cols: Math.min(MAX_COLS, Math.max(MIN_COLS, cols)),
    rows: Math.min(MAX_ROWS, Math.max(MIN_ROWS, rows)),
  }
}

/**
 * Validate and trim a user-visible tab title.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeTitle(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const length = [...trimmed].length
  if (length === 0 || length > MAX_TITLE_LENGTH) return null
  return trimmed
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isTabId(value) {
  return typeof value === 'string' && TAB_ID_PATTERN.test(value)
}
