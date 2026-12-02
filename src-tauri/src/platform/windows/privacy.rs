use super::super::Privacy;
use std::{
    cell::Cell,
    mem::size_of,
    sync::{
        Mutex, Once,
        atomic::{AtomicBool, AtomicU64, Ordering::SeqCst},
    },
    thread,
    time::{Duration, Instant},
};
use windows::Win32::{
    Foundation::{HANDLE, HWND},
    System::{
        Com::{
            CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
            CoUninitialize,
        },
        RemoteDesktop::{
            WTS_CURRENT_SESSION, WTSActive, WTSConnectState, WTSFreeMemory,
            WTSQuerySessionInformationW,
        },
        StationsAndDesktops::{
            CloseDesktop, DESKTOP_CONTROL_FLAGS, DESKTOP_READOBJECTS, GetUserObjectInformationW,
            OpenInputDesktop, UOI_NAME,
        },
        Variant::{VT_BOOL, VariantClear},
    },
    UI::{
        Accessibility::{
            CUIAutomation8, HWINEVENTHOOK, IUIAutomation2, SetWinEventHook,
            UIA_IsPasswordPropertyId, UnhookWinEvent,
        },
        WindowsAndMessaging::{
            EVENT_OBJECT_FOCUS, GUITHREADINFO, GetForegroundWindow, GetGUIThreadInfo,
            GetWindowThreadProcessId, WINEVENT_OUTOFCONTEXT,
        },
    },
};
use windows::core::PWSTR;

const FRESH_FOR: Duration = Duration::from_millis(225);
static ENABLED: AtomicBool = AtomicBool::new(false);
static EPOCH: AtomicU64 = AtomicU64::new(0);
static SAMPLE: Mutex<Option<Sample>> = Mutex::new(None);
static START: Once = Once::new();

thread_local! {
    static FOCUS_HOOK: Cell<Option<HWINEVENTHOOK>> = const { Cell::new(None) };
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct Focus {
    window: usize,
    control: usize,
    process: u32,
    control_process: u32,
}

#[derive(Clone, Copy)]
struct Sample {
    focus: Focus,
    epoch: u64,
    checked: Instant,
    state: Privacy,
}

unsafe extern "system" fn focus_changed(
    _: HWINEVENTHOOK,
    _: u32,
    _: HWND,
    _: i32,
    _: i32,
    _: u32,
    _: u32,
) {
    EPOCH.fetch_add(1, SeqCst);
    super::clear_activity();
}

pub fn probe(enabled: bool) {
    if enabled == ENABLED.load(SeqCst) {
        return;
    }
    EPOCH.fetch_add(1, SeqCst);
    FOCUS_HOOK.with(|cell| {
        if enabled {
            let hook = unsafe {
                SetWinEventHook(
                    EVENT_OBJECT_FOCUS,
                    EVENT_OBJECT_FOCUS,
                    None,
                    Some(focus_changed),
                    0,
                    0,
                    WINEVENT_OUTOFCONTEXT,
                )
            };
            if !hook.is_invalid() {
                cell.set(Some(hook));
            }
        } else if let Some(hook) = cell.take() {
            let _ = unsafe { UnhookWinEvent(hook) };
        }
    });
    *SAMPLE.lock().unwrap() = None;
    ENABLED.store(enabled, SeqCst);
    if enabled {
        START.call_once(|| {
            thread::spawn(check_focus);
        });
    }
}

pub fn context_epoch() -> u64 {
    EPOCH.load(SeqCst)
}

pub fn can_buffer() -> bool {
    let Some(sample) = SAMPLE.try_lock().ok().and_then(|value| *value) else {
        return false;
    };
    ENABLED.load(SeqCst)
        && sample.state == Privacy::Clear
        && sample.epoch == context_epoch()
        && sample.checked.elapsed() <= FRESH_FOR
        && unsafe { GetForegroundWindow().0 as usize } == sample.focus.window
}

pub fn privacy() -> Privacy {
    if !ENABLED.load(SeqCst) {
        return Privacy::Clear;
    }
    if !FOCUS_HOOK.with(|cell| cell.get().is_some()) {
        return Privacy::Unknown;
    }
    let desktop = input_desktop();
    if desktop != Privacy::Clear {
        return desktop;
    }
    let Some(focus) = current_focus() else {
        return Privacy::Unknown;
    };
    let Some(sample) = *SAMPLE.lock().unwrap() else {
        return Privacy::Unknown;
    };
    if sample.focus == focus
        && sample.epoch == EPOCH.load(SeqCst)
        && sample.checked.elapsed() <= FRESH_FOR
    {
        sample.state
    } else {
        Privacy::Unknown
    }
}

fn input_desktop() -> Privacy {
    let Ok(desktop) =
        (unsafe { OpenInputDesktop(DESKTOP_CONTROL_FLAGS(0), false, DESKTOP_READOBJECTS) })
    else {
        return Privacy::Unknown;
    };
    let mut name = [0u16; 64];
    let queried = unsafe {
        let result = GetUserObjectInformationW(
            HANDLE(desktop.0),
            UOI_NAME,
            Some(name.as_mut_ptr().cast()),
            size_of::<[u16; 64]>() as u32,
            None,
        );
        let _ = CloseDesktop(desktop);
        result
    };
    if queried.is_err() {
        return Privacy::Unknown;
    }
    if name.starts_with(&[68, 101, 102, 97, 117, 108, 116, 0]) {
        // Default
        Privacy::Clear
    } else {
        Privacy::Secure
    }
}

fn current_focus() -> Option<Focus> {
    unsafe {
        let foreground = GetForegroundWindow();
        if foreground.is_invalid() {
            return None;
        }
        let mut process = 0;
        let thread = GetWindowThreadProcessId(foreground, Some(&mut process));
        let mut info = GUITHREADINFO {
            cbSize: size_of::<GUITHREADINFO>() as u32,
            ..Default::default()
        };
        if thread == 0
            || GetGUIThreadInfo(thread, &mut info).is_err()
            || info.hwndFocus.is_invalid()
        {
            return None;
        }
        let mut control_process = 0;
        GetWindowThreadProcessId(info.hwndFocus, Some(&mut control_process));
        Some(Focus {
            window: foreground.0 as usize,
            control: info.hwndFocus.0 as usize,
            process,
            control_process,
        })
    }
}

fn active_session() -> bool {
    let mut buffer = PWSTR::null();
    let mut bytes = 0;
    // This class returns the connection state only.
    unsafe {
        if WTSQuerySessionInformationW(
            None,
            WTS_CURRENT_SESSION,
            WTSConnectState,
            &mut buffer,
            &mut bytes,
        )
        .is_err()
        {
            return false;
        }
        let active = !buffer.is_null()
            && bytes >= 4
            && buffer.0.cast::<i32>().read_unaligned() == WTSActive.0;
        WTSFreeMemory(buffer.0.cast());
        active
    }
}

fn password_state(automation: &IUIAutomation2, focus: Focus) -> Option<Privacy> {
    unsafe {
        let element = automation.GetFocusedElement().ok()?;
        if !element.CurrentHasKeyboardFocus().ok()?.as_bool() {
            return None;
        }
        let process = element.CurrentProcessId().ok()? as u32;
        // Skip provider defaults. An unsupported property is not an affirmative clear signal.
        let mut value = element
            .GetCurrentPropertyValueEx(UIA_IsPasswordPropertyId, true)
            .ok()?;
        let variant = &*value.Anonymous.Anonymous;
        let state = if variant.vt != VT_BOOL {
            None
        } else if variant.Anonymous.boolVal.0 != 0 {
            Some(Privacy::Secure)
        } else if process == focus.process || process == focus.control_process {
            Some(Privacy::Clear)
        } else {
            None
        };
        let _ = VariantClear(&mut value);
        state
    }
}

fn check_focus() {
    // UIA runs on its own MTA thread so that a blocked provider cannot stall the input hook or GUI.
    if unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).ok() }.is_err() {
        return;
    }
    let automation: windows::core::Result<IUIAutomation2> =
        unsafe { CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER) };
    if let Ok(automation) = automation {
        unsafe {
            let _ = automation.SetConnectionTimeout(120);
            let _ = automation.SetTransactionTimeout(120);
        }
        loop {
            if ENABLED.load(SeqCst) {
                let epoch = EPOCH.load(SeqCst);
                if let Some(focus) = current_focus() {
                    let checked = Instant::now();
                    let state = if input_desktop() == Privacy::Clear && active_session() {
                        password_state(&automation, focus).unwrap_or(Privacy::Unknown)
                    } else {
                        Privacy::Unknown
                    };
                    if ENABLED.load(SeqCst)
                        && epoch == EPOCH.load(SeqCst)
                        && current_focus() == Some(focus)
                    {
                        *SAMPLE.lock().unwrap() = Some(Sample {
                            focus,
                            epoch,
                            checked,
                            state,
                        });
                    }
                }
            }
            thread::sleep(Duration::from_millis(60));
        }
    }
    unsafe { CoUninitialize() };
}
