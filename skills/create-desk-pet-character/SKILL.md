---
name: create-desk-pet-character
description: Create, chroma-key, theme, local-install, or GitHub-publish custom characters and categories for Desk Pet (`convaxai/desk-pet`). Use when the user asks to create a new desktop pet character, turn a photo/meme/IP into a Desk Pet skin, add a new character category, or publish skins to GitHub Release.
---

# Create a Desk Pet Character

This skill turns any character description, meme, or reference image into a fully animated **Desk Pet** character with custom keyboard/mouse palette, floating phrases, category placement, instant local installation, and optional GitHub Release publishing.

## 1. Gather Character Spec

Collect (or infer sensible defaults from the user's request):
- **`id`**: ASCII slug (`[a-zA-Z0-9_-]+`, e.g. `capybara`, `shiba`, `gundam`)
- **`name`**: Short display name (e.g. `卡皮巴拉`)
- **`subtitle`**: 2–6 char tagline shown in tray menu (e.g. `情绪稳定`)
- **`category` & `category-name`**: Existing category (`nailong` 奶龙家族 / `yellow-universe` 黄色宇宙 / `classic` 原创小龙) OR any brand-new category (e.g. `pets` / `萌宠系列`, `anime` / `二次元`)
- **`theme`**: Keyboard/mouse theme preset (`warm`, `forest`, `ocean`, `pastel`, `dark`)
- **`phrases`**: 3–4 short meme/status phrases for bubble popups (comma-separated)

## 2. Generate Consistent Keyframes (4:3, `#0044FF` Chroma-Key)

Generate **1 to 5 keyframes** (at minimum `idle`; recommended: `idle`, `tap_left`, `happy`, `cover`; optional `mouse`).
`tap_right` is **automatically mirrored** from `tap_left` by `scripts/create-skin.mjs`.

### Prompt Template — `idle`
> Generate a single 3D Pixar/Vinyl-toy style character sprite on a completely flat, solid pure cobalt blue (`#0044FF`) chroma-key background with zero gradients, zero shadows on the background, and zero props/keyboard/desk.
> - Front-facing waist-up bust view, centered horizontally, 4:3 aspect ratio.
> - Bottom edge of torso and both front paws/hands resting cleanly along an invisible horizontal desk line near the bottom 15% of the frame.
> - Character details: `<INSERT CHARACTER DESCRIPTION / REFERENCE DETAILS>`
> - Clean soft studio lighting, crisp silhouette against `#0044FF`.

### Prompt Template — Action Frames (Edit from `idle` reference!)
Always pass the generated `idle` image as reference so proportions, colors, and bottom desk-edge alignment stay pixel-consistent:
- **`tap_left`**: Keep identical character, proportions, bottom desk line, and `#0044FF` background; lift ONLY the viewer-left paw/hand up slightly in a cute keyboard-tapping pose.
- **`happy`**: Keep identical character, bottom desk line, and `#0044FF` background; eyes closed into happy `^ ^` arcs, joyful big smile, rosy cheeks.
- **`cover`**: Keep identical character, bottom torso edge, and `#0044FF` background; raise BOTH hands/paws up in front of the face to shyly cover both eyes (used for password privacy mode).
- **`mouse`** *(optional)*: Lean slightly toward viewer-left with the viewer-left paw poised forward to hold a mouse.

> If the user supplies a character that already has bright blue features, use solid `#00FF00` pure green screen instead — `art/extract_skin.py` auto-detects both blue and green screens and preserves interior pastel details via exterior border flood-fill.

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
  --tap-left /path/to/tap_left.jpg \
  --happy /path/to/happy.jpg \
  --cover /path/to/cover.jpg \
  --install-local
```

What this automatically does:
1. Chroma-keys all images (or fits already-transparent PNGs) to `864×720` RGBA PNGs inside `skins/<id>/`.
2. Mirrors `tap_left` → `tap_right.png` if `--tap-right` is omitted.
3. Writes `skins/<id>/skin.json` and registers any new category in `skins/categories.json`.
4. Copies the finished character directly into the local Desk Pet data folder (`~/Library/Application Support/com.convaxai.desk-pet/skins/<id>/` on macOS or `%APPDATA%\com.convaxai.desk-pet\skins\<id>\` on Windows).

Remind the user to click **「角色 → 🔄 刷新并同步角色库」** in Desk Pet to switch to the new character immediately — no app rebuild needed!

## 4. Publish to GitHub Release (Optional)

When the user wants to share or permanently host the new character on GitHub (`convaxai/desk-pet`):

```bash
git add skins/<id> skins/categories.json
git commit -m "feat(skins): add <id> (<name>)"
git push origin main
```

GitHub Actions (`.github/workflows/skins-release.yml`) automatically validates, packs `skin-<id>.tar.gz`, updates `skins-registry.json`, and publishes a new `Latest` GitHub Release so every Desk Pet client can dynamically download it.
