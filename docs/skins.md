# 动态添加角色、分类与远程发布指南

Desk Pet 的所有精灵角色素材都存放在仓库根目录的 `skins/` 下，并由 GitHub Actions 自动打包发布到 GitHub Release。客户端无需重新编译，即可通过托盘菜单 **「角色 → 🔄 刷新并同步角色库 (GitHub)」** 动态发现并下载新角色与新分类。

## 方式一：使用 Agent Skill 一键创建角色（推荐）

仓库内置了标准 Agent Skill：[skills/create-desk-pet-character/SKILL.md](../skills/create-desk-pet-character/SKILL.md)。
将其放入你的 Agent 技能目录（如 `~/.agents/skills/create-desk-pet-character/`），即可直接通过自然语言生成角色多帧素材、自动抠图对齐、生成配色主题并热安装到本地 Desk Pet。

你也可以直接运行脚手架 CLI：

```bash
node scripts/create-skin.mjs \
  --id capybara \
  --name "卡皮巴拉" \
  --subtitle "情绪稳定" \
  --category pets \
  --category-name "萌宠系列" \
  --theme warm \
  --phrases "情绪稳定,发呆中,佛系干饭,泡澡~" \
  --idle /path/to/idle.jpg \
  --tap-left /path/to/tap_left.jpg \
  --happy /path/to/happy.jpg \
  --cover /path/to/cover.jpg \
  --install-local
```

传入 `--install-local` 会直接安装到本地数据目录（macOS：`~/Library/Application Support/com.convaxai.desk-pet/skins/<id>/`），在托盘点 **「🔄 刷新并同步角色库」** 立即生效！

## 方式二：手工提交到 GitHub 动态发布

### 目录结构

```text
skins/
  categories.json         # 分类显示名与排序（如：奶龙家族、黄色宇宙、原创小龙）
  builtin-skins.json      # 内置经典龙（团焰、苔团、蓝月）
  <your-skin-id>/         # 新角色目录（仅允许字母/数字/-/_）
    skin.json             # 角色名称、所属分类、热梗气泡、键盘鼠标配色
    idle.png              # 必填：待机帧（864×720 透明背景 PNG）
    tap_left.png          # 可选：左手敲击帧
    tap_right.png         # 可选：右手敲击帧
    happy.png             # 可选：摸头/开心帧
    cover.png             # 可选：捂眼/防偷窥帧
    mouse.png             # 可选：鼠标侧倾操作帧（缺省时自动平滑复用 idle 并向左侧倾）
```

### 发布流程

1. 在 `skins/<your-skin-id>/` 下放入 `skin.json` 与 PNG 帧（纯蓝/纯绿底图可用 `python3 art/extract_skin.py` 一键抠图）。
2. 提交并推送到 `main` 分支：
   - `.github/workflows/skins-release.yml` 自动校验所有角色、生成 `skin-<id>.tar.gz` 与 `skins-registry.json` 并发布为最新 GitHub Release。
3. 所有客户端点击 **「角色 → 🔄 刷新并同步角色库 (GitHub)」** 即可直接看到新分类与新角色，点击即自动下载切换。
