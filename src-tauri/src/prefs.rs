use crate::economy::{HOTBAR_SLOTS, find_food, find_outfit};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs, io,
    path::Path,
    time::{SystemTime, UNIX_EPOCH},
};

pub const SCALES: [u16; 4] = [75, 100, 125, 150];
pub const DEFAULT_SKINS_REPO: &str = "convaxai/desk-pet";

pub fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Position {
    pub x: f64,
    pub y: f64,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize)]
pub enum Keyboard {
    #[default]
    Compact,
    Full,
}

#[derive(Clone, Copy, Debug, Default, Serialize, Deserialize)]
pub enum Angle {
    #[default]
    Front,
    Overhead,
}

fn default_dragon() -> String {
    "nailong".into()
}

fn default_skins_repo() -> String {
    DEFAULT_SKINS_REPO.into()
}

fn default_hunger() -> f32 {
    85.0
}

fn default_tokens() -> u32 {
    300
}

fn default_inventory() -> HashMap<String, u32> {
    HashMap::from([
        ("chicken".into(), 2),
        ("milk_tea".into(), 2),
        ("watermelon".into(), 1),
    ])
}

fn default_hotbar() -> Vec<Option<String>> {
    vec![
        Some("chicken".into()),
        Some("milk_tea".into()),
        Some("watermelon".into()),
        None,
    ]
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Prefs {
    #[serde(default = "default_dragon")]
    pub dragon: String,
    #[serde(default = "default_skins_repo")]
    pub skins_repo: String,
    pub keyboard: Keyboard,
    pub angle: Angle,
    pub scale: u16,
    pub position: Option<Position>,
    pub locked: bool,
    pub on_top: bool,
    pub bubbles: bool,
    pub key_echo: bool,
    pub covered: bool,
    pub wants_input: bool,
    #[serde(default = "default_hunger")]
    pub hunger: f32,
    pub feed_count: u32,
    #[serde(default = "default_tokens")]
    pub tokens: u32,
    pub total_tokens_earned: u64,
    #[serde(default = "default_inventory")]
    pub inventory: HashMap<String, u32>,
    #[serde(default = "default_hotbar")]
    pub hotbar: Vec<Option<String>>,
    #[serde(default)]
    pub owned_outfits: Vec<String>,
    #[serde(default)]
    pub equipped_outfits: HashMap<String, String>,
    pub last_hunger_ts: u64,
}

impl Default for Prefs {
    fn default() -> Self {
        Self {
            dragon: default_dragon(),
            skins_repo: default_skins_repo(),
            keyboard: Keyboard::Compact,
            angle: Angle::Front,
            scale: 100,
            position: None,
            locked: false,
            on_top: true,
            bubbles: false,
            key_echo: true,
            covered: false,
            wants_input: false,
            hunger: default_hunger(),
            feed_count: 0,
            tokens: default_tokens(),
            total_tokens_earned: 0,
            inventory: default_inventory(),
            hotbar: default_hotbar(),
            owned_outfits: Vec::new(),
            equipped_outfits: HashMap::new(),
            last_hunger_ts: now_unix_secs(),
        }
    }
}

impl Prefs {
    pub fn load(path: &Path) -> Self {
        let mut prefs = fs::read(path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Self>(&bytes).ok())
            .unwrap_or_default();
        if !SCALES.contains(&prefs.scale) {
            prefs.scale = 100;
        }
        if prefs.dragon.trim().is_empty() {
            prefs.dragon = default_dragon();
        }
        if prefs.skins_repo.trim().is_empty() {
            prefs.skins_repo = default_skins_repo();
        }
        if !prefs.hunger.is_finite() {
            prefs.hunger = default_hunger();
        }
        prefs.hunger = prefs.hunger.clamp(10.0, 100.0);
        prefs
            .inventory
            .retain(|id, count| find_food(id).is_some() && *count > 0);
        prefs.hotbar.truncate(HOTBAR_SLOTS);
        while prefs.hotbar.len() < HOTBAR_SLOTS {
            prefs.hotbar.push(None);
        }
        for slot in &mut prefs.hotbar {
            if let Some(id) = slot
                && find_food(id).is_none()
            {
                *slot = None;
            }
        }
        prefs.owned_outfits.retain(|id| find_outfit(id).is_some());
        prefs.equipped_outfits.retain(|slot, id| {
            prefs.owned_outfits.contains(id) && find_outfit(id).is_some_and(|o| o.slot == slot)
        });
        if prefs.last_hunger_ts == 0 {
            prefs.last_hunger_ts = now_unix_secs();
        } else {
            prefs.apply_hunger_decay(now_unix_secs());
        }
        prefs.position = prefs
            .position
            .filter(|point| point.x.is_finite() && point.y.is_finite());
        prefs
    }

    /// Gently decay hunger over wall-clock time (~4 points/hour, floored at 10 so pets never starve).
    pub fn apply_hunger_decay(&mut self, now_secs: u64) -> bool {
        if now_secs <= self.last_hunger_ts {
            self.last_hunger_ts = now_secs;
            return false;
        }
        let elapsed = now_secs - self.last_hunger_ts;
        if elapsed < 60 {
            return false;
        }
        let drop = (elapsed as f32) * (4.0 / 3600.0);
        let next = (self.hunger - drop).max(10.0);
        let changed = (next - self.hunger).abs() >= 0.5;
        self.hunger = next;
        self.last_hunger_ts = now_secs;
        changed
    }

    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let temp = path.with_extension("tmp");
        fs::write(&temp, serde_json::to_vec_pretty(self)?)?;
        fs::rename(&temp, path)
    }
}
