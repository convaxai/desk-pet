import assert from 'node:assert/strict'
import test from 'node:test'
import { findKeyByLabel, keyScene, letterForKey } from '../src/keyboard.ts'

for (const full of [false, true]) {
  test(`practice keys align on the ${full ? '108' : '65%'} layout`, () => {
    const rows = [
      [1.5, 'QWERTYUIOP'],
      [1.75, 'ASDFGHJKL'],
      [2.25, 'ZXCVBNM'],
    ]
    rows.forEach(([start, letters], i) => {
      const row = i + (full ? 2 : 1)
      assert.equal(letterForKey(0, row, full), undefined)
      for (let j = 0; j < letters.length; j++) {
        assert.equal(letterForKey(start + j, row, full), letters[j])
      }
      assert.equal(letterForKey(start + letters.length, row, full), undefined)
    })
    assert.equal(letterForKey(1.5, 0, full), undefined)
  })

  test(`keycap labels resolve common keys on the ${full ? '108' : '65%'} layout`, () => {
    const scene = keyScene(full, false)
    for (const key of ['A', 'W', 'S', 'D', '1', '0', 'Space', '↵', '⌫', '⇥', 'Esc', '←', '→', '↑', '↓']) {
      assert.ok(findKeyByLabel(scene, key), `missing key ${key}`)
    }
  })
}
