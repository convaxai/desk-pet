import { blend } from './arm-rig'
import { smooth, strikeCurve, type EmberPose } from './ember-motion'
import { itemIconImage } from './item-icons'
import { keyScene, type KeyScene, type Point } from './keyboard'
import { FALLBACK_SKIN, type Skin, type SpriteTheme } from './model'

const starterSources = import.meta.glob<string>(
  './skins/nailong/*.png',
  { eager: true, import: 'default', query: '?url' },
)

const DEFAULT_FRAMES = [
  'idle', 'lower', 'tap_left', 'tap_right', 'mouse', 'happy', 'cover',
  'thin', 'thin_tap_left', 'thin_tap_right', 'thin_mouse', 'thin_happy', 'thin_cover',
  'fat', 'fat_tap_left', 'fat_tap_right', 'fat_mouse', 'fat_happy', 'fat_cover',
]
const sheets: Record<string, Record<string, HTMLImageElement>> = {}
const loading: Record<string, Promise<unknown>> = {}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function remoteFrameUrl(id: string, frame: string, version: string): string {
  const isWin = typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent)
  const base = isWin ? `http://skin.localhost/${id}/${frame}.png` : `skin://localhost/${id}/${frame}.png`
  return version ? `${base}?v=${encodeURIComponent(version)}` : base
}

function starterFrameUrl(frame: string): string | undefined {
  return starterSources[`./skins/nailong/${frame}.png`]
}

function cacheKey(skin: Skin): string {
  return `${skin.id}@${skin.remote ? skin.version : 'builtin'}`
}

async function decodeImage(url: string): Promise<HTMLImageElement | undefined> {
  try {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.src = url
    await image.decode()
    return image
  } catch {
    return undefined
  }
}

export function loadSpriteSkin(skin: Skin = FALLBACK_SKIN): Promise<unknown> {
  const key = cacheKey(skin)
  loading[key] ??= (async () => {
    const baseFrames = skin.frames?.length ? skin.frames : DEFAULT_FRAMES
    const frameNames = Array.from(new Set([
      ...baseFrames,
      'lower', 'mouse', 'thin', 'fat',
      'thin_tap_left', 'thin_tap_right', 'thin_mouse', 'thin_happy', 'thin_cover',
      'fat_tap_left', 'fat_tap_right', 'fat_mouse', 'fat_happy', 'fat_cover',
    ]))
    const loaded: Record<string, HTMLImageElement> = {}
    await Promise.all(frameNames.map(async frame => {
      let url: string | undefined
      if (skin.remote && isTauriRuntime()) {
        url = remoteFrameUrl(skin.id, frame, skin.version)
      } else if (skin.id === 'nailong') {
        url = starterFrameUrl(frame)
      } else if (!isTauriRuntime()) {
        url = `/skins/${skin.id}/${frame}.png`
      }
      if (!url) return
      const img = await decodeImage(url)
      if (img) loaded[frame] = img
    }))
    if (!loaded.idle && skin.id === 'nailong') {
      await Promise.all(DEFAULT_FRAMES.map(async frame => {
        const url = starterFrameUrl(frame)
        if (!url) return
        const img = await decodeImage(url)
        if (img) loaded[frame] = img
      }))
    }
    if (loaded.idle) {
      sheets[key] = loaded
    } else {
      delete loading[key]
    }
  })()
  return loading[key]
}

function resolveTheme(skin: Skin): SpriteTheme {
  return skin.theme ?? FALLBACK_SKIN.theme!
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  fill: string | CanvasGradient) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function shade(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  alpha: number, rgb: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, ry / rx)
  const shadow = ctx.createRadialGradient(0, 0, rx * .08, 0, 0, rx)
  shadow.addColorStop(0, `rgba(${rgb},${alpha})`)
  shadow.addColorStop(.55, `rgba(${rgb},${alpha * .45})`)
  shadow.addColorStop(1, `rgba(${rgb},0)`)
  oval(ctx, 0, 0, rx, rx, shadow)
  ctx.restore()
}

function ramp(ctx: CanvasRenderingContext2D, y1: number, y2: number, a: string, b: string) {
  const result = ctx.createLinearGradient(0, y1, 1, y2)
  result.addColorStop(0, a)
  result.addColorStop(1, b)
  return result
}

function quad(ctx: CanvasRenderingContext2D, corners: Point[], fill: string | CanvasGradient, lift = 0) {
  ctx.beginPath()
  for (let i = 0; i < corners.length; i++) {
    const prev = corners[(i + corners.length - 1) % corners.length]
    const point = corners[i]
    const next = corners[(i + 1) % corners.length]
    const before = blend(point, prev, .13)
    const after = blend(point, next, .13)
    if (!i) ctx.moveTo(before[0], before[1] + lift)
    else ctx.lineTo(before[0], before[1] + lift)
    ctx.quadraticCurveTo(point[0], point[1] + lift, after[0], after[1] + lift)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function drawBoard(ctx: CanvasRenderingContext2D, board: KeyScene, pose: EmberPose,
  theme: SpriteTheme, letter?: string) {
  const floor = board.board[3][1]
  shade(ctx, 210, floor + 5, 132, 16, .42, theme.shadowRgb)
  quad(ctx, board.board, theme.boardSide, 4.8)
  quad(ctx, board.board, ramp(ctx, floor - 67, floor, theme.boardTop[0], theme.boardTop[1]))
  for (const key of board.keys) {
    const stroke = pose.strikes.find(s => s.hit === key.id && (s.pressure > 0 || letter !== undefined))
    const active = stroke !== undefined
    const down = (stroke?.pressure ?? 0) * 1.7
    quad(ctx, key.corners, theme.keySide, 2.45)
    const y = key.center[1]
    const pair = active ? theme.keyActive : key.accent ? theme.keyAccent : theme.keyBase
    quad(ctx, key.corners, ramp(ctx, y - 6, y + 7, pair[0], pair[1]), down)
    if (active && letter) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '700 8px system-ui'
      ctx.fillStyle = theme.keyLetter
      ctx.fillText(letter, key.center[0], y + down)
    } else if (!key.accent) {
      ctx.fillStyle = theme.keyDash
      ctx.fillRect(key.center[0] - 1.2, y - .75 + down, 2.4, .65)
    }
  }
}

function mouseProp(ctx: CanvasRenderingContext2D, pose: EmberPose, overhead: boolean, theme: SpriteTheme) {
  const lift = overhead ? -9 : 0
  const pad: Point[] = [[29, 208 + lift], [86, 205 + lift], [93, 274 + lift], [25, 274 + lift]]
  shade(ctx, 58, 274 + lift, 40, 13, .40, theme.shadowRgb)
  quad(ctx, pad, theme.padSide, 2.2)
  quad(ctx, pad, ramp(ctx, 204 + lift, 275 + lift, theme.padTop[0], theme.padTop[1]))
  ctx.save()
  quad(ctx, pad, '#00000000')
  ctx.clip()
  ctx.strokeStyle = theme.padStripe
  ctx.lineWidth = .5
  for (let y = 207 + lift; y < 274 + lift; y += 2.6) {
    ctx.beginPath()
    ctx.moveTo(25, y + 2.5)
    ctx.lineTo(93, y)
    ctx.stroke()
  }
  ctx.restore()

  const x = 59 + pose.mouse[0] * 12
  const y = 239 + lift + pose.mouse[1] * 14
  shade(ctx, x - 2, y + 10, 17, 7, .58, theme.shadowRgb)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(.16 + pose.mouse[0] * .13)
  oval(ctx, 0, 1.8, 9.5, 12.4, theme.mouseSide)
  oval(ctx, 0, -.4, 9.2, 12, ramp(ctx, -12, 13, theme.mouseTop[0], theme.mouseTop[1]))
  ctx.strokeStyle = theme.mouseLine
  ctx.lineWidth = .65
  ctx.beginPath()
  ctx.moveTo(-8.3, 2.9)
  ctx.quadraticCurveTo(0, 1.2, 8.3, 2.9)
  ctx.moveTo(0, 10)
  ctx.lineTo(0, 2)
  ctx.stroke()
  oval(ctx, 0, 5.7, 1.4, 2.7, pose.click > .2 ? theme.wheelClick : theme.wheelIdle)
  ctx.restore()
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, size * .35)
  ctx.bezierCurveTo(-size, -size * .35, -size * .85, -size * 1.15, 0, -size * .45)
  ctx.bezierCurveTo(size * .85, -size * 1.15, size, -size * .35, 0, size * .35)
  ctx.fill()
  ctx.restore()
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -size)
  ctx.quadraticCurveTo(size * .22, -size * .22, size, 0)
  ctx.quadraticCurveTo(size * .22, size * .22, 0, size)
  ctx.quadraticCurveTo(-size * .22, size * .22, -size, 0)
  ctx.quadraticCurveTo(-size * .22, -size * .22, 0, -size)
  ctx.fill()
  ctx.restore()
}

let bubbleCounter = 0
let lastBubbleUp = false

function signals(ctx: CanvasRenderingContext2D, pose: EmberPose, theme: SpriteTheme) {
  const up = pose.bubble > .82
  if (up && !lastBubbleUp) bubbleCounter += 1
  lastBubbleUp = up

  ctx.save()
  if (pose.bubble > .005 && theme.phrases.length > 0 && !pose.feed) {
    const text = theme.phrases[bubbleCounter % theme.phrases.length]
    ctx.globalAlpha = smooth(pose.bubble / .21)
    ctx.font = '600 11px system-ui'
    const width = Math.max(54, ctx.measureText(text).width + 20)
    const bx = Math.min(352 - width, 260)
    ctx.fillStyle = theme.bubbleBg
    ctx.beginPath()
    ctx.roundRect(bx, 40, width, 24, 12)
    ctx.fill()
    ctx.fillStyle = theme.bubbleText
    ctx.textAlign = 'center'
    ctx.fillText(text, bx + width / 2, 55.5)
  }
  const t = pose.spark
  if (t >= 0 && t < 1.25) {
    ctx.globalAlpha = Math.min(1, (1.25 - t) * 2.2)
    const offsets: [number, number, number][] = [
      [262, 80, 9.0], [286, 62, 7.8], [270, 46, 6.6], [298, 78, 6.0],
    ]
    for (let i = 0; i < offsets.length; i++) {
      const flight = Math.max(0, t - i * .055)
      if (flight === 0) continue
      const [bx, by, size] = offsets[i]
      const x = bx + flight * (22 + i * 6) + Math.sin(flight * 7 + i * 2) * 3
      const y = by - flight * (34 + i * 6)
      const color = theme.sparkColors[i % 2]
      if (theme.sparkKind === 'hearts') heart(ctx, x, y, size, color)
      else sparkle(ctx, x, y, size, color)
    }
  }
  ctx.restore()
}

type FrameKey =
  | 'idle' | 'tap_left' | 'tap_right' | 'happy' | 'cover' | 'mouse' | 'eat'
  | 'thin' | 'thin_tap_left' | 'thin_tap_right' | 'thin_mouse' | 'thin_happy' | 'thin_cover'
  | 'fat' | 'fat_tap_left' | 'fat_tap_right' | 'fat_mouse' | 'fat_happy' | 'fat_cover'

function isFullBodyFrame(key: FrameKey): boolean {
  return key.startsWith('thin') || key.startsWith('fat')
}

function resolveBodyAction(
  pose: EmberPose,
  frames: Record<string, HTMLImageElement>,
  action: 'idle' | 'tap_left' | 'tap_right' | 'mouse' | 'happy' | 'cover',
): { key: FrameKey; fullBody: boolean; dedicated: boolean } {
  if (pose.bodyShape === 'thin' && frames.thin) {
    if (action === 'idle') return { key: 'thin', fullBody: true, dedicated: true }
    const variant = `thin_${action}` as FrameKey
    if (frames[variant]) return { key: variant, fullBody: true, dedicated: true }
    if (action === 'cover' && frames.cover) return { key: 'cover', fullBody: false, dedicated: true }
    // Never snap back to normal body weight when typing / moving mouse while skinny!
    return { key: 'thin', fullBody: true, dedicated: false }
  }
  if (pose.bodyShape === 'fat' && frames.fat) {
    if (action === 'idle') return { key: 'fat', fullBody: true, dedicated: true }
    const variant = `fat_${action}` as FrameKey
    if (frames[variant]) return { key: variant, fullBody: true, dedicated: true }
    if (action === 'cover' && frames.cover) return { key: 'cover', fullBody: false, dedicated: true }
    // Never snap back to normal body weight when typing / moving mouse while fat!
    return { key: 'fat', fullBody: true, dedicated: false }
  }
  return {
    key: (frames[action] ? action : 'idle') as FrameKey,
    fullBody: false,
    dedicated: Boolean(frames[action]),
  }
}

function selectPoseFrame(pose: EmberPose, frames: Record<string, HTMLImageElement>): {
  key: FrameKey; fullBody: boolean; squashX: number; squashY: number; shiftX: number; shiftY: number; tilt: number
} {
  const hasEatFrame = Boolean(frames.eat)
  if (pose.cover > 0.32) {
    const ease = smooth(pose.cover)
    const pick = resolveBodyAction(pose, frames, 'cover')
    return {
      key: pick.key,
      fullBody: pick.fullBody,
      squashX: 1 + (1 - ease) * 0.02,
      squashY: 1 - (1 - ease) * 0.02 + pose.breathe * 0.01,
      shiftX: 0,
      shiftY: pose.breathe * 0.8,
      tilt: 0,
    }
  }

  if (pose.feed) {
    const { age, stuffed } = pose.feed
    const idlePick = resolveBodyAction(pose, frames, 'idle')
    const happyPick = resolveBodyAction(pose, frames, 'happy')
    if (age < 0.46) {
      const p = smooth(age / 0.46)
      return {
        key: idlePick.key,
        fullBody: idlePick.fullBody,
        squashX: 1 - 0.02 * p,
        squashY: 1 + 0.03 * p,
        shiftX: 4 * p,
        shiftY: -3.5 * p,
        tilt: 0.055 * p,
      }
    }
    if (age < 1.38) {
      const t = age - 0.46
      const chew = Math.sin(t * 26)
      const chewAbs = Math.abs(chew)
      const key = hasEatFrame && pose.bodyShape === 'normal'
        ? 'eat'
        : chew > 0.15 ? happyPick.key : idlePick.key
      return {
        key,
        fullBody: isFullBodyFrame(key),
        squashX: 1 + 0.058 * chewAbs,
        squashY: 1 - 0.05 * chewAbs,
        shiftX: Math.sin(t * 13) * 2.4,
        shiftY: 2.2 * chewAbs,
        tilt: Math.sin(t * 13) * 0.042,
      }
    }
    const p = smooth((age - 1.38) / 0.35)
    if (stuffed) {
      const burp = Math.sin(Math.min(1, (age - 1.38) / 0.45) * Math.PI)
      return {
        key: idlePick.key,
        fullBody: idlePick.fullBody,
        squashX: 1 + 0.04 * p + 0.02 * burp,
        squashY: 1 - 0.03 * p - 0.015 * burp,
        shiftX: 0,
        shiftY: 2.5 * p - 2.0 * burp,
        tilt: -0.04 * p,
      }
    }
    const hop = Math.sin(Math.min(1, (age - 1.38) / 0.42) * Math.PI)
    return {
      key: happyPick.key,
      fullBody: happyPick.fullBody,
      squashX: 1 - 0.03 * hop + 0.025 * p,
      squashY: 1 + 0.045 * hop - 0.015 * p,
      shiftX: 0,
      shiftY: -7.5 * hop - 1.5 * p,
      tilt: Math.sin((age - 1.38) * 10) * 0.035,
    }
  }

  // Only show happy smile on an explicit head pat (never on idle blink or drowsy nod).
  if (pose.pat > 0.22) {
    const bounce = smooth(pose.pat)
    const pick = resolveBodyAction(pose, frames, 'happy')
    return {
      key: pick.key,
      fullBody: pick.fullBody,
      squashX: 1 + bounce * 0.035,
      squashY: 1 - bounce * 0.022 + pose.breathe * 0.01,
      shiftX: pose.headX * 0.35,
      shiftY: -bounce * 4.2,
      tilt: pose.headTilt * 0.45,
    }
  }

  const [leftStrike, rightStrike] = pose.strikes
  const leftAge = leftStrike.age
  const rightAge = rightStrike.age
  const leftActive = leftAge >= 0 && leftAge < 0.28
  const rightActive = rightAge >= 0 && rightAge < 0.28

  if (leftActive || rightActive) {
    const useLeft = leftActive && (!rightActive || leftAge <= rightAge)
    const age = useLeft ? leftAge : rightAge
    const curve = strikeCurve(age)
    const tapPick = resolveBodyAction(pose, frames, useLeft ? 'tap_left' : 'tap_right')
    const idlePick = resolveBodyAction(pose, frames, 'idle')
    if (age < 0.155) {
      // Extra lively alternating drum bounce when using full-body thin/fat base frame without dedicated arm-lift frame
      const amp = tapPick.dedicated ? 1 : 1.75
      return {
        key: tapPick.key,
        fullBody: tapPick.fullBody,
        squashX: 1 - 0.018 * amp,
        squashY: 1 + 0.028 * amp,
        shiftX: (useLeft ? -3.4 : 3.4) * amp,
        shiftY: -2.8 * amp * Math.sin(Math.PI * age / 0.155),
        tilt: (useLeft ? -0.038 : 0.038) * amp,
      }
    }
    const press = curve.pressure
    return {
      key: idlePick.key,
      fullBody: idlePick.fullBody,
      squashX: 1 + press * 0.035,
      squashY: 1 - press * 0.04,
      shiftX: useLeft ? -2.2 * press : 2.2 * press,
      shiftY: 3.0 * press,
      tilt: useLeft ? -0.026 * press : 0.026 * press,
    }
  }

  // Unified mouse-arm reach & smooth left body glide across all skins and all body shapes!
  if (pose.reaches > 0.01) {
    const r = smooth(pose.reaches)
    const press = pose.click
    const mousePick = resolveBodyAction(pose, frames, 'mouse')
    const idlePick = resolveBodyAction(pose, frames, 'idle')
    const activePick = r > 0.18 ? mousePick : idlePick
    return {
      key: activePick.key,
      fullBody: activePick.fullBody,
      squashX: 1 + press * 0.03 - pose.breathe * 0.006,
      squashY: 1 - press * 0.035 + pose.breathe * 0.01,
      shiftX: -24 * r + pose.mouse[0] * 12 * r,
      shiftY: 6.5 * r + pose.mouse[1] * 5 * r + press * 3.0 - pose.breathe * 0.7 * (1 - r),
      tilt: (-0.07 + pose.mouse[0] * 0.045) * r,
    }
  }

  // Real re-drawn skinny artwork when hungry/starving.
  if (pose.bodyShape === 'thin' && frames.thin) {
    const sigh = pose.breathe
    return {
      key: 'thin',
      fullBody: true,
      squashX: 1 - sigh * 0.012,
      squashY: 1 + sigh * 0.016,
      shiftX: pose.eyes[0] * 1.4,
      shiftY: 3 - sigh * 1.2,
      tilt: -0.03 + sigh * 0.012,
    }
  }

  // Real re-drawn chubby/overfed artwork when fat.
  if (pose.bodyShape === 'fat' && frames.fat) {
    const puff = pose.breathe
    return {
      key: 'fat',
      fullBody: true,
      squashX: 1 + puff * 0.014,
      squashY: 1 - puff * 0.01,
      shiftX: pose.eyes[0] * 1.6,
      shiftY: 2 - puff * 0.8,
      tilt: pose.eyes[0] * 0.012,
    }
  }

  return {
    key: 'idle',
    fullBody: false,
    squashX: 1 - pose.breathe * 0.008,
    squashY: 1 + pose.breathe * 0.012,
    shiftX: pose.eyes[0] * 2.2,
    shiftY: -pose.breathe * 1.0,
    tilt: pose.eyes[0] * 0.015,
  }
}

export function drawKeyBubbles(ctx: CanvasRenderingContext2D, pose: EmberPose) {
  if (!pose.keyBubbles.length || pose.cover > 0.35) return
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const bubble of pose.keyBubbles) {
    const life = 0.78
    if (bubble.age < 0 || bubble.age >= life) continue
    const p = bubble.age / life
    const pop = bubble.age < 0.08
      ? 0.52 + 0.62 * smooth(bubble.age / 0.08)
      : bubble.age < 0.16
        ? 1.14 - 0.14 * smooth((bubble.age - 0.08) / 0.08)
        : 1
    const alpha = bubble.age < 0.05
      ? bubble.age / 0.05
      : bubble.age > 0.50
        ? Math.max(0, 1 - (bubble.age - 0.50) / 0.28)
        : 1
    const rise = Math.pow(p, 0.65) * 58
    const w = bubble.label.length > 1 ? Math.max(28, bubble.label.length * 6.8 + 12) : 23
    const h = 21
    const cx = bubble.x
    const cy = bubble.y - rise

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx, cy)
    ctx.scale(pop, pop)

    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)'
    ctx.beginPath()
    ctx.roundRect(-w / 2 + 1, -h / 2 + 5.5, w, h, 6)
    ctx.fill()

    const wall = ctx.createLinearGradient(0, -h / 2, 0, h / 2 + 3.5)
    wall.addColorStop(0, '#cbd5e1')
    wall.addColorStop(1, '#94a3b8')
    ctx.fillStyle = wall
    ctx.beginPath()
    ctx.roundRect(-w / 2, -h / 2 + 3.2, w, h, 5.5)
    ctx.fill()

    const face = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
    face.addColorStop(0, '#ffffff')
    face.addColorStop(1, '#eef2f6')
    ctx.fillStyle = face
    ctx.strokeStyle = '#cbd5e1'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(-w / 2, -h / 2, w, h, 5.5)
    ctx.fill()
    ctx.stroke()

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(-w / 2 + 4.5, -h / 2 + 1.2)
    ctx.lineTo(w / 2 - 4.5, -h / 2 + 1.2)
    ctx.stroke()

    ctx.fillStyle = '#1e293b'
    ctx.font = bubble.label.length > 2
      ? '800 9.5px system-ui, -apple-system, sans-serif'
      : '800 11.5px system-ui, -apple-system, sans-serif'
    ctx.fillText(bubble.label, 0, 0.5)
    ctx.restore()
  }
  ctx.restore()
}

export function drawPrivacyShield(ctx: CanvasRenderingContext2D, board: KeyScene, pose: EmberPose) {
  if (pose.cover <= 0.45) return
  const alpha = smooth((pose.cover - 0.45) / 0.35)
  const cx = (board.board[0][0] + board.board[2][0]) / 2
  const cy = (board.board[0][1] + board.board[2][1]) / 2 + 2
  const w = 166
  const h = 24
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = 'rgba(22, 18, 30, 0.88)'
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.48)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 12)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fef3c7'
  ctx.font = '600 10.5px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('🔒 密码输入中 · 已隐藏按键', cx, cy + 0.5)
  ctx.restore()
}

export function drawFeedOverlay(
  ctx: CanvasRenderingContext2D,
  pose: EmberPose,
  theme: SpriteTheme = FALLBACK_SKIN.theme!,
  time = 0,
) {
  if (pose.cover > 0.35) return
  ctx.save()

  if (pose.feed) {
    const { age, emoji, foodId, favorite, bonus, stuffed, reaction } = pose.feed

    // Stage 1: Parabolic toss from right into pet's mouth
    if (age < 0.56) {
      const flyT = Math.min(1, age / 0.46)
      const ease = smooth(flyT)
      const sx = 304
      const sy = 50
      const ex = 186
      const ey = 132
      const fx = sx + (ex - sx) * ease
      const arc = Math.sin(flyT * Math.PI) * 56
      const fy = sy + (ey - sy) * ease - arc
      const shrink = age > 0.46 ? Math.max(0, 1 - (age - 0.46) / 0.1) : 1
      const scale = (0.78 + 0.45 * Math.sin(flyT * Math.PI * 0.7)) * shrink
      const spin = (1 - ease) * 1.15

      ctx.globalAlpha = 0.25 * shrink
      oval(ctx, fx, fy + 16, 11 * scale, 4 * scale, 'rgba(15,23,42,0.7)')

      ctx.save()
      ctx.globalAlpha = shrink
      ctx.translate(fx, fy)
      ctx.rotate(spin)
      ctx.scale(scale, scale)
      const iconImg = itemIconImage(foodId)
      if (iconImg) {
        ctx.drawImage(iconImg, -20, -20, 40, 40)
      } else {
        ctx.font = '26px "Apple Color Emoji", "Segoe UI Emoji", system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(emoji, 0, 0)
      }
      ctx.restore()
    }

    // Stage 2: Flying crumbs & cute chew bubble
    if (age >= 0.45 && age < 1.38) {
      const t = age - 0.45
      if (t < 0.55) {
        const p = t / 0.55
        ctx.globalAlpha = Math.max(0, 1 - p)
        const crumbs: [number, number, number][] = [
          [-26, -18, 2.8], [28, -14, 2.5], [-18, -30, 2.2],
          [22, -28, 2.6], [-32, 4, 2.1], [34, 6, 2.3],
        ]
        for (let i = 0; i < crumbs.length; i++) {
          const [vx, vy, r] = crumbs[i]
          const cx = 186 + vx * p
          const cy = 130 + vy * p + 22 * p * p
          oval(ctx, cx, cy, r, r, i % 2 ? '#fde047' : '#fb923c')
        }
      }

      const chewText = '啊呜！'
      const alpha = t < 0.1 ? t / 0.1 : t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.2) : 1
      ctx.globalAlpha = alpha
      ctx.font = '700 11px system-ui'
      const w = Math.max(54, ctx.measureText(chewText).width + 18)
      const bx = 250
      const by = 60 - Math.sin(t * 14) * 2
      ctx.fillStyle = theme.bubbleBg
      ctx.beginPath()
      ctx.roundRect(bx, by, w, 23, 11.5)
      ctx.fill()
      ctx.fillStyle = theme.bubbleText
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(chewText, bx + w / 2, by + 12)
    }

    // Stage 3: Satisfied celebration reaction + hearts/stars
    if (age >= 1.32) {
      const t = age - 1.32
      const alpha = t < 0.12 ? t / 0.12 : t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.28) : 1
      const label = !stuffed && (favorite || bonus) ? `★ ${reaction}` : reaction
      ctx.globalAlpha = alpha
      ctx.font = '700 11px system-ui'
      const w = Math.max(66, ctx.measureText(label).width + 20)
      const bx = Math.min(350 - w, 238)
      const by = 42 - Math.min(8, t * 14)
      ctx.fillStyle = stuffed ? 'rgba(42, 26, 36, 0.92)' : theme.bubbleBg
      ctx.strokeStyle = !stuffed && (favorite || bonus) ? '#fde047' : 'rgba(255,255,255,0.18)'
      ctx.lineWidth = 1.1
      ctx.beginPath()
      ctx.roundRect(bx, by, w, 24, 12)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = stuffed ? '#fda4af' : theme.bubbleText
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, bx + w / 2, by + 12.5)

      if (!stuffed && t < 1.0) {
        ctx.globalAlpha = Math.min(1, (1.0 - t) * 2.2)
        const count = favorite || bonus ? 6 : 3
        for (let i = 0; i < count; i++) {
          const flight = Math.max(0, t - i * 0.055)
          if (!flight) continue
          const side = i % 2 === 0 ? -1 : 1
          const x = 186 + side * (48 + (i * 11) % 34) + Math.sin(flight * 8 + i) * 4
          const y = 100 - flight * (48 + i * 7)
          const size = 8.5 - i * 0.6
          const color = i % 2 === 0 ? '#ff6b94' : '#fde047'
          if (i % 2 === 0) heart(ctx, x, y, size, color)
          else sparkle(ctx, x, y, size, color)
        }
      }
    }
  } else if (pose.hungry) {
    const isStarving = pose.bodyShape === 'thin'
    const bob = Math.sin(time * 2.6) * 2.2

    if (isStarving) {
      // Animated rumbling belly sound waves on left/right sides of torso
      const rumble = 0.45 + 0.55 * Math.abs(Math.sin(time * 5.2))
      ctx.save()
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.78 * rumble})`
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      for (const dir of [-1, 1]) {
        const cx = 186 + dir * 50
        const cy = 178
        for (let ring = 0; ring < 2; ring++) {
          const r = 7 + ring * 5 + rumble * 2.5
          ctx.beginPath()
          if (dir < 0) ctx.arc(cx, cy, r, Math.PI * 0.72, Math.PI * 1.28)
          else ctx.arc(cx, cy, r, -Math.PI * 0.28, Math.PI * 0.28)
          ctx.stroke()
        }
      }
      ctx.restore()

      // Expressive thought bubble with 3D ration icon + "饿瘦啦…"
      const text = '饿瘦啦…'
      ctx.font = '700 10.5px system-ui'
      const iconImg = itemIconImage('chicken')
      const textW = ctx.measureText(text).width
      const w = Math.max(82, textW + (iconImg ? 36 : 22))
      const h = 28
      const bx = Math.min(350 - w, 240)
      const by = 32 + bob

      // Little thought-bubble trailing dots
      ctx.fillStyle = 'rgba(28, 22, 34, 0.9)'
      oval(ctx, bx + 4, by + h + 6, 4.2, 3.6, 'rgba(28, 22, 34, 0.9)')
      oval(ctx, bx - 4, by + h + 13, 2.8, 2.4, 'rgba(28, 22, 34, 0.82)')

      ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.roundRect(bx, by, w, h, 14)
      ctx.fill()
      ctx.stroke()

      if (iconImg) {
        ctx.drawImage(iconImg, bx + 7, by + 4, 20, 20)
        ctx.fillStyle = '#fed7aa'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, bx + 30, by + h / 2 + 0.5)
      } else {
        ctx.fillStyle = '#fed7aa'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`🍗 ${text}`, bx + w / 2, by + h / 2 + 0.5)
      }
    } else {
      const text = '咕噜…有点饿'
      ctx.globalAlpha = 0.9
      ctx.font = '600 10.5px system-ui'
      const w = Math.max(78, ctx.measureText(text).width + 18)
      const bx = Math.min(350 - w, 246)
      const by = 44 + bob
      ctx.fillStyle = 'rgba(30, 26, 38, 0.86)'
      ctx.beginPath()
      ctx.roundRect(bx, by, w, 22, 11)
      ctx.fill()
      ctx.fillStyle = '#fde68a'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, bx + w / 2, by + 11.5)
    }
  }

  ctx.restore()
}

export function drawStatusNotice(ctx: CanvasRenderingContext2D, notice?: string | null) {
  if (!notice) return
  ctx.save()
  ctx.font = '600 10.5px system-ui, -apple-system, sans-serif'
  const w = Math.min(320, Math.max(100, ctx.measureText(notice).width + 24))
  const h = 22
  const x = (360 - w) / 2
  const y = 38
  ctx.fillStyle = 'rgba(20, 24, 36, 0.86)'
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.5)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 11)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fef08a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(notice, 180, y + h / 2 + 0.5)
  ctx.restore()
}

export function drawSpritePet(
  ctx: CanvasRenderingContext2D,
  pose: EmberPose,
  full: boolean,
  overhead: boolean,
  letter: string | undefined,
  skin: Skin = FALLBACK_SKIN,
  statusNotice?: string | null,
  time = 0,
) {
  const theme = resolveTheme(skin)
  const key = cacheKey(skin)
  let frames = sheets[key]
  if (!frames?.idle) {
    void loadSpriteSkin(skin).catch(() => {})
    frames = sheets[cacheKey(FALLBACK_SKIN)]
    if (!frames?.idle) {
      void loadSpriteSkin(FALLBACK_SKIN).catch(() => {})
      return false
    }
  }
  ctx.clearRect(0, 0, 360, 300)

  const board = keyScene(full, overhead)
  const anim = selectPoseFrame(pose, frames)
  const sprite = frames[anim.key] ?? frames.idle
  const lower = frames.lower

  const scale = lower || anim.fullBody ? 0.82 : 0.87
  const anchorX = 186 + anim.shiftX
  const anchorY = (overhead ? (lower || anim.fullBody ? 202 : 205) : (lower || anim.fullBody ? 212 : 219)) + anim.shiftY

  // Layer 1 (Back): Ground shadow + lower sitting body BEHIND keyboard & mousepad (zero clipping!)
  shade(ctx, anchorX, lower || anim.fullBody ? 276 : (overhead ? 210 : 222), anim.key === 'fat' ? 108 : anim.key === 'thin' ? 76 : 92, 16, .34, theme.shadowRgb)
  if (anim.fullBody) {
    // Real re-drawn full-body thin.png or fat.png (864x864) behind desk props
    ctx.save()
    ctx.translate(anchorX, anchorY)
    ctx.rotate(anim.tilt)
    ctx.scale(scale * anim.squashX, scale * anim.squashY)
    ctx.drawImage(sprite, -180, -252, 360, 360)
    ctx.restore()
  } else if (lower) {
    ctx.save()
    ctx.translate(anchorX, anchorY)
    ctx.rotate(anim.tilt)
    ctx.scale(scale * anim.squashX, scale * anim.squashY)
    ctx.drawImage(lower, -180, -252, 360, 360)
    ctx.restore()
  }

  // Layer 2 (Middle): Keyboard & Mousepad in front of the pet's lower belly & legs
  drawBoard(ctx, board, pose, theme, letter)
  mouseProp(ctx, pose, overhead, theme)

  // Layer 3 (Front): Upper body & animated paws resting naturally ON TOP of keyboard & mouse
  ctx.save()
  if (anim.fullBody) {
    // Keep upper body & front paws cleanly above keyboard front (and allow mouse paw to reach mouse pad)
    // while lower belly & sitting legs stay cleanly behind keyboard & mousepad!
    const cutY = overhead ? 210 : 222
    ctx.beginPath()
    ctx.rect(0, 0, 360, cutY)
    if (pose.reaches > 0.12) {
      ctx.rect(0, cutY, 102, 42)
    }
    ctx.clip()
    ctx.translate(anchorX, anchorY)
    ctx.rotate(anim.tilt)
    ctx.scale(scale * anim.squashX, scale * anim.squashY)
    ctx.drawImage(sprite, -180, -252, 360, 360)
  } else {
    ctx.translate(anchorX, anchorY)
    ctx.rotate(anim.tilt)
    ctx.scale(scale * anim.squashX, scale * anim.squashY)
    ctx.drawImage(sprite, -180, -252, 360, 300)
  }
  ctx.restore()

  drawKeyBubbles(ctx, pose)
  drawPrivacyShield(ctx, board, pose)
  drawFeedOverlay(ctx, pose, theme, time)
  signals(ctx, pose, theme)
  drawStatusNotice(ctx, statusNotice)
  return true
}
