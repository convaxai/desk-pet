export interface SkinPalette {
  ink: string
  deep: string
  body: string
  light: string
  belly: string
  blush: string
  horn: string
  wing: string
  iris: string
  key: string
  accent: string
}

export interface SkinShape {
  ears: 'flame' | 'leaf' | 'moon' | string
  spines: number
  freckles: number
}

export interface SpriteTheme {
  shadowRgb: string
  boardSide: string
  boardTop: [string, string]
  keySide: string
  keyBase: [string, string]
  keyAccent: [string, string]
  keyActive: [string, string]
  keyLetter: string
  keyDash: string
  padSide: string
  padTop: [string, string]
  padStripe: string
  mouseSide: string
  mouseTop: [string, string]
  mouseLine: string
  wheelIdle: string
  wheelClick: string
  bubbleBg: string
  bubbleText: string
  phrases: string[]
  sparkKind: 'hearts' | 'sparkles' | string
  sparkColors: [string, string]
}

export interface SkinFood {
  favorites?: string[]
  reactions?: string[]
}

export interface Skin {
  id: string
  name: string
  subtitle?: string
  author: string
  category?: string
  categoryName?: string
  renderer: 'sprite' | 'ember' | 'vector' | string
  version: string
  frames?: string[]
  installed?: boolean
  updateAvailable?: boolean
  remote?: boolean
  theme?: SpriteTheme | null
  food?: SkinFood | null
  palette: SkinPalette
  shape: SkinShape
}

export type Mode =
  | 'idle'
  | 'needsPermission'
  | 'unavailable'
  | 'active'
  | 'covered'
  | 'secure'
  | 'privacyUnknown'
  | 'paused'
  | 'practice'

export interface FoodCatalogItem {
  id: string
  emoji: string
  name: string
  hunger: number
  price: number
  desc: string
}

export interface OutfitCatalogItem {
  id: string
  emoji: string
  name: string
  slot: string
  price: number
  desc: string
}

export interface Snapshot {
  epoch: number
  mode: Mode
  dragon: string
  skins: Skin[]
  statusNotice?: string | null
  keyboard: 'Compact' | 'Full'
  angle: 'Front' | 'Overhead'
  bubbles: boolean
  keyEcho: boolean
  interactive: boolean
  demoAllowed: boolean
  hunger: number
  feedCount: number
  tokens: number
  combo: number
  comboMultiplier: number
  inventory: Record<string, number>
  hotbar: (string | null)[]
  ownedOutfits: string[]
  equippedOutfits: Record<string, string>
  foodCatalog: FoodCatalogItem[]
  outfitCatalog: OutfitCatalogItem[]
}

export interface FeedEvent {
  epoch: number
  foodId: string
  emoji: string
  label: string
  favorite: boolean
  bonus: boolean
  stuffed: boolean
  reaction: string
  hunger: number
  feedCount: number
  tokens: number
}

export interface Pulse {
  epoch: number
  validUntil: number
  beat: boolean
  key?: string | null
  click: boolean
  direction: [number, number] | null
  tokens: number
  combo: number
  comboMultiplier: number
  tokenGain: number
}

export const FALLBACK_SKIN: Skin = {
  id: 'nailong',
  name: '奶龙',
  author: 'Desk Pet',
  category: 'nailong',
  categoryName: '奶龙家族',
  renderer: 'sprite',
  version: 'builtin',
  frames: ['idle', 'tap_left', 'tap_right', 'happy', 'cover', 'mouse'],
  installed: true,
  remote: false,
  theme: {
    shadowRgb: '42,28,12',
    boardSide: '#3b2e22',
    boardTop: ['#6b5a4b', '#4d3e32'],
    keySide: '#3d3025',
    keyBase: ['#fff6df', '#e5d4b3'],
    keyAccent: ['#d8c29b', '#b59b73'],
    keyActive: ['#ffe76b', '#f2a124'],
    keyLetter: '#5c330c',
    keyDash: '#735b3d48',
    padSide: '#3e3124',
    padTop: ['#756352', '#57483b'],
    padStripe: '#fff0cc1e',
    mouseSide: '#473626',
    mouseTop: ['#fff5d6', '#d6bc8a'],
    mouseLine: '#7a5d3b',
    wheelIdle: '#9c7848',
    wheelClick: '#ffd942',
    bubbleBg: '#473624ee',
    bubbleText: '#ffe56b',
    phrases: ['大肚肚~', '嘿嘿 ♪', '干饭啦', '哒哒 ♪'],
    sparkKind: 'hearts',
    sparkColors: ['#ff7c94', '#ffcf38'],
  },
  palette: {
    ink: '#5c330c', deep: '#d69216', body: '#ffcf38', light: '#ffea78',
    belly: '#fff5cc', blush: '#ff8d7a', horn: '#f58a24', wing: '#ffe270',
    iris: '#16a34a', key: '#fff0c2', accent: '#ffd447',
  },
  shape: { ears: 'flame', spines: 3, freckles: 0 },
}

export function resolveSkin(snapshot: Snapshot | undefined): Skin {
  if (!snapshot) return FALLBACK_SKIN
  return snapshot.skins.find(s => s.id === snapshot.dragon)
    ?? snapshot.skins.find(s => s.id === 'nailong')
    ?? snapshot.skins[0]
    ?? FALLBACK_SKIN
}

export function isCovered(mode: Mode): boolean {
  return mode === 'covered' || mode === 'secure' || mode === 'privacyUnknown'
}
