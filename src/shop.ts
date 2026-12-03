import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { itemIconHtml } from './item-icons'
import { resolveSkin, type Snapshot } from './model'

const petTitle = document.querySelector<HTMLDivElement>('#pet-title')!
const petSub = document.querySelector<HTMLDivElement>('#pet-sub')!
const walletTokens = document.querySelector<HTMLSpanElement>('#wallet-tokens')!
const hungerFill = document.querySelector<HTMLDivElement>('#shop-hunger-fill')!
const hungerText = document.querySelector<HTMLSpanElement>('#shop-hunger-text')!
const content = document.querySelector<HTMLDivElement>('#content')!
const toastEl = document.querySelector<HTMLDivElement>('#toast')!
const hbSlots = Array.from(document.querySelectorAll<HTMLDivElement>('.hb-slot'))
const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab'))

const SLOT_LABELS: Record<string, string> = {
  headwear: '头饰',
  eyewear: '眼镜',
  collar: '脖饰',
  aura: '光环',
}

let state: Snapshot | undefined
let activeTab: 'bag' | 'shop' | 'wardrobe' = 'bag'
let selectedSlot = 0
let toastTimer: number | undefined

function showToast(msg: string) {
  toastEl.textContent = msg
  toastEl.classList.add('show')
  if (toastTimer !== undefined) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200)
}

function setTab(tab: 'bag' | 'shop' | 'wardrobe') {
  activeTab = tab
  for (const btn of tabBtns) {
    btn.classList.toggle('active', btn.dataset.tab === tab)
  }
  render()
}

for (const btn of tabBtns) {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tab as 'bag' | 'shop' | 'wardrobe'
    setTab(t)
  })
}

for (const el of hbSlots) {
  el.addEventListener('click', () => {
    selectedSlot = Number(el.dataset.hb ?? 0)
    renderHotbar()
  })
}

function renderHotbar() {
  if (!state) return
  const foodMap = new Map((state.foodCatalog ?? []).map(f => [f.id, f]))
  const inv = state.inventory ?? {}
  hbSlots.forEach((el, idx) => {
    el.classList.toggle('selected', idx === selectedSlot)
    const fid = state!.hotbar?.[idx] ?? null
    const food = fid ? foodMap.get(fid) : undefined
    if (!food) {
      el.innerHTML = `<span style="color:#64748b;font-size:11px">第 ${idx + 1} 格</span>`
      return
    }
    const qty = inv[food.id] ?? 0
    el.innerHTML = `${itemIconHtml(food.id, food.emoji, food.name)}<span style="font-size:11.5px;font-weight:700">×${qty}</span>`
    const clr = document.createElement('button')
    clr.className = 'clear'
    clr.textContent = '×'
    clr.title = '移出快捷栏'
    clr.addEventListener('click', async e => {
      e.stopPropagation()
      try {
        state = await invoke<Snapshot>('set_hotbar_slot', { slot: idx, foodId: null })
        render()
        showToast(`已清空第 ${idx + 1} 格`)
      } catch (err) {
        showToast(String(err))
      }
    })
    el.appendChild(clr)
  })
}

function renderBag() {
  if (!state) return
  const skin = resolveSkin(state)
  const favorites = new Set(skin.food?.favorites ?? [])
  const inv = state.inventory ?? {}
  const owned = (state.foodCatalog ?? []).filter(f => (inv[f.id] ?? 0) > 0)
  if (!owned.length) {
    content.innerHTML = '<div class="empty-state">背包空空如也～<br>去「🛒 零食商店」用敲键盘赚的 Token 买点零食吧！</div>'
    return
  }
  content.innerHTML = ''
  for (const food of owned) {
    const qty = inv[food.id] ?? 0
    const isFav = favorites.has(food.id)
    const barIdx = (state.hotbar ?? []).indexOf(food.id)
    const card = document.createElement('div')
    card.className = 'card'
    card.innerHTML = `
      <div class="card-left">
        <div class="icon-box">${itemIconHtml(food.id, food.emoji, food.name)}</div>
        <div>
          <div class="item-name">
            ${food.name}
            <span class="badge">库存 ${qty}</span>
            ${isFav ? '<span class="badge">★ 最爱</span>' : ''}
            ${barIdx >= 0 ? `<span class="badge slot">快捷栏 第${barIdx + 1}格</span>` : ''}
          </div>
          <div class="item-desc">饱食 +${food.hunger} · 选中上方格子后可放进侧边快捷栏</div>
        </div>
      </div>
      <div class="actions"></div>
    `
    const actions = card.querySelector('.actions')!

    const feedBtn = document.createElement('button')
    feedBtn.className = 'btn primary'
    feedBtn.textContent = '喂食'
    feedBtn.addEventListener('click', async () => {
      try {
        state = await invoke<Snapshot>('feed_pet', { foodId: food.id })
        render()
        showToast(`投喂了 ${food.emoji} ${food.name}`)
      } catch (err) {
        showToast(String(err))
      }
    })
    actions.appendChild(feedBtn)

    const pinBtn = document.createElement('button')
    pinBtn.className = 'btn'
    pinBtn.textContent = barIdx === selectedSlot ? `已在第 ${selectedSlot + 1} 格` : `放到第 ${selectedSlot + 1} 格`
    pinBtn.disabled = barIdx === selectedSlot
    pinBtn.addEventListener('click', async () => {
      try {
        state = await invoke<Snapshot>('set_hotbar_slot', { slot: selectedSlot, foodId: food.id })
        render()
        showToast(`已将 ${food.name} 放到侧边快捷栏第 ${selectedSlot + 1} 格`)
      } catch (err) {
        showToast(String(err))
      }
    })
    actions.appendChild(pinBtn)

    content.appendChild(card)
  }
}

function renderFoodShop() {
  if (!state) return
  const skin = resolveSkin(state)
  const favorites = new Set(skin.food?.favorites ?? [])
  const inv = state.inventory ?? {}
  const tokens = state.tokens ?? 0
  content.innerHTML = ''
  for (const food of state.foodCatalog ?? []) {
    const qty = inv[food.id] ?? 0
    const isFav = favorites.has(food.id)
    const card = document.createElement('div')
    card.className = 'card'
    card.innerHTML = `
      <div class="card-left">
        <div class="icon-box">${itemIconHtml(food.id, food.emoji, food.name)}</div>
        <div>
          <div class="item-name">
            ${food.name}
            ${isFav ? '<span class="badge">★ 最爱</span>' : ''}
            ${qty > 0 ? `<span class="badge slot">背包 ${qty}</span>` : ''}
          </div>
          <div class="item-desc">饱食 +${food.hunger} · ${food.desc}</div>
        </div>
      </div>
      <div class="actions"></div>
    `
    const actions = card.querySelector('.actions')!

    const buy1 = document.createElement('button')
    buy1.className = 'btn primary'
    buy1.textContent = `🪙 ${food.price}`
    buy1.disabled = tokens < food.price
    buy1.addEventListener('click', async () => {
      try {
        state = await invoke<Snapshot>('buy_food', { foodId: food.id, qty: 1 })
        render()
        showToast(`已购买 ${food.emoji} ${food.name} ×1`)
      } catch (err) {
        showToast(String(err))
      }
    })
    actions.appendChild(buy1)

    const buy5 = document.createElement('button')
    buy5.className = 'btn'
    buy5.textContent = `×5 (${food.price * 5})`
    buy5.disabled = tokens < food.price * 5
    buy5.addEventListener('click', async () => {
      try {
        state = await invoke<Snapshot>('buy_food', { foodId: food.id, qty: 5 })
        render()
        showToast(`已购买 ${food.emoji} ${food.name} ×5`)
      } catch (err) {
        showToast(String(err))
      }
    })
    actions.appendChild(buy5)

    content.appendChild(card)
  }
}

function renderWardrobe() {
  if (!state) return
  const owned = new Set(state.ownedOutfits ?? [])
  const equipped = state.equippedOutfits ?? {}
  const tokens = state.tokens ?? 0
  content.innerHTML = ''
  for (const outfit of state.outfitCatalog ?? []) {
    const isOwned = owned.has(outfit.id)
    const isWorn = equipped[outfit.slot] === outfit.id
    const card = document.createElement('div')
    card.className = 'card'
    card.innerHTML = `
      <div class="card-left">
        <div class="icon-box">${itemIconHtml(outfit.id, outfit.emoji, outfit.name)}</div>
        <div>
          <div class="item-name">
            ${outfit.name}
            <span class="badge slot">${SLOT_LABELS[outfit.slot] ?? outfit.slot}</span>
            ${isWorn ? '<span class="badge worn">已穿戴</span>' : ''}
          </div>
          <div class="item-desc">${outfit.desc}</div>
        </div>
      </div>
      <div class="actions"></div>
    `
    const actions = card.querySelector('.actions')!
    const btn = document.createElement('button')
    if (!isOwned) {
      btn.className = 'btn primary'
      btn.textContent = `🪙 ${outfit.price}`
      btn.disabled = tokens < outfit.price
      btn.addEventListener('click', async () => {
        try {
          state = await invoke<Snapshot>('buy_outfit', { outfitId: outfit.id })
          render()
          showToast(`购买并穿戴了 ${outfit.emoji} ${outfit.name}!`)
        } catch (err) {
          showToast(String(err))
        }
      })
    } else {
      btn.className = isWorn ? 'btn' : 'btn wear'
      btn.textContent = isWorn ? '脱下' : '穿戴'
      btn.addEventListener('click', async () => {
        try {
          state = await invoke<Snapshot>('toggle_outfit', { outfitId: outfit.id })
          render()
          showToast(isWorn ? `已脱下 ${outfit.name}` : `已穿戴 ${outfit.emoji} ${outfit.name}!`)
        } catch (err) {
          showToast(String(err))
        }
      })
    }
    actions.appendChild(btn)
    content.appendChild(card)
  }
}

function render() {
  if (!state) return
  const skin = resolveSkin(state)
  const hunger = Math.max(0, Math.min(100, Math.round(state.hunger ?? 85)))
  petTitle.textContent = `${skin.name} · 商店与背包`
  petSub.textContent = `累计投喂 ${state.feedCount ?? 0} 次 · 敲键盘赚 Token 买美食与装扮`
  walletTokens.textContent = String(state.tokens ?? 0)
  hungerFill.style.width = `${hunger}%`
  hungerFill.style.backgroundColor = hunger < 25 ? '#fb7185' : hunger < 50 ? '#facc15' : '#4ade80'
  hungerText.textContent = `${hunger}%`

  renderHotbar()
  if (activeTab === 'bag') renderBag()
  else if (activeTab === 'shop') renderFoodShop()
  else renderWardrobe()
}

async function start() {
  await listen<Snapshot>('pet:state', event => {
    state = event.payload
    render()
  })
  await listen<string>('shop:tab', event => {
    const t = event.payload
    if (t === 'bag' || t === 'shop' || t === 'wardrobe') setTab(t)
  })
  state = await invoke<Snapshot>('snapshot')
  render()
}

void start()
