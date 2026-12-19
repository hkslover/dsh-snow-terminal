/** Atomic on-disk persistence for tab metadata and bounded raw scrollback. */
import fs from 'node:fs'
import path from 'node:path'
import { TAB_ID_PATTERN } from './protocol.js'

const STATE_VERSION = 1

/**
 * Write a file atomically with owner-only permissions. The containing
 * directory is expected to be private (0700).
 * @param {string} file
 * @param {string | Buffer} data
 */
function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmp, data, { mode: 0o600 })
  try {
    fs.renameSync(tmp, file)
    try { fs.chmodSync(file, 0o600) } catch { /* best effort on filesystems without POSIX modes */ }
  } catch (error) {
    try { fs.unlinkSync(tmp) } catch { /* ignore */ }
    throw error
  }
}

/**
 * Persists `state.json` plus one raw history file per tab under a private
 * state directory (`$DSH_HOME/snow-terminal` by default).
 */
export class TabStore {
  /**
   * @param {{dir: string, logger?: {warn?: Function, error?: Function, info?: Function}}} options
   */
  constructor({ dir, logger }) {
    this.dir = dir
    this.historyDir = path.join(dir, 'history')
    this.stateFile = path.join(dir, 'state.json')
    this.logger = logger
  }

  /** Create the directory layout, restricting it to the current user. */
  prepare() {
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    fs.mkdirSync(this.historyDir, { recursive: true, mode: 0o700 })
    for (const dir of [this.dir, this.historyDir]) {
      try { fs.chmodSync(dir, 0o700) } catch { /* best effort */ }
    }
  }

  /**
   * Load persisted tabs and their history. Corrupt state is moved aside and
   * treated as empty so a bad JSON document never prevents the plugin loading.
   * @param {(id: string) => Buffer} [readHistory]
   * @returns {{nextTitle: number, tabs: Array<Record<string, any>>}}
   */
  load(readHistory) {
    let raw
    try {
      raw = fs.readFileSync(this.stateFile, 'utf8')
    } catch (error) {
      if (error?.code !== 'ENOENT') this.logger?.warn?.('[snow-terminal] could not read state.json:', error)
      return { nextTitle: 1, tabs: [] }
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch (error) {
      this._quarantine('state.json does not contain valid JSON')
      return { nextTitle: 1, tabs: [] }
    }
    if (parsed === null || typeof parsed !== 'object' || parsed.version !== STATE_VERSION
      || !Array.isArray(parsed.tabs)) {
      this._quarantine(`unsupported state version ${String(parsed?.version)}`)
      return { nextTitle: 1, tabs: [] }
    }
    const tabs = []
    for (const entry of parsed.tabs) {
      if (entry === null || typeof entry !== 'object') continue
      if (typeof entry.id !== 'string' || !TAB_ID_PATTERN.test(entry.id)) continue
      if (typeof entry.cwd !== 'string' || !path.isAbsolute(entry.cwd)) continue
      if (typeof entry.title !== 'string') continue
      const title = entry.title.trim()
      if (title === '' || [...title].length > 120) continue
      if (tabs.some(tab => tab.id === entry.id)) continue
      const status = entry.status === 'exited' ? 'exited' : 'dormant'
      let history = Buffer.alloc(0)
      if (typeof readHistory === 'function') {
        try { history = readHistory(entry.id) } catch (error) {
          this.logger?.warn?.(`[snow-terminal] could not read history for ${entry.id}:`, error)
        }
      }
      tabs.push({
        id: entry.id,
        title,
        cwd: entry.cwd,
        shell: typeof entry.shell === 'string' ? entry.shell : null,
        createdAt: Number.isFinite(entry.createdAt) ? entry.createdAt : Date.now(),
        status,
        exitCode: Number.isFinite(entry.exitCode) ? entry.exitCode : null,
        exitSignal: typeof entry.exitSignal === 'string' ? entry.exitSignal : null,
        error: typeof entry.error === 'string' ? entry.error : null,
        cols: Number.isSafeInteger(entry.cols) ? entry.cols : 80,
        rows: Number.isSafeInteger(entry.rows) ? entry.rows : 24,
        truncated: entry.truncated === true,
        history,
      })
    }
    const nextTitle = Number.isSafeInteger(parsed.nextTitle) && parsed.nextTitle >= 1 ? parsed.nextTitle : 1
    return { nextTitle, tabs }
  }

  /**
   * @param {readonly Record<string, any>[]} tabs - tab records with persisted fields.
   * @param {number} nextTitle
   */
  saveState(tabs, nextTitle) {
    const document = {
      version: STATE_VERSION,
      nextTitle,
      tabs: tabs.map(tab => ({
        id: tab.id,
        title: tab.title,
        cwd: tab.cwd,
        shell: tab.shell ?? null,
        createdAt: tab.createdAt,
        status: tab.status === 'exited' ? 'exited' : 'dormant',
        exitCode: tab.exitCode ?? null,
        exitSignal: tab.exitSignal ?? null,
        error: tab.error ?? null,
        cols: tab.cols ?? 80,
        rows: tab.rows ?? 24,
        truncated: tab.truncated === true,
      })),
    }
    writeAtomic(this.stateFile, `${JSON.stringify(document, null, 2)}\n`)
  }

  /**
   * @param {string} id
   * @returns {Buffer}
   */
  readHistory(id) {
    if (!TAB_ID_PATTERN.test(id)) return Buffer.alloc(0)
    const file = path.join(this.historyDir, `${id}.bin`)
    try {
      return fs.readFileSync(file)
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
      return Buffer.alloc(0)
    }
  }

  /**
   * @param {string} id
   * @param {Buffer} data
   */
  saveHistory(id, data) {
    if (!TAB_ID_PATTERN.test(id)) return
    writeAtomic(path.join(this.historyDir, `${id}.bin`), data)
  }

  /** @param {string} id */
  deleteHistory(id) {
    if (!TAB_ID_PATTERN.test(id)) return
    try {
      fs.unlinkSync(path.join(this.historyDir, `${id}.bin`))
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error
    }
  }

  /** @param {string} reason */
  _quarantine(reason) {
    this.logger?.warn?.(`[snow-terminal] ${reason}; starting with no restored terminals`)
    try {
      fs.renameSync(this.stateFile, `${this.stateFile}.corrupt-${Date.now()}`)
    } catch { /* keep the bad file if it cannot be moved */ }
  }
}
