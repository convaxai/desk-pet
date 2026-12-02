import { armRig, blend, shoulderFor } from './arm-rig'
import { drawFeedOverlay, drawKeyBubbles, drawPrivacyShield } from './draw-sprite'
import { glide, smooth, strikeCurve, type EmberPose } from './ember-motion'
import { keyScene, type KeyScene, type Point } from './keyboard'

const sources = import.meta.glob<string>('./skins/ember/*.png', {
  eager: true, import: 'default', query: '?url',
})
const layers: Record<string, HTMLImageElement> = {}
let ready: Promise<unknown> | undefined

export function loadEmber() {
  ready ??= Promise.all(Object.entries(sources).map(async ([path, url]) => {
    const image = new Image()
    image.src = url
    await image.decode()
    layers[path.slice(path.lastIndexOf('/') + 1, -4)] = image
  }))
  return ready
}

function layer(ctx: CanvasRenderingContext2D, name: string, x = 0, y = 0) {
  const sprite = layers[name]
  if (sprite) ctx.drawImage(sprite, x, y, 360, 300)
}

function oval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  fill: string | CanvasGradient) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function shade(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(1, ry / rx)
  const shadow = ctx.createRadialGradient(0, 0, rx * .08, 0, 0, rx)
  shadow.addColorStop(0, `rgba(11,16,22,${alpha})`)
  shadow.addColorStop(.55, `rgba(11,16,22,${alpha * .48})`)
  shadow.addColorStop(1, 'rgba(11,16,22,0)')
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

function drawBoard(ctx: CanvasRenderingContext2D, board: KeyScene, pose: EmberPose, letter?: string) {
  const floor = board.board[3][1]
  shade(ctx, 210, floor + 5, 131, 16, .49)
  quad(ctx, board.board, '#1c2225', 4.8)
  quad(ctx, board.board, ramp(ctx, floor - 67, floor, '#4b5656', '#2c3839'))
  for (const key of board.keys) {
    const stroke = pose.strikes.find(stroke => stroke.hit === key.id && (stroke.pressure > 0 || letter !== undefined))
    const active = stroke !== undefined
    const down = (stroke?.pressure ?? 0) * 1.7
    quad(ctx, key.corners, '#202527', 2.45)
    const y = key.center[1]
    const surface = active ? ramp(ctx,y - 6,y + 7,'#ffcf91','#d47a49')
      : key.accent ? ramp(ctx,y - 6,y + 7,'#a4a6a0','#6b7772')
      : ramp(ctx,y - 6,y + 7,'#ead9c4','#bca891')
    quad(ctx, key.corners, surface, down)
    if (active && letter) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '650 8px system-ui'
      ctx.fillStyle = '#572d21'
      ctx.fillText(letter, key.center[0], y + down)
    } else if (!key.accent) {
      ctx.fillStyle = '#5b574351'
      ctx.fillRect(key.center[0] - 1.2, y - .75 + down, 2.4, .65)
    }
  }
}

function mouseProp(ctx: CanvasRenderingContext2D, pose: EmberPose, overhead: boolean): Point {
  const lift = overhead ? -9 : 0
  // Pet's right hand is on viewer's left; mouse buttons & scroll wheel face outward (toward viewer / bottom)
  const pad: Point[] = [[29,208 + lift],[86,205 + lift],[93,274 + lift],[25,274 + lift]]
  shade(ctx,58,274 + lift,40,13,.48)
  quad(ctx,pad,'#22282a',2.2)
  quad(ctx,pad,ramp(ctx,204 + lift,275 + lift,'#5a6460','#3d4947'))
  ctx.save()
  quad(ctx,pad,'#00000000')
  ctx.clip()
  ctx.strokeStyle = '#bcc8b621'
  ctx.lineWidth = .5
  for (let y = 207 + lift; y < 274 + lift; y += 2.6) {
    ctx.beginPath()
    ctx.moveTo(25,y + 2.5)
    ctx.lineTo(93,y)
    ctx.stroke()
  }
  ctx.restore()
  const x = 59 + pose.mouse[0] * 12
  const y = 239 + lift + pose.mouse[1] * 14
  shade(ctx,x-2,y+10,17,7,.75)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(.16 + pose.mouse[0] * .13)
  oval(ctx,0,1.8,9.5,12.4,'#2b2625')
  oval(ctx,0,-.4,9.2,12,ramp(ctx,-12,13,'#dccaaf','#8e7262'))
  ctx.strokeStyle = '#5b4d44'
  ctx.lineWidth = .65
  ctx.beginPath()
  // Buttons & scroll wheel face downward (outward from pet's palm)
  ctx.moveTo(-8.3,2.9)
  ctx.quadraticCurveTo(0,1.2,8.3,2.9)
  ctx.moveTo(0,10)
  ctx.lineTo(0,2)
  ctx.stroke()
  oval(ctx,0,5.7,1.35,2.6,pose.click > .2 ? '#ffc07c' : '#69534a')
  ctx.restore()
  return [x + 4,y - 4]
}

function bone(ctx: CanvasRenderingContext2D, from: Point, to: Point, name: 'upper' | 'lower') {
  const dx = to[0] - from[0]
  const dy = to[1] - from[1]
  ctx.save()
  ctx.translate(...from)
  ctx.rotate(Math.atan2(dy, dx))
  ctx.scale(Math.hypot(dx, dy) / 43, 1)
  layer(ctx, name, -154, -150)
  ctx.restore()
}

function paw(ctx: CanvasRenderingContext2D, point: Point, angle: number) {
  ctx.save()
  ctx.translate(...point)
  ctx.rotate(angle)
  layer(ctx,'paw',-194,-150)
  ctx.restore()
}

function rotated(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, rotation: number) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(rotation)
  layer(ctx,name,-x,-y)
  ctx.restore()
}

function face(ctx: CanvasRenderingContext2D, pose: EmberPose, leanX = 0, leanTilt = 0) {
  ctx.save()
  ctx.translate(166 + pose.headX + leanX, 112 + pose.headY)
  ctx.rotate(pose.headTilt + leanTilt)
  ctx.translate(-166, -112)
  layer(ctx,'face')
  if (pose.lid < .99) {
    ctx.globalAlpha = 1
    layer(ctx,'eyes')
    ctx.save()
    ctx.beginPath()
    ctx.ellipse(151,100,13,16,0,0,Math.PI * 2)
    ctx.moveTo(213,94)
    ctx.ellipse(203,94,10.5,14,0,0,Math.PI * 2)
    ctx.clip()
    layer(ctx,'pupils',pose.eyes[0] * 3.5,pose.eyes[1] * 3)
    ctx.restore()
  }
  if (pose.lid > .02) {
    ctx.globalAlpha = smooth((pose.lid - .12) / .60)
    layer(ctx,'lids')
  }
  ctx.restore()
}

function signals(ctx: CanvasRenderingContext2D, pose: EmberPose) {
  ctx.save()
  if (pose.bubble > .005) {
    ctx.globalAlpha = smooth(pose.bubble / .21)
    ctx.fillStyle = '#2b241ef2'
    ctx.beginPath()
    ctx.roundRect(241,51,51,23,11)
    ctx.fill()
    ctx.fillStyle = '#ffdab0'
    ctx.font = '11px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText('哒哒',266,66)
  }
  const t = pose.spark
  if (t >= 0 && t < 1.20) {
    ctx.globalAlpha = Math.min(1,(1.2 - t) * 2.4)
    for (let i = 0; i < 5; i++) {
      const flight = Math.max(0,t - i * .044)
      if (flight === 0) continue
      const x = 217 + flight * (53 + i * 5)
      const y = 122 - flight * (38 + i * 11) + flight * flight * 22
      shade(ctx,x,y,10,8,.26)
      oval(ctx,x,y,3.4 - i * .43,2.5 - i * .3,i % 2 ? '#f8b264' : '#ffe9a2')
    }
  }
  ctx.restore()
}

export function drawEmber(ctx: CanvasRenderingContext2D, pose: EmberPose, full: boolean,
  overhead: boolean, letter?: string) {
  if (!layers.face || !layers.pupils || !layers.paw) return false
  ctx.clearRect(0,0,360,300)
  const lean = smooth(pose.reaches) * (1 - pose.cover)
  const leanX = -16 * lean + pose.mouse[0] * 5 * lean
  const leanTilt = (-0.08 + pose.mouse[0] * 0.03) * lean
  shade(ctx, 174 + leanX * 0.65, 218, 83, 17, .56)
  ctx.save()
  ctx.translate(leanX * 0.7, 0)
  rotated(ctx,'tail',195,196,pose.tail)
  rotated(ctx,'wings',172,154,pose.tail * -.14)
  layer(ctx,'body',0,-1.7 * pose.breathe + pose.headY * .12)
  ctx.restore()
  const board = keyScene(full,overhead)
  drawBoard(ctx,board,pose,letter)
  const mouse = mouseProp(ctx,pose,overhead)
  const arms = ([-1,1] as const).map((side,index) => {
    let target = board.home[index]
    if (side < 0) target = blend(target,mouse,pose.reaches)
    const contact = pose.strikes[index]
    const key = board.keys[contact.hit]
    const stroke = strikeCurve(contact.age)
    const baseShoulder = shoulderFor(index, full, stroke.travel, pose.breathe, pose.headY)
    const shoulder: Point = [baseShoulder[0] + leanX * 0.7, baseShoulder[1]]
    if (key) {
      target = blend(target,key.center,stroke.travel)
      target[1] += contact.pressure * 1.7 - stroke.lift
    }
    if (pose.cover > .001) {
      const lid: Point = [index ? 187 : 166,index ? 94 : 100]
      target = blend(target,lid,pose.cover)
      target[0] += side * Math.sin(pose.cover * Math.PI) * 21
    }
    if (pose.cover < .19) shade(ctx,target[0]-4,target[1]+3,15,6,.18 + pose.beat * .35)
    const link = armRig(shoulder,target,side)
    bone(ctx,shoulder,link.elbow,'upper')
    bone(ctx,link.elbow,link.wrist,'lower')
    return { ...link, angle: glide(link.angle,index ? -2.83 : -.33, pose.cover) }
  })
  face(ctx, pose, leanX, leanTilt)
  for (const hand of arms) paw(ctx,hand.tip,hand.angle)
  drawKeyBubbles(ctx, pose)
  drawPrivacyShield(ctx, board, pose)
  drawFeedOverlay(ctx, pose)
  signals(ctx,pose)
  return true
}
