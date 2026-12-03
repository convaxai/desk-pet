use super::{Activity, Privacy};
use crate::prefs::Position;
use tauri::{LogicalSize, PhysicalPosition, WebviewWindow};

pub fn configure(_: &WebviewWindow) {}
pub fn cursor_inside(_: &WebviewWindow) -> bool {
    false
}
pub fn order_front(window: &WebviewWindow) {
    let _ = window.show();
}
pub fn activate_window(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.set_focus();
}
pub fn position(window: &WebviewWindow) -> Option<Position> {
    let point = window.outer_position().ok()?;
    Some(Position {
        x: f64::from(point.x),
        y: f64::from(point.y),
    })
}
pub fn layout(window: &WebviewWindow, point: Option<Position>, scale: u16) {
    let size = f64::from(scale) / 100.0;
    let _ = window.set_size(LogicalSize::new(428.0 * size, 300.0 * size));
    if let Some(point) = point {
        let _ = window.set_position(PhysicalPosition::new(point.x as i32, point.y as i32));
    }
}
pub fn move_by(window: &WebviewWindow, origin: Position, dx: f64, dy: f64, _: u16, _: bool) {
    let factor = window.scale_factor().unwrap_or(1.0);
    let position = PhysicalPosition::new(
        (origin.x + dx * factor) as i32,
        (origin.y + dy * factor) as i32,
    );
    let _ = window.set_position(position);
}

pub fn relative_pointer(_: &WebviewWindow, _: Position) -> Option<[f32; 2]> {
    None
}
pub fn open_input_settings() {}
pub fn watch_power(_: impl Fn(bool) + Clone + 'static) {}
pub fn privacy() -> Privacy {
    Privacy::Unknown
}
pub fn permission() -> bool {
    false
}
pub fn request_permission() {}
pub fn set_key_echo(_: bool) {}
pub fn stop_input() {}
pub fn take_activity(_: bool) -> Result<Option<Activity>, Privacy> {
    Ok(None)
}

pub fn probe(_: bool) {}

pub fn context_epoch() -> u64 {
    0
}
