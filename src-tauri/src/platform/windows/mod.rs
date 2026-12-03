use crate::prefs::Position;
use tauri::{LogicalSize, Monitor, PhysicalPosition, WebviewWindow};

mod input;
mod privacy;
use input::clear_activity;
pub use input::{stop_input, take_activity};
pub use privacy::{context_epoch, privacy, probe};

pub fn configure(_: &WebviewWindow) {}

pub fn cursor_inside(window: &WebviewWindow) -> bool {
    use windows::Win32::{Foundation::POINT, UI::WindowsAndMessaging::GetCursorPos};
    let mut pt = POINT::default();
    if unsafe { GetCursorPos(&mut pt) }.is_err() {
        return false;
    }
    let (Ok(pos), Ok(size)) = (window.outer_position(), window.outer_size()) else {
        return false;
    };
    pt.x >= pos.x
        && pt.x <= pos.x + size.width as i32
        && pt.y >= pos.y
        && pt.y <= pos.y + size.height as i32
}

pub fn order_front(window: &WebviewWindow) {
    let _ = window.show();
}

pub fn activate_window(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

pub fn position(window: &WebviewWindow) -> Option<Position> {
    let point = window.outer_position().ok()?;
    Some(Position {
        x: f64::from(point.x),
        y: f64::from(point.y),
    })
}

fn distance(monitor: &Monitor, point: Position) -> f64 {
    let origin = monitor.position();
    let size = monitor.size();
    let left = f64::from(origin.x);
    let top = f64::from(origin.y);
    let x = point.x.clamp(left, left + f64::from(size.width));
    let y = point.y.clamp(top, top + f64::from(size.height));
    (point.x - x).hypot(point.y - y)
}

pub fn layout(window: &WebviewWindow, point: Option<Position>, scale: u16) {
    let ratio = f64::from(scale) / 100.0;
    let width = 428.0 * ratio;
    let height = 300.0 * ratio;
    let monitor = point
        .and_then(|origin| {
            let previous_scale = window.scale_factor().unwrap_or(1.0);
            let center = Position {
                x: origin.x + width * previous_scale / 2.0,
                y: origin.y + height * previous_scale / 2.0,
            };
            window
                .available_monitors()
                .ok()?
                .into_iter()
                .min_by(|a, b| distance(a, center).total_cmp(&distance(b, center)))
        })
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(monitor) = monitor {
        let work = monitor.work_area();
        let left = f64::from(work.position.x);
        let top = f64::from(work.position.y);
        let dpi = monitor.scale_factor();
        let last_x = (left + f64::from(work.size.width) - width * dpi).max(left);
        let last_y = (top + f64::from(work.size.height) - height * dpi).max(top);
        let target = point.unwrap_or(Position {
            x: last_x - 22.0 * dpi,
            y: last_y - 20.0 * dpi,
        });
        let _ = window.set_position(PhysicalPosition::new(
            target.x.clamp(left, last_x).round() as i32,
            target.y.clamp(top, last_y).round() as i32,
        ));
    }
    let _ = window.set_size(LogicalSize::new(width, height));
}

pub fn move_by(window: &WebviewWindow, _: Position, _: f64, _: f64, _: u16, begin: bool) {
    if begin {
        // Let Windows move the window through per-monitor DPI transitions.
        let _ = window.start_dragging();
    }
}

pub fn relative_pointer(_: &WebviewWindow, point: Position) -> Option<[f32; 2]> {
    use windows::Win32::{
        Foundation::POINT,
        Graphics::Gdi::{GetMonitorInfoW, MONITOR_DEFAULTTONULL, MONITORINFO, MonitorFromPoint},
    };
    let mut monitor = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let cursor = POINT {
        x: point.x as i32,
        y: point.y as i32,
    };
    let handle = unsafe { MonitorFromPoint(cursor, MONITOR_DEFAULTTONULL) };
    if handle.is_invalid() || !unsafe { GetMonitorInfoW(handle, &mut monitor) }.as_bool() {
        return None;
    }
    let rect = monitor.rcMonitor;
    super::screen_direction(
        point,
        f64::from(rect.left),
        f64::from(rect.top),
        f64::from(rect.right - rect.left),
        f64::from(rect.bottom - rect.top),
    )
}

pub fn open_input_settings() {}
pub fn watch_power(_: impl Fn(bool) + Clone + 'static) {}
pub fn permission() -> bool {
    true
}
pub fn request_permission() {}
