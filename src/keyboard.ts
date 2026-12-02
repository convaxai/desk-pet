import type { Skin } from './model'

type Key = [number, number, number]
const keys = (row: number, start: number, widths: number[]): Key[] => {
  let x = start
  return widths.map(width => {
    const key: Key = [x, row, width]
    x += width
    return key
  })
}
const units = (count: number) => Array<number>(count).fill(1)

const compact: Key[] = [
  ...keys(0, 0, [...units(13), 2, 1]),
  ...keys(1, 0, [1.5, ...units(12), 1.5, 1]),
  ...keys(2, 0, [1.75, ...units(11), 2.25, 1]),
  ...keys(3, 0, [2.25, ...units(10), 1.75, 1, 1]),
  ...keys(4, 0, [1.25, 1.25, 1.25, 6.25, 1, 1, 1, 1, 1, 1]),
]

const full: Key[] = [
  ...keys(0, 0, [1]), ...keys(0, 1.7, units(4)), ...keys(0, 6, units(4)),
  ...keys(0, 10.3, units(4)), ...keys(0, 15.5, units(3)), ...keys(0, 19, units(4)),
  ...keys(1, 0, [...units(13), 2]), ...keys(1, 15.5, units(3)), ...keys(1, 19, units(4)),
  ...keys(2, 0, [1.5, ...units(12), 1.5]), ...keys(2, 15.5, units(3)), ...keys(2, 19, units(4)),
  ...keys(3, 0, [1.75, ...units(11), 2.25]), ...keys(3, 19, units(3)),
  ...keys(4, 0, [2.25, ...units(10), 2.75]), ...keys(4, 16.5, [1]), ...keys(4, 19, units(4)),
  ...keys(5, 0, [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]),
  ...keys(5, 15.5, units(3)), ...keys(5, 19, [2, 1]),
]

const letterRows = [
  { text: 'QWERTYUIOP', start: 1.5 },
  { text: 'ASDFGHJKL', start: 1.75 },
  { text: 'ZXCVBNM', start: 2.25 },
]

export function letterForKey(x: number, row: number, full: boolean): string | undefined {
  const binding = letterRows[row - (full ? 2 : 1)]
  if (!binding) return
  const index = x - binding.start
  if (Number.isInteger(index) && index >= 0) return binding.text[index]
}

const labelRows: { offset: number; start: number; items: string[] }[] = [
  { offset: 0, start: 0, items: ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='] },
  { offset: 1, start: 1.5, items: ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'] },
  { offset: 2, start: 1.75, items: ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'"] },
  { offset: 3, start: 2.25, items: ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/'] },
]

export function labelForKey(x: number, row: number, full: boolean): string | undefined {
  const base = full ? 1 : 0
  if (full && row === 0 && x === 0) return 'Esc'
  const rel = row - base
  if (rel === 0 && x === 13) return '⌫'
  if (rel === 1 && x === 0) return '⇥'
  if (rel === 2 && x === 12.75) return '↵'
  if (rel === 3 && x === (full ? 16.5 : 14)) return '↑'
  if (rel === 4) {
    if (x === 3.75) return 'Space'
    if (x === (full ? 15.5 : 13)) return '←'
    if (x === (full ? 16.5 : 14)) return '↓'
    if (x === (full ? 17.5 : 15)) return '→'
  }
  const binding = labelRows[rel]
  if (!binding) return
  const index = x - binding.start
  if (Number.isInteger(index) && index >= 0 && index < binding.items.length) return binding.items[index]
}

export function drawKeyboard(
  ctx: CanvasRenderingContext2D,
  wide: boolean,
  overhead: boolean,
  palette: Skin['palette'],
  flash: number,
  hit: number,
  letter?: string,
) {
  const all = wide ? full : compact
  const width = wide ? 275 : 207
  const height = overhead ? 73 : 59
  const rows = wide ? 6 : 5
  const unitW = (width - 16) / (wide ? 23 : 16)
  const unitH = (height - 13) / rows
  ctx.save()
  ctx.translate((360 - width) / 2 + 19, overhead ? 209 : 222)
  ctx.lineWidth = 2
  ctx.strokeStyle = palette.ink
  ctx.fillStyle = '#493e5d'
  ctx.beginPath()
  ctx.roundRect(0, 7, width, height, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#746582'
  ctx.beginPath()
  ctx.roundRect(0, 0, width, height, 11)
  ctx.fill()
  ctx.stroke()
  const columns = wide ? 23 : 16
  all.forEach(([x, row, w], index) => {
    const active = letter ? letterForKey(x, row, wide) === letter : index === hit % all.length
    // 180° rotated to face the pet sitting behind the desk: spacebar row at top, numpad on viewer's left
    const x0 = 8 + (columns - x - w) * unitW
    const y0 = 6 + (rows - 1 - row) * unitH + (active ? flash * 1.7 : 0)
    ctx.fillStyle = palette.ink
    ctx.beginPath()
    ctx.roundRect(x0, y0 + 1.6, w * unitW - 1.65, unitH - 1.65, 2.2)
    ctx.fill()
    ctx.fillStyle = row === 0 || x > (wide ? 14 : 14.5) ? palette.key : '#fff2de'
    ctx.beginPath()
    ctx.roundRect(x0, y0, w * unitW - 1.65, unitH - 1.65, 2.2)
    ctx.fill()
    if (active && flash > 0.03) {
      ctx.globalAlpha = flash
      ctx.fillStyle = palette.accent
      ctx.fill()
      ctx.globalAlpha = 1
    }
    if (active && letter) {
      ctx.font = 'bold 6.5px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = palette.ink
      ctx.fillText(letter, x0 + (unitW - 1.65) / 2, y0 + (unitH - 1.65) / 2 + 0.2)
    } else if (w < 1.3) {
      ctx.fillStyle = '#63577566'
      ctx.fillRect(x0 + 2.1, y0 + Math.max(1, unitH / 2 - 1.1), Math.max(1, unitW / 5), 0.8)
    }
  })
  ctx.restore()
}

export type Point = [number, number]
export interface ContactKey {
  id: number
  letter: string | undefined
  label: string | undefined
  center: Point
  corners: [Point, Point, Point, Point]
  accent: boolean
  row: number
}

export interface KeyScene {
  board: [Point, Point, Point, Point]
  keys: ContactKey[]
  split: number
  home: [Point, Point]
}

function projectKeyScene(wide: boolean, overhead: boolean): KeyScene {
  const all = wide ? full : compact
  const width = wide ? 245 : 204
  const height = overhead ? 83 : 66
  const columns = wide ? 23 : 16
  const rows = wide ? 6 : 5
  const top = overhead ? 200 : 214
  const shear = overhead ? 6 : 13
  // Pet sits facing the viewer: keyboard is on viewer's right (pet's left-center)
  // and rotated 180° to face the pet — spacebar row near the pet's belly (top),
  // function/number row toward the viewer (bottom), numpad on viewer's left near the mouse.
  const project = (x: number, y: number): Point => {
    const sx = 1 - x
    const sy = 1 - y
    return [
      209 + (sx - 0.5) * width * (0.92 + 0.08 * sy) + shear * (sy - 0.5),
      top + height * sy - 0.045 * (sx - 0.5) * width,
    ]
  }
  const keycaps = all.map(([x, row, w], id): ContactKey => {
    const left = 0.035 + 0.93 * x / columns
    const right = 0.035 + 0.93 * (x + w) / columns - 0.009
    const back = 0.09 + 0.84 * row / rows
    const front = 0.09 + 0.84 * (row + 1) / rows - 0.023
    return {
      id, row,
      letter: letterForKey(x, row, wide),
      label: labelForKey(x, row, wide),
      center: project((left + right) / 2, (back + front) / 2),
      corners: [project(right, front), project(left, front), project(left, back), project(right, back)],
      accent: w > 1.7 || x > (wide ? 14.5 : 14),
    }
  })
  const letters = keycaps.filter(key => key.letter).map(key => key.center[0])
  return {
    split: (Math.min(...letters) + Math.max(...letters)) / 2,
    board: [project(1, 1), project(0, 1), project(0, 0), project(1, 0)],
    keys: keycaps,
    // home[0] is viewer's left (pet's right paw), home[1] is viewer's right (pet's left paw)
    home: [project(0.7, 0.20), project(0.36, 0.18)],
  }
}

const projected = [
  projectKeyScene(false, false), projectKeyScene(false, true),
  projectKeyScene(true, false), projectKeyScene(true, true),
]

export function keyScene(wide: boolean, overhead: boolean) {
  return projected[2 * Number(wide) + Number(overhead)]
}

export function strokeKey(scene: KeyScene, side: -1 | 1, sequence: number): ContactKey {
  const candidates = scene.keys.filter(key => key.letter &&
    (side < 0 ? key.center[0] < scene.split : key.center[0] >= scene.split))
  return candidates[(sequence * 7 + 3) % candidates.length]
}

export function findKeyByLabel(scene: KeyScene, label: string): ContactKey | undefined {
  const exact = scene.keys.find(key => key.label === label || key.letter === label)
  if (exact) return exact
  // On 65% compact layout, Esc shares the top-left (`) keycap.
  if (label === 'Esc') return scene.keys.find(key => key.label === '`')
  return undefined
}
