import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { drawPet } from './draw'
import { loadEmber } from './draw-ember'
import { loadSpriteSkin } from './draw-sprite'
import { practiceEmber } from './ember-motion'
import { FALLBACK_SKIN, isCovered, resolveSkin, type Snapshot } from './model'

const practice = document.querySelector<HTMLButtonElement>('#practice')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const canvas = document.querySelector<HTMLCanvasElement>('#preview')!
const ctx = canvas.getContext('2d')!

let snapshot: Snapshot | undefined
let sample: string | undefined
let sampleStarted = 0
let illustration = 0
let expiry: number | undefined
let revision = 0
let checking = false

function focused() {
  return document.hasFocus() && !document.hidden && document.activeElement === practice
}

function paint() {
  cancelAnimationFrame(illustration)
  const width = Math.round(canvas.clientWidth * devicePixelRatio)
  const height = Math.round(canvas.clientHeight * devicePixelRatio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  ctx.setTransform(width / 360, 0, 0, height / 300, 0, 0)
  const letter = sample
  practice.textContent = letter ?? (focused() && snapshot?.demoAllowed ? '可以按 A–Z' : '点击开始练习')
  practice.dataset.ready = String(snapshot?.demoAllowed === true)
  practice.dataset.letter = String(Boolean(letter))
  if (!snapshot) return
  const covered = isCovered(snapshot.mode)
  const full = snapshot.keyboard === 'Full'
  const overhead = snapshot.angle === 'Overhead'
  const skin = resolveSkin(snapshot)
  drawPet(ctx, skin, {
    ember: practiceEmber(full, overhead, letter, (performance.now() - sampleStarted) / 1000, covered),
    time: 0, energy: letter ? 0.35 : 0, beat: letter ? 0.85 : 0, hit: -1, letter,
    side: letter && letter < 'N' ? -1 : 1,
    gazeX: 0, gazeY: 0, reaching: 0, click: 0, petting: 0, bubble: 0,
    covered, full, overhead,
  })
  if (letter && !covered && (skin.renderer === 'sprite' || skin.renderer === 'ember')) {
    illustration = requestAnimationFrame(paint)
  }
}

function clear() {
  revision += 1
  sample = undefined
  window.clearTimeout(expiry)
  paint()
}

function apply(next: Snapshot) {
  if (snapshot && next.epoch <= snapshot.epoch) return
  snapshot = next
  const skin = resolveSkin(next)
  if (skin.renderer === 'sprite') void loadSpriteSkin(skin).then(paint).catch(() => {})
  else if (skin.renderer === 'ember') void loadEmber().then(paint).catch(() => {})
  practice.setAttribute('aria-disabled', String(!next.demoAllowed))
  status.textContent = next.demoAllowed
    ? '练习区有焦点时才显示字母。'
    : '练习暂不可用。请检查捂眼、暂停或系统隐私状态。'
  clear()
}

practice.addEventListener('click', event => {
  if (event.isTrusted) practice.focus()
})
practice.addEventListener('focus', paint)
practice.addEventListener('blur', clear)
window.addEventListener('blur', clear)
window.addEventListener('pagehide', clear)
window.addEventListener('resize', paint)
document.addEventListener('visibilitychange', clear)

practice.addEventListener('keydown', async event => {
  if (!snapshot?.demoAllowed || !focused() || checking || !event.isTrusted ||
      event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
      !/^[a-z]$/i.test(event.key)) return

  event.preventDefault()
  const letter = event.key.toUpperCase()
  const epoch = snapshot.epoch
  const received = performance.now()
  clear()
  const request = revision
  checking = true
  try {
    if (!await invoke<boolean>('practice_allowed', { epoch }) ||
        revision !== request || !focused() || snapshot?.epoch !== epoch || performance.now() - received > 160) return
    sample = letter
    sampleStarted = performance.now()
    expiry = window.setTimeout(clear, 480)
    paint()
  } catch {
    clear()
  } finally {
    checking = false
  }
})

async function start() {
  await listen<Snapshot>('pet:state', event => apply(event.payload))
  apply(await invoke<Snapshot>('snapshot'))
}

void Promise.all([loadSpriteSkin(FALLBACK_SKIN), loadEmber()]).then(paint).catch(() => {})
void start()
