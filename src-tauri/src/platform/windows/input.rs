use super::super::{Activity, Privacy};
use crate::prefs::Position;
use std::cell::{Cell, RefCell};
use windows::Win32::{
    Foundation::{HINSTANCE, LPARAM, LRESULT, POINT, WPARAM},
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        Input::KeyboardAndMouse::{GetAsyncKeyState, VK_MENU},
        WindowsAndMessaging::{
            CallNextHookEx, GetCursorPos, HC_ACTION, HHOOK, SetWindowsHookExW, UnhookWindowsHookEx,
            WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_LBUTTONDOWN, WM_MBUTTONDOWN,
            WM_RBUTTONDOWN, WM_SYSKEYDOWN, WM_XBUTTONDOWN,
        },
    },
};

thread_local! {
    static HOOKS: RefCell<Option<Hooks>> = const { RefCell::new(None) };
    static BEAT: Cell<bool> = const { Cell::new(false) };
    static CLICK: Cell<bool> = const { Cell::new(false) };
}

unsafe extern "system" fn keyboard(code: i32, event: WPARAM, payload: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32
        && matches!(event.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN)
        && super::privacy::can_buffer()
    {
        // Only the event kind. The keyboard structure (including keycode) is never read.
        BEAT.with(|beat| beat.set(true));
    }
    unsafe { CallNextHookEx(None, code, event, payload) }
}

unsafe extern "system" fn mouse(code: i32, event: WPARAM, payload: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32
        && matches!(
            event.0 as u32,
            WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN | WM_XBUTTONDOWN
        )
        && super::privacy::can_buffer()
    {
        CLICK.with(|click| click.set(true));
    }
    unsafe { CallNextHookEx(None, code, event, payload) }
}

struct Hooks {
    keyboard: HHOOK,
    mouse: HHOOK,
}

impl Hooks {
    fn start() -> Option<Self> {
        unsafe {
            let module = HINSTANCE(GetModuleHandleW(None).ok()?.0);
            let keyboard =
                SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard), Some(module), 0).ok()?;
            let Ok(mouse) = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), Some(module), 0) else {
                let _ = UnhookWindowsHookEx(keyboard);
                return None;
            };
            Some(Self { keyboard, mouse })
        }
    }
}

impl Drop for Hooks {
    fn drop(&mut self) {
        unsafe {
            let _ = UnhookWindowsHookEx(self.keyboard);
            let _ = UnhookWindowsHookEx(self.mouse);
        }
    }
}

pub fn set_key_echo(_: bool) {}

pub fn clear_activity() {
    BEAT.with(|beat| beat.set(false));
    CLICK.with(|click| click.set(false));
}

pub fn stop_input() {
    HOOKS.with(|hooks| {
        hooks.borrow_mut().take();
    });
    clear_activity();
}

pub fn take_activity(start: bool) -> Result<Option<Activity>, Privacy> {
    let current = super::privacy();
    if current != Privacy::Clear {
        stop_input();
        return Err(current);
    }
    let mounted = HOOKS.with(|slot| {
        let mut hooks = slot.borrow_mut();
        if hooks.is_none() && start {
            *hooks = Hooks::start();
        }
        hooks.is_some()
    });
    if !mounted {
        return Ok(None);
    }
    let mut point = POINT::default();
    let pointer = unsafe { GetCursorPos(&mut point) }.ok().map(|()| Position {
        x: f64::from(point.x),
        y: f64::from(point.y),
    });
    Ok(Some(Activity {
        beat: BEAT.with(|beat| beat.replace(false)),
        click: CLICK.with(|click| click.replace(false)),
        option: unsafe { GetAsyncKeyState(i32::from(VK_MENU.0)) } < 0,
        pointer,
        key: None,
    }))
}
