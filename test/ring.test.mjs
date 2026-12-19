import test from 'node:test'
import assert from 'node:assert/strict'
import { OutputRing } from '../src/server/ring.js'
import { normalizeSize, normalizeTitle, WS_PATH } from '../src/shared.js'

test('OutputRing retains an exact bounded byte tail and reports truncation', () => {
  const ring = new OutputRing(1024)
  assert.equal(ring.truncated, false)
  ring.append('a'.repeat(600))
  assert.equal(ring.bytes, 600)
  assert.equal(ring.truncated, false)
  ring.append('b'.repeat(600))
  assert.equal(ring.bytes, 1024)
  assert.equal(ring.truncated, true)
  const text = ring.toString()
  assert.equal(text.length, 1024)
  assert.match(text, /^a+b+$/)
  assert.ok(text.endsWith('b'.repeat(600)))
})

test('OutputRing aligns a dropped tail to a line break when one is nearby', () => {
  const ring = new OutputRing(1024)
  ring.append(`${'x'.repeat(400)}\n`)
  ring.append(`${'y'.repeat(800)}\n`)
  assert.equal(ring.truncated, true)
  const text = ring.toString()
  assert.ok(text.startsWith('y'))
  assert.ok(text.endsWith(`${'y'.repeat(800)}\n`))
  assert.ok(ring.bytes <= 1024)
})

test('OutputRing accepts chunks larger than the budget by keeping the tail', () => {
  const ring = new OutputRing(1024)
  ring.append(Buffer.from(`${'h'.repeat(5000)}TAIL`))
  assert.equal(ring.bytes, 1024)
  assert.ok(ring.toString().endsWith('TAIL'))
  assert.equal(ring.truncated, true)
  ring.clear()
  assert.equal(ring.bytes, 0)
  assert.equal(ring.truncated, false)
  assert.equal(ring.toString(), '')
})

test('OutputRing keeps an exactly-full non-truncated ring intact', () => {
  const ring = new OutputRing(1024)
  // 100 + 1 newline + 923 = exactly 1024 bytes; nothing may be dropped and no
  // false truncation notice may be reported.
  const input = `${'a'.repeat(100)}\n${'b'.repeat(923)}`
  ring.append(input)
  assert.equal(ring.bytes, 1024)
  assert.equal(ring.truncated, false)
  assert.equal(ring.toString(), input)
  const restored = new OutputRing(1024)
  restored.append(ring.snapshot())
  assert.equal(restored.bytes, 1024)
  assert.equal(restored.truncated, false)
  assert.equal(restored.toString(), input)
})

test('OutputRing starts trimming only when the next byte exceeds the budget', () => {
  const ring = new OutputRing(1024)
  ring.append('a'.repeat(1023))
  assert.equal(ring.truncated, false)
  ring.append('bb')
  assert.equal(ring.bytes, 1024)
  assert.equal(ring.truncated, true)
  assert.equal(ring.toString(), `${'a'.repeat(1022)}bb`)
})

test('shared size and title validators clamp and reject as documented', () => {
  assert.deepEqual(normalizeSize(undefined, undefined), { cols: 80, rows: 24 })
  assert.deepEqual(normalizeSize(1, 1), { cols: 20, rows: 3 })
  assert.deepEqual(normalizeSize(999, 999), { cols: 500, rows: 200 })
  assert.equal(normalizeSize('80', 24), null)
  assert.equal(normalizeSize(80.5, 24), null)
  assert.equal(normalizeSize(80, undefined), null)
  assert.equal(normalizeTitle('  work  '), 'work')
  assert.equal(normalizeTitle('   '), null)
  assert.equal(normalizeTitle('x'.repeat(121)), null)
  assert.equal(normalizeTitle('x'.repeat(120))?.length, 120)
  assert.equal(normalizeTitle('😀'.repeat(120))?.length, 240)
  assert.equal(WS_PATH, '/snow-terminal/ws')
})
