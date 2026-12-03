import { findKeyByLabel, keyScene, strokeKey, type Point } from './keyboard'

const off = Number.NEGATIVE_INFINITY
export const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}
export const glide = (a: number, b: number, t: number) => a + (b - a) * t

/** A critically damped spring solved over elapsed time, including after dropped frames. */
export class Spring {
  value = 0
  speed = 0

  step(target: number, dt: number, omega: number) {
    const delta = this.value - target
    const rate = this.speed + omega * delta
    const decay = Math.exp(-omega * dt)
    this.value = target + (delta + rate * dt) * decay
    this.speed = (this.speed - omega * rate * dt) * decay
    return this.value
  }

  clear() { this.value = this.speed = 0 }
}

export function strikeCurve(age: number) {
  if (age < 0) return { travel: 0, lift: 0, pressure: 0 }
  if (age < .088) return { travel: smooth(age / .088) * .56, lift: 8 * Math.sin(Math.PI * age / .13), pressure: 0 }
  if (age < .155) {
    const down = smooth((age - .088) / .067)
    return { travel: .56 + .44 * down, lift: 7 * (1 - down), pressure: 0 }
  }
  if (age < .218) return { travel: 1, lift: 0, pressure: 1 }
  const release = smooth((age - .218) / .17)
  return { travel: 1 - release, lift: 5 * Math.sin(release * Math.PI), pressure: 0 }
}

export interface KeyBubble {
  label: string
  x: number
  y: number
  age: number
}

export interface FeedPose {
  foodId: string
  emoji: string
  age: number
  favorite: boolean
  bonus: boolean
  stuffed: boolean
  reaction: string
}

export type HungerMood = 'full' | 'peckish' | 'starving'

export interface EmberPose {
  breathe: number
  headX: number
  headY: number
  headTilt: number
  tail: number
  lid: number
  pat: number
  cover: number
  reaches: number
  mouse: Point
  eyes: Point
  click: number
  beat: number
  strikes: [KeyPose, KeyPose]
  bubble: number
  spark: number
  keyBubbles: KeyBubble[]
  feed: FeedPose | null
  hungry: boolean
  hungerMood: HungerMood
  skinny: number
}

interface Stroke { hit: number; at: number }
interface KeyPose { hit: number; age: number; pressure: number }
interface KeyBubbleRecord { label: string; x: number; y: number; at: number }
interface FeedRecord {
  foodId: string
  emoji: string
  at: number
  favorite: boolean
  bonus: boolean
  stuffed: boolean
  reaction: string
}

const KEY_BUBBLE_LIFE = 0.78
const FEED_DURATION = 2.45

export class EmberMotion {
  private eyes = [new Spring(), new Spring()]
  private mouse = [new Spring(), new Spring()]
  private arm = new Spring()
  private head = new Spring()
  private tail = new Spring()
  private cover = new Spring()
  private skinnySpring = new Spring()
  private target: Point = [0, 0]
  private moved = off
  private clicked = off
  private touched = off
  private lastAction = 0
  private touches = 0
  private hotStreak = 0
  private bubbleAt = off
  private sparkAt = off
  private lastBeat = off
  private nextBlink = 3
  private strikes: [Stroke?, Stroke?] = []
  private lastStroke = off
  private lastHand = -1
  private pendingUntil = off
  private pendingKey: string | undefined
  private keyBubbles: KeyBubbleRecord[] = []
  private feedRecord: FeedRecord | null = null
  private hungerLevel = 85
  private clock = 0
  private sequence = 0
  private covered = false
  private touchBias = 0

  reset(covered: boolean, immediate = false) {
    this.target = [0, 0]
    this.moved = this.clicked = this.touched = this.bubbleAt = this.sparkAt = this.lastBeat = off
    this.pendingUntil = off
    this.pendingKey = undefined
    this.keyBubbles = []
    if (covered || immediate) this.feedRecord = null
    this.strikes = []
    this.lastStroke = off
    this.lastHand = -1
    this.sequence = this.touches = this.hotStreak = 0
    this.touchBias = 0
    this.lastAction = this.clock
    this.nextBlink = this.clock + 2.2 + Math.random() * 3
    this.covered = covered
    for (const axis of [...this.eyes, ...this.mouse]) axis.clear()
    this.arm.clear()
    this.head.clear()
    this.tail.clear()
    if (immediate) { this.cover.clear(); this.cover.value = Number(covered) }
  }

  direction(direction: Point) {
    if (this.covered) return
    this.target = direction
    this.lastAction = this.moved = this.clock
  }

  click() {
    if (this.covered) return
    this.clicked = this.lastAction = this.moved = this.clock
  }

  pat(x: number) {
    if (this.covered) return
    this.touches = this.clock - this.touched < 1.4 ? this.touches + 1 : 1
    this.touched = this.lastAction = this.clock
    this.touchBias = Math.max(-1, Math.min(1, (x - 166) / 48))
    if (this.touches === 3) this.ember()
  }

  setHunger(hunger: number) {
    this.hungerLevel = hunger
  }

  feed(payload: {
    foodId: string
    emoji: string
    favorite: boolean
    bonus: boolean
    stuffed: boolean
    reaction: string
  }) {
    if (this.covered) return
    this.lastAction = this.clock
    this.feedRecord = { ...payload, at: this.clock }
    this.sparkAt = this.clock + 1.32
  }

  private ember() {
    if (this.clock - this.sparkAt > 3) this.sparkAt = this.clock
  }

  beat(key?: string, full = false, overhead = false, keyEcho = false) {
    if (this.covered) return
    this.hotStreak = this.clock - this.lastBeat < .43 ? this.hotStreak + 1 : 1
    if (this.hotStreak === 7) this.ember()
    this.lastAction = this.lastBeat = this.clock
    this.pendingUntil = this.clock + .23
    if (key) {
      this.pendingKey = key
      if (keyEcho) {
        const scene = keyScene(full, overhead)
        const target = findKeyByLabel(scene, key)
        const baseX = target ? target.center[0] : 208
        const baseY = target ? target.center[1] - 4 : (overhead ? 222 : 234)
        const recentSame = this.keyBubbles.filter(b => this.clock - b.at < 0.25 && Math.abs(b.x - baseX) < 10).length
        const jitter = recentSame ? ((recentSame % 2 ? 1 : -1) * Math.min(18, recentSame * 7)) : 0
        this.keyBubbles.push({
          label: key,
          x: Math.max(96, Math.min(334, baseX + jitter)),
          y: baseY,
          at: this.clock,
        })
        if (this.keyBubbles.length > 10) this.keyBubbles.shift()
      }
    }
  }

  step(dt: number, full: boolean, overhead: boolean, bubbles: boolean): EmberPose {
    this.clock += dt
    const now = this.clock
    const pointer = !this.covered && now - this.moved < .68
    const gaze = this.eyes.map((spring, i) => spring.step(pointer ? this.target[i] : 0, dt, 26)) as Point
    const mouse = this.mouse.map((spring, i) => spring.step(pointer ? this.target[i] : 0, dt, 13)) as Point
    const reach = this.arm.step(pointer ? 1 : 0, dt, pointer ? 15 : 8.5)
    const cover = this.cover.step(Number(this.covered), dt, this.covered ? 15 : 11)
    const scene = keyScene(full, overhead)
    const matched = this.pendingKey ? findKeyByLabel(scene, this.pendingKey) : undefined
    let hand = matched ? Number(matched.center[0] >= scene.split) : this.sequence % 2
    // During continuous typing, force lively left-right hand alternation even for left-heavy words
    // or repeated Space/Backspace keys so both paws visibly drum the keyboard!
    if (this.lastHand >= 0 && hand === this.lastHand && now - this.lastStroke < 0.48) {
      hand = 1 - this.lastHand
    }
    const lastForHand = this.strikes[hand]?.at ?? off
    if (this.pendingUntil >= now && now - lastForHand >= .12 && now - this.lastStroke >= .065) {
      const side = hand ? 1 : -1
      const hitId = matched ? matched.id : strokeKey(scene, side, this.sequence).id
      this.strikes[hand] = { hit: hitId, at: now }
      this.lastStroke = now
      this.lastHand = hand
      this.sequence += 1
      this.pendingUntil = off
      this.pendingKey = undefined
      if (bubbles && now - this.bubbleAt > .82) this.bubbleAt = now
    }
    this.keyBubbles = this.covered
      ? []
      : this.keyBubbles.filter(b => now - b.at < KEY_BUBBLE_LIFE)
    const sample = (index: number): KeyPose => {
      const stroke = this.strikes[index]
      const age = stroke ? now - stroke.at : Infinity
      return { age, hit: stroke?.hit ?? -1, pressure: strikeCurve(age).pressure }
    }
    const strikes: [KeyPose, KeyPose] = [sample(0), sample(1)]
    const pressure = Math.max(strikes[0].pressure, strikes[1].pressure)
    const mouseHandTravel = strikeCurve(strikes[0].age).travel
    let blink = 0
    if (now >= this.nextBlink) {
      blink = Math.sin(Math.PI * Math.min(1, (now - this.nextBlink) / .19))
      if (now - this.nextBlink > .19) this.nextBlink = now + 2.6 + Math.random() * 3.8
    }
    const sincePat = now - this.touched
    const pat = sincePat < .72 ? smooth(sincePat / .22) : 1 - smooth((sincePat - .72) / .45)
    const worldIdle = now - this.lastAction
    const sleepy = worldIdle > 8.6 ? Math.exp(-Math.pow((worldIdle % 15 - 11.2) / 1.25, 2)) : 0
    const nod = this.head.step(pat * .95 + sleepy * .47 + .22 * pressure, dt, 13)
    const following = this.tail.step(.19 * nod + .12 * pressure + Math.sin(now * 1.4) * .05, dt, 8)
    if (this.feedRecord && (this.covered || now - this.feedRecord.at >= FEED_DURATION)) {
      this.feedRecord = null
    }
    const feed: FeedPose | null = this.feedRecord
      ? {
          foodId: this.feedRecord.foodId,
          emoji: this.feedRecord.emoji,
          age: now - this.feedRecord.at,
          favorite: this.feedRecord.favorite,
          bonus: this.feedRecord.bonus,
          stuffed: this.feedRecord.stuffed,
          reaction: this.feedRecord.reaction,
        }
      : null
    const hungerMood: HungerMood = this.hungerLevel < 35
      ? 'starving'
      : this.hungerLevel < 55
        ? 'peckish'
        : 'full'
    const targetSkinny = this.feedRecord && now - this.feedRecord.at > 0.48
      ? 0
      : this.hungerLevel >= 60
        ? 0
        : this.hungerLevel >= 35
          ? ((60 - this.hungerLevel) / 25) * 0.35
          : 0.78 + ((35 - Math.max(0, this.hungerLevel)) / 35) * 0.22
    const skinny = Math.max(0, Math.min(1.15, this.skinnySpring.step(targetSkinny, dt, 6.2)))
    const hungry = !this.covered && !feed && (
      hungerMood === 'starving'
      || (hungerMood === 'peckish' && worldIdle > 8 && ((worldIdle % 22) < 4.5))
    )
    return {
      breathe: Math.sin(now * (hungerMood === 'starving' ? 1.15 : 1.75)),
      headX: nod * (3.2 + 4.5 * this.touchBias),
      headY: -nod * 9.5,
      headTilt: nod * (-.12 + this.touchBias * .074),
      tail: following + Math.max(0, 1 - (now - this.sparkAt) / 1.15) * Math.sin(now * 24) * .17,
      lid: Math.max(blink, sleepy * .72, pat, this.covered ? 1 : cover),
      pat,
      cover,
      reaches: reach * (1 - .66 * mouseHandTravel),
      mouse,
      eyes: gaze,
      click: Math.max(0, 1 - (now - this.clicked) / .24),
      beat: pressure,
      strikes,
      bubble: bubbles ? Math.max(0, 1 - (now - this.bubbleAt) / .65) : 0,
      spark: now - this.sparkAt,
      keyBubbles: this.keyBubbles.map(b => ({ label: b.label, x: b.x, y: b.y, age: now - b.at })),
      feed,
      hungry,
      hungerMood,
      skinny,
    }
  }
}

export function practiceEmber(full: boolean, overhead: boolean, letter: string | undefined,
  age: number, covered: boolean): EmberPose {
  const scene = keyScene(full, overhead)
  const key = letter && !covered ? scene.keys.find(key => key.letter === letter) : undefined
  const pressure = key ? strikeCurve(age).pressure : 0
  const empty = { hit: -1, age: Infinity, pressure: 0 }
  const strikes: [KeyPose, KeyPose] = [empty, empty]
  if (key) strikes[Number(key.center[0] >= scene.split)] = { hit: key.id, age, pressure }
  return {
    breathe: 0, headX: 0, headY: key ? pressure * 2.4 : 0,
    headTilt: 0, tail: 0, lid: Number(covered), pat: 0, cover: Number(covered), reaches: 0,
    mouse: [0, 0], eyes: [0, 0], click: 0, beat: pressure, strikes, bubble: 0, spark: Infinity,
    keyBubbles: [],
    feed: null,
    hungry: false,
    hungerMood: 'full',
    skinny: 0,
  }
}
