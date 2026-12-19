import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { startHost, tempDir, delay, waitUntil, pidAlive } from './helpers.mjs'

const nonce = () => Math.random().toString(36).slice(2, 8)

async function connectAndAttach(host, tabId, dims = { cols: 100, rows: 30 }) {
  const client = await host.connect()
  await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
  await client.attach(tabId, dims)
  return client
}

test('real PTY: create in session cwd, echo input, replay on second attach, broadcast, and close kills the process', async () => {
  const stateDir = tempDir()
  const cwd = tempDir('snow-cwd-')
  const originalCwd = tempDir('snow-original-')
  const marker = `SN0W_${nonce()}`
  // The Session's current working directory differs from its original project
  // directory; a new terminal must open in the current one.
  const sessions = new Map([['session-1', { header: { cwd: originalCwd }, workingDirectory: cwd }]])
  const host = await startHost({ stateDir, sessions, defaultShell: process.env.SHELL || '/bin/zsh' })
  let a
  let b
  try {
    assert.equal(host.route()?.path, '/snow-terminal/ws')
    assert.equal(host.route()?.auth, 'required')

    a = await host.connect()
    await a.waitFor(() => a.welcome !== null, 5000, 'welcome')
    assert.equal(a.welcome.protocol, 1)
    assert.deepEqual(a.welcome.tabs, [])

    const tab = await a.createTab({ sessionId: 'session-1', cols: 100, rows: 30 })
    assert.equal(tab.cwd, cwd)
    assert.equal(tab.status, 'running')
    await a.waitFor(() => a.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab sync')
    const attached = await a.attach(tab.id, { cols: 100, rows: 30 })
    assert.equal(attached.status, 'running')
    assert.equal(attached.tabId, tab.id)
    assert.equal(attached.resetAlt, false)

    a.send({ type: 'input', tabId: tab.id, data: `cd "${cwd}" && echo ${marker}_$((40+2))\r` })
    await a.waitForOutput(tab.id, `${marker}_42`)

    b = await host.connect()
    await b.waitFor(() => b.welcome !== null, 5000, 'welcome b')
    await b.waitFor(() => b.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab visible to b')
    const snapshot = await b.attach(tab.id, { cols: 100, rows: 30 })
    assert.ok(snapshot.data.includes(`${marker}_42`), 'attach snapshot replays previous output')

    // Both attached clients receive live output from one shared PTY.
    const live = `LIVE_${nonce()}`
    a.send({ type: 'input', tabId: tab.id, data: `echo ${live}_$((6*7))\r` })
    await a.waitForOutput(tab.id, `${live}_42`)
    await b.waitForOutput(tab.id, `${live}_42`)

    // Learn the shell pid from the PTY itself, then close the tab.
    const pidMarker = `SN0WPID_${nonce()}`
    a.send({ type: 'input', tabId: tab.id, data: `echo ${pidMarker}=$$\r` })
    await a.waitFor(() => new RegExp(`${pidMarker}=(\\d+)`).test(a.outputOf(tab.id)), 9000, 'shell pid output')
    const pidMatch = new RegExp(`${pidMarker}=(\\d+)`).exec(a.outputOf(tab.id))
    assert.ok(pidMatch, `shell pid marker missing in output: ${a.outputOf(tab.id).slice(-300)}`)
    const pid = Number(pidMatch[1])
    assert.equal(pidAlive(pid), true)

    const rid = `close-${nonce()}`
    a.send({ type: 'close', rid, tabId: tab.id })
    await a.waitFor(() => a.closedByRid.has(rid), 9000, 'closed ack')
    await a.waitFor(() => !a.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab removed from a')
    await b.waitFor(() => !b.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab removed from b')
    await waitUntil(() => !pidAlive(pid), { timeoutMs: 6000, label: 'shell process death after close' })
  } finally {
    a?.close()
    b?.close()
    await host.close()
  }
})

test('Ctrl+C interrupts a foreground command and the shell keeps accepting input', async () => {
  const stateDir = tempDir()
  const host = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let client
  try {
    client = await host.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cols: 90, rows: 24 })
    await client.attach(tab.id, { cols: 90, rows: 24 })
    client.send({ type: 'input', tabId: tab.id, data: 'sleep 30\r' })
    await delay(350)
    client.send({ type: 'input', tabId: tab.id, data: '\x03' })
    await delay(150)
    client.send({ type: 'input', tabId: tab.id, data: `echo AFTER_CTRL_C_$((20+22))\r` })
    await client.waitForOutput(tab.id, 'AFTER_CTRL_C_42')
  } finally {
    client?.close()
    await host.close()
  }
})

test('multi-client attach broadcasts output and reconciles the PTY to the minimum attached size', async () => {
  const stateDir = tempDir()
  const host = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let a
  let b
  try {
    a = await host.connect()
    await a.waitFor(() => a.welcome !== null, 5000, 'welcome a')
    const tab = await a.createTab({ cols: 100, rows: 30 })
    const attachedA = await a.attach(tab.id, { cols: 100, rows: 30 })
    assert.equal(attachedA.cols, 100)
    assert.equal(attachedA.rows, 30)

    b = await host.connect()
    await b.waitFor(() => b.welcome !== null, 5000, 'welcome b')
    await b.waitFor(() => b.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab visible')
    const attachedB = await b.attach(tab.id, { cols: 80, rows: 24 })
    assert.equal(attachedB.cols, 80)
    assert.equal(attachedB.rows, 24)
    await a.waitForSize(tab.id, 80, 24)

    // The real PTY geometry follows the min: verify with stty inside the shell.
    a.send({ type: 'input', tabId: tab.id, data: `printf 'SZ_%s_%s\\n' "$(stty size | cut -d' ' -f1)" "$(stty size | cut -d' ' -f2)"\r` })
    await a.waitForOutput(tab.id, 'SZ_24_80')

    // A larger desired size cannot grow the PTY while the smaller client stays attached.
    a.send({ type: 'resize', tabId: tab.id, cols: 120, rows: 40 })
    await delay(200)
    assert.equal(a.lastSize?.cols, 80)
    assert.equal(a.lastSize?.rows, 24)

    // Detaching the small client lets the remaining client's desired size win.
    b.send({ type: 'detach', tabId: tab.id })
    await a.waitForSize(tab.id, 120, 40)
    a.send({ type: 'input', tabId: tab.id, data: `printf 'SZ2_%s_%s\\n' "$(stty size | cut -d' ' -f1)" "$(stty size | cut -d' ' -f2)"\r` })
    await a.waitForOutput(tab.id, 'SZ2_40_120')

    // Reattaching a smaller client shrinks everyone again and broadcasts size.
    const attachedBAgain = await b.attach(tab.id, { cols: 70, rows: 20 })
    assert.equal(attachedBAgain.cols, 70)
    assert.equal(attachedBAgain.rows, 20)
    await a.waitForSize(tab.id, 70, 20)
    a.send({ type: 'input', tabId: tab.id, data: `printf 'SZ3_%s_%s\\n' "$(stty size | cut -d' ' -f1)" "$(stty size | cut -d' ' -f2)"\r` })
    await a.waitForOutput(tab.id, 'SZ3_20_70')
  } finally {
    a?.close()
    b?.close()
    await host.close()
  }
})

test('authenticated Peer abort closes its WebSocket without ending the PTY', async () => {
  const stateDir = tempDir()
  const host = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let client
  try {
    client = await host.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cols: 90, rows: 24 })
    await client.attach(tab.id, { cols: 90, rows: 24 })
    const closed = new Promise((resolve) => { client.ws.once('close', resolve) })
    host.peerAbort.abort()
    await Promise.race([
      closed,
      delay(3000).then(() => { throw new Error('WebSocket did not close after Peer abort') }),
    ])
    // The PTY is still owned by the Host and can be reattached by a new admitted socket.
    host.renewPeer()
    const again = await host.connect()
    await again.waitFor(() => again.welcome !== null, 5000, 'welcome again')
    const attached = await again.attach(tab.id, { cols: 90, rows: 24 })
    assert.equal(attached.status, 'running')
    again.close()
  } finally {
    client?.close()
    await host.close()
  }
})

test('natural exit is retained with its exit code, and restart starts a new shell in the same cwd', async () => {
  const stateDir = tempDir()
  const cwd = tempDir('snow-exit-')
  const host = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let client
  try {
    client = await host.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cwd, cols: 90, rows: 24 })
    assert.equal(tab.cwd, cwd)
    await client.attach(tab.id, { cols: 90, rows: 24 })
    client.send({ type: 'input', tabId: tab.id, data: `echo PRE_EXIT_$((20+22))\r` })
    await client.waitForOutput(tab.id, 'PRE_EXIT_42')
    client.send({ type: 'input', tabId: tab.id, data: 'exit 7\r' })
    await client.waitForTab(tab.id, candidate => candidate.status === 'exited', 9000, 'exited status')
    await client.waitFor(() => client.statusByTab.get(tab.id)?.exitCode === 7, 5000, 'exit code 7')
    // The exited tab remains visible and its history is still in the snapshot.
    const exited = await client.attach(tab.id, { cols: 90, rows: 24 })
    assert.equal(exited.status, 'exited')
    assert.equal(exited.exitCode, 7)
    assert.ok(exited.data.includes('PRE_EXIT_42'))
    assert.equal(exited.resetAlt, true)

    // Input to an exited shell is rejected/ignored; restart is explicit.
    const rid = `restart-${nonce()}`
    client.send({ type: 'restart', rid, tabId: tab.id, cols: 90, rows: 24 })
    await client.waitFor(() => client.restartedByRid.has(rid), 9000, 'restarted')
    const restarted = client.restartedByRid.get(rid)
    assert.equal(restarted.resetAlt, true)
    await client.waitForTab(tab.id, candidate => candidate.status === 'running', 5000, 'running after restart')
    client.send({ type: 'input', tabId: tab.id, data: `echo POST_RESTART_$((20+22))\r` })
    await client.waitForOutput(tab.id, 'POST_RESTART_42')
    // The alt-screen exit is a frame flag, not VT bytes appended to history:
    // writing DECRST 1049 into a normal screen would let zsh's startup clear
    // erase the old output once xterm.js restores its saved cursor.
    assert.equal((client.outputByTab.get(tab.id) ?? '').includes('\x1b[?1049l'), false)
    const reattached = await client.attach(tab.id, { cols: 90, rows: 24 })
    assert.equal(reattached.resetAlt, false)
    assert.equal(reattached.data.includes('PRE_EXIT_42'), true)
    assert.equal(reattached.data.includes('\x1b[?1049l'), false)
  } finally {
    client?.close()
    await host.close()
  }
})

test('dsh shutdown ends processes but persists tabs and history; a new Host restores them as dormant and can restart', async () => {
  const stateDir = tempDir()
  const cwd = tempDir('snow-restore-')
  const token = `PERSIST_${nonce()}`
  const host1 = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let client1
  let client2
  let host2
  let pid
  let tab
  try {
    client1 = await host1.connect()
    await client1.waitFor(() => client1.welcome !== null, 5000, 'welcome 1')
    tab = await client1.createTab({ cwd, cols: 96, rows: 28 })
    await client1.attach(tab.id, { cols: 96, rows: 28 })
    client1.send({ type: 'input', tabId: tab.id, data: `echo ${token}_$((6*7))\r` })
    await client1.waitForOutput(tab.id, `${token}_42`)
    client1.send({ type: 'input', tabId: tab.id, data: `echo SN0WPID_${token}=$$\r` })
    await client1.waitFor(() => new RegExp(`SN0WPID_${token}=(\\d+)`).test(client1.outputOf(tab.id)), 9000, 'shell pid output')
    const match = new RegExp(`SN0WPID_${token}=(\\d+)`).exec(client1.outputOf(tab.id))
    assert.ok(match)
    pid = Number(match[1])
    assert.equal(pidAlive(pid), true)
    // Rename before shutdown to verify metadata recovery too.
    client1.send({ type: 'rename', tabId: tab.id, title: 'build shell' })
    await client1.waitFor(() => client1.tabs.find(candidate => candidate.id === tab.id)?.title === 'build shell', 5000, 'rename sync')
    assert.ok(client1.outputOf(tab.id).includes(`${token}_42`))
    // State and history are owner-only on disk (0700 directory, 0600 files).
    const historyFile = path.join(stateDir, 'history', `${tab.id}.bin`)
    await waitUntil(() => fs.existsSync(historyFile) && fs.statSync(historyFile).size > 0, {
      timeoutMs: 3000, label: 'debounced history write',
    })
    assert.equal(fs.statSync(stateDir).mode & 0o777, 0o700)
    assert.equal(fs.statSync(path.join(stateDir, 'state.json')).mode & 0o777, 0o600)
    assert.equal(fs.statSync(historyFile).mode & 0o777, 0o600)

    client1.close()
    client1 = null
    await host1.close()
    await waitUntil(() => !pidAlive(pid), { timeoutMs: 7000, label: 'old shell death on host shutdown' })

    host2 = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
    client2 = await host2.connect()
    const c = client2
    await c.waitFor(() => c.welcome !== null, 5000, 'welcome 2')
    assert.equal(c.welcome.tabs.length, 1, 'one tab restored')
    const restored = c.welcome.tabs[0]
    assert.equal(restored.id, tab.id)
    assert.equal(restored.title, 'build shell')
    assert.equal(restored.cwd, cwd)
    assert.equal(restored.status, 'dormant')
    const attached = await c.attach(restored.id, { cols: 96, rows: 28 })
    assert.equal(attached.status, 'dormant')
    assert.equal(attached.resetAlt, true)
    assert.ok(attached.data.includes(`${token}_42`), 'restored snapshot contains pre-shutdown output')
    assert.equal(c.welcome.server.scrollbackLines, 5000)

    // Input while dormant is not sent to a process.
    c.send({ type: 'input', tabId: restored.id, data: 'echo SHOULD_NOT_RUN\r' })
    await delay(150)
    assert.equal(c.outputOf(restored.id).includes('SHOULD_NOT_RUN'), false)

    const rid = `restart-${nonce()}`
    c.send({ type: 'restart', rid, tabId: restored.id, cols: 96, rows: 28 })
    await c.waitFor(() => c.restartedByRid.has(rid), 9000, 'restarted after restore')
    await c.waitForTab(restored.id, candidate => candidate.status === 'running', 5000, 'running after restore')
    c.send({ type: 'input', tabId: restored.id, data: `echo RESTORED_$((20+22))\r` })
    await c.waitForOutput(restored.id, 'RESTORED_42')
    // History stays alongside the new shell output.
    assert.ok(c.outputOf(restored.id).includes('RESTORED_42'))
  } finally {
    client1?.close()
    client2?.close()
    await host1.close().catch(() => {})
    await host2?.close().catch(() => {})
  }
})

test('tab limit, rename validation, and close of a non-existent tab behave explicitly', async () => {
  const stateDir = tempDir()
  const host = await startHost({
    stateDir, defaultShell: process.env.SHELL || '/bin/zsh', config: { maxTabs: 1 },
  })
  let client
  try {
    client = await host.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cols: 80, rows: 24 })
    await client.waitFor(() => client.tabs.some(candidate => candidate.id === tab.id), 5000, 'tab sync')
    const secondRid = `second-${nonce()}`
    client.send({ type: 'create', rid: secondRid, cols: 80, rows: 24 })
    await client.waitFor(() => client.errors.some(frame => frame.rid === secondRid), 5000, 'tab limit error')
    const limitError = client.errors.find(frame => frame.rid === secondRid)
    assert.equal(limitError.code, 'tab_limit')

    client.send({ type: 'rename', tabId: tab.id, title: '   ' })
    await client.waitFor(() => client.errors.some(frame => frame.code === 'invalid_title'), 5000, 'invalid title error')
    assert.equal(client.tabs.find(candidate => candidate.id === tab.id)?.title.startsWith('Terminal '), true)

    const closedRid = `missing-close-${nonce()}`
    client.send({ type: 'close', tabId: 'does-not-exist', rid: closedRid })
    await client.waitFor(() => client.closedByRid.has(closedRid), 5000, 'idempotent close ack')
  } finally {
    client?.close()
    await host.close()
  }
})

test('closing a tab does not block the client from attaching another tab while termination is pending', async () => {
  const stateDir = tempDir()
  // Slow the fake provider's terminate() so the old blocking implementation
  // would hold this client's frame chain (and attach B) for ~800ms.
  const host = await startHost({
    stateDir, defaultShell: process.env.SHELL || '/bin/zsh', terminateDelayMs: 800,
  })
  let client
  try {
    client = await host.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const first = await client.createTab({ cols: 80, rows: 24 })
    const second = await client.createTab({ cols: 80, rows: 24 })
    await client.attach(first.id, { cols: 80, rows: 24 })
    const started = Date.now()
    const closeRid = `close-slow-${nonce()}`
    client.send({ type: 'close', rid: closeRid, tabId: first.id })
    await client.waitFor(() => client.closedByRid.has(closeRid), 3000, 'close ack')
    const attached = await client.attach(second.id, { cols: 80, rows: 24 })
    const elapsed = Date.now() - started
    assert.equal(attached.tabId, second.id)
    assert.ok(elapsed < 500, `attach waited ${elapsed}ms behind close termination`)
    assert.ok(client.tabs.some(tab => tab.id === second.id))
    assert.equal(client.tabs.some(tab => tab.id === first.id), false)
  } finally {
    client?.close()
    await host.close()
  }
})

test('the truncation flag is persisted with history before shutdown and restored on attach', async () => {
  const stateDir = tempDir()
  const limit = 64 * 1024
  const config = { maxScrollbackBytes: limit }
  const host1 = await startHost({
    stateDir, defaultShell: process.env.SHELL || '/bin/zsh', config,
  })
  let host2
  let client
  try {
    client = await host1.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cols: 80, rows: 24 })
    await client.attach(tab.id, { cols: 80, rows: 24 })
    client.send({
      type: 'input',
      tabId: tab.id,
      data: "head -c 200000 /dev/zero | tr '\\0' 'Z'; echo; echo TRUNC_END\r",
    })
    await client.waitForOutput(tab.id, 'TRUNC_END', 12000)
    // 200 KB of output against a 64 KiB ring: the live stream had everything,
    // and the debounced flush must persist both the bounded history and the
    // truncation flag in state.json (not only during clean dispose).
    await waitUntil(() => {
      try {
        const state = JSON.parse(fs.readFileSync(path.join(stateDir, 'state.json'), 'utf8'))
        return state.tabs[0]?.truncated === true
      } catch {
        return false
      }
    }, { timeoutMs: 6000, label: 'persisted truncated flag' })
    const history = fs.readFileSync(path.join(stateDir, 'history', `${tab.id}.bin`))
    assert.equal(history.length, limit)
    assert.equal(history.toString('utf8').includes('TRUNC_END'), true)
    assert.equal(history.toString('utf8').includes('head -c 200000'), false)

    client.close()
    client = null
    await host1.close()
    host2 = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh', config })
    const restored = await host2.connect()
    try {
      await restored.waitFor(() => restored.welcome !== null, 5000, 'restored welcome')
      assert.equal(restored.welcome.tabs[0]?.status, 'dormant')
      const attached = await restored.attach(tab.id, { cols: 80, rows: 24 })
      assert.equal(attached.truncated, true)
      assert.equal(attached.data.includes('TRUNC_END'), true)
      assert.ok(attached.data.length <= limit)
    } finally {
      restored.close()
    }
  } finally {
    client?.close()
    await host1.close().catch(() => {})
    await host2?.close().catch(() => {})
  }
})

test('create accepts a stable client tab id, rejects duplicates/invalid ids, and restores the same id', async () => {
  const stateDir = tempDir()
  const stableId = '123e4567-e89b-42d3-a456-426614174000'
  const host1 = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
  let host2
  let client
  try {
    client = await host1.connect()
    await client.waitFor(() => client.welcome !== null, 5000, 'welcome')
    const tab = await client.createTab({ cols: 80, rows: 24, tabId: stableId })
    assert.equal(tab.id, stableId)
    await client.attach(stableId, { cols: 80, rows: 24 })
    client.send({ type: 'input', tabId: stableId, data: 'echo STABLE_$((10+1))\r' })
    await client.waitForOutput(stableId, 'STABLE_11', 6000)

    // Same id again: rejected before any second PTY is spawned.
    const duplicateRid = `dup-${nonce()}`
    client.send({ type: 'create', rid: duplicateRid, tabId: stableId, cols: 80, rows: 24 })
    await client.waitFor(
      () => client.errors.some(error => error.rid === duplicateRid && error.code === 'tab_exists'),
      4000, 'tab_exists error',
    )
    // Malformed ids are rejected explicitly rather than silently replaced.
    const invalidRid = `invalid-${nonce()}`
    client.send({ type: 'create', rid: invalidRid, tabId: 'not a valid id!', cols: 80, rows: 24 })
    await client.waitFor(
      () => client.errors.some(error => error.rid === invalidRid && error.code === 'invalid_tab_id'),
      4000, 'invalid_tab_id error',
    )
    await delay(150)
    assert.deepEqual(client.tabs.map(candidate => candidate.id), [stableId])

    client.close()
    client = null
    await host1.close()
    host2 = await startHost({ stateDir, defaultShell: process.env.SHELL || '/bin/zsh' })
    const restored = await host2.connect()
    try {
      await restored.waitFor(() => restored.welcome !== null, 5000, 'restored welcome')
      assert.equal(restored.welcome.tabs.length, 1)
      assert.equal(restored.welcome.tabs[0].id, stableId)
      assert.equal(restored.welcome.tabs[0].status, 'dormant')
      const attached = await restored.attach(stableId, { cols: 80, rows: 24 })
      assert.equal(attached.tabId, stableId)
      assert.equal(attached.data.includes('STABLE_11'), true)
    } finally {
      restored.close()
    }
  } finally {
    client?.close()
    await host1.close().catch(() => {})
    await host2?.close().catch(() => {})
  }
})
