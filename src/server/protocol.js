/** Shared limits and validation for the browser/host terminal protocol. */
import path from 'node:path'
import {
  DEFAULT_COLS, DEFAULT_ROWS, DEFAULT_SCROLLBACK_LINES, DEFAULT_MAX_TABS,
  MAX_COLS, MAX_ROWS, MAX_TITLE_LENGTH, MAX_INPUT_CHARS, MIN_COLS, MIN_ROWS,
  PROTOCOL_VERSION, TAB_ID_PATTERN, isTabId, normalizeSize, normalizeTitle,
} from '../shared.js'

export {
  DEFAULT_COLS, DEFAULT_ROWS, DEFAULT_SCROLLBACK_LINES, DEFAULT_MAX_TABS,
  MAX_COLS, MAX_ROWS, MAX_TITLE_LENGTH, MAX_INPUT_CHARS, MIN_COLS, MIN_ROWS,
  PROTOCOL_VERSION, TAB_ID_PATTERN, isTabId, normalizeSize, normalizeTitle,
}

/** Incoming WebSocket payload cap; protects the host from oversized frames. */
export const MAX_FRAME_BYTES = 1024 * 1024
/** Bytes queued for a slow browser before it is disconnected (it reconnects and replays). */
export const SLOW_CLIENT_BYTES = 4 * 1024 * 1024
export const HEARTBEAT_INTERVAL_MS = 30_000

export const DEFAULT_HISTORY_BYTES = 1024 * 1024
export const MIN_HISTORY_BYTES = 64 * 1024
export const MAX_HISTORY_BYTES = 16 * 1024 * 1024
export const MAX_MAX_TABS = 64
export const DEFAULT_DISPOSE_GRACE_MS = 1500

/**
 * @param {unknown} value
 * @returns {value is string}
 */
export function isAbsolutePath(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 4096 && path.isAbsolute(value)
}

/**
 * Normalize plugin config without requiring a validation dependency.
 * @param {Record<string, unknown> | undefined} config
 * @param {string} defaultStateDir
 */
export function normalizeConfig(config, defaultStateDir) {
  const source = config !== null && typeof config === 'object' ? config : {}
  const clampInt = (value, fallback, min, max) => (
    typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : fallback
  )
  return {
    stateDir: typeof source.stateDir === 'string' && source.stateDir.trim() !== ''
      ? path.resolve(source.stateDir)
      : defaultStateDir,
    maxScrollbackBytes: clampInt(
      source.maxScrollbackBytes, DEFAULT_HISTORY_BYTES, MIN_HISTORY_BYTES, MAX_HISTORY_BYTES,
    ),
    scrollbackLines: clampInt(source.scrollbackLines, DEFAULT_SCROLLBACK_LINES, 100, 100_000),
    maxTabs: clampInt(source.maxTabs, DEFAULT_MAX_TABS, 1, MAX_MAX_TABS),
    disposeGraceMs: clampInt(source.disposeGraceMs, DEFAULT_DISPOSE_GRACE_MS, 100, 30_000),
  }
}
