/**
 * Plugin-wide control connection to the Snow Terminal Host.
 *
 * One WebSocket stays open for the lifetime of the client plugin. It carries
 * right-sidebar tab lifecycle commands (close / rename), receives `welcome` and
 * `sync` snapshots so the tab strip can show live Host titles, and queues a
 * close if the socket is reconnecting. Each visible terminal body opens its own
 * data socket for attach/output/resize; this one never attaches to anything.
 */
import { WS_PATH, isTabId, normalizeTitle } from '../shared.js'

const RECONNECT_BASE_MS = 500
const RECONNECT_MAX_MS = 5000
/** Right-sidebar tab kind and provider id registered by this plugin. */
export const SNOW_TAB_KIND = 'snow-terminal'
export const SNOW_TAB_ID = 'dsh-snow-terminal'
const CONTENT_PREFIX = `sidebar://${SNOW_TAB_KIND}/`

/** Observable map of Host tab id -> title, fed by welcome/sync and body metadata. */
class TitleStore {
  constructor() {
    /** @type {Map<string, string>} */
    this.snapshot = new Map()
    /** @type {Set<() => void>} */
    this.listeners = new Set()
  }

  subscribe = (listener) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot = () => this.snapshot

  _emit() {
    for (const listener of [...this.listeners]) {
      try { listener() } catch { /* listener isolation */ }
    }
  }

  /** @param {{id: string, title: string}[]} tabs */
  replace(tabs) {
    const next = new Map()
    for (const tab of tabs) {
      if (typeof tab?.id === 'string' && typeof tab.title === 'string') next.set(tab.id, tab.title)
    }
    this.snapshot = next
    this._emit()
  }

  /** @param {{id: string, title: string}} entry */
  set(entry) {
    if (typeof entry?.id !== 'string' || typeof entry.title !== 'string') return
    if (this.snapshot.get(entry.id) === entry.title) return
    const next = new Map(this.snapshot)
    next.set(entry.id, entry.title)
    this.snapshot = next
    this._emit()
  }

  /** @param {string} id */
  remove(id) {
    if (!this.snapshot.has(id)) return
    const next = new Map(this.snapshot)
    next.delete(id)
    this.snapshot = next
    this._emit()
  }
}

/** @param {unknown} value */
function isUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

/**
 * Derive the stable Host tab id from a right-sidebar page's contentId.
 * DSH generates `sidebar://snow-terminal/<uuid>` for a `multiple: true` page;
 * the UUID survives reloads in the sidebar layout, so the same Host PTY and
 * history are reattached after a refresh or a dsh restart.
 * @param {unknown} contentId
 * @returns {string | null}
 */
export function hostTabIdFromContentId(contentId) {
  if (typeof contentId !== 'string' || !contentId.startsWith(CONTENT_PREFIX)) return null
  const id = contentId.slice(CONTENT_PREFIX.length)
  return isUuid(id) ? id : null
}

/** A valid Host tab id for a malformed/unexpected contentId (rare fallback). */
export function newHostTabId() {
  const crypto = globalThis.crypto
  if (crypto !== undefined && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = new Uint8Array(16)
  if (crypto !== undefined && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** @param {any} tabs */
function validTabs(tabs) {
  if (!Array.isArray(tabs)) return []
  return tabs.filter(tab => tab !== null && typeof tab === 'object'
    && typeof tab.id === 'string' && typeof tab.title === 'string')
}

export class HostControl {
  constructor() {
    this.titles = new TitleStore()
    /** @type {WebSocket | null} */
    this.ws = null
    this.reconnectAttempt = 0
    /** @type {ReturnType<typeof setTimeout> | null} */
    this.reconnectTimer = null
    this.disposed = false
    /** @type {Set<string>} */
    this.queuedCloses = new Set()
    this.ridSeq = 0
  }

  start() {
    if (this.disposed) {
      // React StrictMode may stop/start the plugin effect; allow a restart.
      this.disposed = false
    }
    this._connect()
  }

  stop() {
    this.disposed = true
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    const ws = this.ws
    this.ws = null
    if (ws !== null) {
      ws.onopen = null
      ws.onmessage = null
      ws.onerror = null
      ws.onclose = null
      try { ws.close(1000, 'plugin disposed') } catch { /* ignore */ }
    }
    this.queuedCloses.clear()
  }

  _url() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}${WS_PATH}`
  }

  _connect() {
    if (this.disposed) return
    if (this.ws !== null && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) return
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    let ws
    try {
      ws = new WebSocket(this._url())
    } catch {
      this._scheduleReconnect()
      return
    }
    this.ws = ws
    ws.onopen = () => { /* wait for welcome; attempt resets there */ }
    ws.onmessage = (event) => {
      if (this.ws !== ws) return
      let frame
      try {
        frame = JSON.parse(typeof event.data === 'string' ? event.data : '')
      } catch {
        return
      }
      if (frame === null || typeof frame !== 'object') return
      try {
        this._handleFrame(frame)
      } catch (error) {
        console.error('[snow-terminal] control frame failed:', error)
      }
    }
    ws.onerror = () => { /* onclose performs recovery */ }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      if (this.disposed) return
      this._scheduleReconnect()
    }
  }

  _scheduleReconnect() {
    if (this.disposed || this.reconnectTimer !== null) return
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 1.7 ** Math.min(this.reconnectAttempt, 8))
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this._connect()
    }, Math.round(delay + Math.random() * 150))
  }

  _send(frame) {
    const ws = this.ws
    if (ws === null || ws.readyState !== WebSocket.OPEN) return false
    try {
      ws.send(JSON.stringify(frame))
      return true
    } catch {
      return false
    }
  }

  _flushCloses() {
    for (const tabId of [...this.queuedCloses]) {
      if (this._send({ type: 'close', rid: `ctl${++this.ridSeq}`, tabId })) this.queuedCloses.delete(tabId)
    }
  }

  _handleFrame(frame) {
    switch (frame.type) {
      case 'welcome':
        this.reconnectAttempt = 0
        this.titles.replace(validTabs(frame.tabs))
        this._flushCloses()
        break
      case 'sync':
        this.titles.replace(validTabs(frame.tabs))
        break
      case 'renamed':
        if (typeof frame.tabId === 'string' && typeof frame.title === 'string') {
          this.titles.set({ id: frame.tabId, title: frame.title })
        }
        break
      case 'closed':
        if (typeof frame.tabId === 'string') this.titles.remove(frame.tabId)
        break
      case 'closing':
        // The Host is going away; the socket closes next and onclose retries.
        break
      case 'error':
        // Close/rename failures have no visible surface of their own; the
        // terminal body or the next sync will reconcile state.
        if (frame.code === 'cleanup_failed') {
          console.warn(`[snow-terminal] cleanup failed: ${frame.message ?? frame.code}`)
        }
        break
      default:
        break
    }
  }

  /**
   * Record the title learned by a terminal body (from attached/status/etc.).
   * @param {{id?: string, title?: string}} meta
   */
  noteTab(meta) {
    if (typeof meta?.id === 'string' && typeof meta.title === 'string') {
      this.titles.set({ id: meta.id, title: meta.title })
    }
  }

  /**
   * Close (and thereby kill) the Host terminal bound to a sidebar tab. The
   * close is queued while the control socket is reconnecting.
   * @param {string} tabId
   */
  closeTab(tabId) {
    if (!isTabId(tabId)) return
    this.titles.remove(tabId)
    if (!this._send({ type: 'close', rid: `ctl${++this.ridSeq}`, tabId })) {
      this.queuedCloses.add(tabId)
      this._connect()
    }
  }

  /**
   * Rename the Host terminal; optimistic title so the chip updates immediately.
   * @param {string} tabId
   * @param {string} title
   */
  renameTab(tabId, title) {
    const normalized = normalizeTitle(title)
    if (normalized === null || !isTabId(tabId)) return
    this.titles.set({ id: tabId, title: normalized })
    this._send({ type: 'rename', rid: `ctl${++this.ridSeq}`, tabId, title: normalized })
  }
}
