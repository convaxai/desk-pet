# Desk Pet

一款轻量化、可自由拖拽、支持角色无限扩展的跨平台桌面宠物（Tauri v2 + Rust + Canvas），内置按分类组织的远程角色库、3D 实时按键字母气泡、密码输入防偷窥保护，以及 **Agent Skill 一键造角 + GitHub Release 动态热更新**。

## 核心特性

- **分类角色库与多系列生态**（默认内置 3 大分类共 24 款角色，可持续扩展任意新分类）：
  - **奶龙家族（19 款）**：奶龙、原版奶蛙、奶蛋、奶鼠、大笑奶龙、奶牛、奶狗、奶猫、奶猪、奶鸡、奶猴、奶企鹅、奶鱼、奶豆腐、奶农、打工奶龙、邪魅奶龙、电竞奶龙、暴暴龙
  - **黄色宇宙（2 款）**：美团老鼠（招牌目移）、牛来
  - **原创小龙（3 款）**：团焰、苔团、蓝月
- **丝滑键鼠互动反馈**：
  - 打字时按实际键位高亮对应键帽，并从对应键帽上方弹起 **3D 白色立体按键字母气泡**（托盘可独立开关「按键字母气泡」与「热梗气泡」）。
  - 移动或点击鼠标时，角色整个身体平滑向左侧鼠标垫侧倾跟随，并带点击按压回弹。
- **密码输入自动防偷窥**：
  - 检测到系统安全输入模式（macOS Secure Input / 密码框）或手动「捂眼」时，Rust 底层直接屏蔽键码采集（不发送、不落盘），自动清空所有按键气泡，并在键盘上方显示 `🔒 密码输入中 · 已隐藏按键`。
- **Hover 快捷栏 + Token 连击经济 + 商店/背包/装扮衣橱**：
  - 鼠标仅在悬停（Hover）到桌宠窗口时才滑出顶部极简快捷栏，展示实时饱食度、4 个自定义食物快捷槽位（带背包库存角标与最爱金点）、实时 **🪙 Token 余额与连击倍率**，以及 🎒 背包 / 🛒 商店入口。
  - 敲键盘纯匿名累计 Token（不记录任何键码），连续输入触发 **10 连 `1.5×` / 25 连 `2×` / 50 连 `3×`** 翻倍加成，数值按日均打字量精心平衡。
  - 独立「商店、背包与装扮」窗口支持用 Token 购买 6 款美食放入背包并自由编排到 Hover 快捷栏，富余 Token 还可购买 8 款可实时穿戴的头饰/墨镜/围巾/光环装扮（全部 24 款及 Skill 新角色通用实时叠加渲染）。
- **自由拖拽与鼠标穿透**：默认支持在桌面任意拖拽定位，也可一键开启「锁定位置（鼠标穿透）」，按住 `Option`（Windows 为 `Alt`）可临时拖动。
- **GitHub Release 远程动态下载 & 热更新（无需重编译 App）**：
  - 客户端本体仅内置极轻量的默认起步角色，其余所有角色与后续新增角色均通过 GitHub Release 按需下载或一键「下载全部远程角色」。
  - 往 `main` 分支的 `skins/` 提交新角色或新分类后，GitHub Actions 自动打包并发布最新 Release，托盘点击 **「角色 → 🔄 刷新并同步角色库 (GitHub)」** 即可立即可见并切换。
- **支持通过 AI Agent Skill 一键创建任意新角色**：
  - 内置标准 Agent Skill：[skills/create-desk-pet-character/SKILL.md](skills/create-desk-pet-character/SKILL.md) 与脚手架 [scripts/create-skin.mjs](scripts/create-skin.mjs)。
  - 直接对 AI 说「帮我创建一个卡皮巴拉角色放到萌宠分类」，即可自动生图、抠图对齐、生成主题配置并热安装到本地 Desk Pet 或发布到 GitHub Release。

## 快速开始（本机构建与验证）

实测环境：Node.js 24、Rust 1.98、macOS 13+（Apple Silicon）。

```sh
npm ci
npm run skins:pack
npm run build
node --test tests/*.test.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --release --target aarch64-apple-darwin --locked --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml --release --target aarch64-apple-darwin --locked
npm run build:mac
```

macOS 构建产物位于 `src-tauri/target/aarch64-apple-darwin/release/bundle/macos/Desk Pet.app`，复制到 `~/Applications/Desk Pet.app` 后，在「系统设置 → 隐私与安全性 → 输入监控」中授权即可开启全局键鼠互动。

## 相关文档

- [动态添加角色、分类与 GitHub Release 发布指南](docs/skins.md)
- [AI Agent Skill：一键创建自定义桌宠角色](skills/create-desk-pet-character/SKILL.md)
