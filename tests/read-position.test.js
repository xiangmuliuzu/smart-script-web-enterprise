import test from 'node:test'
import assert from 'node:assert/strict'
import { applyScrollRatio, loadReadPosition, saveReadPosition, scrollRatioOf } from '../src/utils/readPosition.js'

const storage = new Map()
globalThis.localStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key)
}

test('read position round-trips per chapter and survives reopening', () => {
  storage.clear()
  assert.equal(loadReadPosition(101), 0)
  assert.equal(loadReadPosition(null), 0)
  saveReadPosition(101, 0.42)
  saveReadPosition(102, 0.9)
  assert.equal(loadReadPosition(101), 0.42)
  assert.equal(loadReadPosition('102'), 0.9)
  saveReadPosition(101, 1.8)
  assert.equal(loadReadPosition(101), 1)
  saveReadPosition(101, -1)
  assert.equal(loadReadPosition(101), 0)
  storage.set('readpos:v1:103', 'not-json')
  assert.equal(loadReadPosition(103), 0)
})

test('scroll ratio helpers convert between pixels and proportions', () => {
  const el = { scrollHeight: 1000, clientHeight: 200, scrollTop: 400 }
  assert.equal(scrollRatioOf(el), 0.5)
  assert.equal(scrollRatioOf(null), 0)
  assert.equal(scrollRatioOf({ scrollHeight: 200, clientHeight: 200, scrollTop: 0 }), 0)
  applyScrollRatio(el, 0.25)
  assert.equal(el.scrollTop, 200)
  applyScrollRatio(el, 0)
  assert.equal(el.scrollTop, 200)
})
