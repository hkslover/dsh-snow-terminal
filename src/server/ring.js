/**
 * Bounded, append-only raw terminal output ring.
 *
 * The ring stores UTF-8 bytes exactly as the PTY produced them, so replaying it
 * into a fresh xterm reproduces colors, cursor motion, alternate screens, and
 * the visible scrollback of the session. The oldest bytes are dropped once the
 * byte budget is exceeded. Dropping happens at a byte boundary; when possible
 * the retained tail is advanced to the next line break so replay usually starts
 * at a clean line instead of in the middle of an ANSI sequence.
 */
export class OutputRing {
  /**
   * @param {number} limitBytes - maximum retained bytes (at least 1 KiB).
   */
  constructor(limitBytes) {
    this.limitBytes = Number.isFinite(limitBytes) && limitBytes >= 1024
      ? Math.floor(limitBytes)
      : 1024 * 1024
    /** @type {Buffer[]} */
    this._chunks = []
    this._bytes = 0
    this.truncated = false
  }

  /** @returns {number} retained byte count. */
  get bytes() {
    return this._bytes
  }

  /**
   * Append one PTY chunk. Accepts Buffer or string.
   * @param {Buffer | string} data
   */
  append(data) {
    if (data === undefined || data === null) return
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
    if (buf.length === 0) return

    // Only an oversized chunk triggers trimming here. A chunk that exactly
    // fills the budget must be retained byte-for-byte without being treated as
    // truncated or losing its leading bytes to line alignment.
    if (buf.length > this.limitBytes) {
      this.truncated = true
      this._chunks = [buf.subarray(buf.length - this.limitBytes)]
      this._bytes = this.limitBytes
      this._alignStart()
      return
    }

    this._chunks.push(buf)
    this._bytes += buf.length
    if (this._bytes <= this.limitBytes) return

    this.truncated = true
    let excess = this._bytes - this.limitBytes
    while (excess > 0 && this._chunks.length > 0) {
      const head = this._chunks[0]
      if (head.length <= excess) {
        this._chunks.shift()
        excess -= head.length
        this._bytes -= head.length
      } else {
        this._chunks[0] = head.subarray(excess)
        this._bytes -= excess
        excess = 0
      }
    }
    this._alignStart()
  }

  /**
   * Best-effort clean start: if a line break occurs near the start of the
   * retained tail, drop through it. Full-screen applications without line
   * breaks keep their raw bytes untouched.
   */
  _alignStart() {
    if (this._chunks.length === 0 || this._bytes < 1024) return
    const first = this._chunks[0]
    const scan = Math.min(first.length, 512)
    const newline = first.subarray(0, scan).indexOf(0x0a)
    if (newline < 0) return
    const drop = newline + 1
    if (drop < first.length) {
      this._chunks[0] = first.subarray(drop)
      this._bytes -= drop
    } else if (drop === first.length && this._chunks.length > 1) {
      this._chunks.shift()
      this._bytes -= drop
    }
  }

  /**
   * @returns {Buffer} a detached copy of the retained bytes.
   */
  snapshot() {
    if (this._chunks.length === 0) return Buffer.alloc(0)
    if (this._chunks.length === 1) return Buffer.from(this._chunks[0])
    return Buffer.concat(this._chunks, this._bytes)
  }

  /** @returns {string} retained bytes decoded as UTF-8. */
  toString() {
    return this.snapshot().toString('utf8')
  }

  /** Forget all content. */
  clear() {
    this._chunks = []
    this._bytes = 0
    this.truncated = false
  }
}
