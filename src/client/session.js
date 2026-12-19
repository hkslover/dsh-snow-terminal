/**
 * One right-sidebar Snow terminal tab: a single WebSocket bound to a single
 * Host terminal whose id is derived from the sidebar tab's contentId.
 *
 * The body mounts only while the sidebar tab is visible (DSH unmounts inactive
 * page tabs by default). Mounting attaches and replays Host scrollback;
 * unmounting closes the socket, which detaches this client but leaves the PTY
 * running. Re-selecting the tab mounts a fresh body, attaches again and replays.
 * Host restarts are detected through reconnect + welcome/sync: restored tabs
 * arrive as `dormant` and show the Restart shell banner.
 */
import { DEFAULT_COLS, DEFAULT_ROWS, WS_PATH, normalizeSize } from '../shared.js'

const RECONNECT_BASE_MS = 500
const RECONNECT_MAX_MS = 5000

/** Small immutable state store for `useSyncExternalStore`. */
class Store {
  /** @param {Record<string, unknown>} initial */
  constructor(initial) {
    this.snapshot = initial
    /** @type {Set<() => void>} */
    this.listeners = new Set()
  }

  subscribe = (listener) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot = () => this.snapshot

  /** @param {Record<string, unknown>} patch */
  set(patch) {
    const next = { ...this.snapshot, ...patch }
    let changed = false
    for (const key of Object.keys(patch)) {
      if (this.snapshot[key] !== next[key]) {
        changed = true
        break
      }
    }
    if (!changed) return
    this.snapshot = next
    for (const listener of [...this.listeners]) {
      try { listener() } catch { /* listener isolation */ }
    }
  }
}

/** @param {unknown} raw */
function validTabs(raw) {
  if (!Array.isArray(raw)) return []
  return raw.filter(tab => tab !== null && typeof tab === 'object'
    && typeof tab.id === 'string' && typeof tab.title === 'string')
}

/** @param {any} meta */
function metaFromAttached(frame) {
  return {
    id: frame.tabId,
    title: typeof frame.title === 'string' ? frame.title : 'Terminal',
    cwd: typeof frame.cwd === 'string' ? frame.cwd : '',
    shell: typeof frame.shell === 'string' ? frame.shell : null,
    status: frame.status === 'exited' ? 'exited' : frame.status === 'dormant' ? 'dormant' : 'running',
    exitCode: frame.exitCode ?? null,
    exitSignal: frame.exitSignal ?? null,
    error: frame.error ?? null,
  }
}

export class SidebarTerminalSession {
  /**
   * @param {{tabId: string, sessionId: string, hostLink: import('./host-link.js').HostControl}} options
   */
  constructor({ tabId, sessionId, hostLink }) {
    this.tabId = tabId
    this.sessionId = sessionId
    this.hostLink = hostLink
    this.store = new Store({
      connection: 'connecting',
      attached: false,
      meta: null,
      restarting: false,
      creating: false,
      missing: false,
      notice: null,
      truncated: false,
      terminalEpoch: 0,
      server: null,
    })
    /** @type {WebSocket | null} */
    this.ws = null
    this.reconnectAttempt = 0
    /** @type {ReturnType<typeof setTimeout> | null} */
    this.reconnectTimer = null
    this.disposed = false
    this.ridSeq = 0
    this.createRid = null
    this.attachRid = null
    this.restartRid = null
    this.createInflight = false
    this.attachInflight = false
    this.needCreate = false
    this.everAttached = false
    this.restartPrepared = false
    /** @type {{cols: number, rows: number} | null} */
    this.desiredSize = null
    /** @type {{cols: number, rows: number} | null} */
    this.lastSentDesired = null
    /** @type {{reset(): void, write(data: string): void, resize(cols: number, rows: number): void, replay?(data: string, resetAlt: boolean): void, focus?(): void} | null} */
    this.sink = null
    this.started = false
  }

  subscribe = (listener) => this.store.subscribe(listener)
  getSnapshot = () => this.store.getSnapshot()

  /** Mount: open the data socket. Idempotent. */
  start() {
    if (this.started && !this.disposed) return
    this.started = true
    this.disposed = false
    this._connect()
  }

  /** Unmount: close the data socket; the Host PTY keeps running. */
  stop() {
    if (!this.started && this.disposed) return
    this.disposed = true
    this.started = false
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
      try { ws.close(1000, 'tab hidden') } catch { /* ignore */ }
    }
    this.createInflight = false
    this.attachInflight = false
    this.createRid = null
    this.attachRid = null
    this.restartRid = null
  }

  // -------------------------------------------------------------------------
  // Sink and measurements
  // -------------------------------------------------------------------------

  /** @param {any} sink */
  bindTerminal(sink) {
    this.sink = sink
    this._onReady()
  }

  /** @param {any} sink */
  unbindTerminal(sink) {
    if (this.sink === sink) this.sink = null
  }

  /**
   * Desired grid reported by the xterm view. The Host returns the authoritative
   * minimum across attached clients and echoes it through `size`/`attached`.
   * @param {number} cols
   * @param {number} rows
   */
  reportDesired(cols, rows) {
    const dims = normalizeSize(cols, rows)
    if (dims === null) return
    this.desiredSize = dims
    this._onReady()
  }

  /** @param {string} data */
  sendInput(data) {
    const state = this.store.getSnapshot()
    if (!state.attached || state.meta === null || state.meta.status !== 'running') return
    if (typeof data !== 'string' || data.length === 0) return
    this._send({ type: 'input', tabId: this.tabId, data })
  }

  dismissNotice() {
    if (this.store.getSnapshot().notice !== null) this.store.set({ notice: null })
  }

  // -------------------------------------------------------------------------
  // Socket lifecycle
  // -------------------------------------------------------------------------

  _url() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}${WS_PATH}`
  }

  _nextRid(prefix) {
    return `${prefix}${++this.ridSeq}`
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
    this.store.set({ connection: this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting' })
    ws.onopen = () => {
      if (this.ws !== ws) return
      this.store.set({ connection: 'connected' })
    }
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
        console.error('[snow-terminal] session frame failed:', error)
      }
    }
    ws.onerror = () => { /* onclose performs recovery */ }
    ws.onclose = () => {
      if (this.ws !== ws) return
      this.ws = null
      this._afterDisconnect()
    }
  }

  _afterDisconnect() {
    this.createInflight = false
    this.attachInflight = false
    this.createRid = null
    this.attachRid = null
    this.restartRid = null
    this.lastSentDesired = null
    this.needCreate = false
    this.restartPrepared = false
    // Remount xterm.js on the next attach so writes buffered by the old
    // emulator cannot be parsed into the new snapshot.
    this.store.set({
      attached: false,
      creating: false,
      restarting: false,
      terminalEpoch: this.store.getSnapshot().terminalEpoch + 1,
      connection: this.disposed ? 'closed' : 'reconnecting',
    })
    if (this.disposed) return
    this._scheduleReconnect()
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

  // -------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------

  _handleFrame(frame) {
    switch (frame.type) {
      case 'welcome': {
        const raw = frame.server !== null && typeof frame.server === 'object' ? frame.server : {}
        const server = {
          scrollbackLines: Number.isFinite(raw.scrollbackLines) ? raw.scrollbackLines : 5000,
          maxTabs: Number.isFinite(raw.maxTabs) ? raw.maxTabs : 16,
          maxScrollbackBytes: Number.isFinite(raw.maxScrollbackBytes) ? raw.maxScrollbackBytes : 1048576,
        }
        this.reconnectAttempt = 0
        const meta = validTabs(frame.tabs).find(tab => tab.id === this.tabId) ?? null
        this.needCreate = meta === null
        this.store.set({
          server,
          connection: 'connected',
          meta,
          missing: false,
          creating: false,
          restarting: false,
        })
        if (meta !== null) this.hostLink?.noteTab?.(meta)
        this._onReady()
        break
      }
      case 'sync': {
        const meta = validTabs(frame.tabs).find(tab => tab.id === this.tabId) ?? null
        const state = this.store.getSnapshot()
        if (meta !== null) {
          this.needCreate = false
          this.store.set({ meta, missing: false })
          this.hostLink?.noteTab?.(meta)
          if (state.connection === 'connected') this._onReady()
        } else if (!this.needCreate && (state.meta !== null || state.attached || state.missing || this.everAttached)) {
          // The Host tab was ended elsewhere (another window closed it, or a
          // Host restart lost it). Keep the sidebar tab and offer a reopen.
          this.createInflight = false
          this.attachInflight = false
          this.createRid = null
          this.attachRid = null
          this.restartRid = null
          this.store.set({
            meta: null,
            attached: false,
            missing: true,
            creating: false,
            restarting: false,
            truncated: false,
          })
        } else if (state.meta === null && !state.attached && !state.missing
          && !this.needCreate && !this.everAttached) {
          // A create that collided with an existing tab asked for a sync; if
          // that tab vanished before the sync, create it again.
          this.needCreate = true
          if (state.connection === 'connected') this._onReady()
        }
        break
      }
      case 'created':
        this._handleCreated(frame)
        break
      case 'attached':
        this._handleAttached(frame)
        break
      case 'output':
        if (frame.tabId === this.tabId && this.store.getSnapshot().attached && typeof frame.data === 'string') {
          this.sink?.write(frame.data)
        }
        break
      case 'size':
        if (frame.tabId === this.tabId && this.store.getSnapshot().attached
          && Number.isSafeInteger(frame.cols) && Number.isSafeInteger(frame.rows)) {
          this.sink?.resize(frame.cols, frame.rows)
        }
        break
      case 'status':
        this._handleStatus(frame)
        break
      case 'restarted':
        this._handleRestarted(frame)
        break
      case 'renamed':
        if (frame.tabId === this.tabId && typeof frame.title === 'string') {
          const state = this.store.getSnapshot()
          if (state.meta !== null) {
            const meta = { ...state.meta, title: frame.title }
            this.store.set({ meta })
            this.hostLink?.noteTab?.(meta)
          }
        }
        break
      case 'closed':
        if (frame.tabId === this.tabId) {
          this.attachInflight = false
          this.attachRid = null
          this.createInflight = false
          this.createRid = null
          this.attachRid = null
        }
        break
      case 'closing':
        this.createInflight = false
        this.attachInflight = false
        this.createRid = null
        this.attachRid = null
        this.restartRid = null
        this.store.set({ connection: 'reconnecting', attached: false, creating: false, restarting: false })
        break
      case 'error':
        this._handleError(frame)
        break
      case 'pong':
      case 'detached':
      default:
        break
    }
  }

  _handleCreated(frame) {
    if (frame.tab?.id !== this.tabId) return
    if (frame.rid !== undefined && this.createRid !== null && frame.rid !== this.createRid) return
    this.createInflight = false
    this.createRid = null
    this.needCreate = false
    const meta = frame.tab
    this.store.set({ meta, creating: false, missing: false, notice: null })
    this.hostLink?.noteTab?.(meta)
    this._onReady()
  }

  _handleAttached(frame) {
    if (frame.tabId !== this.tabId) return
    this.attachInflight = false
    this.attachRid = null
    this.everAttached = true
    const meta = metaFromAttached(frame)
    this.store.set({
      meta,
      attached: true,
      missing: false,
      restarting: false,
      truncated: frame.truncated === true,
      notice: null,
    })
    this.hostLink?.noteTab?.(meta)
    const sink = this.sink
    if (sink !== null) {
      try {
        sink.reset()
        sink.resize(frame.cols, frame.rows)
        if (typeof sink.replay === 'function') {
          sink.replay(frame.data, frame.resetAlt === true)
        } else {
          if (typeof frame.data === 'string' && frame.data.length > 0) sink.write(frame.data)
          if (frame.resetAlt === true) sink.write('\x1b[?1049l\x1b[0m')
        }
      } catch { /* emulator may be disposing */ }
    }
  }

  _handleStatus(frame) {
    if (frame.tabId !== this.tabId) return
    const state = this.store.getSnapshot()
    if (state.meta === null) return
    const wasRunning = state.meta.status === 'running'
    const meta = {
      ...state.meta,
      status: frame.status === 'exited' ? 'exited' : frame.status === 'dormant' ? 'dormant' : 'running',
      exitCode: frame.exitCode ?? null,
      exitSignal: frame.exitSignal ?? null,
      error: frame.error ?? null,
    }
    const patch = { meta }
    if (meta.status === 'running') patch.restarting = false
    else this.restartPrepared = false
    this.store.set(patch)
    if (meta.status === 'running' && !wasRunning) {
      this.sink?.prepareRestart?.()
      this.restartPrepared = true
    }
    this.hostLink?.noteTab?.(meta)
  }

  _handleRestarted(frame) {
    if (frame.tabId !== this.tabId) return
    this.restartRid = null
    if (frame.resetAlt === true && !this.restartPrepared) this.sink?.prepareRestart?.()
    this.restartPrepared = false
    const state = this.store.getSnapshot()
    const meta = frame.tab !== null && typeof frame.tab === 'object'
      ? { ...(state.meta ?? {}), ...frame.tab }
      : state.meta
    this.store.set({ meta, restarting: false, notice: null })
    if (meta !== null && meta !== undefined) this.hostLink?.noteTab?.(meta)
  }

  _handleError(frame) {
    const code = typeof frame.code === 'string' ? frame.code : 'internal'
    const message = typeof frame.message === 'string' ? frame.message : ''
    const rid = frame.rid
    const notice = () => { this.store.set({ notice: { code, message } }) }
    if (rid !== undefined && this.createRid !== null && rid === this.createRid) {
      this.createRid = null
      this.createInflight = false
      this.store.set({ creating: false })
      if (code === 'tab_exists') {
        // The Host already has this terminal (for instance an attach raced a
        // lost welcome); refresh metadata and attach instead of surfacing an
        // error.
        this.needCreate = false
        this._send({ type: 'sync' })
        return
      }
      notice()
      return
    }
    if (rid !== undefined && this.attachRid !== null && rid === this.attachRid) {
      this.attachRid = null
      this.attachInflight = false
      if (code === 'tab_not_found') {
        this.store.set({ attached: false, meta: null, missing: true, notice: null, truncated: false })
        return
      }
      notice()
      return
    }
    if (rid !== undefined && this.restartRid !== null && rid === this.restartRid) {
      this.restartRid = null
      this.store.set({ restarting: false })
      notice()
      return
    }
    if (frame.tabId === undefined || frame.tabId === this.tabId) notice()
  }

  // -------------------------------------------------------------------------
  // Attach / create / resize / restart
  // -------------------------------------------------------------------------

  _onReady() {
    const state = this.store.getSnapshot()
    if (this.disposed || state.connection !== 'connected') return
    const dims = this.desiredSize
    if (dims === null) return
    if (state.attached || this.attachInflight) {
      this._maybeResize()
      return
    }
    if (this.createInflight) return
    if (state.meta !== null) {
      if (this.sink === null) return
      const rid = this._nextRid('a')
      if (this._send({ type: 'attach', rid, tabId: this.tabId, cols: dims.cols, rows: dims.rows })) {
        this.attachInflight = true
        this.attachRid = rid
        this.lastSentDesired = { cols: dims.cols, rows: dims.rows }
      }
      return
    }
    if (!this.needCreate) return
    const rid = this._nextRid('c')
    if (this._send({
      type: 'create',
      rid,
      tabId: this.tabId,
      sessionId: this.sessionId,
      cols: dims.cols,
      rows: dims.rows,
    })) {
      this.createInflight = true
      this.createRid = rid
      this.store.set({ creating: true })
    }
  }

  _maybeResize() {
    const state = this.store.getSnapshot()
    if (this.disposed || state.connection !== 'connected' || state.meta === null) return
    if (!state.attached && !this.attachInflight) return
    const dims = this.desiredSize
    if (dims === null) return
    if (this.lastSentDesired !== null
      && this.lastSentDesired.cols === dims.cols && this.lastSentDesired.rows === dims.rows) return
    if (this._send({ type: 'resize', tabId: this.tabId, cols: dims.cols, rows: dims.rows })) {
      this.lastSentDesired = { cols: dims.cols, rows: dims.rows }
    }
  }

  /** Restart a dormant/exited shell in the same Host tab and cwd. */
  restart() {
    const state = this.store.getSnapshot()
    if (this.disposed || state.connection !== 'connected' || !state.attached
      || state.meta === null || state.meta.status === 'running' || this.restartRid !== null) return
    const dims = this.desiredSize ?? this.lastSentDesired ?? { cols: DEFAULT_COLS, rows: DEFAULT_ROWS }
    const rid = this._nextRid('r')
    if (this._send({ type: 'restart', rid, tabId: this.tabId, cols: dims.cols, rows: dims.rows })) {
      this.restartRid = rid
      this.store.set({ restarting: true, notice: null })
    }
  }

  /**
   * Re-open after the Host tab disappeared, or retry after a create/attach
   * failure. Uses the same stable Host tab id so the sidebar tab keeps it.
   */
  retry() {
    if (this.disposed) return
    const state = this.store.getSnapshot()
    this.store.set({ notice: null, missing: false })
    if (state.connection !== 'connected') {
      this._connect()
      return
    }
    if (state.meta === null) this.needCreate = true
    this._onReady()
  }
}
