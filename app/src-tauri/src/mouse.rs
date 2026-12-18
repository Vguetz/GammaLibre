//! Atajos con botones del mouse (rueda, laterales). Gancho de bajo nivel: no bloquea el clic,
//! el juego lo sigue recibiendo.
use std::sync::OnceLock;

static CALLBACK: OnceLock<Box<dyn Fn(String) + Send + Sync>> = OnceLock::new();

#[cfg(windows)]
pub fn start(on_press: impl Fn(String) + Send + Sync + 'static) {
    use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetMessageW, SetWindowsHookExW, MSG, MSLLHOOKSTRUCT, WH_MOUSE_LL, WM_MBUTTONDOWN, WM_XBUTTONDOWN,
    };
    if CALLBACK.set(Box::new(on_press)).is_err() {
        return;
    }
    unsafe extern "system" fn hook(code: i32, w: WPARAM, l: LPARAM) -> LRESULT {
        if code >= 0 {
            let msg = w as u32;
            let button = match msg {
                WM_MBUTTONDOWN => Some("Mouse3"),
                WM_XBUTTONDOWN => {
                    let info = &*(l as *const MSLLHOOKSTRUCT);
                    match (info.mouseData >> 16) & 0xffff {
                        1 => Some("Mouse4"),
                        2 => Some("Mouse5"),
                        _ => None,
                    }
                }
                _ => None,
            };
            if let Some(b) = button {
                let down = |vk: i32| GetAsyncKeyState(vk) as u16 & 0x8000 != 0;
                let mut parts = Vec::new();
                if down(0x11) { parts.push("Ctrl"); }
                if down(0x12) { parts.push("Alt"); }
                if down(0x10) { parts.push("Shift"); }
                if down(0x5B) || down(0x5C) { parts.push("Win"); }
                parts.push(b);
                let gesture = parts.join("+");
                if let Some(cb) = CALLBACK.get() {
                    // fuera del gancho: Windows lo corta si tarda
                    std::thread::spawn(move || cb(gesture));
                }
            }
        }
        CallNextHookEx(std::ptr::null_mut(), code, w, l)
    }
    std::thread::spawn(|| unsafe {
        SetWindowsHookExW(WH_MOUSE_LL, Some(hook), std::ptr::null_mut(), 0);
        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {}
    });
}

pub fn is_mouse(gesture: &str) -> bool {
    gesture.rsplit('+').next().is_some_and(|k| k.starts_with("Mouse"))
}
