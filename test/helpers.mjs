/**
 * Test harness for the built Host plugin. It uses the real local node-pty
 * package from the installed DSH and a fake `ctx` exposing only the three
 * services the plugin injects. Route admission is DSH's responsibility and is
 * simulated by passing a fake Peer; a real browser-Cookie admission test lives
 * outside this suite.
 */
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { PassThrough } from 'node:stream'
import { WebSocket } from 'ws'
import { apply, WS_PATH } from '../lib/index.js'

const dshInstall = process.env.DSH_INSTALL_DIR
  || path.join(os.homedir(), '.local', 'dsh-web', 'node_modules', '@deepseek-ai', 'dsh')
const requireDsh = createRequire(path.join(dshInstall, 'package.json'))
const nodePty = requireDsh('node-pty')

const SIGNAL_NAMES = Object.fromEntries(Object.entries(os.constants.signals).map(([name, value]) => [value, name]))

/** @param {number} signal */
function signalName(signal) {
  return SIGNAL_NAMES[signal] ?? null
}

export function tempDir(prefix = 'snow-terminal-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

/**
 * Fake subprocess provider matching DSH's SubprocessRuntime methods used here.
 * @param {{defaultShell?: string}} [options]
 */
export function createFakeSubprocess(options = {}) {
  const processes = new Set()
  const defaultShell = options.defaultShell ?? process.env.SHELL ?? '/bin/zsh'
  const terminateDelayMs = Number.isFinite(options.terminateDelayMs) ? options.terminateDelayMs : 0
  return {
    processes,
    async terminalEnvironment() {
      return { platform: process.platform === 'win32' ? 'windows' : 'posix', defaultShell }
    },
    async resolveExecutable(command) {
      if (path.isAbsolute(command)) {
        if (!fs.existsSync(command)) {
          const error = new Error(`executable not found: ${command}`)
          error.name = 'SubprocessExecutableNotFoundError'
          throw error
        }
        return command
      }
      // Minimal PATH lookup for the fake provider.
      for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
        const candidate = path.join(dir, command)
        if (fs.existsSync(candidate)) return candidate
      }
      const error = new Error(`executable not found: ${command}`)
      error.name = 'SubprocessExecutableNotFoundError'
      throw error
    },
    async spawnTerminal(spec) {
      if (spec.signal?.aborted) {
        const error = new Error('aborted')
        error.name = 'AbortError'
        throw error
      }
      const output = new PassThrough()
      let terminal
      try {
        terminal = nodePty.spawn(spec.argv[0], spec.argv.slice(1), {
          name: spec.terminalType,
          cols: spec.cols,
          rows: spec.rows,
          cwd: spec.cwd,
          env: { ...process.env, ...(spec.env ?? {}), TERM: spec.terminalType },
        })
      } catch (error) {
        throw error
      }
      let exited = false
      let resolveDone
      const done = new Promise((resolve) => { resolveDone = resolve })
      terminal.onData((data) => { output.write(Buffer.from(data, 'utf8')) })
      terminal.onExit(({ exitCode, signal }) => {
        exited = true
        try { output.end() } catch { /* ignore */ }
        resolveDone({ exitCode, signal: signal === undefined || signal === 0 ? null : signalName(signal) })
      })
      const handle = {
        pid: terminal.pid,
        output,
        done,
        async write(data) {
          if (exited) throw new Error('terminal process has exited')
          terminal.write(data)
        },
        async resize(cols, rows) {
          if (exited) throw new Error('terminal process has exited')
          terminal.resize(cols, rows)
        },
        async inspectForeground() { return undefined },
        async inspectActivity() { return { state: 'unknown', revision: 0 } },
        async signalForeground() { return terminal.pid },
        async terminate() {
          if (exited) return
          if (terminateDelayMs > 0) await delay(terminateDelayMs)
          if (exited) return
          try { terminal.kill('SIGTERM') } catch { /* ignore */ }
          const killTimer = setTimeout(() => {
            if (exited) return
            try { terminal.kill('SIGKILL') } catch { /* ignore */ }
          }, 500)
          try {
            await done
          } finally {
            clearTimeout(killTimer)
          }
        },
      }
      processes.add(handle)
      return handle
    },
  }
}

/**
 * Start the built Host plugin behind a minimal HTTP upgrade listener.
 * @param {{stateDir: string, defaultShell?: string, sessions?: Map<string, any>}} options
 */
export async function startHost({
  stateDir, defaultShell, sessions = new Map(), config = {}, terminateDelayMs = 0,
}) {
  const logs = []
  const logger = {
    info: (...args) => logs.push(['info', ...args]),
    warn: (...args) => logs.push(['warn', ...args]),
    error: (...args) => logs.push(['error', ...args]),
  }
  const subprocess = createFakeSubprocess({ defaultShell, terminateDelayMs })
  let peerController = new AbortController()
  const cleanups = []
  let route
  let socketCount = 0
  const hostSessions = {
    get(id) { return sessions.get(id) },
  }
  const workingDirectory = {
    get(session) {
      return typeof session?.workingDirectory === 'string' ? session.workingDirectory : session?.header?.cwd
    },
  }
  const ctx = {
    logger,
    subprocess,
    sessions: hostSessions,
    workingDirectory,
    webServer: {
      registerUpgrade(registered) {
        route = registered
        return () => { if (route === registered) route = undefined }
      },
    },
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
  }
  apply(ctx, { stateDir, ...config })
  const server = http.createServer((request, response) => {
    response.writeHead(404)
    response.end('not found')
  })
  server.on('upgrade', (request, socket, head) => {
    socketCount += 1
    if (route === undefined || new URL(request.url, 'http://test.invalid').pathname !== route.path) {
      socket.destroy()
      return
    }
    try {
      route.handler(request, socket, head, { signal: peerController.signal, principal: { kind: 'owner' } })
    } catch (error) {
      logs.push(['error', 'upgrade handler threw', error])
      socket.destroy()
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  let closed = false
  return {
    port,
    stateDir,
    route: () => route,
    logs,
    subprocess,
    get peerAbort() { return peerController },
    renewPeer() {
      peerController = new AbortController()
      return peerController
    },
    sessions,
    connect: () => connectWs(port),
    async close() {
      if (closed) return
      closed = true
      for (const cleanup of cleanups.reverse()) {
        try { await cleanup() } catch (error) { logs.push(['error', 'cleanup failed', error]) }
      }
      peerController.abort()
      await new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections?.()
        setTimeout(resolve, 200).unref?.()
      })
    },
  }
}

/** @param {number} port @param {number} [timeoutMs] */
export function connectWs(port, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${WS_PATH}`)
    const client = new TestClient(ws)
    const timer = setTimeout(() => {
      try { ws.terminate() } catch { /* ignore */ }
      reject(new Error('WebSocket connect timed out'))
    }, timeoutMs)
    ws.once('open', () => {
      clearTimeout(timer)
      resolve(client)
    })
    ws.once('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}

export class TestClient {
  /** @param {import('ws').WebSocket} ws */
  constructor(ws) {
    this.ws = ws
    this.frames = []
    this.waiters = []
    this.tabs = []
    this.connected = false
    this.welcome = null
    this.lastAttached = null
    this.attachedCount = 0
    this.lastSize = null
    this.sizes = []
    this.createdByRid = new Map()
    this.closedByRid = new Map()
    this.errors = []
    this.outputByTab = new Map()
    this.statusByTab = new Map()
    this.renamed = []
    this.restartedByRid = new Map()
    ws.on('message', (raw) => {
      let frame
      try { frame = JSON.parse(raw.toString()) } catch { return }
      this._onFrame(frame)
    })
  }

  _onFrame(frame) {
    this.frames.push(frame)
    switch (frame.type) {
      case 'welcome':
        this.welcome = frame
        this.tabs = frame.tabs ?? []
        break
      case 'sync':
        this.tabs = frame.tabs ?? []
        break
      case 'attached':
        this.lastAttached = frame
        this.attachedCount += 1
        break
      case 'size':
        this.lastSize = frame
        this.sizes.push(frame)
        break
      case 'created':
        if (frame.rid !== undefined) this.createdByRid.set(frame.rid, frame)
        break
      case 'restarted':
        if (frame.rid !== undefined) this.restartedByRid.set(frame.rid, frame)
        break
      case 'closed':
        if (frame.rid !== undefined) this.closedByRid.set(frame.rid, frame)
        break
      case 'output':
        this.outputByTab.set(frame.tabId, (this.outputByTab.get(frame.tabId) ?? '') + frame.data)
        break
      case 'status':
        this.statusByTab.set(frame.tabId, frame)
        break
      case 'renamed':
        this.renamed.push(frame)
        break
      case 'error':
        this.errors.push(frame)
        break
      default:
        break
    }
    for (const waiter of [...this.waiters]) {
      let matched = false
      try { matched = waiter.predicate() } catch { matched = false }
      if (!matched) continue
      this.waiters.splice(this.waiters.indexOf(waiter), 1)
      clearTimeout(waiter.timer)
      waiter.resolve()
    }
  }

  send(frame) {
    this.ws.send(JSON.stringify(frame))
  }

  /** @param {() => boolean} predicate @param {number} [timeoutMs] @param {string} [label] */
  waitFor(predicate, timeoutMs = 9000, label = 'condition') {
    if (predicate()) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const waiter = {
        predicate,
        resolve,
        timer: setTimeout(() => {
          const index = this.waiters.indexOf(waiter)
          if (index >= 0) this.waiters.splice(index, 1)
          const recent = this.frames.slice(-6).map(frame => frame.type).join(', ')
          reject(new Error(`Timed out waiting for ${label}; recent frames: ${recent}`))
        }, timeoutMs),
      }
      this.waiters.push(waiter)
    })
  }

  outputOf(tabId) {
    return this.outputByTab.get(tabId) ?? ''
  }

  waitForOutput(tabId, needle, timeoutMs = 9000) {
    return this.waitFor(() => this.outputOf(tabId).includes(needle), timeoutMs, `output ${JSON.stringify(needle)}`)
  }

  async createTab({ cols = 100, rows = 30, sessionId, cwd, tabId } = {}) {
    const rid = `create-${Math.random().toString(36).slice(2)}`
    this.send({ type: 'create', rid, cols, rows, sessionId, cwd, tabId })
    await this.waitFor(() => this.createdByRid.has(rid), 9000, 'created frame')
    return this.createdByRid.get(rid).tab
  }

  async attach(tabId, { cols = 100, rows = 30 } = {}) {
    const before = this.attachedCount
    this.send({ type: 'attach', tabId, cols, rows })
    await this.waitFor(() => this.attachedCount > before && this.lastAttached?.tabId === tabId, 9000, `attached ${tabId}`)
    return this.lastAttached
  }

  waitForSize(tabId, cols, rows, timeoutMs = 9000) {
    return this.waitFor(() => this.lastSize?.tabId === tabId
      && this.lastSize?.cols === cols && this.lastSize?.rows === rows, timeoutMs, `size ${cols}x${rows}`)
  }

  waitForTab(tabId, predicate = () => true, timeoutMs = 9000, label = 'tab state') {
    return this.waitFor(() => {
      const tab = this.tabs.find(candidate => candidate.id === tabId)
      return tab !== undefined && predicate(tab)
    }, timeoutMs, label)
  }

  close() {
    try { this.ws.close() } catch { /* ignore */ }
  }

  terminate() {
    try { this.ws.terminate() } catch { /* ignore */ }
  }
}

/** @param {number} ms */
export function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/** @param {number} pid @returns {boolean} */
export function pidAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Poll until a predicate becomes true, or reject.
 * @param {() => boolean} predicate
 */
export async function waitUntil(predicate, { timeoutMs = 5000, label = 'condition' } = {}) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return
    await delay(40)
  }
  throw new Error(`Timed out waiting for ${label}`)
}
