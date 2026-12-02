import { blend } from './arm-rig'
import { smooth, strikeCurve, type EmberPose } from './ember-motion'
import { keyScene, type KeyScene, type Point } from './keyboard'
import { FALLBACK_SKIN, type Skin, type SpriteTheme } from './model'

const starterSources = import.meta.glob<string>(
  './skins/nailong/*.png',
  { eager: true, import: 'default', query: '?url' },
)

const DEFAULT_FRAMES = ['idle', 'tap_left', 'tap_right', 'happy', 'cover', 'mouse']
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
    const frameNames = skin.frames?.length ? skin.frames : DEFAULT_FRAMES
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
  if (pose.bubble > .005 && theme.phrases.length > 0) {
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

type FrameKey = 'idle' | 'tap_left' | 'tap_right' | 'happy' | 'cover' | 'mouse'

function selectPoseFrame(pose: EmberPose): {
  key: FrameKey; squashX: number; squashY: number; shiftX: number; shiftY: number; tilt: number
} {
  if (pose.cover > 0.32) {
    const ease = smooth(pose.cover)
    return {
      key: 'cover',
      squashX: 1 + (1 - ease) * 0.02,
      squashY: 1 - (1 - ease) * 0.02 + pose.breathe * 0.01,
      shiftX: 0,
      shiftY: pose.breathe * 0.8,
      tilt: 0,
    }
  }

  const isHappy = pose.headY < -2.4 || pose.lid > 0.72
  if (isHappy) {
    const bounce = Math.min(1, Math.max(0, -pose.headY / 9.5))
    return {
      key: 'happy',
      squashX: 1 + bounce * 0.035,
      squashY: 1 - bounce * 0.02 + pose.breathe * 0.01,
      shiftX: pose.headX * 0.35,
      shiftY: -bounce * 3.5,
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
    if (age < 0.115) {
      return {
        key: useLeft ? 'tap_left' : 'tap_right',
        squashX: 0.985,
        squashY: 1.025,
        shiftX: useLeft ? -2.2 : 2.2,
        shiftY: -2.0 * Math.sin(Math.PI * age / 0.115),
        tilt: useLeft ? -0.028 : 0.028,
      }
    }
    const press = curve.pressure
    return {
      key: 'idle',
      squashX: 1 + press * 0.032,
      squashY: 1 - press * 0.036,
      shiftX: useLeft ? -1.4 * press : 1.4 * press,
      shiftY: 2.6 * press,
      tilt: useLeft ? -0.018 * press : 0.018 * press,
    }
  }

  // Smooth continuous body glide & lean toward the left mouse pad whenever the pointer is active.
  if (pose.reaches > 0.01) {
    const r = smooth(pose.reaches)
    const press = pose.click
    return {
      key: r > 0.22 ? 'mouse' : 'idle',
      squashX: 1 + press * 0.028 - pose.breathe * 0.006,
      squashY: 1 - press * 0.032 + pose.breathe * 0.01,
      shiftX: -38 * r + pose.mouse[0] * 14 * r,
      shiftY: 5 * r + pose.mouse[1] * 7 * r + press * 3.0 - pose.breathe * 0.7 * (1 - r),
      tilt: (-0.125 + pose.mouse[0] * 0.065) * r,
    }
  }

  return {
    key: 'idle',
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

export function drawStatusNotice(ctx: CanvasRenderingContext2D, notice?: string | null) {
  if (!notice) return
  ctx.save()
  ctx.font = '600 10.5px system-ui, -apple-system, sans-serif'
  const w = Math.min(320, Math.max(100, ctx.measureText(notice).width + 24))
  const h = 22
  const x = (360 - w) / 2
  const y = 10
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
  const anim = selectPoseFrame(pose)
  const sprite = frames[anim.key] ?? frames.idle

  shade(ctx, 186 + anim.shiftX * 0.72, overhead ? 210 : 222, 92, 16, .34, theme.shadowRgb)
  drawBoard(ctx, board, pose, theme, letter)
  mouseProp(ctx, pose, overhead, theme)

  const scale = 0.87
  const anchorX = 186 + anim.shiftX
  const anchorY = (overhead ? 205 : 219) + anim.shiftY

  ctx.save()
  ctx.translate(anchorX, anchorY)
  ctx.rotate(anim.tilt)
  ctx.scale(scale * anim.squashX, scale * anim.squashY)
  ctx.drawImage(sprite, -180, -252, 360, 300)
  ctx.restore()

  drawKeyBubbles(ctx, pose)
  drawPrivacyShield(ctx, board, pose)
  signals(ctx, pose, theme)
  drawStatusNotice(ctx, statusNotice)
  return true
}
