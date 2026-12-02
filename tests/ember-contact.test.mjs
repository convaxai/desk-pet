import assert from 'node:assert/strict'
import test from 'node:test'
import { armRig, shoulderFor } from '../src/arm-rig.ts'
import { keyScene, strokeKey } from '../src/keyboard.ts'

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const shoulders = [[143,173],[227,173]]

for (const full of [false,true]) {
  for (const overhead of [false,true]) {
    test(`keycap contact at ${full ? '108' : '65%'} / ${overhead ? 'overhead' : 'front'}`, () => {
      const scene = keyScene(full, overhead)
      assert.equal(scene.keys.length, full ? 108 : 68)
      const letters = scene.keys.filter(key => key.letter)
      assert.equal(new Set(letters.map(key => key.letter)).size, 26)
      for (const cap of letters) {
        const side = cap.center[0] >= scene.split ? 1 : -1
        const from = shoulderFor(Number(side > 0),full,1)
        const contact = [cap.center[0], cap.center[1] + 1.7]
        const rig = armRig(from, contact, side)
        assert.ok(distance(rig.tip,contact) < .001, cap.letter)
        assert.ok(Math.abs(distance(from,rig.elbow)-55)<.001)
        assert.ok(Math.abs(distance(rig.elbow,rig.wrist)-52)<.001)
      }
      for (let n=0;n<40;n++) {
        assert.ok(strokeKey(scene,-1,n).center[0]<scene.split)
        assert.ok(strokeKey(scene,1,n).center[0]>=scene.split)
      }
    })
  }
}

test('pet right paw (viewer left) can land on the mouse at the four pad limits', () => {
  for (const x of [51,75]) {
    for (const y of [221,249]) {
      const tip = [x,y]
      const rig = armRig(shoulders[0],tip,-1)
      assert.ok(distance(rig.tip,tip)<.001)
    }
  }
})
