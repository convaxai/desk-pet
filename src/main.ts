import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { drawPet } from './draw'
import { loadEmber } from './draw-ember'
import { loadSpriteSkin } from './draw-sprite'
import { EmberMotion } from './ember-motion'
import { FALLBACK_SKIN, isCovered, resolveSkin, type FeedEvent, type Pulse, type Snapshot } from './model'

const canvas = document.querySelector<HTMLCanvasElement>('#pet')!
const hotbarEl = document.querySelector<HTMLDivElement>('#hotbar')
const hungerFill = document.querySelector<HTMLDivElement>('#hunger-fill')
const hungerText = document.querySelector<HTMLSpanElement>('#hunger-text')
const tokenCount = document.querySelector<HTMLSpanElement>('#token-count')
const comboTag = document.querySelector<HTMLSpanElement>('#combo-tag')
const slotButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.slot-btn'))
const btnBag = document.querySelector<HTMLButtonElement>('#btn-bag')
const btnShop = document.querySelector<HTMLButtonElement>('#btn-shop')

const emberMotion = new EmberMotion()
void loadSpriteSkin(FALLBACK_SKIN).catch(() => {})
const context = canvas.getContext('2d')!
let snapshot: Snapshot | undefined
let frame = 0
let last = 0
let time = 0
let gazeX = 0
let gazeY = 0
let reaching = 0
let click = 0
let targetX = 0
let targetY = 0
let pointerTtl = 0
let beat = 0
let energy = 0
let bubble = 0
let bubbleCooldown = 0
let petting = 0
let side = -1
let hit = 0
let hoverHideTimer: number | undefined
let press: { pointer: number; x: number; y: number; head: boolean; dragging: boolean } | undefined

function resetActivity() {
  gazeX = gazeY = targetX = targetY = pointerTtl = reaching = click = 0
  beat = energy = bubble = bubbleCooldown = petting = 0
  side = -1
  hit = 0
}

function updateTokenUi(tokens: number, combo: number, multiplier: number) {
  if (tokenCount) tokenCount.textContent = String(tokens)
  if (comboTag) {
    if (combo >= 10 && multiplier > 1) {
      comboTag.textContent = `×${multiplier}`
      comboTag.classList.add('active')
    } else {
      comboTag.classList.remove('active')
    }
  }
}

function updateHotbarUi(next: Snapshot) {
  const skin = resolveSkin(next)
  const hunger = Math.max(0, Math.min(100, Math.round(next.hunger ?? 85)))
  emberMotion.setHunger(hunger)
  if (hungerFill) {
    hungerFill.style.width = `${hunger}%`
    hungerFill.style.backgroundColor = hunger < 25 ? '#fb7185' : hunger < 50 ? '#facc15' : '#4ade80'
  }
  if (hungerText) hungerText.textContent = `${hunger}%`
  updateTokenUi(next.tokens ?? 0, next.combo ?? 0, next.comboMultiplier ?? 1)

  const favorites = new Set(skin.food?.favorites ?? [])
  const foodMap = new Map((next.foodCatalog ?? []).map(f => [f.id, f]))
  const hotbar = next.hotbar ?? []
  const inv = next.inventory ?? {}

  slotButtons.forEach((btn, idx) => {
    const foodId = hotbar[idx] ?? null
    const food = foodId ? foodMap.get(foodId) : undefined
    btn.classList.remove('empty', 'depleted', 'fav')
    if (!food) {
      btn.classList.add('empty')
      btn.dataset.food = ''
      btn.innerHTML = '+'
      btn.title = '空快捷槽（点击从背包放入食物）'
      return
    }
    const qty = inv[food.id] ?? 0
    const isFav = favorites.has(food.id)
    btn.dataset.food = food.id
    if (qty === 0) btn.classList.add('depleted')
    if (isFav) btn.classList.add('fav')
    btn.innerHTML = `${food.emoji}<span class="slot-qty">${qty}</span>`
    btn.title = qty > 0
      ? `${food.name} (+${food.hunger} 饱食 · 剩余 ${qty})${isFav ? ' ★ 最爱' : ''}`
      : `${food.name} 已吃完（点击去商店购买）`
  })

  if (!next.interactive || next.mode === 'paused' || isCovered(next.mode)) {
    document.body.classList.remove('hover-hotbar')
  }
}

function showHotbar() {
  if (!snapshot?.interactive || snapshot.mode === 'paused' || isCovered(snapshot.mode)) return
  if (hoverHideTimer !== undefined) {
    window.clearTimeout(hoverHideTimer)
    hoverHideTimer = undefined
  }
  document.body.classList.add('hover-hotbar')
}

function hideHotbarNow() {
  if (hoverHideTimer !== undefined) {
    window.clearTimeout(hoverHideTimer)
    hoverHideTimer = undefined
  }
  document.body.classList.remove('hover-hotbar')
}

function scheduleHideHotbar() {
  if (hoverHideTimer !== undefined) window.clearTimeout(hoverHideTimer)
  hoverHideTimer = window.setTimeout(() => {
    document.body.classList.remove('hover-hotbar')
    hoverHideTimer = undefined
  }, 220)
}

function openShop(tab: 'bag' | 'shop' | 'wardrobe') {
  void invoke('open_shop', { tab }).catch(() => {})
}

function triggerFeed(foodId: string) {
  if (!snapshot || snapshot.mode === 'paused' || isCovered(snapshot.mode)) return
  const qty = snapshot.inventory?.[foodId] ?? 0
  if (qty <= 0) {
    openShop('shop')
    return
  }
  void invoke<Snapshot>('feed_pet', { foodId })
    .then(next => apply(next))
    .catch(() => openShop('shop'))
}

if (hotbarEl) {
  hotbarEl.addEventListener('pointerdown', e => e.stopPropagation())
  hotbarEl.addEventListener('mouseenter', showHotbar)
  hotbarEl.addEventListener('mouseleave', scheduleHideHotbar)
}
for (const btn of slotButtons) {
  btn.addEventListener('click', event => {
    event.stopPropagation()
    const fid = btn.dataset.food
    if (!fid) {
      openShop('bag')
      return
    }
    triggerFeed(fid)
  })
}
btnBag?.addEventListener('click', e => { e.stopPropagation(); openShop('bag') })
btnShop?.addEventListener('click', e => { e.stopPropagation(); openShop('shop') })

// Strict hover-only reveal: appears only while mouse is inside the pet window.
document.documentElement.addEventListener('mouseenter', showHotbar)
document.documentElement.addEventListener('mousemove', showHotbar)
document.documentElement.addEventListener('mouseleave', scheduleHideHotbar)
window.addEventListener('blur', hideHotbarNow)

canvas.addEventListener('dblclick', event => {
  if (!snapshot?.interactive || snapshot.mode === 'paused' || isCovered(snapshot.mode)) return
  event.stopPropagation()
  const skin = resolveSkin(snapshot)
  const inv = snapshot.inventory ?? {}
  const fav = (skin.food?.favorites ?? []).find(id => (inv[id] ?? 0) > 0)
  const barAvail = (snapshot.hotbar ?? []).find((id): id is string => Boolean(id && (inv[id] ?? 0) > 0))
  const anyAvail = Object.entries(inv).find(([, c]) => c > 0)?.[0]
  const pick = fav ?? barAvail ?? anyAvail
  if (pick) triggerFeed(pick)
  else openShop('shop')
})

function draw(now: number) {
  frame = 0
  if (!snapshot || snapshot.mode === 'paused') return

  const elapsed = last ? Math.max(0, (now - last) / 1000) : 0
  const dt = Math.min(elapsed, .05)
  last = now
  time += dt
  pointerTtl = Math.max(0, pointerTtl - dt)
  const easing = 1 - Math.exp(-dt * 14)
  gazeX += ((pointerTtl > 0 ? targetX : 0) - gazeX) * easing
  gazeY += ((pointerTtl > 0 ? targetY : 0) - gazeY) * easing
  reaching += ((pointerTtl > 0 ? 1 : 0) - reaching) * easing
  click = Math.max(0, click - dt * 4.6)
  beat = Math.max(0, beat - dt * 6)
  energy = Math.max(0, energy - dt * 1.75)
  petting = Math.max(0, petting - dt * 1.4)
  bubble = Math.max(0, bubble - dt * 1.6)
  bubbleCooldown = Math.max(0, bubbleCooldown - dt)
  const width = Math.round(canvas.clientWidth * devicePixelRatio)
  const height = Math.round(canvas.clientHeight * devicePixelRatio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context.setTransform(width / 360, 0, 0, height / 300, 0, 0)
  const full = snapshot.keyboard === 'Full'
  const overhead = snapshot.angle === 'Overhead'
  const skin = resolveSkin(snapshot)
  drawPet(context, skin, {
    ember: emberMotion.step(Math.min(elapsed, .25), full, overhead, snapshot.bubbles),
    time, energy, beat, side, hit, gazeX, gazeY, reaching, click, petting, bubble,
    covered: isCovered(snapshot.mode),
    full, overhead,
    statusNotice: snapshot.statusNotice,
    equippedOutfits: snapshot.equippedOutfits,
  })
  frame = requestAnimationFrame(draw)
}

function apply(next: Snapshot) {
  if (snapshot && next.epoch <= snapshot.epoch) return
  const sameCharacterAndMode = snapshot
    && snapshot.dragon === next.dragon
    && snapshot.mode === next.mode
    && snapshot.keyboard === next.keyboard
    && snapshot.angle === next.angle
  if (!sameCharacterAndMode) {
    resetActivity()
    emberMotion.reset(isCovered(next.mode), next.mode === 'paused')
  }
  if (!next.interactive || next.mode === 'paused') press = undefined
  const skin = resolveSkin(next)
  if (skin.renderer === 'sprite') void loadSpriteSkin(skin).catch(() => {})
  else if (skin.renderer === 'ember') void loadEmber().catch(() => {})
  snapshot = next
  updateHotbarUi(next)
  canvas.style.cursor = next.interactive ? 'grab' : 'default'
  canvas.setAttribute('aria-label', skin.name + (isCovered(next.mode) ? '，捂眼中' : '，Desk Pet'))
  if (next.mode === 'paused') {
    cancelAnimationFrame(frame)
    frame = last = 0
    context.clearRect(0, 0, 360, 300)
  } else if (!frame) {
    frame = requestAnimationFrame(draw)
  }
}

function activity(pulse: Pulse) {
  if (snapshot?.mode !== 'active' || pulse.epoch !== snapshot.epoch || Date.now() > pulse.validUntil) return
  if (pulse.beat || pulse.tokenGain > 0) {
    snapshot = {
      ...snapshot,
      tokens: pulse.tokens,
      combo: pulse.combo,
      comboMultiplier: pulse.comboMultiplier,
    }
    updateTokenUi(pulse.tokens, pulse.combo, pulse.comboMultiplier)
  }
  if (pulse.direction) {
    emberMotion.direction(pulse.direction)
    const [x, y] = pulse.direction
    targetX = x
    targetY = y
    pointerTtl = 0.45
  }
  if (pulse.click) {
    emberMotion.click()
    click = 1
    pointerTtl = 0.45
  }
  if (pulse.beat) {
    emberMotion.beat(
      pulse.key ?? undefined,
      snapshot.keyboard === 'Full',
      snapshot.angle === 'Overhead',
      snapshot.keyEcho,
    )
    beat = 1
    side = -side
    hit = (hit + 17) % 3672
    energy = Math.min(1, energy + 0.22)
    if (snapshot.bubbles && bubbleCooldown === 0) {
      bubble = 1
      bubbleCooldown = 0.76
    }
  }
}

// A small local pointer gesture distinguishes a head pat from a free desktop drag.
let dragInFlight = false
let pendingDrag: { dx: number; dy: number; begin: boolean } | undefined

function flushDrag() {
  if (dragInFlight || !pendingDrag) return
  const payload = pendingDrag
  pendingDrag = undefined
  dragInFlight = true
  void invoke('move_pet', payload)
    .catch(() => {})
    .finally(() => {
      dragInFlight = false
      flushDrag()
    })
}

canvas.addEventListener('pointerdown', event => {
  if (!snapshot?.interactive || event.button !== 0) return
  press = {
    pointer: event.pointerId,
    x: event.screenX,
    y: event.screenY,
    dragging: false,
    head: ((event.clientX / canvas.clientWidth - 0.5) / 0.28) ** 2 +
      ((event.clientY / canvas.clientHeight - 0.36) / 0.24) ** 2 <= 1,
  }
  canvas.setPointerCapture(event.pointerId)
})
function move(event: PointerEvent) {
  if (!press || press.pointer !== event.pointerId) return
  const dx = event.screenX - press.x
  const dy = event.screenY - press.y
  const begin = !press.dragging
  if (begin && Math.hypot(dx, dy) < 4) return
  press.dragging = true
  canvas.style.cursor = 'grabbing'
  pendingDrag = { dx, dy, begin: pendingDrag?.begin || begin }
  flushDrag()
}
function endDrag(event: PointerEvent, allowPat: boolean) {
  if (press?.pointer !== event.pointerId) return
  if (press.dragging) move(event)
  if (allowPat && !press.dragging && press.head && snapshot && snapshot.mode !== 'paused' && !isCovered(snapshot.mode)) {
    petting = 1
    emberMotion.pat(event.clientX * 360 / canvas.clientWidth)
  }
  press = undefined
  canvas.style.cursor = snapshot?.interactive ? 'grab' : 'default'
}
canvas.addEventListener('pointermove', move)
canvas.addEventListener('pointerup', event => endDrag(event, true))
canvas.addEventListener('pointercancel', event => endDrag(event, false))
canvas.addEventListener('lostpointercapture', () => {
  press = undefined
  canvas.style.cursor = snapshot?.interactive ? 'grab' : 'default'
})

async function start() {
  await listen<Snapshot>('pet:state', event => apply(event.payload))
  await listen<Pulse>('pet:pulse', event => activity(event.payload))
  await listen<FeedEvent>('pet:feed', event => {
    emberMotion.feed(event.payload)
    if (snapshot) {
      snapshot = {
        ...snapshot,
        hunger: event.payload.hunger,
        feedCount: event.payload.feedCount,
        tokens: event.payload.tokens,
      }
      updateHotbarUi(snapshot)
    }
  })
  apply(await invoke<Snapshot>('snapshot'))
}

void start()
