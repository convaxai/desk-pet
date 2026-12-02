use super::super::{Activity, Privacy};
use crate::prefs::Position;
use objc2_core_foundation::{
    CFMachPort, CFRetained, CFRunLoop, CFRunLoopSource, kCFRunLoopCommonModes,
};
use objc2_core_graphics::{
    CGEvent, CGEventField, CGEventFlags, CGEventTapLocation, CGEventTapOptions,
    CGEventTapPlacement, CGEventTapProxy, CGEventType,
};
use std::{
    cell::RefCell,
    ffi::c_void,
    ptr::NonNull,
    sync::{
        OnceLock,
        atomic::{AtomicBool, Ordering},
    },
};

static KEY_ECHO: AtomicBool = AtomicBool::new(false);

pub fn set_key_echo(enabled: bool) {
    KEY_ECHO.store(enabled, Ordering::Relaxed);
}

fn macos_key_label(code: i64) -> Option<&'static str> {
    Some(match code {
        0 => "A",
        1 => "S",
        2 => "D",
        3 => "F",
        4 => "H",
        5 => "G",
        6 => "Z",
        7 => "X",
        8 => "C",
        9 => "V",
        11 => "B",
        12 => "Q",
        13 => "W",
        14 => "E",
        15 => "R",
        16 => "Y",
        17 => "T",
        18 => "1",
        19 => "2",
        20 => "3",
        21 => "4",
        22 => "6",
        23 => "5",
        24 => "=",
        25 => "9",
        26 => "7",
        27 => "-",
        28 => "8",
        29 => "0",
        30 => "]",
        31 => "O",
        32 => "U",
        33 => "[",
        34 => "I",
        35 => "P",
        36 | 76 => "↵",
        37 => "L",
        38 => "J",
        39 => "'",
        40 => "K",
        41 => ";",
        42 => "\\",
        43 => ",",
        44 => "/",
        45 => "N",
        46 => "M",
        47 => ".",
        48 => "⇥",
        49 => "Space",
        50 => "`",
        51 => "⌫",
        53 => "Esc",
        82 => "0",
        83 => "1",
        84 => "2",
        85 => "3",
        86 => "4",
        87 => "5",
        88 => "6",
        89 => "7",
        91 => "8",
        92 => "9",
        123 => "←",
        124 => "→",
        125 => "↓",
        126 => "↑",
        _ => return None,
    })
}

#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C" {
    fn CGPreflightListenEventAccess() -> bool;
    fn CGRequestListenEventAccess() -> bool;
}

type SecureCheck = unsafe extern "C" fn() -> u8;
static SECURE_CHECK: OnceLock<Option<SecureCheck>> = OnceLock::new();

pub fn privacy() -> Privacy {
    let function = SECURE_CHECK.get_or_init(|| unsafe {
        let library = libc::dlopen(
            c"/System/Library/Frameworks/Carbon.framework/Frameworks/HIToolbox.framework/HIToolbox"
                .as_ptr(),
            libc::RTLD_LOCAL | libc::RTLD_LAZY,
        );
        if library.is_null() {
            return None;
        }
        let symbol = libc::dlsym(library, c"IsSecureEventInputEnabled".as_ptr());
        if symbol.is_null() {
            libc::dlclose(library);
            return None;
        }
        // The public Carbon function returns a Boolean (unsigned byte).
        Some(std::mem::transmute::<*mut c_void, SecureCheck>(symbol))
    });
    match function {
        Some(check) if unsafe { check() } == 0 => Privacy::Clear,
        Some(_) => Privacy::Secure,
        None => Privacy::Unknown,
    }
}

pub fn permission() -> bool {
    unsafe { CGPreflightListenEventAccess() }
}

pub fn request_permission() {
    unsafe { CGRequestListenEventAccess() };
}

#[derive(Default)]
struct Buffer {
    activity: Activity,
    interrupted: Option<Privacy>,
}

thread_local! {
    static BUFFER: RefCell<Buffer> = RefCell::new(Buffer::default());
    static TAP: RefCell<Option<Tap>> = const { RefCell::new(None) };
}

unsafe extern "C-unwind" fn on_event(
    _: CGEventTapProxy,
    kind: CGEventType,
    event: NonNull<CGEvent>,
    _: *mut c_void,
) -> *mut CGEvent {
    let _ = BUFFER.try_with(|buffer| {
        let mut buffer = buffer.borrow_mut();
        let safety = if kind == CGEventType::TapDisabledByTimeout
            || kind == CGEventType::TapDisabledByUserInput
        {
            Privacy::Unknown
        } else {
            privacy()
        };
        if safety != Privacy::Clear {
            buffer.activity = Activity::default();
            buffer.interrupted = Some(safety);
        }
        if buffer.interrupted.is_some() {
            return;
        }
        // Use event type for rhythm, optional transient key label (never retained, blocked during
        // Secure Event Input), and the Option flag for temporary unlock.
        match kind {
            CGEventType::KeyDown => {
                buffer.activity.beat = true;
                if KEY_ECHO.load(Ordering::Relaxed) {
                    let code = CGEvent::integer_value_field(
                        Some(unsafe { event.as_ref() }),
                        CGEventField::KeyboardEventKeycode,
                    );
                    buffer.activity.key = macos_key_label(code);
                }
            }
            CGEventType::FlagsChanged => {
                let flags = CGEvent::flags(Some(unsafe { event.as_ref() }));
                buffer.activity.option = flags.contains(CGEventFlags::MaskAlternate);
            }
            _ => {
                if matches!(
                    kind,
                    CGEventType::LeftMouseDown
                        | CGEventType::RightMouseDown
                        | CGEventType::OtherMouseDown
                ) {
                    buffer.activity.click = true;
                }
                let point = CGEvent::location(Some(unsafe { event.as_ref() }));
                buffer.activity.pointer = Some(Position {
                    x: point.x,
                    y: point.y,
                });
            }
        }
    });
    event.as_ptr()
}

struct Tap {
    port: CFRetained<CFMachPort>,
    source: CFRetained<CFRunLoopSource>,
    run_loop: CFRetained<CFRunLoop>,
}

impl Tap {
    fn start() -> Option<Self> {
        let types = [
            CGEventType::KeyDown,
            CGEventType::FlagsChanged,
            CGEventType::MouseMoved,
            CGEventType::LeftMouseDown,
            CGEventType::RightMouseDown,
            CGEventType::OtherMouseDown,
            CGEventType::LeftMouseDragged,
            CGEventType::RightMouseDragged,
            CGEventType::OtherMouseDragged,
        ];
        let mask = types.iter().fold(0, |bits, kind| bits | (1 << kind.0));
        let run_loop = CFRunLoop::current()?;
        let port = unsafe {
            CGEvent::tap_create(
                CGEventTapLocation::SessionEventTap,
                CGEventTapPlacement::HeadInsertEventTap,
                CGEventTapOptions::ListenOnly,
                mask,
                Some(on_event),
                std::ptr::null_mut(),
            )
        }?;
        let Some(source) = CFMachPort::new_run_loop_source(None, Some(&port), 0) else {
            port.invalidate();
            return None;
        };
        run_loop.add_source(Some(&source), unsafe { kCFRunLoopCommonModes });
        CGEvent::tap_enable(&port, true);
        Some(Self {
            port,
            source,
            run_loop,
        })
    }

    fn enabled(&self) -> bool {
        self.port.is_valid() && CGEvent::tap_is_enabled(&self.port)
    }
}

impl Drop for Tap {
    fn drop(&mut self) {
        CGEvent::tap_enable(&self.port, false);
        self.run_loop
            .remove_source(Some(&self.source), unsafe { kCFRunLoopCommonModes });
        self.source.invalidate();
        self.port.invalidate();
    }
}

pub fn stop_input() {
    TAP.with(|tap| {
        tap.borrow_mut().take();
    });
    BUFFER.with(|buffer| *buffer.borrow_mut() = Buffer::default());
}

pub fn take_activity(start_if_needed: bool) -> Result<Option<Activity>, Privacy> {
    if let Some(safety) = BUFFER.with(|buffer| buffer.borrow().interrupted) {
        stop_input();
        return Err(safety);
    }
    let enabled = TAP.with(|slot| {
        let mut tap = slot.borrow_mut();
        if tap.as_ref().is_some_and(|value| !value.enabled()) {
            tap.take();
        }
        if tap.is_none() && start_if_needed {
            *tap = Tap::start();
        }
        tap.as_ref().is_some_and(Tap::enabled)
    });
    if !enabled {
        stop_input();
        return Ok(None);
    }
    BUFFER.with(|buffer| {
        let mut buffer = buffer.borrow_mut();
        let activity = buffer.activity;
        buffer.activity.beat = false;
        buffer.activity.click = false;
        buffer.activity.pointer = None;
        buffer.activity.key = None;
        Ok(Some(activity))
    })
}
