use crate::prefs::Position;

#[derive(Clone, Copy, Default)]
pub struct Activity {
    pub beat: bool,
    pub click: bool,
    pub option: bool,
    pub pointer: Option<Position>,
    pub key: Option<&'static str>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Privacy {
    Clear,
    Secure,
    Unknown,
}

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
mod portable;
#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub use portable::*;

#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
pub use windows::*;

#[cfg(any(target_os = "macos", target_os = "windows"))]
pub fn screen_direction(
    point: Position,
    left: f64,
    top: f64,
    width: f64,
    height: f64,
) -> Option<[f32; 2]> {
    if width <= 0.0 || height <= 0.0 {
        return None;
    }
    Some([
        ((point.x - left) * 2.0 / width - 1.0).clamp(-1.0, 1.0) as f32,
        ((point.y - top) * 2.0 / height - 1.0).clamp(-1.0, 1.0) as f32,
    ])
}
