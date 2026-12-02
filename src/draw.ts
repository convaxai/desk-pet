import { drawKeyboard } from './keyboard'
import { drawEmber } from './draw-ember'
import { drawEquippedOutfits, type EquippedOutfits } from './draw-outfits'
import { drawFeedOverlay, drawSpritePet, drawStatusNotice } from './draw-sprite'
import type { EmberPose } from './ember-motion'
import type { Skin } from './model'

export interface Pose {
  ember?: EmberPose
  time: number
  energy: number
  beat: number
  side: number
  hit: number
  letter?: string
  gazeX: number
  gazeY: number
  reaching: number
  click: number
  petting: number
  bubble: number
  covered: boolean
  full: boolean
  overhead: boolean
  statusNotice?: string | null
  equippedOutfits?: EquippedOutfits
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
  ctx.fill()
}

function outline(ctx: CanvasRenderingContext2D, color: string | CanvasGradient, edge: string, width = 2.6) {
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = edge
  ctx.lineWidth = width
  ctx.stroke()
}

function path(ctx: CanvasRenderingContext2D, color: string, width: number, draw: () => void) {
  ctx.beginPath()
  draw()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
}

function gradient(ctx: CanvasRenderingContext2D, top: string, bottom: string, y1: number, y2: number) {
  const result = ctx.createLinearGradient(0, y1, 0, y2)
  result.addColorStop(0, top)
  result.addColorStop(1, bottom)
  return result
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.quadraticCurveTo(x + size * 0.2, y - size * 0.2, x + size, y)
  ctx.quadraticCurveTo(x + size * 0.2, y + size * 0.2, x, y + size)
  ctx.quadraticCurveTo(x - size * 0.2, y + size * 0.2, x - size, y)
  ctx.quadraticCurveTo(x - size * 0.2, y - size * 0.2, x, y - size)
  ctx.fillStyle = color
  ctx.fill()
}

function wing(ctx: CanvasRenderingContext2D, p: Skin['palette'], side: number) {
  ctx.save()
  ctx.translate(180, 152)
  ctx.scale(side, 1)
  ctx.beginPath()
  ctx.moveTo(63, 13)
  ctx.bezierCurveTo(71, -12, 92, -28, 106, -17)
  ctx.quadraticCurveTo(100, -6, 104, 9)
  ctx.quadraticCurveTo(90, 4, 88, 23)
  ctx.quadraticCurveTo(70, 15, 65, 33)
  ctx.closePath()
  outline(ctx, p.wing, p.ink)
  path(ctx, p.deep, 1.6, () => {
    ctx.moveTo(71, 20)
    ctx.quadraticCurveTo(86, 0, 100, -13)
  })
  ctx.restore()
}

function drawTail(ctx: CanvasRenderingContext2D, skin: Skin, motion: number) {
  const p = skin.palette
  ctx.save()
  ctx.translate(238, 197)
  ctx.rotate(motion)
  ctx.beginPath()
  ctx.moveTo(-15, -2)
  ctx.bezierCurveTo(9, 22, 48, 16, 60, -4)
  ctx.bezierCurveTo(71, -21, 52, -31, 56, -48)
  ctx.bezierCurveTo(81, -46, 87, -21, 80, 0)
  ctx.bezierCurveTo(67, 37, 17, 52, -17, 19)
  ctx.closePath()
  outline(ctx, gradient(ctx, p.light, p.deep, -55, 40), p.ink)
  for (let i = 0; i < skin.shape.spines; i++) {
    const x = 39 + 8 * i
    const y = 16 - 4 * i - i * i
    ctx.beginPath()
    ctx.moveTo(x - 5, y + 1)
    ctx.quadraticCurveTo(x - 1, y - 12, x + 7, y - 3)
    ctx.quadraticCurveTo(x + 10, y + 1, x + 1, y + 3)
    outline(ctx, p.horn, p.ink, 1.35)
  }
  ctx.restore()
}

function ear(ctx: CanvasRenderingContext2D, skin: Skin, side: number) {
  const p = skin.palette
  ctx.save()
  ctx.translate(180 + side * 48, 79)
  ctx.scale(side, 1)
  ctx.beginPath()
  ctx.moveTo(0, 13)
  if (skin.shape.ears === 'leaf') {
    ctx.bezierCurveTo(-14, -36, 29, -45, 36, -47)
    ctx.bezierCurveTo(33, -13, 21, 22, 0, 13)
  } else if (skin.shape.ears === 'moon') {
    ctx.bezierCurveTo(-7, -30, 12, -44, 28, -36)
    ctx.bezierCurveTo(6, -23, 41, -7, 0, 13)
  } else {
    ctx.bezierCurveTo(0, -10, 12, -17, 9, -38)
    ctx.bezierCurveTo(32, -29, 34, 5, 0, 13)
  }
  ctx.closePath()
  outline(ctx, gradient(ctx, p.wing, p.horn, -42, 16), p.ink)
  path(ctx, '#ffffff70', 2.6, () => {
    ctx.moveTo(9, -2)
    ctx.quadraticCurveTo(17, -13, 17, -24)
  })
  ctx.restore()
}

function drawBody(ctx: CanvasRenderingContext2D, skin: Skin, lift: number) {
  const p = skin.palette
  ctx.save()
  ctx.translate(0, lift)
  for (const s of [-1, 1]) wing(ctx, p, s)
  ctx.beginPath()
  ctx.moveTo(112, 170)
  ctx.bezierCurveTo(113, 136, 144, 117, 180, 117)
  ctx.bezierCurveTo(214, 117, 248, 140, 250, 179)
  ctx.bezierCurveTo(254, 221, 230, 246, 180, 246)
  ctx.bezierCurveTo(129, 246, 105, 230, 105, 195)
  ctx.quadraticCurveTo(106, 181, 112, 170)
  outline(ctx, gradient(ctx, p.light, p.body, 115, 245), p.ink)
  ellipse(ctx, 180, 198, 54, 44, gradient(ctx, '#fff5dd', p.belly, 156, 239))
  path(ctx, p.deep + '50', 1.5, () => {
    ctx.moveTo(140, 211)
    ctx.quadraticCurveTo(179, 225, 218, 211)
  })
  ellipse(ctx, 180, 217, 3, 2, p.deep + '80')
  ctx.restore()
}

function drawFace(ctx: CanvasRenderingContext2D, skin: Skin, pose: Pose, lift: number) {
  const p = skin.palette
  ctx.save()
  ctx.translate(0, lift + (pose.overhead ? 12 : 0))
  if (pose.overhead) ctx.scale(1, 0.92)
  for (const s of [-1, 1]) ear(ctx, skin, s)
  ctx.beginPath()
  ctx.moveTo(105, 124)
  ctx.bezierCurveTo(107, 83, 138, 63, 177, 62)
  ctx.bezierCurveTo(224, 60, 253, 86, 254, 124)
  ctx.bezierCurveTo(255, 153, 231, 170, 181, 171)
  ctx.bezierCurveTo(130, 173, 101, 156, 105, 124)
  ctx.closePath()
  outline(ctx, gradient(ctx, p.light, p.body, 64, 167), p.ink)
  path(ctx, '#ffffff91', 3, () => {
    ctx.moveTo(126, 93)
    ctx.quadraticCurveTo(143, 75, 169, 74)
  })
  ellipse(ctx, 180, 143, 31, 19, p.belly)
  ellipse(ctx, 173, 138, 2.5, 1.5, p.ink)
  ellipse(ctx, 186, 138, 2.5, 1.5, p.ink)

  const blink = pose.time % 4.27 > 4.13
  const happy = pose.petting > 0.18
  for (const s of [-1, 1]) {
    const x = 180 + s * 31
    ellipse(ctx, 180 + s * 52, 142, 10, 5.1, p.blush + 'ad')
    for (let i = 0; i < skin.shape.freckles; i++) {
      ellipse(ctx, 180 + s * (47 + i * 4.2), 142 - i * 1.5, 1, 0.95, p.deep)
    }
    if (pose.covered || happy || blink) {
      path(ctx, p.ink, 2.6, () => {
        ctx.moveTo(x - 8, 123)
        ctx.quadraticCurveTo(x, happy ? 112 : 127, x + 8, 123)
      })
    } else {
      ellipse(ctx, x, 116, 13.6, 16.4, p.ink)
      ellipse(ctx, x, 115.6, 11.8, 14.3, '#fffbec')
      const px = x + pose.gazeX * 3.9
      const py = 117 + pose.gazeY * 4.6
      ellipse(ctx, px, py, 7.2, 9.5, p.iris)
      ellipse(ctx, px - 2.3, py - 3, 2.5, 2.5, '#fffefa')
      ellipse(ctx, px + 3, py + 3, 1.15, 1.15, p.accent)
    }
  }
  path(ctx, p.ink, 2.1, () => {
    ctx.moveTo(170, 147)
    ctx.quadraticCurveTo(180, happy ? 162 : 154, 190, 147)
  })
  ctx.restore()
}

function paw(ctx: CanvasRenderingContext2D, p: Skin['palette'], x: number, y: number, angle: number, cover: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.ellipse(0, 0, cover ? 19 : 23, cover ? 16 : 14, 0, 0, Math.PI * 2)
  outline(ctx, gradient(ctx, p.light, p.body, -15, 15), p.ink, 2.2)
  for (const finger of [-6, 4]) {
    path(ctx, p.deep, 1.25, () => {
      ctx.moveTo(finger, 13)
      ctx.quadraticCurveTo(finger + 2, 8, finger + 1, 6)
    })
  }
  ctx.restore()
}

function effects(ctx: CanvasRenderingContext2D, p: Skin['palette'], pose: Pose) {
  if (!pose.covered && pose.petting > 0.02) {
    ctx.globalAlpha = Math.min(1, pose.petting * 2)
    const height = (1 - pose.petting) * 21
    star(ctx, 107, 66 - height, 9, p.accent)
    star(ctx, 264, 76 - height, 7, p.blush)
    star(ctx, 146, 34 - height, 5, p.wing)
    ctx.globalAlpha = 1
  }
  if (!pose.covered && pose.bubble > 0.02) {
    ctx.globalAlpha = Math.min(1, pose.bubble * 1.35)
    ctx.beginPath()
    ctx.roundRect(263, 46 - (1 - pose.bubble) * 12, 64, 31, 15)
    outline(ctx, '#322943', p.light, 1.45)
    ctx.font = '600 13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff2d7'
    ctx.fillText('♪  哒哒', 295, 61 - (1 - pose.bubble) * 12)
    ctx.globalAlpha = 1
  }
  if (pose.covered) {
    ctx.fillStyle = p.ink
    ctx.beginPath()
    ctx.roundRect(258, 70, 26, 24, 8)
    ctx.fill()
    path(ctx, p.belly, 1.7, () => {
      ctx.arc(271, 80, 3.5, Math.PI, 2 * Math.PI)
      ctx.lineTo(274.5, 83)
    })
    ctx.fillStyle = p.belly
    ctx.fillRect(266.7, 81, 8.6, 6.5)
  }
}

function drawMouse(ctx: CanvasRenderingContext2D, p: Skin['palette'], pose: Pose) {
  const x = 37 + pose.gazeX * 16
  const y = (pose.overhead ? 247 : 256) + pose.gazeY * 17
  const tilt = pose.gazeX * 0.19
  ellipse(ctx, x, y + 15, 14, 5, '#21183340')
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.beginPath()
  ctx.roundRect(-12, -17, 24, 33, 10)
  outline(ctx, gradient(ctx, p.key, p.deep, -18, 18), p.ink, 1.7)
  if (pose.click > 0) {
    ctx.globalAlpha = pose.click
    ellipse(ctx, 0, 7, 9, 7, p.accent)
    ctx.globalAlpha = 1
  }
  path(ctx, p.ink, 1.35, () => {
    ctx.moveTo(-11, 2)
    ctx.lineTo(11, 2)
    ctx.moveTo(0, 15)
    ctx.lineTo(0, 2)
  })
  ctx.restore()
  return { x, y }
}

export function drawPet(ctx: CanvasRenderingContext2D, skin: Skin, pose: Pose) {
  if (pose.ember) {
    if (skin.renderer === 'sprite' && drawSpritePet(
      ctx, pose.ember, pose.full, pose.overhead, pose.letter, skin, pose.statusNotice, pose.equippedOutfits, pose.time,
    )) {
      return
    }
    if (skin.renderer === 'ember' && drawEmber(ctx, pose.ember, pose.full, pose.overhead, pose.letter)) {
      ctx.save()
      ctx.translate(180, 224)
      ctx.scale(0.84, 0.84)
      drawEquippedOutfits(ctx, pose.equippedOutfits, pose.time, pose.covered)
      ctx.restore()
      drawStatusNotice(ctx, pose.statusNotice)
      return
    }
  }
  const p = skin.palette
  ctx.clearRect(0, 0, 360, 300)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ellipse(ctx, 180, 279, pose.full ? 161 : 143, 15, '#21183350')
  const lift = Math.sin(pose.time * 2.8) * 2 - pose.energy * 3 - pose.petting * 2
  drawTail(ctx, skin, Math.sin(pose.time * (2.3 + pose.energy)) * (0.07 + pose.energy * 0.06))
  drawBody(ctx, skin, lift)
  drawFace(ctx, skin, pose, lift)
  drawKeyboard(ctx, pose.full, pose.overhead, p, pose.beat, pose.hit, pose.letter)
  const mouse = drawMouse(ctx, p, pose)
  for (const side of [-1, 1]) {
    const hit = side === pose.side ? pose.beat * 11 : 0
    const x = pose.covered ? 180 + side * 31 : 199 + side * 45
    const y = pose.covered
      ? (pose.overhead ? 119.6 : 117) + lift
      : (pose.overhead ? 219 : 225) + hit + lift
    const reach = side < 0 && !pose.covered ? pose.reaching * (1 - pose.beat * 0.7) : 0
    const pawX = x + (mouse.x + 12 - x) * reach
    const pawY = y + (mouse.y - 14 - y) * reach
    if (reach > 0.035) {
      const arm = () => {
        ctx.moveTo(138, 187 + lift)
        ctx.quadraticCurveTo((120 + pawX) / 2, pawY - 15, pawX, pawY)
      }
      path(ctx, p.ink, 19, arm)
      path(ctx, p.body, 15, arm)
    }
    paw(ctx, p, pawX, pawY, side * (pose.covered ? 0.38 : 0.16) + reach * 0.4, pose.covered)
  }
  effects(ctx, p, pose)
  ctx.save()
  ctx.translate(180, 232 + lift)
  ctx.scale(0.84, 0.84)
  drawEquippedOutfits(ctx, pose.equippedOutfits, pose.time, pose.covered)
  ctx.restore()
  if (pose.ember) drawFeedOverlay(ctx, pose.ember)
  drawStatusNotice(ctx, pose.statusNotice)
}
