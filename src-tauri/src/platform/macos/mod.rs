use crate::prefs::Position;
use block2::RcBlock;
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSApplication, NSEvent, NSScreen, NSWindow, NSWindowCollectionBehavior as Behavior,
    NSWorkspace, NSWorkspaceDidWakeNotification, NSWorkspaceWillSleepNotification,
};
use objc2_foundation::{NSNotification, NSOperationQueue, NSString, NSURL};
use std::ptr::NonNull;
use tauri::WebviewWindow;

mod input;
pub use input::*;

fn with_window<T>(window: &WebviewWindow, f: impl FnOnce(&NSWindow) -> T) -> Option<T> {
    let _main = MainThreadMarker::new()?;
    // Tauri owns the NSWindow. The borrow ends before this window callback returns.
    let native = unsafe { (window.ns_window().ok()? as *const NSWindow).as_ref()? };
    Some(f(native))
}

pub fn configure(window: &WebviewWindow) {
    with_window(window, |native| {
        native.setHidesOnDeactivate(false);
        native.setAcceptsMouseMovedEvents(true);
        native.setCollectionBehavior(
            Behavior::CanJoinAllSpaces | Behavior::FullScreenAuxiliary | Behavior::IgnoresCycle,
        );
    });
}

pub fn cursor_inside(window: &WebviewWindow) -> bool {
    with_window(window, |native| {
        let pt = NSEvent::mouseLocation();
        let frame = native.frame();
        pt.x >= frame.origin.x
            && pt.x <= frame.origin.x + frame.size.width
            && pt.y >= frame.origin.y
            && pt.y <= frame.origin.y + frame.size.height
    })
    .unwrap_or(false)
}

pub fn order_front(window: &WebviewWindow) {
    with_window(window, NSWindow::orderFrontRegardless);
}

pub fn activate_window(window: &WebviewWindow) {
    let _ = window.show();
    let _ = window.unminimize();
    with_window(window, |native| {
        if let Some(main) = MainThreadMarker::new() {
            #[allow(deprecated)]
            NSApplication::sharedApplication(main).activateIgnoringOtherApps(true);
        }
        native.makeKeyAndOrderFront(None);
    });
    let _ = window.set_focus();
}

pub fn position(window: &WebviewWindow) -> Option<Position> {
    with_window(window, |native| {
        let frame = native.frame();
        Position {
            x: frame.origin.x,
            y: frame.origin.y,
        }
    })
}

pub fn layout(window: &WebviewWindow, position: Option<Position>, scale: u16) {
    with_window(window, |native| {
        let main = MainThreadMarker::new().expect("AppKit layout runs on the main thread");
        let screens = NSScreen::screens(main).to_vec();
        let mut frame = native.frame();
        frame.size.width = 428.0 * f64::from(scale) / 100.0;
        frame.size.height = 300.0 * f64::from(scale) / 100.0;
        let visible = position
            .and_then(|point| {
                let distance = |screen: &NSScreen| {
                    let r = screen.visibleFrame();
                    let x = (point.x + frame.size.width / 2.0)
                        .clamp(r.origin.x, r.origin.x + r.size.width);
                    let y = (point.y + frame.size.height / 2.0)
                        .clamp(r.origin.y, r.origin.y + r.size.height);
                    (point.x + frame.size.width / 2.0 - x)
                        .hypot(point.y + frame.size.height / 2.0 - y)
                };
                screens
                    .iter()
                    .min_by(|a, b| distance(a).total_cmp(&distance(b)))
                    .map(|s| s.visibleFrame())
            })
            .or_else(|| screens.first().map(|s| s.visibleFrame()));
        let Some(visible) = visible else { return };
        let max_x =
            (visible.origin.x + visible.size.width - frame.size.width).max(visible.origin.x);
        let max_y =
            (visible.origin.y + visible.size.height - frame.size.height).max(visible.origin.y);
        let point = position.unwrap_or(Position {
            x: max_x - 22.0,
            y: visible.origin.y + 20.0,
        });
        frame.origin.x = point.x.clamp(visible.origin.x, max_x);
        frame.origin.y = point.y.clamp(visible.origin.y, max_y);
        native.setFrame_display(frame, true);
    });
}

pub fn move_by(window: &WebviewWindow, origin: Position, dx: f64, dy: f64, scale: u16, _: bool) {
    layout(
        window,
        Some(Position {
            x: origin.x + dx,
            y: origin.y - dy,
        }),
        scale,
    );
}

pub fn relative_pointer(_: &WebviewWindow, point: Position) -> Option<[f32; 2]> {
    let main = MainThreadMarker::new()?;
    let screens = NSScreen::screens(main);
    let primary_height = screens.firstObject()?.frame().size.height;
    for screen in screens.to_vec() {
        let frame = screen.frame();
        let left = frame.origin.x;
        let top = primary_height - (frame.origin.y + frame.size.height);
        if (left..left + frame.size.width).contains(&point.x)
            && (top..top + frame.size.height).contains(&point.y)
        {
            return super::screen_direction(point, left, top, frame.size.width, frame.size.height);
        }
    }
    None
}

pub fn probe(_: bool) {}

pub fn open_input_settings() {
    let text = NSString::from_str(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent",
    );
    if let Some(url) = NSURL::URLWithString(&text) {
        NSWorkspace::sharedWorkspace().openURL(&url);
    }
}

pub fn watch_power(callback: impl Fn(bool) + Clone + 'static) {
    let center = NSWorkspace::sharedWorkspace().notificationCenter();
    let queue = NSOperationQueue::mainQueue();
    // NSNotificationCenter owns the copied blocks for the lifetime of the app.
    for (name, sleeping) in unsafe {
        [
            (NSWorkspaceWillSleepNotification, true),
            (NSWorkspaceDidWakeNotification, false),
        ]
    } {
        let call = callback.clone();
        let block = RcBlock::new(move |_: NonNull<NSNotification>| call(sleeping));
        unsafe {
            center.addObserverForName_object_queue_usingBlock(
                Some(name),
                None,
                Some(&queue),
                &block,
            );
        }
    }
}

pub fn context_epoch() -> u64 {
    0
}
