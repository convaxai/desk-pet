---
name: create-desk-pet-character
description: Create, chroma-key, theme, local-install, or GitHub-publish custom characters and categories for Desk Pet (`convaxai/desk-pet`). Use when the user asks to create a new desktop pet character, turn a photo/meme/IP into a Desk Pet skin, add a new character category, or publish skins to GitHub Release.
---

# Create a Desk Pet Character

This skill turns any character description, meme, or reference image into a fully animated **Desk Pet** character following the **Unified 9-Frame Standard**, complete with custom keyboard/mouse palette, floating phrases, category placement, instant local installation, and optional GitHub Release publishing.

## 1. Gather Character Spec

Collect (or infer sensible defaults from the user's request):
- **`id`**: ASCII slug (`[a-zA-Z0-9_-]+`, e.g. `capybara`, `shiba`, `gundam`)
- **`name`**: Short display name (e.g. `卡皮巴拉`)
- **`subtitle`**: 2–6 char tagline shown in tray menu (e.g. `情绪稳定`)
- **`category` & `category-name`**: Existing category (`nailong` 奶龙家族 / `yellow-universe` 黄色宇宙 / `classic` 原创小龙) OR any brand-new category (e.g. `pets` / `萌宠系列`, `anime` / `二次元`)
- **`theme`**: Keyboard/mouse theme preset (`warm`, `forest`, `ocean`, `pastel`, `dark`)
- **`phrases`**: 3–4 short meme/status phrases for bubble popups (comma-separated)

## 2. Unified 9-Frame Standard (REQUIRED for Every Character!)

Every Desk Pet sprite character MUST have **all 9 consistent frames** on a flat solid `#0044FF` cobalt blue chroma-key background (or `#00FF00` pure green screen if the character itself is bright blue) with zero gradients, zero floor shadows, and zero props/keyboard/mouse/desk:

| # | Frame | Aspect / Size | Purpose |
|---|-------|---------------|---------|
| 1 | `idle.png` | `864×720` (6:5) | Neutral sitting upper torso with both paws resting along the invisible desk line |
| 2 | `lower.png` | `864×864` (1:1) | Matching full 3D sitting lower body + hind legs/feet drawn behind keyboard & mousepad (zero clipping) |
| 3 | `tap_left.png` | `864×720` (6:5) | Viewer-left paw raised to tap the keyboard |
| 4 | `tap_right.png` | `864×720` (6:5) | Viewer-right paw raised to tap the keyboard (generate directly if character is asymmetric/has a tail; otherwise auto-mirrored from `tap_left`) |
| 5 | `mouse.png` | `864×720` (6:5) | **Required!** Viewer-left arm clearly stretched outward to the viewer-left as if holding & moving a mouse |
| 6 | `happy.png` | `864×720` (6:5) | Joyful smiling pose (`^ ^` eyes, rosy cheeks) for head pats & feeding celebration |
| 7 | `cover.png` | `864×720` (6:5) | Both paws raised in front of face to cover eyes (password privacy mode) |
| 8 | `thin.png` | `864×864` (1:1) | **Real re-drawn skinny/starving full-body version** — gaunt sunken cheeks, slim limbs, deflated belly, watery pleading eyes (NEVER fake horizontal scaling!) |
| 9 | `fat.png` | `864×864` (1:1) | **Real re-drawn chubby/overfed full-body version** — giant spherical round belly, extra puffy rosy cheeks, cute double chin, blissful crescent eyes |

### Optional Full-Body Action Sub-Frames (`thin_*` / `fat_*`)
To make typing and mouse-reaching animations show dedicated arm poses while skinny or fat (in addition to Desk Pet's built-in non-snapping `thin` / `fat` tap & mouse-lean animation), you can also supply `864×864` full-body variants:
- `thin_tap_left.png`, `thin_tap_right.png`, `thin_mouse.png`, `thin_happy.png`
- `fat_tap_left.png`, `fat_tap_right.png`, `fat_mouse.png`, `fat_happy.png`
Pass them via `--thin-tap-left`, `--thin-tap-right`, `--thin-mouse`, `--fat-tap-left`, `--fat-tap-right`, `--fat-mouse` to `scripts/create-skin.mjs`.

### Prompt Templates

1. **`idle` (Base Reference, 4:3 on `#0044FF`)**:
   > Generate a single 3D Pixar/Vinyl-toy style character sprite on a completely flat, solid pure cobalt blue (`#0044FF`) chroma-key background with zero gradients, zero shadows on the background, and zero props/keyboard/desk.
   > - Front-facing waist-up bust view, centered horizontally, 4:3 aspect ratio.
   > - Bottom edge of torso and both front paws/hands resting cleanly along an invisible horizontal desk line near the bottom 15% of the frame.
   > - Character details: `<INSERT CHARACTER DESCRIPTION / REFERENCE DETAILS>`

2. **Upper Action Frames (Edit directly from `idle` on `#0044FF` so alignment is pixel-identical)**:
   - **`mouse`**: Keep identical character, position, texture, and bottom cut line; extend ONLY the viewer-LEFT arm clearly outward to the far viewer-left and slightly forward as if holding a computer mouse (viewer-right paw stays down).
   - **`tap_left`**: Lift ONLY the viewer-LEFT paw clearly upward in a cute keyboard-tapping motion.
   - **`tap_right`**: Lift ONLY the viewer-RIGHT paw clearly upward (keep any tail/accessories on their original side!).
   - **`happy`**: Eyes curved shut in cheerful `^ ^` arcs, joyful big smile, rosy cheeks.
   - **`cover`**: Raise BOTH paws in front of the face to shyly cover both eyes.

3. **Full-Body Frames (`lower`, `thin`, `fat` — 1:1 square on `#0044FF`)**:
   - **`lower`**: Pad `idle` onto the top `864×720` of an `864×864` `#0044FF` square and edit to seamlessly extend ONLY below the bottom cut line into a matching 3D sitting lower belly + cute sitting legs/feet (same fur/matte texture & lighting!). `scripts/create-skin.mjs` automatically aligns it to `idle` and feathers `cut_y - 26 .. cut_y - 10` so moving paws never ghost.
   - **`thin`**: Edit from the full-body (`idle + lower`) image — re-sculpt as **visibly starving & skinny** (gaunt hollowed cheeks, narrow torso, skinny noodle arms & legs, deflated belly, watery pleading eyes, sad downturned mouth).
   - **`fat`**: Edit from the full-body (`idle + lower`) image — re-sculpt as **visibly super chubby & overfed** (giant spherical belly, puffy rosy cheeks, cute double chin, stubby plump limbs, blissful squinting smile).

## 3. Process, Register & Local-Install with One Command

Run from the `desk-pet` repository root:

```bash
node scripts/create-skin.mjs \
  --id <id> \
  --name "<中文或英文名>" \
  --subtitle "<简短副标题>" \
  --category <category-id> \
  --category-name "<分类名称>" \
  --theme <warm|forest|ocean|pastel|dark> \
  --phrases "<热梗1>,<热梗2>,<热梗3>,<热梗4>" \
  --idle /path/to/idle.jpg \
  --lower /path/to/full_lower.jpg \
  --tap-left /path/to/tap_left.jpg \
  --tap-right /path/to/tap_right.jpg \
  --mouse /path/to/mouse.jpg \
  --happy /path/to/happy.jpg \
  --cover /path/to/cover.jpg \
  --thin /path/to/thin.jpg \
  --fat /path/to/fat.jpg \
  --install-local
```

What this automatically does:
1. Chroma-keys all 9 frames cleanly (`864×720` for upper action frames; `864×864` aligned & seamlessly feathered for `lower.png`; `864×864` full-body for `thin.png` & `fat.png`).
2. Mirrors `tap_left` → `tap_right.png` if `--tap-right` is omitted (only recommended for symmetric characters).
3. Validates unified 9-frame completeness, writes `skins/<id>/skin.json`, and registers any new category in `skins/categories.json`.
4. Copies the finished character directly into the local Desk Pet data folder (`~/Library/Application Support/com.convaxai.desk-pet/skins/<id>/` on macOS or `%APPDATA%\com.convaxai.desk-pet\skins\<id>\` on Windows).

Remind the user to click **「角色 → 🔄 检查并更新角色」** in Desk Pet to switch to the new character immediately — no app rebuild needed!

## 4. Publish to GitHub Release (Optional)

```bash
git add skins/<id> skins/categories.json
git commit -m "feat(skins): add <id> (<name>)"
git push origin main
```

GitHub Actions (`.github/workflows/skins-release.yml`) automatically validates, packs `skin-<id>.tar.gz`, updates `skins-registry.json`, and publishes a new `Latest` GitHub Release so every Desk Pet client can dynamically download it.
