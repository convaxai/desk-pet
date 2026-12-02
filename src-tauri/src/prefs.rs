use serde::{Deserialize, Serialize};
use std::{fs, io, path::Path};

pub const SCALES: [u16; 4] = [75, 100, 125, 150];
pub const DEFAULT_SKINS_REPO: &str = "convaxai/desk-pet";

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
        prefs.position = prefs
            .position
            .filter(|point| point.x.is_finite() && point.y.is_finite());
        prefs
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
