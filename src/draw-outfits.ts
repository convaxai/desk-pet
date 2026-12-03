import { itemIconImage } from './item-icons'

export type EquippedOutfits = Record<string, string>

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r, 0)
  ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r)
  ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r, 0)
  ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r)
  ctx.fill()
  ctx.restore()
}

function drawCollar(ctx: CanvasRenderingContext2D, id: string) {
  if (id === 'bow') {
    ctx.save()
    ctx.translate(0, -70)
    // Soft shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
    ctx.beginPath()
    ctx.ellipse(0, 4, 24, 9, 0, 0, Math.PI * 2)
    ctx.fill()
    // Left & right ribbon loops
    const grad = ctx.createLinearGradient(0, -12, 0, 12)
    grad.addColorStop(0, '#fb7185')
    grad.addColorStop(1, '#be123c')
    ctx.fillStyle = grad
    ctx.strokeStyle = '#881337'
    ctx.lineWidth = 1.6
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(s * 12, -16, s * 28, -12, s * 24, 2)
      ctx.bezierCurveTo(s * 22, 13, s * 8, 10, 0, 2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    // Ribbon tails
    ctx.beginPath()
    ctx.moveTo(-4, 4)
    ctx.lineTo(-14, 20)
    ctx.lineTo(-5, 16)
    ctx.lineTo(0, 5)
    ctx.lineTo(5, 16)
    ctx.lineTo(14, 20)
    ctx.lineTo(4, 4)
    ctx.fill()
    // Center knot
    ctx.fillStyle = '#f43f5e'
    ctx.beginPath()
    ctx.roundRect(-6.5, -5.5, 13, 11, 4.5)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  } else if (id === 'scarf') {
    ctx.save()
    ctx.translate(0, -76)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)'
    ctx.beginPath()
    ctx.ellipse(0, 6, 48, 12, 0, 0, Math.PI * 2)
    ctx.fill()
    // Hanging scarf tail on right
    const tailGrad = ctx.createLinearGradient(16, 0, 32, 42)
    tailGrad.addColorStop(0, '#ef4444')
    tailGrad.addColorStop(1, '#991b1b')
    ctx.fillStyle = tailGrad
    ctx.strokeStyle = '#7f1d1d'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.roundRect(14, 0, 17, 36, 6)
    ctx.fill()
    ctx.stroke()
    // Gold knit stripe on tail
    ctx.fillStyle = '#fde047'
    ctx.fillRect(15.5, 25, 14, 3.2)
    // Main wrapped neckband
    const bandGrad = ctx.createLinearGradient(0, -10, 0, 12)
    bandGrad.addColorStop(0, '#f87171')
    bandGrad.addColorStop(0.5, '#dc2626')
    bandGrad.addColorStop(1, '#991b1b')
    ctx.fillStyle = bandGrad
    ctx.beginPath()
    ctx.moveTo(-46, -6)
    ctx.quadraticCurveTo(0, 10, 46, -6)
    ctx.quadraticCurveTo(50, 5, 42, 12)
    ctx.quadraticCurveTo(0, 24, -42, 12)
    ctx.quadraticCurveTo(-50, 5, -46, -6)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Gold knit accent stripe
    ctx.strokeStyle = '#fde047cc'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-36, 4)
    ctx.quadraticCurveTo(0, 15, 36, 4)
    ctx.stroke()
    ctx.restore()
  }
}

function drawEyewear(ctx: CanvasRenderingContext2D, id: string) {
  if (id !== 'shades') return
  ctx.save()
  ctx.translate(0, -138)
  // Soft shadow under frames
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
  ctx.beginPath()
  ctx.roundRect(-48, -10, 40, 24, 8)
  ctx.roundRect(8, -10, 40, 24, 8)
  ctx.fill()

  // Bridge & temples
  ctx.strokeStyle = '#facc15'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(-10, -3)
  ctx.quadraticCurveTo(0, -7, 10, -3)
  ctx.moveTo(-48, -4)
  ctx.lineTo(-56, -7)
  ctx.moveTo(48, -4)
  ctx.lineTo(56, -7)
  ctx.stroke()

  // Lenses
  for (const x of [-48, 8]) {
    const lens = ctx.createLinearGradient(x, -12, x + 40, 12)
    lens.addColorStop(0, '#1e293b')
    lens.addColorStop(0.55, '#0f172a')
    lens.addColorStop(1, '#334155')
    ctx.fillStyle = lens
    ctx.strokeStyle = '#090d16'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.roundRect(x, -13, 40, 24, [6, 6, 11, 11])
    ctx.fill()
    ctx.stroke()

    // Crisp diagonal white sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)'
    ctx.beginPath()
    ctx.moveTo(x + 8, -10)
    ctx.lineTo(x + 15, -10)
    ctx.lineTo(x + 6, 8)
    ctx.lineTo(x + 1, 8)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawHeadwear(ctx: CanvasRenderingContext2D, id: string) {
  if (id === 'crown') {
    ctx.save()
    ctx.translate(0, -196)
    ctx.rotate(-0.04)
    const gold = ctx.createLinearGradient(0, -24, 0, 12)
    gold.addColorStop(0, '#fef08a')
    gold.addColorStop(0.5, '#facc15')
    gold.addColorStop(1, '#b45309')
    ctx.fillStyle = gold
    ctx.strokeStyle = '#78350f'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-26, 8)
    ctx.lineTo(-30, -14)
    ctx.lineTo(-12, -2)
    ctx.lineTo(0, -24)
    ctx.lineTo(12, -2)
    ctx.lineTo(30, -14)
    ctx.lineTo(26, 8)
    ctx.quadraticCurveTo(0, 14, -26, 8)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Ruby gem & side pearls
    ctx.fillStyle = '#ef4444'
    ctx.beginPath()
    ctx.arc(0, 1, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fef9c3'
    for (const [px, py] of [[-30, -15], [0, -25], [30, -15]]) {
      ctx.beginPath()
      ctx.arc(px, py, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  } else if (id === 'tophat') {
    ctx.save()
    ctx.translate(6, -194)
    ctx.rotate(0.11)
    // Hat brim
    ctx.fillStyle = '#1e293b'
    ctx.strokeStyle = '#090d16'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(0, 8, 42, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    // Cylinder crown
    const hatGrad = ctx.createLinearGradient(-24, -36, 24, 6)
    hatGrad.addColorStop(0, '#334155')
    hatGrad.addColorStop(0.55, '#1e293b')
    hatGrad.addColorStop(1, '#0f172a')
    ctx.fillStyle = hatGrad
    ctx.beginPath()
    ctx.moveTo(-24, 7)
    ctx.lineTo(-27, -30)
    ctx.quadraticCurveTo(0, -36, 27, -30)
    ctx.lineTo(24, 7)
    ctx.quadraticCurveTo(0, 12, -24, 7)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // Crimson ribbon + gold buckle
    ctx.fillStyle = '#dc2626'
    ctx.beginPath()
    ctx.moveTo(-24.5, -2)
    ctx.quadraticCurveTo(0, 4, 24.5, -2)
    ctx.lineTo(24, 6)
    ctx.quadraticCurveTo(0, 11, -24, 6)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#facc15'
    ctx.lineWidth = 1.8
    ctx.strokeRect(-6, -1, 12, 8)
    ctx.restore()
  } else if (id === 'headset') {
    ctx.save()
    // Over-head glowing arc
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.arc(0, -138, 66, Math.PI * 1.06, Math.PI * 1.94)
    ctx.stroke()
    ctx.strokeStyle = '#22d3ee'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.arc(0, -138, 66, Math.PI * 1.12, Math.PI * 1.88)
    ctx.stroke()
    // Earcups
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 65, -136)
      ctx.fillStyle = '#0f172a'
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(-9, -20, 18, 40, 8)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#22d3ee'
      ctx.beginPath()
      ctx.roundRect(s * 2 - 2.5, -10, 5, 20, 2.5)
      ctx.fill()
      ctx.restore()
    }
    ctx.restore()
  }
}

function drawAura(ctx: CanvasRenderingContext2D, id: string, time: number) {
  if (id === 'halo') {
    const floatY = Math.sin(time * 3.1) * 3.5
    ctx.save()
    ctx.translate(0, -218 + floatY)
    ctx.shadowColor = '#fde047'
    ctx.shadowBlur = 12
    ctx.strokeStyle = '#fef08a'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.ellipse(0, 0, 34, 9.5, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.ellipse(0, -0.5, 34, 9.5, 0, Math.PI * 1.1, Math.PI * 1.9)
    ctx.stroke()
    ctx.restore()
  } else if (id === 'stars') {
    ctx.save()
    const count = 6
    for (let i = 0; i < count; i++) {
      const a = time * 1.2 + (i * Math.PI * 2) / count
      const x = Math.cos(a) * 86
      const y = -126 + Math.sin(a) * 62
      const pulse = 0.65 + 0.35 * Math.sin(time * 4.5 + i * 1.7)
      ctx.globalAlpha = 0.72 * pulse
      star4(ctx, x, y, (i % 2 === 0 ? 8.5 : 6.2) * pulse, i % 2 === 0 ? '#fde047' : '#7dd3fc')
    }
    ctx.restore()
  }
}

const SPRITE_OUTFIT_LAYOUT: Record<string, { x: number; y: number; w: number; h: number; rot?: number }> = {
  bow:     { x: 0,  y: -68,  w: 58,  h: 58 },
  scarf:   { x: 0,  y: -62,  w: 102, h: 86 },
  shades:  { x: 0,  y: -138, w: 108, h: 60 },
  tophat:  { x: 6,  y: -206, w: 86,  h: 86, rot: 0.08 },
  headset: { x: 0,  y: -158, w: 146, h: 142 },
  crown:   { x: 0,  y: -202, w: 70,  h: 70, rot: -0.04 },
  halo:    { x: 0,  y: -218, w: 86,  h: 56 },
}

function drawOutfitSprite(ctx: CanvasRenderingContext2D, id: string, floatY = 0): boolean {
  const layout = SPRITE_OUTFIT_LAYOUT[id]
  const img = itemIconImage(id)
  if (!layout || !img) return false
  ctx.save()
  ctx.translate(layout.x, layout.y + floatY)
  if (layout.rot) ctx.rotate(layout.rot)
  ctx.drawImage(img, -layout.w / 2, -layout.h / 2, layout.w, layout.h)
  ctx.restore()
  return true
}

export function drawEquippedOutfits(
  ctx: CanvasRenderingContext2D,
  equipped: EquippedOutfits | undefined,
  time: number,
  covered = false,
) {
  if (!equipped) return
  if (equipped.collar && !drawOutfitSprite(ctx, equipped.collar)) drawCollar(ctx, equipped.collar)
  if (equipped.eyewear && !covered && !drawOutfitSprite(ctx, equipped.eyewear)) drawEyewear(ctx, equipped.eyewear)
  if (equipped.headwear && !drawOutfitSprite(ctx, equipped.headwear)) drawHeadwear(ctx, equipped.headwear)
  if (equipped.aura) {
    if (equipped.aura === 'halo') {
      const floatY = Math.sin(time * 3.1) * 3.5
      if (!drawOutfitSprite(ctx, 'halo', floatY)) drawAura(ctx, 'halo', time)
    } else {
      drawAura(ctx, equipped.aura, time)
    }
  }
}
