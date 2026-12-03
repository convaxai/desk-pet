import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { drawPet } from './draw'
import { loadEmber } from './draw-ember'
import { loadSpriteSkin } from './draw-sprite'
import { EmberMotion } from './ember-motion'
import { itemIconHtml } from './item-icons'
import { FALLBACK_SKIN, isCovered, resolveSkin, type FeedEvent, type Pulse, type Snapshot } from './model'

const canvas = document.querySelector<HTMLCanvasElement>('#pet')!
const sideDock = document.querySelector<HTMLDivElement>('#side-dock')
const btnFeed = document.querySelector<HTMLButtonElement>('#btn-feed')
const btnAuth = document.querySelector<HTMLButtonElement>('#btn-auth')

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
let press: { pointer: number; x: number; y: number; head: boolean; dragging: boolean } | undefined

function resetActivity() {
  gazeX = gazeY = targetX = targetY = pointerTtl = reaching = click = 0
  beat = energy = bubble = bubbleCooldown = petting = 0
  side = -1
  hit = 0
}

function setDockVisible(visible: boolean) {
  const allowed = Boolean(snapshot?.interactive && snapshot.mode !== 'paused' && !isCovered(snapshot.mode))
  document.body.classList.toggle('dock-open', visible && allowed)
}

function updateDockUi(next: Snapshot) {
  const hunger = Math.max(0, Math.min(100, Math.round(next.hunger ?? 85)))
  const rations = Math.max(0, next.rations ?? 0)
  emberMotion.setHunger(hunger)

  const hasRations = rations > 0
  const needsAuth = next.mode === 'needsPermission' || next.mode === 'unavailable'

  if (btnFeed) {
    if (hasRations) {
      btnFeed.innerHTML = `${itemIconHtml('chicken', '🍗', '口粮')}<span class="slot-qty">${rations}</span>`
      btnFeed.title = `投喂一份口粮（剩余 ${rations} · 敲键盘自动获得）`
      btnFeed.classList.add('visible')
    } else {
      btnFeed.classList.remove('visible')
    }
  }
  if (btnAuth) {
    btnAuth.classList.toggle('visible', needsAuth)
  }
  if (sideDock) {
    sideDock.classList.toggle('has-items', hasRations || needsAuth)
  }

  if (!next.interactive || next.mode === 'paused' || isCovered(next.mode) || (!hasRations && !needsAuth)) {
    document.body.classList.remove('dock-open')
  }
}

function triggerFeed() {
  if (!snapshot || snapshot.mode === 'paused' || isCovered(snapshot.mode)) return
  if ((snapshot.rations ?? 0) <= 0) return
  void invoke<Snapshot>('feed_pet')
    .then(next => apply(next))
    .catch(() => {})
}

if (sideDock) {
  sideDock.addEventListener('pointerdown', e => e.stopPropagation())
}
btnFeed?.addEventListener('click', e => {
  e.stopPropagation()
  triggerFeed()
})
btnAuth?.addEventListener('click', e => {
  e.stopPropagation()
  void invoke('open_input_settings').catch(() => {})
})

canvas.addEventListener('dblclick', event => {
  if (!snapshot?.interactive || snapshot.mode === 'paused' || isCovered(snapshot.mode)) return
  event.stopPropagation()
  triggerFeed()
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
  updateDockUi(next)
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
  if (pulse.rationEarned) {
    snapshot = { ...snapshot, rations: pulse.rations }
    updateDockUi(snapshot)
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

// Native OS window dragging (120Hz smooth, works on first click without focusing thanks to acceptFirstMouse).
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
})

canvas.addEventListener('pointermove', event => {
  if (!press || press.pointer !== event.pointerId || press.dragging) return
  if (Math.hypot(event.screenX - press.x, event.screenY - press.y) < 3) return
  press.dragging = true
  press = undefined
  void invoke('start_drag').catch(() => {})
})

function endPress(event: PointerEvent, allowPat: boolean) {
  if (press?.pointer !== event.pointerId) return
  if (allowPat && !press.dragging && press.head && snapshot && snapshot.mode !== 'paused' && !isCovered(snapshot.mode)) {
    petting = 1
    emberMotion.pat(event.clientX * 360 / canvas.clientWidth)
  }
  press = undefined
}

canvas.addEventListener('pointerup', event => endPress(event, true))
canvas.addEventListener('pointercancel', event => endPress(event, false))

async function start() {
  await listen<Snapshot>('pet:state', event => apply(event.payload))
  await listen<Pulse>('pet:pulse', event => activity(event.payload))
  await listen<boolean>('pet:hover', event => setDockVisible(event.payload))
  await listen<FeedEvent>('pet:feed', event => {
    emberMotion.feed(event.payload)
    if (snapshot) {
      snapshot = {
        ...snapshot,
        hunger: event.payload.hunger,
        rations: event.payload.rations,
        feedCount: event.payload.feedCount,
      }
      updateDockUi(snapshot)
    }
  })
  apply(await invoke<Snapshot>('snapshot'))
}

void start()
