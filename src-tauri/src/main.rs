#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod economy;
mod platform;
mod prefs;
mod skins;
mod state;
mod tray;

use economy::{
    FOOD_CATALOG, FoodCatalogItem, HOTBAR_SLOTS, OUTFIT_CATALOG, OutfitCatalogItem,
    combo_multiplier, find_food, find_outfit,
};
use prefs::{Angle, Keyboard, Position, Prefs, now_unix_secs};
use serde::Serialize;
use skins::{SkinClientInfo, SkinRecord, SkinStore};
use state::Mode;
use std::{
    collections::HashMap,
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, EventTarget, Manager, WebviewWindow};
use tauri_plugin_autostart::ManagerExt;

const PERIOD: Duration = Duration::from_millis(33);
const IDLE_PERIOD: Duration = Duration::from_millis(100);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    epoch: u32,
    mode: Mode,
    dragon: String,
    skins: Vec<SkinClientInfo>,
    status_notice: Option<String>,
    keyboard: Keyboard,
    angle: Angle,
    bubbles: bool,
    key_echo: bool,
    interactive: bool,
    demo_allowed: bool,
    hunger: f32,
    feed_count: u32,
    tokens: u32,
    combo: u32,
    combo_multiplier: f32,
    inventory: HashMap<String, u32>,
    hotbar: Vec<Option<String>>,
    owned_outfits: Vec<String>,
    equipped_outfits: HashMap<String, String>,
    food_catalog: &'static [FoodCatalogItem],
    outfit_catalog: &'static [OutfitCatalogItem],
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FeedEvent {
    epoch: u32,
    food_id: String,
    emoji: String,
    label: String,
    favorite: bool,
    bonus: bool,
    stuffed: bool,
    reaction: String,
    hunger: f32,
    feed_count: u32,
    tokens: u32,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Pulse {
    epoch: u32,
    valid_until: u64,
    beat: bool,
    click: bool,
    direction: Option<[f32; 2]>,
    key: Option<&'static str>,
    tokens: u32,
    combo: u32,
    combo_multiplier: f32,
    token_gain: u32,
}

struct Pet {
    window: WebviewWindow,
    demo: WebviewWindow,
    shop: WebviewWindow,
    demo_open: bool,
    demo_closed: Arc<AtomicBool>,
    controls: tray::Controls<tauri::Wry>,
    skins: SkinStore,
    prefs: Prefs,
    path: PathBuf,
    mode: Mode,
    epoch: u32,
    focus_epoch: u64,
    last_direction: Option<[f32; 2]>,
    paused: bool,
    sleeping: bool,
    ignores_cursor: bool,
    visible: bool,
    login: bool,
    warning: Option<String>,
    retry_input_at: Instant,
    moved: Arc<AtomicBool>,
    listening: Arc<AtomicBool>,
    drag_origin: Option<Position>,
    save_position_at: Option<Instant>,
    save_economy_at: Option<Instant>,
    sync_busy: Arc<AtomicBool>,
    recent_feeds: Vec<Instant>,
    combo: u32,
    last_beat_at: Option<Instant>,
    token_frac: f32,
    hovered: bool,
    hover_leave_at: Option<Instant>,
}

struct Service(Mutex<Pet>);

impl Pet {
    fn snapshot(&self) -> Snapshot {
        Snapshot {
            epoch: self.epoch,
            mode: self.mode,
            dragon: self.prefs.dragon.clone(),
            skins: self.skins.client_skins(),
            status_notice: self.warning.clone(),
            keyboard: self.prefs.keyboard,
            angle: self.prefs.angle,
            bubbles: self.prefs.bubbles,
            key_echo: self.prefs.key_echo,
            interactive: !self.ignores_cursor,
            demo_allowed: self.mode == Mode::Practice,
            hunger: self.prefs.hunger,
            feed_count: self.prefs.feed_count,
            tokens: self.prefs.tokens,
            combo: self.combo,
            combo_multiplier: combo_multiplier(self.combo),
            inventory: self.prefs.inventory.clone(),
            hotbar: self.prefs.hotbar.clone(),
            owned_outfits: self.prefs.owned_outfits.clone(),
            equipped_outfits: self.prefs.equipped_outfits.clone(),
            food_catalog: FOOD_CATALOG,
            outfit_catalog: OUTFIT_CATALOG,
        }
    }

    fn open_shop(&self, tab: &str) {
        platform::activate_window(&self.shop);
        let _ = self
            .window
            .emit_to(EventTarget::webview_window("shop"), "shop:tab", tab);
    }

    fn feed(&mut self, requested_id: &str) -> Result<Snapshot, String> {
        if self.mode == Mode::Paused || self.prefs.covered {
            return Err("桌宠当前处于暂停或捂眼状态".into());
        }
        let food = find_food(requested_id).ok_or_else(|| "未知食物".to_string())?;
        let current_qty = self.prefs.inventory.get(food.id).copied().unwrap_or(0);
        if current_qty == 0 {
            return Err(format!("背包里没有{}，请先去商店购买", food.name));
        }
        if current_qty == 1 {
            self.prefs.inventory.remove(food.id);
        } else {
            self.prefs
                .inventory
                .insert(food.id.to_string(), current_qty - 1);
        }

        let now = Instant::now();
        self.recent_feeds
            .retain(|ts| now.duration_since(*ts) < Duration::from_secs(45));

        let food_meta = self
            .skins
            .find(&self.prefs.dragon)
            .and_then(|s| s.food.as_ref());
        let favorite = food_meta
            .and_then(|f| f.get("favorites"))
            .and_then(|v| v.as_array())
            .is_some_and(|arr| arr.iter().any(|v| v.as_str() == Some(food.id)));

        let stuffed = self.recent_feeds.len() >= 4
            || (self.prefs.hunger >= 98.0 && self.recent_feeds.len() >= 2);
        self.recent_feeds.push(now);

        let bonus = favorite && !stuffed;
        let multiplier = if bonus { 1.25 } else { 1.0 };
        self.prefs.hunger = (self.prefs.hunger + food.hunger * multiplier).min(100.0);
        self.prefs.last_hunger_ts = now_unix_secs();
        self.prefs.feed_count = self.prefs.feed_count.saturating_add(1);

        let reaction = if stuffed {
            "嗝…吃不下啦!".to_string()
        } else if let Some(list) = food_meta
            .and_then(|f| f.get("reactions"))
            .and_then(|v| v.as_array())
            .filter(|a| !a.is_empty())
        {
            let idx = (self.prefs.feed_count as usize) % list.len();
            list[idx].as_str().unwrap_or("真香~").to_string()
        } else if favorite {
            format!("最爱{}!", food.name)
        } else {
            ["真香~", "好吃!", "大满足~"][(self.prefs.feed_count as usize) % 3].to_string()
        };

        self.store(false);
        self.refresh();

        let _ = self.window.emit_to(
            EventTarget::webview_window("pet"),
            "pet:feed",
            FeedEvent {
                epoch: self.epoch,
                food_id: food.id.to_string(),
                emoji: food.emoji.to_string(),
                label: food.name.to_string(),
                favorite,
                bonus,
                stuffed,
                reaction,
                hunger: self.prefs.hunger,
                feed_count: self.prefs.feed_count,
                tokens: self.prefs.tokens,
            },
        );
        Ok(self.snapshot())
    }

    fn buy_food(&mut self, food_id: &str, qty: u32) -> Result<Snapshot, String> {
        let qty = qty.clamp(1, 20);
        let food = find_food(food_id).ok_or_else(|| "未知食物".to_string())?;
        let cost = food.price.saturating_mul(qty);
        if self.prefs.tokens < cost {
            return Err(format!(
                "Token 不足（需要 {}，当前 {}）",
                cost, self.prefs.tokens
            ));
        }
        self.prefs.tokens -= cost;
        let entry = self.prefs.inventory.entry(food.id.to_string()).or_insert(0);
        *entry = entry.saturating_add(qty);

        // If this food isn't on the hotbar yet and there's an empty slot, auto-place it for convenience.
        let on_bar = self
            .prefs
            .hotbar
            .iter()
            .any(|slot| slot.as_deref() == Some(food.id));
        if !on_bar && let Some(empty) = self.prefs.hotbar.iter_mut().find(|s| s.is_none()) {
            *empty = Some(food.id.to_string());
        }

        self.store(false);
        self.refresh();
        Ok(self.snapshot())
    }

    fn set_hotbar_slot(
        &mut self,
        slot: usize,
        food_id: Option<String>,
    ) -> Result<Snapshot, String> {
        if slot >= HOTBAR_SLOTS {
            return Err("无效的快捷栏槽位".into());
        }
        if let Some(ref fid) = food_id {
            if find_food(fid).is_none() {
                return Err("未知食物".into());
            }
            // Deduplicate: remove from any other slot first
            for (idx, existing) in self.prefs.hotbar.iter_mut().enumerate() {
                if idx != slot && existing.as_deref() == Some(fid.as_str()) {
                    *existing = None;
                }
            }
        }
        self.prefs.hotbar[slot] = food_id;
        self.store(false);
        self.refresh();
        Ok(self.snapshot())
    }

    fn buy_outfit(&mut self, outfit_id: &str) -> Result<Snapshot, String> {
        let outfit = find_outfit(outfit_id).ok_or_else(|| "未知装扮".to_string())?;
        if self.prefs.owned_outfits.iter().any(|id| id == outfit.id) {
            return Err("已拥有该装扮".into());
        }
        if self.prefs.tokens < outfit.price {
            return Err(format!(
                "Token 不足（需要 {}，当前 {}）",
                outfit.price, self.prefs.tokens
            ));
        }
        self.prefs.tokens -= outfit.price;
        self.prefs.owned_outfits.push(outfit.id.to_string());
        // Auto-equip newly bought outfit!
        self.prefs
            .equipped_outfits
            .insert(outfit.slot.to_string(), outfit.id.to_string());
        self.store(false);
        self.refresh();
        Ok(self.snapshot())
    }

    fn toggle_outfit(&mut self, outfit_id: &str) -> Result<Snapshot, String> {
        let outfit = find_outfit(outfit_id).ok_or_else(|| "未知装扮".to_string())?;
        if !self.prefs.owned_outfits.iter().any(|id| id == outfit.id) {
            return Err("尚未购买该装扮".into());
        }
        let currently_wearing = self
            .prefs
            .equipped_outfits
            .get(outfit.slot)
            .is_some_and(|id| id == outfit.id);
        if currently_wearing {
            self.prefs.equipped_outfits.remove(outfit.slot);
        } else {
            self.prefs
                .equipped_outfits
                .insert(outfit.slot.to_string(), outfit.id.to_string());
        }
        self.store(false);
        self.refresh();
        Ok(self.snapshot())
    }

    fn refresh(&mut self) {
        self.epoch = self.epoch.wrapping_add(1);
        let _ = self.window.app_handle().emit("pet:state", self.snapshot());
        self.controls.refresh(
            self.window.app_handle(),
            &self.prefs,
            &self.skins,
            self.mode,
            self.demo_open,
            self.login,
            self.warning.as_deref(),
        );
    }

    fn rebuild_tray(&mut self) {
        let app = self.window.app_handle().clone();
        let _ = self.controls.rebuild(&app, &self.skins);
        self.refresh();
    }

    fn store(&mut self, read_position: bool) {
        if read_position {
            self.prefs.position = platform::position(&self.window).or(self.prefs.position);
        }
        if self.prefs.save(&self.path).is_err() {
            self.warning = Some("设置保存失败".into());
        }
    }

    fn layout(&self) {
        platform::layout(&self.window, self.prefs.position, self.prefs.scale);
    }

    fn pulse(&mut self, force_refresh: bool) {
        let now = Instant::now();
        let mut refresh = force_refresh;
        if self.demo_closed.swap(false, Ordering::Relaxed) && self.demo_open {
            self.demo_open = false;
            refresh = true;
        }
        let previous = self.mode;
        let paused = self.paused || self.sleeping;
        platform::probe(
            !paused && !self.prefs.covered && (self.prefs.wants_input || self.demo_open),
        );
        let focus_epoch = platform::context_epoch();
        if self.focus_epoch != focus_epoch {
            self.focus_epoch = focus_epoch;
            self.last_direction = None;
            refresh = true;
        }
        self.mode = Mode::before_input(
            paused,
            self.prefs.covered,
            platform::privacy(),
            self.prefs.wants_input && !self.demo_open,
        );
        if self.mode == Mode::Idle && self.demo_open {
            self.mode = Mode::Practice;
        }
        let mut activity = None;
        platform::set_key_echo(self.mode == Mode::Active && self.prefs.key_echo);
        if self.mode == Mode::Active {
            if platform::permission() {
                let try_start = now >= self.retry_input_at;
                match platform::take_activity(try_start) {
                    Ok(Some(sample)) => {
                        let safety = platform::privacy();
                        self.mode = Mode::before_input(false, false, safety, true);
                        if self.mode == Mode::Active {
                            activity = Some(sample);
                        } else {
                            platform::stop_input();
                        }
                    }
                    Ok(None) => {
                        self.mode = Mode::Unavailable;
                        if try_start {
                            self.retry_input_at = now + Duration::from_secs(1);
                        }
                    }
                    Err(safety) => {
                        self.mode = Mode::before_input(false, false, safety, true);
                        self.retry_input_at = now + Duration::from_millis(150);
                    }
                }
            } else {
                platform::stop_input();
                self.mode = Mode::NeedsPermission;
            }
        } else {
            platform::stop_input();
        }

        self.listening.store(
            self.mode == Mode::Active || self.demo_open,
            Ordering::Relaxed,
        );
        if self.mode != Mode::Active {
            self.last_direction = None;
        }
        let ignore = self.prefs.locked && !activity.is_some_and(|event| event.option);
        if ignore != self.ignores_cursor && self.window.set_ignore_cursor_events(ignore).is_ok() {
            self.ignores_cursor = ignore;
            refresh = true;
        }

        if ignore || self.mode == Mode::Paused {
            self.drag_origin = None;
        }

        let visible = self.mode != Mode::Paused;
        if visible != self.visible {
            if visible {
                platform::order_front(&self.window);
            } else {
                let _ = self.window.hide();
            }
            self.visible = visible;
        }

        if self.moved.swap(false, Ordering::Relaxed) {
            self.save_position_at = Some(now + Duration::from_millis(300));
        }
        if self.save_position_at.is_some_and(|expires| now >= expires) {
            self.save_position_at = None;
            self.store(true);
            refresh |= self.warning.is_some();
        }

        if self.prefs.apply_hunger_decay(now_unix_secs()) {
            self.store(false);
            refresh = true;
        }

        if self.combo > 0
            && self
                .last_beat_at
                .is_some_and(|t| now.duration_since(t) > Duration::from_millis(1150))
        {
            self.combo = 0;
            refresh = true;
        }

        let mut token_gain = 0u32;
        if let Some(ref sample) = activity
            && sample.beat
        {
            if self
                .last_beat_at
                .is_some_and(|t| now.duration_since(t) <= Duration::from_millis(1150))
            {
                self.combo = self.combo.saturating_add(1);
            } else {
                self.combo = 1;
            }
            self.last_beat_at = Some(now);
            let mult = combo_multiplier(self.combo);
            self.token_frac += mult;
            let whole = self.token_frac.floor() as u32;
            self.token_frac -= whole as f32;
            token_gain = whole;
            if whole > 0 {
                self.prefs.tokens = self.prefs.tokens.saturating_add(whole).min(999_999);
                self.prefs.total_tokens_earned =
                    self.prefs.total_tokens_earned.saturating_add(whole as u64);
                self.save_economy_at = Some(now + Duration::from_secs(2));
            }
        }

        if self.save_economy_at.is_some_and(|expires| now >= expires) {
            self.save_economy_at = None;
            self.store(false);
            refresh = true;
        }

        if self.mode != previous || refresh {
            self.refresh();
        }

        // Native cursor-in-window check works even when the pet window is NOT focused!
        let can_hover = self.visible && !self.ignores_cursor && !self.prefs.covered;
        let inside = can_hover && platform::cursor_inside(&self.window);
        if inside {
            self.hover_leave_at = None;
            if !self.hovered {
                self.hovered = true;
                let _ = self
                    .window
                    .emit_to(EventTarget::webview_window("pet"), "pet:hover", true);
            }
        } else if self.hovered {
            if !can_hover {
                self.hovered = false;
                self.hover_leave_at = None;
                let _ = self
                    .window
                    .emit_to(EventTarget::webview_window("pet"), "pet:hover", false);
            } else {
                let deadline = *self
                    .hover_leave_at
                    .get_or_insert_with(|| now + Duration::from_millis(260));
                if now >= deadline {
                    self.hovered = false;
                    self.hover_leave_at = None;
                    let _ =
                        self.window
                            .emit_to(EventTarget::webview_window("pet"), "pet:hover", false);
                }
            }
        }
        if let Some(activity) = activity {
            let direction = activity
                .pointer
                .and_then(|point| platform::relative_pointer(&self.window, point))
                .filter(|next| {
                    activity.click
                        || self.last_direction.is_none_or(|last| {
                            (next[0] - last[0]).abs() > 0.007 || (next[1] - last[1]).abs() > 0.007
                        })
                });
            if direction.is_some() {
                self.last_direction = direction;
            }
            if activity.beat || activity.click || direction.is_some() {
                let _ = self.window.emit_to(
                    EventTarget::webview_window("pet"),
                    "pet:pulse",
                    Pulse {
                        epoch: self.epoch,
                        valid_until: SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as u64
                            + 160,
                        beat: activity.beat,
                        click: activity.click,
                        direction,
                        key: if self.mode == Mode::Active && self.prefs.key_echo {
                            activity.key
                        } else {
                            None
                        },
                        tokens: self.prefs.tokens,
                        combo: self.combo,
                        combo_multiplier: combo_multiplier(self.combo),
                        token_gain,
                    },
                );
            }
        }
    }

    fn set_demo(&mut self, open: bool) {
        if open {
            self.demo_open = self.demo.show().is_ok();
            platform::activate_window(&self.demo);
        } else {
            self.demo_open = false;
            let _ = self.demo.hide();
        }
    }

    fn menu(&mut self, app: &AppHandle, id: &str) {
        self.warning = None;
        let mut save = true;
        if let Some(food_id) = id.strip_prefix("feed:") {
            if let Err(err) = self.feed(food_id) {
                self.warning = Some(err);
                self.refresh();
            }
            return;
        }
        if id == "shop:open" {
            self.open_shop("bag");
            return;
        }
        if id == "shop:shop" {
            self.open_shop("shop");
            return;
        }
        if let Some(skin_id) = id.strip_prefix("skin:") {
            let Some(skin) = self.skins.find(skin_id).cloned() else {
                return;
            };
            let needs_download = !self.skins.is_installed(&skin) || self.skins.has_update(&skin);
            if needs_download && skin.download_url.is_some() {
                save = false;
                self.warning = Some(format!("正在下载 {}…", skin.name));
                spawn_download_skin(
                    app.clone(),
                    self.skins.dir().to_path_buf(),
                    skin,
                    self.sync_busy.clone(),
                    true,
                );
            } else {
                self.prefs.dragon = skin.id;
            }
        } else {
            match id {
                "75" | "100" | "125" | "150" => {
                    self.prefs.position = platform::position(&self.window).or(self.prefs.position);
                    self.prefs.scale = id.parse().expect("known scale");
                    self.layout();
                }
                "reset" => {
                    self.prefs.position = None;
                    self.layout();
                }
                "skins:sync" => {
                    save = false;
                    self.skins.rescan_local();
                    self.warning = Some("正在刷新并同步角色库…".into());
                    self.rebuild_tray();
                    spawn_sync_registry(
                        app.clone(),
                        self.prefs.skins_repo.clone(),
                        self.sync_busy.clone(),
                        false,
                    );
                }
                "skins:downloadAll" => {
                    save = false;
                    let pending: Vec<SkinRecord> = self
                        .skins
                        .registry()
                        .skins
                        .iter()
                        .filter(|s| {
                            s.download_url.is_some()
                                && (!self.skins.is_installed(s) || self.skins.has_update(s))
                        })
                        .cloned()
                        .collect();
                    if pending.is_empty() {
                        self.warning = Some("全部远程角色已是最新".into());
                    } else {
                        self.warning = Some(format!("正在下载 {} 个角色…", pending.len()));
                        spawn_download_all(
                            app.clone(),
                            self.skins.dir().to_path_buf(),
                            pending,
                            self.sync_busy.clone(),
                        );
                    }
                }
                "skins:openDir" => {
                    save = false;
                    skins::open_folder(self.skins.dir());
                }
                "compact" => self.prefs.keyboard = Keyboard::Compact,
                "full" => self.prefs.keyboard = Keyboard::Full,
                "front" => self.prefs.angle = Angle::Front,
                "overhead" => self.prefs.angle = Angle::Overhead,
                "lock" => self.prefs.locked = !self.prefs.locked,
                "top" => {
                    let on_top = !self.prefs.on_top;
                    if self.window.set_always_on_top(on_top).is_ok() {
                        self.prefs.on_top = on_top;
                    }
                }
                "bubbles" => self.prefs.bubbles = !self.prefs.bubbles,
                "keyEcho" => self.prefs.key_echo = !self.prefs.key_echo,
                "cover" => self.prefs.covered = !self.prefs.covered,
                "demo" => {
                    save = false;
                    if !self.paused && !self.sleeping {
                        self.set_demo(!self.demo_open);
                    }
                }
                "input" => {
                    self.prefs.wants_input = !self.prefs.wants_input;
                    self.retry_input_at = Instant::now();
                    if self.prefs.wants_input && !platform::permission() {
                        platform::request_permission();
                    }
                }
                "settings" => {
                    save = false;
                    platform::open_input_settings();
                }
                "check" => {
                    save = false;
                    self.retry_input_at = Instant::now();
                    if self.prefs.wants_input && !platform::permission() {
                        platform::request_permission();
                    }
                }
                "pause" => {
                    save = false;
                    self.paused = !self.paused;
                    if self.paused && self.demo_open {
                        self.set_demo(false);
                    }
                    self.retry_input_at = Instant::now();
                }
                "login" => {
                    save = false;
                    let launcher = app.autolaunch();
                    let result = if self.login {
                        launcher.disable()
                    } else {
                        launcher.enable()
                    };
                    self.login = launcher.is_enabled().unwrap_or(self.login);
                    if result.is_err() {
                        self.warning = Some("登录启动设置未能更新".into());
                    }
                }
                _ => return,
            }
        }
        if save {
            self.store(true);
        }
        self.pulse(true);
    }
}

fn spawn_sync_registry(app: AppHandle, repo: String, busy: Arc<AtomicBool>, silent: bool) {
    if busy.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        let result = skins::fetch_remote_registry(&repo);
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let service = handle.state::<Service>();
            let mut pet = service.0.lock().unwrap();
            match result {
                Ok(remote) => {
                    let count = remote.skins.len();
                    match pet.skins.apply_remote_registry(remote) {
                        Ok(()) => {
                            pet.warning = if silent {
                                None
                            } else {
                                Some(format!("已同步 {count} 款角色"))
                            };
                            pet.rebuild_tray();
                        }
                        Err(err) => {
                            if !silent {
                                pet.warning = Some(err);
                                pet.refresh();
                            }
                        }
                    }
                }
                Err(err) => {
                    if !silent {
                        pet.warning = Some(err);
                        pet.refresh();
                    }
                }
            }
            busy.store(false, Ordering::Release);
        });
    });
}

fn spawn_download_skin(
    app: AppHandle,
    skins_dir: PathBuf,
    skin: SkinRecord,
    busy: Arc<AtomicBool>,
    select_after: bool,
) {
    if busy.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        let result = skins::download_and_install_skin(&skins_dir, &skin);
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let service = handle.state::<Service>();
            let mut pet = service.0.lock().unwrap();
            match result {
                Ok(()) => {
                    pet.skins.rescan_local();
                    if select_after {
                        pet.prefs.dragon = skin.id.clone();
                        pet.store(false);
                    }
                    pet.warning = None;
                    pet.rebuild_tray();
                }
                Err(err) => {
                    pet.warning = Some(err);
                    pet.refresh();
                }
            }
            busy.store(false, Ordering::Release);
        });
    });
}

fn spawn_download_all(
    app: AppHandle,
    skins_dir: PathBuf,
    list: Vec<SkinRecord>,
    busy: Arc<AtomicBool>,
) {
    if busy.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        let total = list.len();
        let mut ok_count = 0usize;
        let mut last_err: Option<String> = None;
        for (idx, skin) in list.into_iter().enumerate() {
            let notice = format!("正在下载 {} ({}/{})…", skin.name, idx + 1, total);
            let h = app.clone();
            let _ = app.run_on_main_thread(move || {
                let service = h.state::<Service>();
                let mut pet = service.0.lock().unwrap();
                pet.warning = Some(notice);
                pet.refresh();
            });
            match skins::download_and_install_skin(&skins_dir, &skin) {
                Ok(()) => ok_count += 1,
                Err(err) => last_err = Some(err),
            }
        }
        let handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            let service = handle.state::<Service>();
            let mut pet = service.0.lock().unwrap();
            pet.skins.rescan_local();
            pet.warning = if ok_count == total {
                Some(format!("已完成 {ok_count} 款角色下载"))
            } else {
                last_err.or_else(|| Some(format!("已下载 {ok_count}/{total} 款角色")))
            };
            pet.rebuild_tray();
            busy.store(false, Ordering::Release);
        });
    });
}

#[tauri::command]
fn snapshot(service: tauri::State<'_, Service>) -> Snapshot {
    service.0.lock().unwrap().snapshot()
}

#[tauri::command]
fn practice_allowed(window: WebviewWindow, service: tauri::State<'_, Service>, epoch: u32) -> bool {
    let pet = service.0.lock().unwrap();
    window.label() == "demo"
        && pet.epoch == epoch
        && pet.mode == Mode::Practice
        && pet.focus_epoch == platform::context_epoch()
        && window.is_focused().unwrap_or(false)
        && platform::privacy() == platform::Privacy::Clear
}

#[tauri::command]
fn open_shop(service: tauri::State<'_, Service>, tab: Option<String>) {
    service
        .0
        .lock()
        .unwrap()
        .open_shop(tab.as_deref().unwrap_or("shop"));
}

#[tauri::command]
fn open_input_settings() {
    platform::request_permission();
    platform::open_input_settings();
}

#[tauri::command]
fn feed_pet(service: tauri::State<'_, Service>, food_id: String) -> Result<Snapshot, String> {
    service.0.lock().unwrap().feed(&food_id)
}

#[tauri::command]
fn buy_food(
    service: tauri::State<'_, Service>,
    food_id: String,
    qty: u32,
) -> Result<Snapshot, String> {
    service.0.lock().unwrap().buy_food(&food_id, qty)
}

#[tauri::command]
fn set_hotbar_slot(
    service: tauri::State<'_, Service>,
    slot: usize,
    food_id: Option<String>,
) -> Result<Snapshot, String> {
    service.0.lock().unwrap().set_hotbar_slot(slot, food_id)
}

#[tauri::command]
fn buy_outfit(service: tauri::State<'_, Service>, outfit_id: String) -> Result<Snapshot, String> {
    service.0.lock().unwrap().buy_outfit(&outfit_id)
}

#[tauri::command]
fn toggle_outfit(
    service: tauri::State<'_, Service>,
    outfit_id: String,
) -> Result<Snapshot, String> {
    service.0.lock().unwrap().toggle_outfit(&outfit_id)
}

#[tauri::command]
fn move_pet(
    window: WebviewWindow,
    service: tauri::State<'_, Service>,
    dx: f64,
    dy: f64,
    begin: bool,
) {
    if window.label() != "pet" || !dx.is_finite() || !dy.is_finite() {
        return;
    }
    let mut pet = service.0.lock().unwrap();
    if pet.ignores_cursor || pet.mode == Mode::Paused {
        return;
    }
    if begin {
        pet.drag_origin = platform::position(&pet.window);
    }
    if let Some(origin) = pet.drag_origin {
        platform::move_by(&pet.window, origin, dx, dy, pet.prefs.scale, begin);
        pet.moved.store(true, Ordering::Relaxed);
    }
}

fn start_clock(app: &AppHandle, listening: Arc<AtomicBool>) {
    let app = app.clone();
    std::thread::spawn(move || {
        let queued = Arc::new(AtomicBool::new(false));
        loop {
            let period = if listening.load(Ordering::Relaxed) {
                PERIOD
            } else {
                IDLE_PERIOD
            };
            std::thread::sleep(period);
            if queued.swap(true, Ordering::Acquire) {
                continue;
            }
            let handle = app.clone();
            let queued_for_tick = queued.clone();
            if app
                .run_on_main_thread(move || {
                    handle.state::<Service>().0.lock().unwrap().pulse(false);
                    queued_for_tick.store(false, Ordering::Release);
                })
                .is_err()
            {
                break;
            }
        }
    });
}

fn handle_skin_protocol(
    app: &AppHandle,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    let path = request.uri().path().trim_start_matches('/');
    let mut parts = path.split('/');
    let skin_id = parts.next().unwrap_or("");
    let file_name = parts.next().unwrap_or("");
    let frame = file_name.strip_suffix(".png").unwrap_or("");
    if parts.next().is_none()
        && let Some(service) = app.try_state::<Service>()
        && let Some(bytes) = service.0.lock().unwrap().skins.read_frame(skin_id, frame)
    {
        return tauri::http::Response::builder()
            .status(200)
            .header("Content-Type", "image/png")
            .header("Access-Control-Allow-Origin", "*")
            .header("Cache-Control", "no-cache")
            .body(bytes)
            .unwrap();
    }
    tauri::http::Response::builder()
        .status(404)
        .header("Access-Control-Allow-Origin", "*")
        .body(Vec::new())
        .unwrap()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_, _, _| {}))
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .register_uri_scheme_protocol("skin", |ctx, request| {
            handle_skin_protocol(ctx.app_handle(), request)
        })
        .invoke_handler(tauri::generate_handler![
            snapshot,
            practice_allowed,
            move_pet,
            open_shop,
            open_input_settings,
            feed_pet,
            buy_food,
            set_hotbar_slot,
            buy_outfit,
            toggle_outfit
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let window = app.get_webview_window("pet").expect("pet window");
            let path = app.path().app_config_dir()?.join("settings.json");
            let skins_dir = app.path().app_data_dir()?.join("skins");
            let mut prefs = Prefs::load(&path);
            let skin_store = SkinStore::load(skins_dir);
            if skin_store.find(&prefs.dragon).is_none()
                || !skin_store
                    .find(&prefs.dragon)
                    .is_some_and(|s| skin_store.is_installed(s))
            {
                // Keep saved dragon if it exists remotely and will be downloaded, else fallback to nailong.
                if skin_store.find(&prefs.dragon).is_none() {
                    prefs.dragon = "nailong".into();
                }
            }

            let controls = tray::Controls::build(app.handle(), &skin_store, |app, id| {
                if id == "quit" {
                    if let Some(service) = app.try_state::<Service>() {
                        service.0.lock().unwrap().store(true);
                    }
                    platform::stop_input();
                    platform::probe(false);
                    app.exit(0);
                } else if let Some(service) = app.try_state::<Service>() {
                    service.0.lock().unwrap().menu(app, id);
                }
            })?;

            let moved = Arc::new(AtomicBool::new(false));
            let moved_by_window = moved.clone();
            window.on_window_event(move |event| {
                if matches!(event, tauri::WindowEvent::Moved(_)) {
                    moved_by_window.store(true, Ordering::Relaxed);
                }
            });
            window.set_ignore_cursor_events(prefs.locked)?;
            window.set_always_on_top(prefs.on_top)?;
            platform::configure(&window);
            let listening = Arc::new(AtomicBool::new(false));
            let demo = app.get_webview_window("demo").expect("demo window");
            let demo_closed = Arc::new(AtomicBool::new(false));
            let closing = demo_closed.clone();
            let closing_window = demo.clone();
            demo.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = closing_window.hide();
                    closing.store(true, Ordering::Relaxed);
                }
            });
            let shop = app.get_webview_window("shop").expect("shop window");
            let closing_shop = shop.clone();
            shop.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = closing_shop.hide();
                }
            });
            let ignores_cursor = prefs.locked;
            let sync_busy = Arc::new(AtomicBool::new(false));
            let startup_repo = prefs.skins_repo.clone();
            let startup_busy = sync_busy.clone();
            let startup_skin = skin_store
                .find(&prefs.dragon)
                .filter(|s| !skin_store.is_installed(s) && s.download_url.is_some())
                .cloned();
            let startup_skins_dir = skin_store.dir().to_path_buf();

            let pet = Pet {
                window,
                demo,
                shop,
                demo_open: false,
                demo_closed,
                controls,
                skins: skin_store,
                prefs,
                path,
                moved,
                listening: listening.clone(),
                drag_origin: None,
                mode: Mode::Paused,
                epoch: 0,
                focus_epoch: 0,
                last_direction: None,
                paused: false,
                sleeping: false,
                ignores_cursor,
                visible: false,
                login: app.autolaunch().is_enabled().unwrap_or(false),
                warning: None,
                retry_input_at: Instant::now(),
                save_position_at: None,
                save_economy_at: None,
                sync_busy,
                recent_feeds: Vec::new(),
                combo: 0,
                last_beat_at: None,
                token_frac: 0.0,
                hovered: false,
                hover_leave_at: None,
            };
            pet.layout();
            app.manage(Service(Mutex::new(pet)));
            let handle = app.handle().clone();
            platform::watch_power(move |sleeping| {
                let service = handle.state::<Service>();
                let mut pet = service.0.lock().unwrap();
                pet.sleeping = sleeping;
                if sleeping && pet.demo_open {
                    pet.set_demo(false);
                }
                pet.retry_input_at = Instant::now();
                if !sleeping {
                    pet.layout();
                }
                pet.pulse(true);
            });
            {
                let service = app.state::<Service>();
                let mut pet = service.0.lock().unwrap();
                if pet.prefs.wants_input && !platform::permission() {
                    platform::request_permission();
                }
                pet.pulse(true);
            }
            start_clock(app.handle(), listening);

            // Auto-download active remote skin if not cached yet, or quietly check GitHub for new releases.
            if let Some(skin) = startup_skin {
                spawn_download_skin(
                    app.handle().clone(),
                    startup_skins_dir,
                    skin,
                    startup_busy,
                    true,
                );
            } else {
                let sync_handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_secs(3));
                    spawn_sync_registry(sync_handle, startup_repo, startup_busy, true);
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start Desk Pet");
}
