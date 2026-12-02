import type { Point } from './keyboard'

export function blend(a: Point, b: Point, weight: number): Point {
  return [a[0] + (b[0] - a[0]) * weight, a[1] + (b[1] - a[1]) * weight]
}

export function armRig(origin: Point, contact: Point, side: -1 | 1, upper = 55, lower = 52) {
  const dx = contact[0] - origin[0]
  const dy = contact[1] - origin[1]
  const length = Math.hypot(dx, dy)
  const ax = length > .001 ? dx / length : side
  const ay = length > .001 ? dy / length : 0
  // The target is the tip of a toe. The wrist lies behind it along the approach vector.
  const reach = Math.max(Math.abs(upper - lower) + .1, Math.min(upper + lower - .1, length - 14))
  const joint = (upper * upper - lower * lower + reach * reach) / (2 * reach)
  const bend = Math.sqrt(Math.max(0, upper * upper - joint * joint))
  const wrist: Point = [origin[0] + ax * reach, origin[1] + ay * reach]
  const elbow: Point = [
    origin[0] + ax * joint + ay * bend * side,
    origin[1] + ay * joint - ax * bend * side,
  ]
  const tip: Point = [wrist[0] + ax * 14, wrist[1] + ay * 14]
  return { elbow, wrist, tip, angle: Math.atan2(ay, ax) }
}

export function shoulderFor(index: number, full: boolean, travel: number, breathe = 0, headY = 0): Point {
  return [index ? 227 : 143 + (full ? 27 * travel : 0), 173 + breathe * 1.1 + headY * .20]
}
