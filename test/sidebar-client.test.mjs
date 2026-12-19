import test from 'node:test'
import assert from 'node:assert/strict'
import { HostControl, hostTabIdFromContentId, newHostTabId } from '../src/client/host-link.js'

const UUID = '123e4567-e89b-42d3-a456-426614174000'

test('right-sidebar contentId maps to a stable Host tab id', () => {
  assert.equal(hostTabIdFromContentId(`sidebar://snow-terminal/${UUID}`), UUID)
  // Only DSH-generated UUID content for this exact kind is accepted.
  assert.equal(hostTabIdFromContentId(`sidebar://snow-terminal/not-a-uuid`), null)
  assert.equal(hostTabIdFromContentId(`sidebar://terminal/${UUID}`), null)
  assert.equal(hostTabIdFromContentId(`dsh-resource://file/${UUID}`), null)
  assert.equal(hostTabIdFromContentId(undefined), null)
})

test('fallback Host tab ids are valid v4 UUIDs', () => {
  const first = newHostTabId()
  const second = newHostTabId()
  assert.match(first, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  assert.notEqual(first, second)
  assert.equal(hostTabIdFromContentId(`sidebar://snow-terminal/${first}`), first)
})

test('host control tracks titles from sync metadata and optimistic renames', () => {
  const link = new HostControl()
  try {
    link.noteTab({ id: UUID, title: 'Terminal 7' })
    assert.equal(link.titles.getSnapshot().get(UUID), 'Terminal 7')
    link.renameTab(UUID, '  build  ')
    assert.equal(link.titles.getSnapshot().get(UUID), 'build')
    link.renameTab(UUID, '   ')
    assert.equal(link.titles.getSnapshot().get(UUID), 'build')
  } finally {
    link.stop()
  }
})
