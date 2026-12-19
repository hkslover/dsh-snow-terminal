/**
 * Host-side terminal hub: PTY sessions, browser subscriptions, attach replay,
 * multi-client size reconciliation, and crash-safe persistence.
 *
 * One hub belongs to one plugin activation. Sessions are independent of any
 * DSH Session and of browser connections: detaching every client leaves the
 * PTY running. Only an explicit `close` frame, natural shell exit, or hub
 * disposal ends a process.
 */
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { OutputRing } from './ring.js'
import {
  DEFAULT_COLS, DEFAULT_ROWS, DEFAULT_SCROLLBACK_LINES, HEARTBEAT_INTERVAL_MS,
  MAX_INPUT_CHARS, MAX_TITLE_LENGTH, PROTOCOL_VERSION, SLOW_CLIENT_BYTES,
  isAbsolutePath, isTabId, normalizeSize, normalizeTitle,
} from './protocol.js'

const CLOSE_NORMAL = 1000
const CLOSE_GOING_AWAY = 1001
const CLOSE_POLICY = 1008
const CLOSE_TRY_AGAIN = 1013
const WS_OPEN = 1
const HISTORY_DEBOUNCE_MS = 300

/** @param {string} cwd */
function isDirectory(cwd) {
  try {
    return fs.statSync(cwd).isDirectory()
  } catch {
    return false
  }
}

/**
 * @param {unknown} value
 * @returns {string | number | undefined}
 */
function requestId(value) {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

export class TerminalHub {
  /**
   * @param {{
   *   subprocess: any,
   *   workingDirectory?: any,
   *   sessions?: any,
   *   logger?: any,
   *   store: import('./state.js').TabStore,
   *   config: {maxScrollbackBytes: number, scrollbackLines: number, maxTabs: number, disposeGraceMs: number},
   * }} options
   */
  constructor({ subprocess, sessions, workingDirectory, logger, store, config }) {
    this.subprocess = subprocess
    this.sessions = sessions
    this.workingDirectory = workingDirectory
    this.logger = logger
    this.store = store
    this.config = config
    this.slowClientBytes = Math.max(SLOW_CLIENT_BYTES, Math.ceil(config.maxScrollbackBytes * 2) + 1024 * 1024)
    /** @type {Map<string, any>} */
    this.tabs = new Map()
    /** @type {string[]} */
    this.order = []
    /** @type {Map<string, any>} */
    this.clients = new Map()
    this.nextTitle = 1
    this.revision = 0
    this.clientSeq = 0
    this.disposed = false
    /** @type {Promise<void> | null} */
    this.disposePromise = null
    /** @type {Set<AbortController>} */
    this.pendingControllers = new Set()
    this.pendingCreates = 0
    /** Client-requested tab ids reserved while their PTY is spawning. */
    this.pendingTabIds = new Set()
    /** @type {Set<Promise<unknown>>} */
    this.pendingTasks = new Set()
    /** Handles whose close deadline failed; retried once during disposal. */
    this.orphanHandles = new Set()
    /** @type {ReturnType<typeof setInterval> | null} */
    this.heartbeat = null
  }

  /** Restore tabs and scrollback from disk. No process is spawned here. */
  load() {
    this.store.prepare()
    const loaded = this.store.load(id => this.store.readHistory(id))
    this.nextTitle = Math.max(1, loaded.nextTitle)
    let highestDefault = 0
    for (const meta of loaded.tabs) {
      const match = /^Terminal (\d+)$/.exec(meta.title)
      if (match !== null) highestDefault = Math.max(highestDefault, Number(match[1]))
      const size = normalizeSize(meta.cols, meta.rows) ?? { cols: DEFAULT_COLS, rows: DEFAULT_ROWS }
      const ring = new OutputRing(this.config.maxScrollbackBytes)
      ring.append(meta.history)
      if (meta.truncated === true) ring.truncated = true
      const tab = {
        id: meta.id,
        title: meta.title,
        cwd: meta.cwd,
        shell: meta.shell,
        createdAt: meta.createdAt,
        status: meta.status === 'exited' ? 'exited' : 'dormant',
        exitCode: meta.exitCode,
        exitSignal: meta.exitSignal,
        error: meta.error,
        handle: null,
        ring,
        size,
        /** @type {Map<string, {client: any, cols: number, rows: number}>} */
        subs: new Map(),
        ops: Promise.resolve(),
        closed: false,
        saveTimer: null,
        truncatedPersisted: meta.truncated === true,
      }
      this.tabs.set(tab.id, tab)
      this.order.push(tab.id)
    }
    this.nextTitle = Math.max(this.nextTitle, highestDefault + 1)
    this.revision = 1
    if (this.order.length > 0) {
      this.logger?.info?.(`[snow-terminal] restored ${this.order.length} terminal tab(s) from disk`)
    }
  }

  // -------------------------------------------------------------------------
  // WebSocket client lifecycle
  // -------------------------------------------------------------------------

  startHeartbeat() {
    if (this.heartbeat !== null) return
    this.heartbeat = setInterval(() => {
      for (const client of [...this.clients.values()]) {
        if (client.closed || client.ws.readyState !== WS_OPEN) continue
        if (!client.alive) {
          try { client.ws.terminate() } catch { /* already closing */ }
          continue
        }
        client.alive = false
        try { client.ws.ping() } catch { /* close handler cleans up */ }
      }
    }, HEARTBEAT_INTERVAL_MS)
    this.heartbeat.unref?.()
  }

  stopHeartbeat() {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat)
      this.heartbeat = null
    }
  }

  /**
   * Admit one authenticated WebSocket. The caller has already completed DSH
   * route admission, so `peer` is the authenticated owner Peer (or undefined
   * only for an unexpectedly anonymous carrier).
   * @param {import('ws').WebSocket} ws
   * @param {{signal?: AbortSignal} | undefined} peer
   */
  connect(ws, peer) {
    if (this.disposed) {
      try { ws.close(CLOSE_GOING_AWAY, 'server shutting down') } catch { /* ignore */ }
      return null
    }
    const client = {
      id: `c${++this.clientSeq}`,
      ws,
      /** @type {Map<string, {cols: number, rows: number}>} */
      subs: new Map(),
      closed: false,
      dropped: false,
      alive: true,
      chain: Promise.resolve(),
      peerAbort: null,
    }
    this.clients.set(client.id, client)
    ws.on('message', (data, isBinary) => {
      if (isBinary) return
      client.alive = true
      this._onMessage(client, data)
    })
    ws.on('close', () => { this._dropClient(client) })
    ws.on('error', (error) => {
      this.logger?.warn?.(`[snow-terminal] websocket error (${client.id}): ${error?.message ?? error}`)
      try { ws.terminate() } catch { /* ignore */ }
    })
    ws.on('pong', () => { client.alive = true })
    const signal = peer?.signal
    if (signal !== undefined) {
      if (signal.aborted) {
        try { ws.close(CLOSE_POLICY, 'unauthorized') } catch { /* ignore */ }
      } else {
        const onAbort = () => {
          try { ws.close(CLOSE_POLICY, 'unauthorized') } catch { /* ignore */ }
          try { ws.terminate() } catch { /* ignore */ }
        }
        signal.addEventListener('abort', onAbort, { once: true })
        client.peerAbort = { signal, onAbort }
      }
    }
    this._send(client, {
      type: 'welcome',
      protocol: PROTOCOL_VERSION,
      clientId: client.id,
      revision: this.revision,
      tabs: this._listMetadata(),
      server: {
        scrollbackLines: this.config.scrollbackLines,
        maxTabs: this.config.maxTabs,
        maxScrollbackBytes: this.config.maxScrollbackBytes,
      },
    })
    return client
  }

  /** @param {any} client */
  _dropClient(client) {
    if (client.dropped) return
    client.dropped = true
    client.closed = true
    if (client.peerAbort !== null) {
      try { client.peerAbort.signal.removeEventListener('abort', client.peerAbort.onAbort) } catch { /* ignore */ }
      client.peerAbort = null
    }
    this.clients.delete(client.id)
    const attached = [...client.subs.keys()]
    client.subs.clear()
    for (const tabId of attached) {
      const tab = this.tabs.get(tabId)
      if (tab === undefined || tab.closed) continue
      void this._enqueue(tab, async () => {
        if (tab.closed || this.disposed || !tab.subs.has(client.id)) return
        tab.subs.delete(client.id)
        await this._reconcileSize(tab)
      }).catch((error) => {
        this.logger?.warn?.(`[snow-terminal] detach cleanup failed for ${tab.id}: ${error?.message ?? error}`)
      })
    }
  }

  /**
   * Serialize operations that can change one tab's process or geometry. Output
   * arrival is not serialized: it is append-only and broadcast to the current
   * subscriber set.
   * @template T
   * @param {any} tab
   * @param {() => Promise<T> | T} task
   * @returns {Promise<T | undefined>}
   */
  _enqueue(tab, task) {
    const run = tab.ops.then(() => {
      if (this.disposed) return undefined
      return task()
    }, () => {
      if (this.disposed) return undefined
      return task()
    })
    tab.ops = run.then(() => undefined, () => undefined)
    // Track every in-flight tab operation so disposal can await close/attach
    // work before writing final state and returning from unload.
    this.pendingTasks.add(run)
    void run.then(() => this.pendingTasks.delete(run), () => this.pendingTasks.delete(run))
    return run
  }

  // -------------------------------------------------------------------------
  // Frames
  // -------------------------------------------------------------------------

  /** @returns {Record<string, any>} */
  _meta(tab) {
    return {
      id: tab.id,
      title: tab.title,
      cwd: tab.cwd,
      shell: tab.shell ?? null,
      createdAt: tab.createdAt,
      status: tab.status,
      exitCode: tab.exitCode ?? null,
      exitSignal: tab.exitSignal ?? null,
      error: tab.error ?? null,
    }
  }

  _listMetadata() {
    return this.order.map(id => this._meta(this.tabs.get(id))).filter(meta => meta !== undefined)
  }

  _syncFrame() {
    return { type: 'sync', revision: this.revision, tabs: this._listMetadata() }
  }

  _touch() {
    this.revision += 1
  }

  _broadcastSync() {
    const frame = this._syncFrame()
    for (const client of [...this.clients.values()]) this._send(client, frame)
  }

  _broadcastSize(tab) {
    if (tab.closed || this.disposed) return
    const frame = { type: 'size', tabId: tab.id, cols: tab.size.cols, rows: tab.size.rows }
    for (const { client } of [...tab.subs.values()]) this._send(client, frame)
  }

  _broadcastOutput(tab, data) {
    if (tab.closed || this.disposed || data.length === 0) return
    const frame = { type: 'output', tabId: tab.id, data }
    for (const { client } of [...tab.subs.values()]) this._send(client, frame)
  }

  _broadcastStatus(tab) {
    if (tab.closed || this.disposed) return
    const frame = {
      type: 'status',
      tabId: tab.id,
      status: tab.status,
      exitCode: tab.exitCode ?? null,
      exitSignal: tab.exitSignal ?? null,
      error: tab.error ?? null,
      cols: tab.size.cols,
      rows: tab.size.rows,
      // A running transition may follow a dormant/exited screen that still
      // holds the last full-screen app's alternate buffer. Clients exit that
      // buffer only if they are actually in it.
      resetAlt: tab.status === 'running',
    }
    for (const { client } of [...tab.subs.values()]) this._send(client, frame)
  }

  /**
   * @param {any} client
   * @param {Record<string, unknown>} frame
   * @param {{allowLarge?: boolean}} [options]
   */
  _send(client, frame, options = {}) {
    if (client === null || client === undefined || client.closed) return
    const ws = client.ws
    if (ws.readyState !== WS_OPEN) return
    if (options.allowLarge !== true && ws.bufferedAmount > this.slowClientBytes) {
      this.logger?.warn?.(`[snow-terminal] closing slow terminal client ${client.id}`)
      try { ws.close(CLOSE_TRY_AGAIN, 'slow client') } catch { /* ignore */ }
      try { ws.terminate() } catch { /* ignore */ }
      return
    }
    try {
      ws.send(JSON.stringify(frame))
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] send failed (${client.id}): ${error?.message ?? error}`)
      try { ws.terminate() } catch { /* ignore */ }
    }
  }

  _sendError(client, rid, code, message, tabId) {
    /** @type {Record<string, unknown>} */
    const frame = { type: 'error', code, message }
    if (rid !== undefined) frame.rid = rid
    if (tabId !== undefined) frame.tabId = tabId
    this._send(client, frame)
  }

  _onMessage(client, raw) {
    if (client.closed) return
    let frame
    try {
      frame = JSON.parse(Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw))
    } catch {
      this._sendError(client, undefined, 'bad_frame', 'Terminal frame is not valid JSON')
      return
    }
    if (frame === null || typeof frame !== 'object' || Array.isArray(frame) || typeof frame.type !== 'string') {
      this._sendError(client, undefined, 'bad_frame', 'Terminal frame must be an object with a string type')
      return
    }
    client.chain = client.chain
      .then(() => this._dispatch(client, frame))
      .catch((error) => {
        this.logger?.error?.(`[snow-terminal] frame handler failed: ${error?.stack ?? error}`)
        if (!client.closed) {
          this._sendError(client, requestId(frame.rid), 'internal', error?.message ?? String(error))
        }
      })
  }

  async _dispatch(client, frame) {
    if (client.closed || this.disposed) return
    switch (frame.type) {
      case 'attach':
        await this._handleAttach(client, frame)
        break
      case 'detach':
        await this._handleDetach(client, frame)
        break
      case 'resize':
        await this._handleResize(client, frame)
        break
      case 'input':
        await this._handleInput(client, frame)
        break
      case 'create':
        await this._handleCreate(client, frame)
        break
      case 'restart':
        await this._handleRestart(client, frame)
        break
      case 'close':
        await this._handleClose(client, frame)
        break
      case 'rename':
        await this._handleRename(client, frame)
        break
      case 'sync':
        this._send(client, this._syncFrame())
        break
      case 'ping':
        this._send(client, { type: 'pong' })
        break
      default:
        this._sendError(client, requestId(frame.rid), 'unknown_frame', `Unknown terminal frame type: ${String(frame.type)}`)
    }
  }

  // -------------------------------------------------------------------------
  // Geometry
  // -------------------------------------------------------------------------

  /**
   * Minimum dimensions across currently attached clients, optionally replacing
   * one client's current size and/or adding a not-yet-subscribed client.
   * With no attached clients the tab keeps its last authoritative size.
   * @param {any} tab
   * @param {string} [replaceClientId]
   * @param {{cols: number, rows: number}} [extra]
   */
  _effective(tab, replaceClientId, extra) {
    let cols = Infinity
    let rows = Infinity
    let any = false
    for (const [clientId, sub] of tab.subs) {
      if (clientId === replaceClientId) continue
      cols = Math.min(cols, sub.cols)
      rows = Math.min(rows, sub.rows)
      any = true
    }
    if (extra !== undefined) {
      cols = Math.min(cols, extra.cols)
      rows = Math.min(rows, extra.rows)
      any = true
    }
    return any ? { cols, rows } : { cols: tab.size.cols, rows: tab.size.rows }
  }

  /**
   * Apply the recomputed minimum size to a tab and its PTY.
   * @param {any} tab
   * @returns {Promise<boolean>} whether the authoritative size changed.
   */
  async _reconcileSize(tab) {
    if (tab.closed || this.disposed) return false
    const effective = this._effective(tab)
    if (effective.cols === tab.size.cols && effective.rows === tab.size.rows) return false
    tab.size = effective
    if (tab.handle !== null && tab.status === 'running') {
      try {
        await tab.handle.resize(effective.cols, effective.rows)
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] resize failed for ${tab.id}: ${error?.message ?? error}`)
      }
    }
    if (tab.closed || this.disposed) return false
    this._broadcastSize(tab)
    return true
  }

  // -------------------------------------------------------------------------
  // Per-tab operations
  // -------------------------------------------------------------------------

  /** @param {unknown} tabId */
  _tab(tabId) {
    if (!isTabId(tabId)) return undefined
    const tab = this.tabs.get(tabId)
    return tab !== undefined && !tab.closed ? tab : undefined
  }

  async _handleAttach(client, frame) {
    const rid = requestId(frame.rid)
    const tab = this._tab(frame.tabId)
    if (tab === undefined) {
      this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', frame.tabId)
      return
    }
    const dims = normalizeSize(frame.cols, frame.rows)
    if (dims === null) {
      this._sendError(client, rid, 'bad_size', 'Terminal size must be integer cols and rows', tab.id)
      return
    }
    await this._enqueue(tab, async () => {
      if (client.closed) return
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, 'tab_not_found', 'Terminal tab no longer exists', tab.id)
        return
      }
      const effective = this._effective(tab, client.id, dims)
      const changed = effective.cols !== tab.size.cols || effective.rows !== tab.size.rows
      if (changed) {
        tab.size = effective
        if (tab.handle !== null && tab.status === 'running') {
          try {
            await tab.handle.resize(effective.cols, effective.rows)
          } catch (error) {
            this.logger?.warn?.(`[snow-terminal] resize failed for ${tab.id}: ${error?.message ?? error}`)
          }
        }
      }
      if (this.disposed || client.closed || tab.closed || !this.tabs.has(tab.id)) return
      // No await after this point: snapshot, subscription, and attached frame
      // are atomic with respect to output events.
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows })
      client.subs.set(tab.id, { cols: dims.cols, rows: dims.rows })
      this._send(client, {
        type: 'attached',
        tabId: tab.id,
        ...(rid === undefined ? {} : { rid }),
        title: tab.title,
        cwd: tab.cwd,
        shell: tab.shell ?? null,
        status: tab.status,
        exitCode: tab.exitCode ?? null,
        exitSignal: tab.exitSignal ?? null,
        error: tab.error ?? null,
        cols: tab.size.cols,
        rows: tab.size.rows,
        data: tab.ring.toString(),
        truncated: tab.ring.truncated,
        resetAlt: tab.status !== 'running',
      }, { allowLarge: true })
      if (changed) this._broadcastSize(tab)
    })
  }

  async _handleDetach(client, frame) {
    const rid = requestId(frame.rid)
    const tab = this._tab(frame.tabId)
    if (tab === undefined) {
      this._send(client, { type: 'detached', tabId: frame.tabId, ...(rid === undefined ? {} : { rid }) })
      return
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || !tab.subs.has(client.id)) return
      tab.subs.delete(client.id)
      client.subs.delete(tab.id)
      await this._reconcileSize(tab)
    })
    this._send(client, { type: 'detached', tabId: tab.id, ...(rid === undefined ? {} : { rid }) })
  }

  async _handleResize(client, frame) {
    const rid = requestId(frame.rid)
    const tab = this._tab(frame.tabId)
    if (tab === undefined) {
      this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', frame.tabId)
      return
    }
    const dims = normalizeSize(frame.cols, frame.rows)
    if (dims === null) {
      this._sendError(client, rid, 'bad_size', 'Terminal size must be integer cols and rows', tab.id)
      return
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || client.closed) return
      const current = client.subs.get(tab.id)
      if (current === undefined) return
      current.cols = dims.cols
      current.rows = dims.rows
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows })
      await this._reconcileSize(tab)
    })
  }

  async _handleInput(client, frame) {
    const tab = this.tabForInput(frame.tabId)
    if (tab === undefined) {
      if (isTabId(frame.tabId) && this.tabs.has(frame.tabId)) {
        this._sendError(client, requestId(frame.rid), 'not_running', 'Terminal process is not running', frame.tabId)
      }
      return
    }
    if (typeof frame.data !== 'string') {
      this._sendError(client, requestId(frame.rid), 'bad_frame', 'Input data must be a string', tab.id)
      return
    }
    if (frame.data.length > MAX_INPUT_CHARS) {
      this._sendError(client, requestId(frame.rid), 'input_too_large', `Input exceeds ${MAX_INPUT_CHARS} characters`, tab.id)
      return
    }
    if (frame.data.length === 0) return
    await this._enqueue(tab, async () => {
      if (tab.closed || client.closed || tab.handle === null || tab.status !== 'running') return
      if (!client.subs.has(tab.id)) return
      try {
        await tab.handle.write(frame.data)
      } catch (error) {
        if (!client.closed) {
          this._sendError(client, requestId(frame.rid), 'write_failed', error?.message ?? String(error), tab.id)
        }
      }
    })
  }

  /** @param {unknown} tabId */
  tabForInput(tabId) {
    const tab = this._tab(tabId)
    return tab !== undefined && tab.status === 'running' && tab.handle !== null ? tab : undefined
  }

  async _handleRename(client, frame) {
    const rid = requestId(frame.rid)
    const tab = this._tab(frame.tabId)
    if (tab === undefined) {
      this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', frame.tabId)
      return
    }
    const title = normalizeTitle(frame.title)
    if (title === null) {
      this._sendError(client, rid, 'invalid_title', `Title must contain 1–${MAX_TITLE_LENGTH} characters`, tab.id)
      return
    }
    await this._enqueue(tab, () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', frame.tabId)
        return
      }
      if (tab.title !== title) {
        tab.title = title
        this._persistState()
        this._touch()
        this._broadcastSync()
      }
      this._send(client, { type: 'renamed', tabId: tab.id, title, ...(rid === undefined ? {} : { rid }) })
    })
  }

  async _handleCreate(client, frame) {
    const rid = requestId(frame.rid)
    if (this.disposed) {
      this._sendError(client, rid, 'shutting_down', 'Terminal host is shutting down')
      return
    }
    const dims = normalizeSize(frame.cols, frame.rows)
    if (dims === null) {
      this._sendError(client, rid, 'bad_size', 'Terminal size must be integer cols and rows')
      return
    }
    if (this.tabs.size + this.pendingCreates >= this.config.maxTabs) {
      this._sendError(client, rid, 'tab_limit', `At most ${this.config.maxTabs} terminal tabs can be open`)
      return
    }
    const requestedId = frame.tabId === undefined ? undefined : frame.tabId
    if (requestedId !== undefined) {
      if (!isTabId(requestedId)) {
        this._sendError(client, rid, 'invalid_tab_id', 'Terminal tab id is invalid')
        return
      }
      if (this.tabs.has(requestedId) || this.pendingTabIds.has(requestedId)) {
        this._sendError(client, rid, 'tab_exists', 'Terminal tab already exists', requestedId)
        return
      }
      this.pendingTabIds.add(requestedId)
    }
    const controller = new AbortController()
    this.pendingControllers.add(controller)
    this.pendingCreates += 1
    const task = this._doCreate(client, rid, frame, dims, controller.signal, requestedId)
    this.pendingTasks.add(task)
    try {
      await task
    } finally {
      this.pendingControllers.delete(controller)
      this.pendingCreates -= 1
      if (requestedId !== undefined) this.pendingTabIds.delete(requestedId)
      this.pendingTasks.delete(task)
    }
  }

  async _doCreate(client, rid, frame, dims, signal, requestedId) {
    let handle
    let cwd
    let shell
    try {
      cwd = this._resolveCwd(frame)
      shell = await this._resolveShell(signal)
      if (this.disposed) throw new Error('terminal host is shutting down')
      handle = await this.subprocess.spawnTerminal({
        argv: [shell.path, ...shell.args],
        cwd,
        cols: dims.cols,
        rows: dims.rows,
        terminalType: 'xterm-256color',
        graceMs: this.config.disposeGraceMs,
        signal,
      })
      if (this.disposed || signal.aborted) {
        try { await handle.terminate() } catch { /* ignore */ }
        throw new Error('terminal host is shutting down')
      }
    } catch (error) {
      if (!this.disposed && !client.closed) {
        this._sendError(client, rid, this._createErrorCode(error), error?.message ?? String(error))
      }
      return
    }
    if (this.disposed || client.closed) {
      try { await handle.terminate() } catch { /* ignore */ }
      return
    }
    if (this.tabs.size >= this.config.maxTabs) {
      try { await handle.terminate() } catch { /* ignore */ }
      this._sendError(client, rid, 'tab_limit', `At most ${this.config.maxTabs} terminal tabs can be open`)
      return
    }
    if (requestedId !== undefined && this.tabs.has(requestedId)) {
      try { await handle.terminate() } catch { /* ignore */ }
      this._sendError(client, rid, 'tab_exists', 'Terminal tab already exists', requestedId)
      return
    }
    const tab = {
      id: requestedId ?? randomUUID(),
      title: this._nextDefaultTitle(),
      cwd,
      shell: shell.name,
      createdAt: Date.now(),
      status: 'running',
      exitCode: null,
      exitSignal: null,
      error: null,
      handle,
      ring: new OutputRing(this.config.maxScrollbackBytes),
      size: { cols: dims.cols, rows: dims.rows },
      subs: new Map(),
      ops: Promise.resolve(),
      closed: false,
      saveTimer: null,
      truncatedPersisted: false,
    }
    this.tabs.set(tab.id, tab)
    this.order.push(tab.id)
    this._persistState()
    this._touch()
    this._send(client, { type: 'created', tab: this._meta(tab), ...(rid === undefined ? {} : { rid }) }, { allowLarge: true })
    this._broadcastSync()
    this._wireProcess(tab, handle)
  }

  /** Default titles restart at 1 once the drawer has no tabs left. */
  _nextDefaultTitle() {
    if (this.tabs.size === 0) this.nextTitle = 1
    const title = `Terminal ${this.nextTitle}`
    this.nextTitle += 1
    return title
  }

  _createErrorCode(error) {
    const name = error?.name ?? ''
    if (name === 'AbortError') return 'shutting_down'
    if (name === 'SubprocessExecutableNotFoundError') return 'shell_not_found'
    if (name === 'SubprocessError' && error?.code === 'SUBPROCESS_PTY_UNAVAILABLE') return 'pty_unavailable'
    return 'spawn_failed'
  }

  async _handleRestart(client, frame) {
    const rid = requestId(frame.rid)
    const tab = this._tab(frame.tabId)
    if (tab === undefined) {
      this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', frame.tabId)
      return
    }
    const dims = normalizeSize(frame.cols, frame.rows)
    if (dims === null) {
      this._sendError(client, rid, 'bad_size', 'Terminal size must be integer cols and rows', tab.id)
      return
    }
    const run = this._enqueue(tab, async () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._sendError(client, rid, 'tab_not_found', 'Terminal tab does not exist', tab.id)
        return
      }
      if (tab.status === 'running' || tab.handle !== null) {
        this._sendError(client, rid, 'already_running', 'Terminal process is already running', tab.id)
        return
      }
      const current = client.subs.get(tab.id)
      if (current === undefined) {
        this._sendError(client, rid, 'not_attached', 'Attach to the terminal before restarting it', tab.id)
        return
      }
      if (!isDirectory(tab.cwd)) {
        this._sendError(client, rid, 'cwd_missing', `Working directory no longer exists: ${tab.cwd}`, tab.id)
        return
      }
      const previousSize = { cols: tab.size.cols, rows: tab.size.rows }
      current.cols = dims.cols
      current.rows = dims.rows
      tab.subs.set(client.id, { client, cols: dims.cols, rows: dims.rows })
      const effective = this._effective(tab)
      const controller = new AbortController()
      this.pendingControllers.add(controller)
      let handle
      let shell
      try {
        shell = await this._resolveShell(controller.signal)
        handle = await this.subprocess.spawnTerminal({
          argv: [shell.path, ...shell.args],
          cwd: tab.cwd,
          cols: effective.cols,
          rows: effective.rows,
          terminalType: 'xterm-256color',
          graceMs: this.config.disposeGraceMs,
          signal: controller.signal,
        })
      } catch (error) {
        this.pendingControllers.delete(controller)
        if (!this.disposed && !client.closed) {
          this._sendError(client, rid, this._createErrorCode(error), error?.message ?? String(error), tab.id)
        }
        return
      }
      this.pendingControllers.delete(controller)
      if (tab.closed || !this.tabs.has(tab.id) || this.disposed) {
        try { await handle.terminate() } catch { /* ignore */ }
        return
      }
      tab.handle = handle
      tab.shell = path.basename(shell.path)
      tab.status = 'running'
      tab.exitCode = null
      tab.exitSignal = null
      tab.error = null
      tab.size = effective
      this._persistState()
      this._touch()
      this._broadcastSync()
      this._broadcastStatus(tab)
      if (tab.size.cols !== previousSize.cols || tab.size.rows !== previousSize.rows) {
        this._broadcastSize(tab)
      }
      // `resetAlt` tells every attached client to leave an alternate screen
      // (if it is actually in one) before the new shell's output. Writing the
      // exit sequence into normal scrollback would move the cursor to the
      // saved position and let the shell's startup clear erase old history.
      this._send(client, {
        type: 'restarted',
        tabId: tab.id,
        tab: this._meta(tab),
        resetAlt: true,
        ...(rid === undefined ? {} : { rid }),
      })
      this._scheduleHistorySave(tab)
      this._wireProcess(tab, handle)
    })
    this.pendingTasks.add(run)
    try {
      await run
    } finally {
      this.pendingTasks.delete(run)
    }
  }

  async _handleClose(client, frame) {
    const rid = requestId(frame.rid)
    const tabId = frame.tabId
    const tab = this._tab(tabId)
    if (tab === undefined) {
      this._send(client, { type: 'closed', tabId, ...(rid === undefined ? {} : { rid }) })
      return
    }
    await this._enqueue(tab, async () => {
      if (tab.closed || !this.tabs.has(tab.id)) {
        this._send(client, { type: 'closed', tabId: tab.id, ...(rid === undefined ? {} : { rid }) })
        return
      }
      tab.closed = true
      if (tab.saveTimer !== null) {
        clearTimeout(tab.saveTimer)
        tab.saveTimer = null
      }
      const handle = tab.handle
      tab.handle = null
      this.tabs.delete(tab.id)
      this.order = this.order.filter(id => id !== tab.id)
      for (const sub of tab.subs.values()) sub.client.subs.delete(tab.id)
      tab.subs.clear()
      try {
        this.store.deleteHistory(tab.id)
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] could not delete history for ${tab.id}: ${error?.message ?? error}`)
      }
      this._persistState()
      this._touch()
      this._broadcastSync()
      this._send(client, { type: 'closed', tabId: tab.id, ...(rid === undefined ? {} : { rid }) })
      if (handle !== null) {
        // The tab is already gone from the UI and disk. Terminate in the
        // background so subsequent frames from this client (e.g. attaching a
        // fallback tab) are not blocked behind the TERM→KILL grace period.
        this._trackTermination(handle, tab.id, (error) => {
          if (!client.closed) {
            this._sendError(client, rid, 'cleanup_failed', `Process cleanup failed: ${error?.message ?? error}`, tab.id)
          }
        })
      }
    })
  }

  /**
   * Await one detached PTY termination without blocking the frame chain.
   * Failures are retained for a retry during disposal instead of being lost.
   * @param {any} handle
   * @param {string} tabId
   * @param {(error: unknown) => void} [onError]
   */
  _trackTermination(handle, tabId, onError) {
    const task = (async () => {
      try {
        await handle.terminate()
      } catch (error) {
        this.orphanHandles.add(handle)
        this.logger?.warn?.(`[snow-terminal] cleanup failed for ${tabId}: ${error?.message ?? error}`)
        try { onError?.(error) } catch { /* listener failure must not reject cleanup */ }
      }
    })()
    this.pendingTasks.add(task)
    void task.then(() => this.pendingTasks.delete(task), () => this.pendingTasks.delete(task))
  }

  // -------------------------------------------------------------------------
  // Process wiring
  // -------------------------------------------------------------------------

  _wireProcess(tab, handle) {
    let ended = false
    let done
    let streamError = null
    let scheduled = false
    const maybeFinish = () => {
      if (scheduled || !ended || done === undefined) return
      scheduled = true
      const outcome = {
        exitCode: done.exitCode ?? null,
        exitSignal: done.exitSignal ?? null,
        error: streamError ?? done.error ?? null,
      }
      void this._enqueue(tab, () => this._finishExit(tab, handle, outcome)).catch((error) => {
        this.logger?.warn?.(`[snow-terminal] exit handling failed for ${tab.id}: ${error?.message ?? error}`)
      })
    }
    handle.output.on('data', (chunk) => this._onOutput(tab, handle, chunk))
    handle.output.on('end', () => {
      ended = true
      maybeFinish()
    })
    handle.output.on('error', (error) => {
      this.logger?.warn?.(`[snow-terminal] output stream error for ${tab.id}: ${error?.message ?? error}`)
      streamError = error?.message ?? String(error)
      ended = true
      maybeFinish()
    })
    handle.done.then((value) => {
      done = {
        exitCode: value?.exitCode ?? null,
        exitSignal: value?.signal ?? null,
        error: null,
      }
      maybeFinish()
    }, (error) => {
      done = { exitCode: null, exitSignal: null, error: error?.message ?? String(error) }
      ended = true
      maybeFinish()
    })
  }

  _onOutput(tab, handle, chunk) {
    if (tab.closed || tab.handle !== handle) return
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8')
    if (buf.length === 0) return
    tab.ring.append(buf)
    if (!this.disposed) this._broadcastOutput(tab, buf.toString('utf8'))
    this._scheduleHistorySave(tab)
  }

  async _finishExit(tab, handle, outcome) {
    if (tab.closed || this.disposed || tab.handle !== handle) return
    tab.handle = null
    tab.status = 'exited'
    tab.exitCode = Number.isFinite(outcome.exitCode) ? outcome.exitCode : null
    tab.exitSignal = typeof outcome.exitSignal === 'string' ? outcome.exitSignal : null
    tab.error = typeof outcome.error === 'string' ? outcome.error : null
    if (tab.saveTimer !== null) {
      clearTimeout(tab.saveTimer)
      tab.saveTimer = null
    }
    this._flushHistory(tab)
    this._persistState()
    this._touch()
    this._broadcastSync()
    this._broadcastStatus(tab)
  }

  // -------------------------------------------------------------------------
  // Persistence
  // -------------------------------------------------------------------------

  _scheduleHistorySave(tab) {
    if (tab.closed || this.disposed || tab.saveTimer !== null) return
    tab.saveTimer = setTimeout(() => {
      tab.saveTimer = null
      if (tab.closed || this.disposed) return
      this._flushHistory(tab)
    }, HISTORY_DEBOUNCE_MS)
    tab.saveTimer.unref?.()
  }

  _flushHistory(tab) {
    if (tab.closed) return
    try {
      this.store.saveHistory(tab.id, tab.ring.snapshot())
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] could not persist history for ${tab.id}: ${error?.message ?? error}`)
      return
    }
    // The truncation flag is stored in state.json, so a crash after history
    // has wrapped must not lose it. Persist on the edge, not on every flush.
    if (tab.ring.truncated !== tab.truncatedPersisted) {
      this._persistState()
    }
  }

  _persistState() {
    try {
      const tabs = this.order.map(id => {
        const tab = this.tabs.get(id)
        return { ...this._meta(tab), cols: tab.size.cols, rows: tab.size.rows, truncated: tab.ring.truncated }
      })
      this.store.saveState(tabs, this.nextTitle)
      for (const tab of this.tabs.values()) tab.truncatedPersisted = tab.ring.truncated
    } catch (error) {
      this.logger?.warn?.(`[snow-terminal] could not persist tab state: ${error?.message ?? error}`)
    }
  }

  // -------------------------------------------------------------------------
  // Creation helpers
  // -------------------------------------------------------------------------

  /**
   * Prefer the live DSH Session's current working directory, then its original
   * header directory, then a validated client hint (the Session list's
   * projected working directory), then the host process cwd. Only existing
   * directories are accepted, so a removed directory never becomes a spawn cwd.
   * @param {Record<string, any>} frame
   */
  _resolveCwd(frame) {
    if (typeof frame.sessionId === 'string' && frame.sessionId.length > 0) {
      try {
        const session = this.sessions?.get?.(frame.sessionId)
        if (session !== undefined) {
          const current = this.workingDirectory?.get?.(session)
          if (typeof current === 'string' && isDirectory(current)) return current
        }
        const cwd = session?.header?.cwd
        if (typeof cwd === 'string' && isDirectory(cwd)) return cwd
      } catch { /* session lookup is best effort */ }
    }
    if (isAbsolutePath(frame.cwd) && isDirectory(frame.cwd)) return frame.cwd
    return process.cwd()
  }

  /**
   * Resolve the interactive shell the same way DSH's terminal controller does:
   * the subprocess provider's default shell, then a platform fallback.
   * @param {AbortSignal} signal
   * @returns {Promise<{path: string, name: string, args: string[]}>}
   */
  async _resolveShell(signal) {
    let environment
    try {
      environment = await this.subprocess.terminalEnvironment(signal)
    } catch (error) {
      if (signal.aborted) throw error
      environment = undefined
    }
    const platform = environment?.platform ?? (process.platform === 'win32' ? 'windows' : 'posix')
    let shell = environment?.defaultShell
    if (typeof shell !== 'string' || shell.trim() === '') {
      if (platform === 'windows') shell = 'cmd.exe'
      else if (process.platform === 'darwin' && fs.existsSync('/bin/zsh')) shell = '/bin/zsh'
      else shell = '/bin/sh'
    }
    let resolved = shell
    if (typeof this.subprocess.resolveExecutable === 'function') {
      resolved = await this.subprocess.resolveExecutable(shell, undefined, signal)
    }
    const name = path.basename(resolved)
    const kind = name.toLowerCase().replace(/\.exe$/u, '')
    const args = kind === 'cmd' ? [] : kind === 'powershell' || kind === 'pwsh' ? ['-NoLogo'] : ['-i']
    return { path: resolved, name, args }
  }

  // -------------------------------------------------------------------------
  // Disposal
  // -------------------------------------------------------------------------

  /**
   * Persist tabs as dormant, terminate every owned PTY, and release clients.
   * Running processes cannot survive a host shutdown; the history and tabs do.
   */
  dispose() {
    if (this.disposePromise !== null) return this.disposePromise
    this.disposePromise = this._dispose()
    return this.disposePromise
  }

  async _dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stopHeartbeat()
    for (const client of [...this.clients.values()]) {
      this._send(client, { type: 'closing' })
      try { client.ws.close(CLOSE_GOING_AWAY, 'server shutting down') } catch { /* ignore */ }
    }
    for (const controller of [...this.pendingControllers]) {
      try { controller.abort(new Error('terminal host is shutting down')) } catch { /* ignore */ }
    }
    // Drain tab operations and detached cleanups until quiet. Tasks queued
    // behind disposed are skipped by _enqueue; tasks already running may add a
    // close-termination task while we await, so iterate to a fixed point.
    while (this.pendingTasks.size > 0) {
      await Promise.allSettled([...this.pendingTasks])
    }
    const tabs = this.order.map(id => this.tabs.get(id)).filter(tab => tab !== undefined)
    for (const tab of tabs) {
      if (tab.saveTimer !== null) {
        clearTimeout(tab.saveTimer)
        tab.saveTimer = null
      }
    }
    await Promise.allSettled(tabs.map(async (tab) => {
      const handle = tab.handle
      tab.handle = null
      if (handle === null) return
      try {
        await handle.terminate()
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] cleanup failed during shutdown for ${tab.id}: ${error?.message ?? error}`)
      }
    }))
    for (const handle of [...this.orphanHandles]) {
      try {
        await handle.terminate()
      } catch (error) {
        this.logger?.warn?.(`[snow-terminal] orphan cleanup retry failed: ${error?.message ?? error}`)
      }
    }
    this.orphanHandles.clear()
    for (const tab of tabs) {
      if (tab.status === 'running') {
        tab.status = 'dormant'
        tab.exitCode = null
        tab.exitSignal = null
        tab.error = null
      }
      for (const sub of tab.subs.values()) sub.client.subs.delete(tab.id)
      tab.subs.clear()
      this._flushHistory(tab)
    }
    this._persistState()
    for (const client of [...this.clients.values()]) {
      client.closed = true
      try { client.ws.terminate() } catch { /* ignore */ }
    }
    this.clients.clear()
  }
}

/** Status used by the server when a restored tab lost its process. */
export const RESTORED_STATUS = 'dormant'
/** Re-exported for tests and the host plugin. */
export { DEFAULT_SCROLLBACK_LINES, PROTOCOL_VERSION }
