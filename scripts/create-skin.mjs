#!/usr/bin/env node
/**
 * Create a Desk Pet character skin from raw chroma-key images (or transparent PNGs),
 * generate `skins/<id>/skin.json`, update `skins/categories.json` if needed,
 * and optionally install directly into the local Desk Pet app data directory.
 *
 * Usage:
 *   node scripts/create-skin.mjs \
 *     --id capybara \
 *     --name 卡皮巴拉 \
 *     --subtitle 情绪稳定 \
 *     --category pets \
 *     --category-name 萌宠系列 \
 *     --theme warm \
 *     --phrases "情绪稳定,发呆中,佛系干饭,泡澡~" \
 *     --idle /path/to/idle.jpg \
 *     --tap-left /path/to/tap_left.jpg \
 *     --happy /path/to/happy.jpg \
 *     --cover /path/to/cover.jpg \
 *     [--mouse /path/to/mouse.jpg] \
 *     [--install-local]
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
function flag(name, fallback = '') {
  const idx = args.indexOf(`--${name}`)
  return idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--') ? args[idx + 1] : fallback
}
const hasFlag = name => args.includes(`--${name}`)

const id = flag('id')
const name = flag('name')
const subtitle = flag('subtitle', '')
const author = flag('author', 'Desk Pet')
const category = flag('category', 'custom')
const categoryName = flag('category-name', category)
const themePreset = flag('theme', 'warm')
const phrasesRaw = flag('phrases', '哒哒 ♪,干饭啦,摸摸头,开心~')
const installLocal = hasFlag('install-local')

const frameInputs = {
  idle: flag('idle'),
  lower: flag('lower'),
  tap_left: flag('tap-left'),
  tap_right: flag('tap-right'),
  mouse: flag('mouse'),
  happy: flag('happy'),
  cover: flag('cover'),
  thin: flag('thin'),
  thin_tap_left: flag('thin-tap-left'),
  thin_tap_right: flag('thin-tap-right'),
  thin_mouse: flag('thin-mouse'),
  thin_happy: flag('thin-happy'),
  fat: flag('fat'),
  fat_tap_left: flag('fat-tap-left'),
  fat_tap_right: flag('fat-tap-right'),
  fat_mouse: flag('fat-mouse'),
  fat_happy: flag('fat-happy'),
}

if (!id || !name || !frameInputs.idle) {
  console.error('Usage: node scripts/create-skin.mjs --id <id> --name <displayName> --idle <imagePath> --lower <fullSittingPath> --tap-left <path> --tap-right <path> --mouse <path> --happy <path> --cover <path> --thin <path> --fat <path> [--category ...] [--category-name ...] [--theme warm|forest|ocean|pastel|dark] [--phrases "a,b,c"] [--install-local]')
  process.exit(1)
}
if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
  console.error(`Invalid skin id "${id}". Only letters, digits, '-' and '_' are allowed.`)
  process.exit(1)
}

const THEME_PRESETS = {
  warm: {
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
    sparkKind: 'hearts',
    sparkColors: ['#ff7c94', '#ffcf38'],
    palette: {
      ink: '#5c330c', deep: '#d69216', body: '#ffcf38', light: '#ffea78',
      belly: '#fff5cc', blush: '#ff8d7a', horn: '#f58a24', wing: '#ffe270',
      iris: '#3b2318', key: '#fff0c2', accent: '#ffd447',
    },
  },
  forest: {
    shadowRgb: '28,42,24',
    boardSide: '#2c3d2d',
    boardTop: ['#526e54', '#394f3b'],
    keySide: '#2c3d2d',
    keyBase: ['#f7f9eb', '#dde5c5'],
    keyAccent: ['#a8c996', '#7fa66d'],
    keyActive: ['#ffe566', '#84cc16'],
    keyLetter: '#1f3314',
    keyDash: '#47633c48',
    padSide: '#2b3b2c',
    padTop: ['#567358', '#3c523e'],
    padStripe: '#ecfccb22',
    mouseSide: '#304231',
    mouseTop: ['#f6f9e8', '#ced9b2'],
    mouseLine: '#506b48',
    wheelIdle: '#84cc16',
    wheelClick: '#facc15',
    bubbleBg: '#2b402cee',
    bubbleText: '#fef08a',
    sparkKind: 'sparkles',
    sparkColors: ['#a3e635', '#fde047'],
    palette: {
      ink: '#2b402c', deep: '#65a30d', body: '#a3e635', light: '#d9f99d',
      belly: '#f7fee7', blush: '#fb7185', horn: '#84cc16', wing: '#bef264',
      iris: '#1a2e05', key: '#ecfccb', accent: '#84cc16',
    },
  },
  ocean: {
    shadowRgb: '18,32,54',
    boardSide: '#1e324a',
    boardTop: ['#46668c', '#2c4666'],
    keySide: '#233954',
    keyBase: ['#f5f8fc', '#d5e4f5'],
    keyAccent: ['#8cc2f2', '#5c9cd9'],
    keyActive: ['#7dd3fc', '#2563eb'],
    keyLetter: '#0f2544',
    keyDash: '#3b648f48',
    padSide: '#213650',
    padTop: ['#4d6f96', '#335073'],
    padStripe: '#e0f2fe22',
    mouseSide: '#263e5c',
    mouseTop: ['#f4f8fc', '#c7dcf2'],
    mouseLine: '#4a7099',
    wheelIdle: '#60a5fa',
    wheelClick: '#38bdf8',
    bubbleBg: '#1e3a5fee',
    bubbleText: '#bae6fd',
    sparkKind: 'sparkles',
    sparkColors: ['#60a5fa', '#38bdf8'],
    palette: {
      ink: '#1e3a5f', deep: '#2563eb', body: '#60a5fa', light: '#93c5fd',
      belly: '#eff6ff', blush: '#f9a8d4', horn: '#38bdf8', wing: '#bfdbfe',
      iris: '#172554', key: '#dbeafe', accent: '#38bdf8',
    },
  },
  pastel: {
    shadowRgb: '52,28,38',
    boardSide: '#472c36',
    boardTop: ['#805466', '#5c3b48'],
    keySide: '#452a34',
    keyBase: ['#fff8fa', '#edd5e0'],
    keyAccent: ['#f7a8c8', '#d67ca2'],
    keyActive: ['#fde047', '#f472b6'],
    keyLetter: '#4a152b',
    keyDash: '#804d6348',
    padSide: '#4a2e38',
    padTop: ['#85586b', '#613e4d'],
    padStripe: '#fce7f326',
    mouseSide: '#4f323d',
    mouseTop: ['#fff5f8', '#e3c5d3'],
    mouseLine: '#855268',
    wheelIdle: '#f472b6',
    wheelClick: '#fde047',
    bubbleBg: '#4d2c3aee',
    bubbleText: '#fbcfe8',
    sparkKind: 'hearts',
    sparkColors: ['#f472b6', '#fde047'],
    palette: {
      ink: '#4a152b', deep: '#db2777', body: '#f9a8d4', light: '#fbcfe8',
      belly: '#fdf2f8', blush: '#fb7185', horn: '#f472b6', wing: '#fce7f3',
      iris: '#500724', key: '#fce7f3', accent: '#f472b6',
    },
  },
  dark: {
    shadowRgb: '14,18,28',
    boardSide: '#141920',
    boardTop: ['#2d3642', '#1b222b'],
    keySide: '#10151c',
    keyBase: ['#343f4d', '#242d38'],
    keyAccent: ['#4e5d6e', '#364252'],
    keyActive: ['#fff04d', '#22d3ee'],
    keyLetter: '#0f172a',
    keyDash: '#94a3b84a',
    padSide: '#151b23',
    padTop: ['#2e3847', '#1d2530'],
    padStripe: '#38bdf822',
    mouseSide: '#171d26',
    mouseTop: ['#3a4657', '#232c38'],
    mouseLine: '#94a3b866',
    wheelIdle: '#38bdf8',
    wheelClick: '#facc15',
    bubbleBg: '#161e2aee',
    bubbleText: '#facc15',
    sparkKind: 'sparkles',
    sparkColors: ['#facc15', '#38bdf8'],
    palette: {
      ink: '#0f172a', deep: '#334155', body: '#64748b', light: '#94a3b8',
      belly: '#f1f5f9', blush: '#fb7185', horn: '#38bdf8', wing: '#cbd5e1',
      iris: '#0f172a', key: '#334155', accent: '#38bdf8',
    },
  },
}

const preset = THEME_PRESETS[themePreset] || THEME_PRESETS.warm
const phrases = phrasesRaw.split(/[,，]/).map(s => s.trim()).filter(Boolean)
const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const skinDir = path.join(repoRoot, 'skins', id)
fs.mkdirSync(skinDir, { recursive: true })

// Extract / chroma-key / resize all 9 unified frames via Python PIL helper
const pyScript = `
import os, sys
from pathlib import Path
from PIL import Image, ImageOps

repo = Path(sys.argv[1])
out_dir = Path(sys.argv[2])
entries = dict(arg.split("=", 1) for arg in sys.argv[3:])
sys.path.insert(0, str(repo / "art"))
from extract_skin import chroma_key_auto, fit_to_pet_canvas

def has_transparency(img):
    if img.mode != "RGBA":
        return False
    return img.getchannel("A").getextrema()[0] < 250

def to_rgba(path_str):
    im = Image.open(path_str)
    return im.convert("RGBA") if has_transparency(im) else chroma_key_auto(im)

def find_belly_cut_y(idle_rgba):
    a = idle_rgba.getchannel("A")
    ys = []
    for x in range(350, 514, 4):
        for y in range(700, 420, -1):
            if a.getpixel((x, y)) > 128:
                ys.append(y)
                break
    ys.sort()
    return ys[len(ys) // 2] if ys else 600

def align_and_feather_lower(raw_rgba, idle_rgba):
    keyed = raw_rgba.resize((864, 864), Image.Resampling.LANCZOS)
    kb = keyed.getchannel("A").crop((0, 0, 864, 460)).point(lambda v: 255 if v > 128 else 0).getbbox()
    ib = idle_rgba.getchannel("A").crop((0, 0, 864, 460)).point(lambda v: 255 if v > 128 else 0).getbbox()
    if kb and ib:
        kw, iw = max(1, kb[2] - kb[0]), max(1, ib[2] - ib[0])
        scale = max(0.85, min(1.15, iw / kw))
        kcx, ktop = (kb[0] + kb[2]) / 2.0, kb[1]
        icx, itop = (ib[0] + ib[2]) / 2.0, ib[1]
        resized = keyed.resize((int(round(864 * scale)), int(round(864 * scale))), Image.Resampling.LANCZOS)
        aligned = Image.new("RGBA", (864, 864), (0, 0, 0, 0))
        aligned.paste(resized, (int(round(icx - kcx * scale)), int(round(itop - ktop * scale))))
    else:
        aligned = keyed
    cut_y = find_belly_cut_y(idle_rgba)
    y_full = max(480, cut_y - 10)
    y_start = max(460, y_full - 16)
    span = max(1, y_full - y_start)
    px = aligned.load()
    for y in range(864):
        if y < y_start:
            for x in range(864):
                px[x, y] = (0, 0, 0, 0)
        elif y < y_full:
            f = (y - y_start) / span
            for x in range(864):
                r, g, b, a = px[x, y]
                if a:
                    px[x, y] = (r, g, b, int(a * f))
    return aligned

# Process idle first so lower can align against it
idle_rgba = fit_to_pet_canvas(to_rgba(entries["idle"]))
idle_rgba.save(out_dir / "idle.png", optimize=True)
print("Saved idle.png (864x720)")

for frame in ("tap_left", "tap_right", "mouse", "happy", "cover"):
    if frame not in entries:
        continue
    out_img = fit_to_pet_canvas(to_rgba(entries[frame]))
    out_img.save(out_dir / f"{frame}.png", optimize=True)
    print(f"Saved {frame}.png (864x720)")

if "tap_left" in entries and "tap_right" not in entries:
    mirrored = ImageOps.mirror(Image.open(out_dir / "tap_left.png"))
    mirrored.save(out_dir / "tap_right.png", optimize=True)
    print("Mirrored tap_right.png (864x720)")

if "lower" in entries:
    lower_img = align_and_feather_lower(to_rgba(entries["lower"]), idle_rgba)
    lower_img.save(out_dir / "lower.png", optimize=True)
    print("Saved aligned lower.png (864x864)")

for frame in (
    "thin", "thin_tap_left", "thin_tap_right", "thin_mouse", "thin_happy",
    "fat", "fat_tap_left", "fat_tap_right", "fat_mouse", "fat_happy",
):
    if frame not in entries:
        continue
    full_img = to_rgba(entries[frame]).resize((864, 864), Image.Resampling.LANCZOS)
    full_img.save(out_dir / f"{frame}.png", optimize=True)
    print(f"Saved {frame}.png (864x864)")

required = ["idle", "lower", "tap_left", "tap_right", "mouse", "happy", "cover", "thin", "fat"]
missing = [f for f in required if not (out_dir / f"{f}.png").exists()]
if missing:
    print(f"WARNING: Missing unified standard frames: {', '.join(missing)}")
else:
    print("All 9 unified standard frames verified!")
`

const frameArgs = Object.entries(frameInputs)
  .filter(([, p]) => Boolean(p))
  .map(([k, p]) => `${k}=${path.resolve(p)}`)

execFileSync('python3', ['-c', pyScript, repoRoot, skinDir, ...frameArgs], { stdio: 'inherit' })

// Update categories.json if this category is new
const catFile = path.join(repoRoot, 'skins', 'categories.json')
const categories = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : []
let catEntry = categories.find(c => c.id === category)
if (!catEntry) {
  catEntry = { id: category, name: categoryName, order: categories.length + 1 }
  categories.push(catEntry)
  fs.writeFileSync(catFile, JSON.stringify(categories, null, 2) + '\n')
  console.log(`Added new category "${catEntry.name}" (${catEntry.id}) to skins/categories.json`)
}

const { palette, ...themeFields } = preset
const skinJson = {
  id,
  name,
  subtitle,
  author,
  category: catEntry.id,
  categoryName: catEntry.name,
  order: 50,
  renderer: 'sprite',
  theme: {
    ...themeFields,
    phrases: phrases.length ? phrases : ['哒哒 ♪'],
  },
  food: {
    favorites: ['chicken', 'milk_tea'],
    reactions: ['真香~', '大满足!', '还想吃~'],
  },
  palette,
  shape: { ears: 'flame', spines: 0, freckles: 0 },
}
fs.writeFileSync(path.join(skinDir, 'skin.json'), JSON.stringify(skinJson, null, 2) + '\n')
console.log(`Created skin metadata at ${path.join(skinDir, 'skin.json')}`)

if (installLocal) {
  const appData = process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Application Support', 'com.convaxai.desk-pet', 'skins', id)
    : process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'com.convaxai.desk-pet', 'skins', id)
      : path.join(os.homedir(), '.local', 'share', 'com.convaxai.desk-pet', 'skins', id)
  fs.mkdirSync(appData, { recursive: true })
  for (const file of fs.readdirSync(skinDir)) {
    if (file === 'skin.json' || file.endsWith('.png')) {
      fs.copyFileSync(path.join(skinDir, file), path.join(appData, file))
    }
  }
  fs.writeFileSync(path.join(appData, '.version'), 'local')
  console.log(`Installed locally to ${appData}`)
  console.log('Now click "角色 → 🔄 刷新并同步角色库" in Desk Pet to switch to it immediately!')
}
