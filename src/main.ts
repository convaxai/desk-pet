import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { drawPet } from './draw'
import { loadEmber } from './draw-ember'
import { loadSpriteSkin } from './draw-sprite'
import { EmberMotion } from './ember-motion'
import { FALLBACK_SKIN, isCovered, resolveSkin, type Pulse, type Snapshot } from './model'

const canvas = document.querySelector<HTMLCanvasElement>('#pet')!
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
  resetActivity()
  emberMotion.reset(isCovered(next.mode), next.mode === 'paused')
  if (!next.interactive || next.mode === 'paused') press = undefined
  const skin = resolveSkin(next)
  if (skin.renderer === 'sprite') void loadSpriteSkin(skin).catch(() => {})
  else if (skin.renderer === 'ember') void loadEmber().catch(() => {})
  snapshot = next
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
  apply(await invoke<Snapshot>('snapshot'))
}

void start()
