use crate::{
    economy::FOOD_CATALOG,
    prefs::{Angle, Keyboard, Prefs, SCALES},
    skins::SkinStore,
    state::Mode,
};
use tauri::{
    AppHandle, Runtime,
    image::Image,
    menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
};

pub const ID: &str = "desk-pet";

struct SkinMenuEntry<R: Runtime> {
    id: String,
    base_label: String,
    item: MenuItem<R>,
}

pub struct Controls<R: Runtime> {
    status: MenuItem<R>,
    feed_status: MenuItem<R>,
    pause: MenuItem<R>,
    demo: MenuItem<R>,
    cover: MenuItem<R>,
    input: MenuItem<R>,
    lock: MenuItem<R>,
    top: MenuItem<R>,
    bubbles: MenuItem<R>,
    key_echo: MenuItem<R>,
    login: MenuItem<R>,
    scales: Vec<MenuItem<R>>,
    feeds: Vec<(&'static str, &'static str, &'static str, MenuItem<R>)>,
    skins: Vec<SkinMenuEntry<R>>,
    keyboards: Vec<MenuItem<R>>,
    angles: Vec<MenuItem<R>>,
}

fn options<R: Runtime>(
    app: &AppHandle<R>,
    title: &str,
    items: &[(&str, &str)],
) -> tauri::Result<(Submenu<R>, Vec<MenuItem<R>>)> {
    let menu = Submenu::new(app, title, true)?;
    let entries = items
        .iter()
        .map(|(id, label)| MenuItem::with_id(app, *id, *label, true, None::<&str>))
        .collect::<tauri::Result<Vec<_>>>()?;
    for entry in &entries {
        menu.append(entry)?;
    }
    Ok((menu, entries))
}

fn build_menu<R: Runtime>(
    app: &AppHandle<R>,
    store: &SkinStore,
) -> tauri::Result<(Menu<R>, Controls<R>)> {
    let item = |id, title, enabled| MenuItem::with_id(app, id, title, enabled, None::<&str>);
    let status = item("status", "Desk Pet · 准备中", false)?;
    let feed_status = item("feed:status", "饱食 85% · 🪙 300 Token", false)?;
    let open_shop = item("shop:open", "🛒 商店、背包与装扮…", true)?;
    let pause = item("pause", "暂停桌宠", true)?;
    let demo = item("demo", "打开键位演示", true)?;
    let cover = item("cover", "捂眼", true)?;
    let input = item("input", "开启输入互动…", true)?;
    let settings = item(
        "settings",
        "打开系统输入监控设置…",
        cfg!(target_os = "macos"),
    )?;
    let check = item("check", "重新检查输入状态", true)?;
    let lock = item("lock", "锁定位置（鼠标穿透）", true)?;
    let top = item("top", "保持置顶", true)?;
    let bubbles = item("bubbles", "热梗气泡", true)?;
    let key_echo = item("keyEcho", "按键字母气泡", true)?;
    let login = item("login", "登录时启动", true)?;
    let reset = item("reset", "回到屏幕右下角", true)?;
    let quit = item("quit", "退出 Desk Pet", true)?;
    let (scale, scales) = options(
        app,
        "大小",
        &[
            ("75", "75%"),
            ("100", "100%"),
            ("125", "125%"),
            ("150", "150%"),
        ],
    )?;

    let dragon_menu = Submenu::new(app, "角色", true)?;
    let mut skin_entries = Vec::new();
    let registry = store.registry();
    let mut categories = registry.categories.clone();
    categories.sort_by_key(|c| c.order);

    for cat in &categories {
        let mut cat_skins: Vec<_> = registry
            .skins
            .iter()
            .filter(|s| s.category == cat.id)
            .collect();
        if cat_skins.is_empty() {
            continue;
        }
        cat_skins.sort_by(|a, b| a.order.cmp(&b.order).then_with(|| a.id.cmp(&b.id)));
        let cat_sub = Submenu::new(app, format!("{} ({})", cat.name, cat_skins.len()), true)?;
        for skin in cat_skins {
            let base_label = if skin.subtitle.is_empty() {
                skin.name.clone()
            } else {
                format!("{} · {}", skin.name, skin.subtitle)
            };
            let entry = MenuItem::with_id(
                app,
                format!("skin:{}", skin.id),
                &base_label,
                true,
                None::<&str>,
            )?;
            cat_sub.append(&entry)?;
            skin_entries.push(SkinMenuEntry {
                id: skin.id.clone(),
                base_label,
                item: entry,
            });
        }
        dragon_menu.append(&cat_sub)?;
    }

    let skin_sep = PredefinedMenuItem::separator(app)?;
    let sync_skins = item("skins:sync", "🔄 刷新并同步角色库 (GitHub)", true)?;
    let download_all = item("skins:downloadAll", "⬇️ 下载全部远程角色", true)?;
    let open_skins = item("skins:openDir", "📂 打开本地角色目录", true)?;
    dragon_menu.append(&skin_sep)?;
    dragon_menu.append(&sync_skins)?;
    dragon_menu.append(&download_all)?;
    dragon_menu.append(&open_skins)?;

    let feed_menu = Submenu::new(app, "🍖 快捷投喂", true)?;
    feed_menu.append(&feed_status)?;
    let feed_sep = PredefinedMenuItem::separator(app)?;
    feed_menu.append(&feed_sep)?;
    let mut feeds = Vec::new();
    for f in FOOD_CATALOG {
        let entry = MenuItem::with_id(
            app,
            format!("feed:{}", f.id),
            format!("{} {}", f.emoji, f.name),
            true,
            None::<&str>,
        )?;
        feed_menu.append(&entry)?;
        feeds.push((f.id, f.emoji, f.name, entry));
    }
    let feed_sep2 = PredefinedMenuItem::separator(app)?;
    let feed_shop = item("shop:shop", "🛒 去商店买零食…", true)?;
    feed_menu.append(&feed_sep2)?;
    feed_menu.append(&feed_shop)?;

    let (keyboard, keyboards) = options(
        app,
        "键盘",
        &[("compact", "65% 键盘"), ("full", "108 键盘")],
    )?;
    let (angle, angles) = options(app, "视角", &[("front", "正面"), ("overhead", "俯视")])?;
    let line = PredefinedMenuItem::separator(app)?;
    let line2 = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(
        app,
        &[
            &status as &dyn IsMenuItem<R>,
            &pause,
            &cover,
            &open_shop,
            &feed_menu,
            &demo,
            &input,
            &settings,
            &check,
            &line,
            &lock,
            &top,
            &scale,
            &reset,
            &dragon_menu,
            &keyboard,
            &angle,
            &key_echo,
            &bubbles,
            &line2,
            &login,
            &quit,
        ],
    )?;

    Ok((
        menu,
        Controls {
            status,
            feed_status,
            pause,
            demo,
            cover,
            input,
            lock,
            top,
            bubbles,
            key_echo,
            login,
            scales,
            feeds,
            skins: skin_entries,
            keyboards,
            angles,
        },
    ))
}

impl<R: Runtime> Controls<R> {
    pub fn build(
        app: &AppHandle<R>,
        store: &SkinStore,
        action: impl Fn(&AppHandle<R>, &str) + Send + Sync + 'static,
    ) -> tauri::Result<Self> {
        let (menu, controls) = build_menu(app, store)?;
        #[cfg(target_os = "windows")]
        let icon = include_bytes!("../icons/icon.png").as_slice();
        #[cfg(not(target_os = "windows"))]
        let icon = include_bytes!("../icons/tray.png").as_slice();
        let _ = TrayIconBuilder::with_id(ID)
            .icon(Image::from_bytes(icon)?)
            .icon_as_template(true)
            .tooltip("Desk Pet")
            .menu(&menu)
            .on_menu_event(move |app, event| action(app, event.id().as_ref()))
            .build(app)?;
        Ok(controls)
    }

    pub fn rebuild(&mut self, app: &AppHandle<R>, store: &SkinStore) -> tauri::Result<()> {
        let (menu, next) = build_menu(app, store)?;
        if let Some(tray) = app.tray_by_id(ID) {
            tray.set_menu(Some(menu))?;
        }
        *self = next;
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub fn refresh(
        &self,
        app: &AppHandle<R>,
        prefs: &Prefs,
        store: &SkinStore,
        mode: Mode,
        demo_open: bool,
        login: bool,
        warning: Option<&str>,
    ) {
        fn mark<R: Runtime>(item: &MenuItem<R>, value: bool, title: &str) {
            let prefix = if value { "✓ " } else { "" };
            let _ = item.set_text(format!("{prefix}{title}"));
        }
        fn mark_all<R: Runtime>(entries: &[MenuItem<R>], labels: &[&str], selected: usize) {
            for (index, (entry, label)) in entries.iter().zip(labels).enumerate() {
                mark(entry, index == selected, label);
            }
        }

        let paused = mode == Mode::Paused;
        let status = warning.unwrap_or_else(|| mode.label());
        let _ = self.status.set_text(status);
        let _ = self.feed_status.set_text(format!(
            "饱食 {}% · 🪙 {} Token · 投喂 {} 次",
            prefs.hunger.round() as u32,
            prefs.tokens,
            prefs.feed_count
        ));
        for (fid, emoji, name, entry) in &self.feeds {
            let qty = prefs.inventory.get(*fid).copied().unwrap_or(0);
            let _ = entry.set_text(format!("{emoji} {name} (库存 {qty})"));
            let _ = entry.set_enabled(qty > 0);
        }
        if let Some(tray) = app.tray_by_id(ID) {
            let _ = tray.set_tooltip(Some(format!("Desk Pet · {status}")));
        }
        let _ = self.pause.set_text(if paused {
            "恢复桌宠"
        } else {
            "暂停桌宠"
        });
        let _ = self.cover.set_text(if prefs.covered {
            "取消手动捂眼"
        } else {
            "捂眼"
        });
        let _ = self.input.set_text(if prefs.wants_input {
            "关闭输入互动"
        } else {
            "开启输入互动…"
        });
        let _ = self
            .input
            .set_enabled(cfg!(any(target_os = "macos", target_os = "windows")));
        let _ = self.demo.set_enabled(!paused);
        let _ = self.demo.set_text(if demo_open {
            "关闭键位演示"
        } else {
            "打开键位演示"
        });
        mark(&self.lock, prefs.locked, "锁定位置（鼠标穿透）");
        mark(&self.top, prefs.on_top, "保持置顶");
        mark(&self.key_echo, prefs.key_echo, "按键字母气泡");
        mark(&self.bubbles, prefs.bubbles, "热梗气泡");
        mark(&self.login, login, "登录时启动");
        mark_all(
            &self.scales,
            &["75%", "100%", "125%", "150%"],
            SCALES
                .iter()
                .position(|scale| *scale == prefs.scale)
                .unwrap_or(1),
        );
        for entry in &self.skins {
            let selected = entry.id == prefs.dragon;
            let suffix = match store.find(&entry.id) {
                Some(skin) if !store.is_installed(skin) => "  ⬇",
                Some(skin) if store.has_update(skin) => "  ⬆",
                _ => "",
            };
            let prefix = if selected { "✓ " } else { "" };
            let _ = entry
                .item
                .set_text(format!("{prefix}{}{suffix}", entry.base_label));
        }
        mark_all(
            &self.keyboards,
            &["65% 键盘", "108 键盘"],
            match prefs.keyboard {
                Keyboard::Compact => 0,
                Keyboard::Full => 1,
            },
        );
        mark_all(
            &self.angles,
            &["正面", "俯视"],
            match prefs.angle {
                Angle::Front => 0,
                Angle::Overhead => 1,
            },
        );
    }
}
