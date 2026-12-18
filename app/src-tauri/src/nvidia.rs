//! Vibrance digital de NVIDIA (el mismo control del Panel de control de NVIDIA) vía nvapi64.dll.
//! 0..100 %, 50 = normal. Si no hay placa NVIDIA, todo es no-op y `supported()` da false.
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

#[cfg(windows)]
mod sys {
    use std::ffi::{c_char, c_void};
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryA};

    type QueryInterface = unsafe extern "C" fn(u32) -> *mut c_void;
    type Init = unsafe extern "C" fn() -> i32;
    type EnumDisplay = unsafe extern "C" fn(u32, *mut *mut c_void) -> i32;
    type DisplayName = unsafe extern "C" fn(*mut c_void, *mut c_char) -> i32;
    type DvcEx = unsafe extern "C" fn(*mut c_void, u32, *mut DvcInfoEx) -> i32;

    #[repr(C)]
    #[derive(Default)]
    pub struct DvcInfoEx {
        version: u32,
        pub current: i32,
        pub min: i32,
        pub max: i32,
        pub default: i32,
    }
    const DVC_EX_VER: u32 = 20 | (1 << 16);

    pub struct Api {
        enum_display: EnumDisplay,
        name: DisplayName,
        get: DvcEx,
        set: DvcEx,
    }
    unsafe impl Send for Api {}
    unsafe impl Sync for Api {}

    pub fn load() -> Option<Api> {
        unsafe {
            let lib = LoadLibraryA(b"nvapi64.dll\0".as_ptr());
            if lib.is_null() {
                return None;
            }
            let qi: QueryInterface = std::mem::transmute(GetProcAddress(lib, b"nvapi_QueryInterface\0".as_ptr())?);
            let f = |id: u32| -> Option<*mut c_void> {
                let p = qi(id);
                (!p.is_null()).then_some(p)
            };
            let init: Init = std::mem::transmute(f(0x0150E828)?);
            if init() != 0 {
                return None;
            }
            Some(Api {
                enum_display: std::mem::transmute(f(0x9ABDD40D)?),
                name: std::mem::transmute(f(0x22A78B05)?),
                get: std::mem::transmute(f(0x0E45002D)?),
                set: std::mem::transmute(f(0x4A82C2B1)?),
            })
        }
    }

    impl Api {
        /// (nombre de Windows "\\.\DISPLAY1", handle)
        pub fn displays(&self) -> Vec<(String, usize)> {
            let mut out = Vec::new();
            for i in 0..16 {
                let mut h: *mut c_void = std::ptr::null_mut();
                if unsafe { (self.enum_display)(i, &mut h) } != 0 {
                    break;
                }
                let mut buf = [0 as c_char; 64];
                if unsafe { (self.name)(h, buf.as_mut_ptr()) } == 0 {
                    let bytes: Vec<u8> = buf.iter().take_while(|&&c| c != 0).map(|&c| c as u8).collect();
                    out.push((String::from_utf8_lossy(&bytes).into_owned(), h as usize));
                }
            }
            out
        }
        pub fn get(&self, h: usize) -> Option<DvcInfoEx> {
            let mut info = DvcInfoEx { version: DVC_EX_VER, ..Default::default() };
            (unsafe { (self.get)(h as *mut c_void, 0, &mut info) } == 0).then_some(info)
        }
        pub fn set(&self, h: usize, level: i32) -> bool {
            let mut info = DvcInfoEx { version: DVC_EX_VER, current: level, ..Default::default() };
            unsafe { (self.set)(h as *mut c_void, 0, &mut info) == 0 }
        }
    }
}

struct Nv {
    api: sys::Api,
    /// Nivel que tenía cada pantalla antes de que la app la tocara: se restaura al salir.
    baseline: Mutex<HashMap<String, i32>>,
}

fn nv() -> Option<&'static Nv> {
    static NV: OnceLock<Option<Nv>> = OnceLock::new();
    NV.get_or_init(|| sys::load().map(|api| Nv { api, baseline: Mutex::new(load_baseline()) })).as_ref()
}

/// El nivel original se guarda en disco apenas se lee. Si la app se cierra de golpe (Administrador de
/// tareas, un cuelgue), la próxima vez restaura el valor verdadero en vez de tomar como "original"
/// lo que dejó la sesión anterior.
fn baseline_file() -> std::path::PathBuf {
    crate::config::path().with_file_name("nvidia-original.json")
}
fn load_baseline() -> HashMap<String, i32> {
    std::fs::read_to_string(baseline_file()).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}
fn save_baseline(base: &HashMap<String, i32>) {
    if let Ok(t) = serde_json::to_string(base) {
        let _ = std::fs::write(baseline_file(), t);
    }
}

/// Al salir bien (después de restaurar), el archivo ya no hace falta.
pub fn forget() {
    let _ = std::fs::remove_file(baseline_file());
}

pub fn supported() -> bool {
    nv().is_some_and(|n| !n.api.displays().is_empty())
}

/// Aplica la vibrance (0..100) a una pantalla o a todas. 50 = lo que tenía antes.
pub fn apply(level: f64, monitor: Option<&str>) {
    let Some(n) = nv() else { return };
    let mut base = n.baseline.lock().unwrap();
    for (name, h) in n.api.displays() {
        if monitor.is_some_and(|m| !m.eq_ignore_ascii_case(&name)) {
            continue;
        }
        let Some(info) = n.api.get(h) else { continue };
        let original = match base.get(&name) {
            Some(&v) => v,
            None => {
                base.insert(name.clone(), info.current);
                save_baseline(&base);
                info.current
            }
        };
        // 50 en la app = "no toco nada": se queda lo que el usuario tenía en el panel de NVIDIA.
        let target = if (level - 50.0).abs() < 0.5 { original } else { level.round() as i32 };
        let target = target.clamp(info.min, info.max);
        if target != info.current {
            n.api.set(h, target);
        }
    }
}

/// Devuelve cada pantalla a su vibrance original.
pub fn reset_all() {
    let Some(n) = nv() else { return };
    let base = n.baseline.lock().unwrap();
    for (name, h) in n.api.displays() {
        if let (Some(&orig), Some(info)) = (base.get(&name), n.api.get(h)) {
            if info.current != orig {
                n.api.set(h, orig);
            }
        }
    }
}
