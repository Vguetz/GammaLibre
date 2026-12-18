//! Rampa de gamma de Windows (SetDeviceGammaRamp): cualquier GPU, sin overlay, sin costo de FPS.
use crate::config::ColorSettings;
use serde::Serialize;

#[derive(Clone, Copy)]
pub struct EyeCare {
    pub night_kelvin: Option<f64>,
    pub dim: f64,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Monitor {
    pub device: String,
    pub width: i32,
    pub height: i32,
    pub primary: bool,
}

fn raw_kelvin(k: f64) -> (f64, f64, f64) {
    let t = k.clamp(1000.0, 40000.0) / 100.0;
    let r = if t <= 66.0 { 255.0 } else { 329.698727446 * (t - 60.0).powf(-0.1332047592) };
    let g = if t <= 66.0 { 99.4708025861 * t.ln() - 161.1195681661 } else { 288.1221695283 * (t - 60.0).powf(-0.0755148492) };
    let b = if t >= 66.0 { 255.0 } else if t <= 19.0 { 0.0 } else { 138.5177312231 * (t - 10.0).ln() - 305.0447927307 };
    (r.clamp(0.0, 255.0), g.clamp(0.0, 255.0), b.clamp(0.0, 255.0))
}

/// Temperatura → multiplicadores RGB, normalizados para que 6500K sea blanco neutro.
pub fn kelvin(k: f64) -> (f64, f64, f64) {
    let (r, g, b) = raw_kelvin(k);
    let (r0, g0, b0) = raw_kelvin(6500.0);
    (r / r0, g / g0, b / b0)
}

/// Interpolación cúbica monótona (Fritsch–Carlson): la curva nunca se da vuelta.
pub fn eval_curve(pts: &[[f64; 2]], x: f64) -> f64 {
    if pts.len() < 2 {
        return x;
    }
    let n = pts.len();
    if x <= pts[0][0] {
        return pts[0][1];
    }
    if x >= pts[n - 1][0] {
        return pts[n - 1][1];
    }
    let d: Vec<f64> = (0..n - 1)
        .map(|i| {
            let dx = (pts[i + 1][0] - pts[i][0]).max(1e-6);
            (pts[i + 1][1] - pts[i][1]) / dx
        })
        .collect();
    let mut m = vec![0.0; n];
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for i in 1..n - 1 {
        m[i] = if d[i - 1] * d[i] <= 0.0 { 0.0 } else { (d[i - 1] + d[i]) / 2.0 };
    }
    for i in 0..n - 1 {
        if d[i] == 0.0 {
            m[i] = 0.0;
            m[i + 1] = 0.0;
        } else {
            let a = m[i] / d[i];
            let b = m[i + 1] / d[i];
            let h = a * a + b * b;
            if h > 9.0 {
                let t = 3.0 / h.sqrt();
                m[i] = t * a * d[i];
                m[i + 1] = t * b * d[i];
            }
        }
    }
    let i = (0..n - 1).find(|&i| x < pts[i + 1][0]).unwrap_or(n - 2);
    let h = (pts[i + 1][0] - pts[i][0]).max(1e-6);
    let t = (x - pts[i][0]) / h;
    let (t2, t3) = (t * t, t * t * t);
    (2.0 * t3 - 3.0 * t2 + 1.0) * pts[i][1] + (t3 - 2.0 * t2 + t) * h * m[i] + (-2.0 * t3 + 3.0 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1]
}

/// Valor de luz (0..1) antes de separar en canales: exposición, gamma, sombras/luces, contraste, brillo, negros, curva.
pub fn tone(s: &ColorSettings, x: f64) -> f64 {
    let gamma = s.gamma.clamp(0.1, 5.0);
    let mut v = x * 2f64.powf(s.exposure.clamp(-3.0, 3.0));
    v = v.max(0.0).powf(1.0 / gamma);
    let u = v.clamp(0.0, 1.0);
    let w_s = 6.75 * u * (1.0 - u).powi(2); // pico en 1/3
    let w_h = 6.75 * u * u * (1.0 - u); // pico en 2/3
    v += s.shadows / 100.0 * 0.14 * w_s + s.highlights / 100.0 * 0.14 * w_h;
    v = (v - 0.5) * (1.0 + s.contrast / 100.0) + 0.5;
    v += s.brightness / 100.0;
    let lift = s.black_lift.clamp(0.0, 50.0) / 100.0;
    v = lift + v * (1.0 - lift);
    eval_curve(&s.curve, v.clamp(0.0, 1.0))
}

/// Multiplicadores R, G, B: temperatura, tinte, canales, modo noche y atenuar.
pub fn gains(s: &ColorSettings, eye: EyeCare) -> [f64; 3] {
    let (mut tr, mut tg, mut tb) = kelvin(s.temperature);
    if let Some(nk) = eye.night_kelvin {
        let (nr, ng, nb) = kelvin(nk);
        tr *= nr;
        tg *= ng;
        tb *= nb;
    }
    let t = s.tint.clamp(-50.0, 50.0) / 100.0;
    let (mr, mg) = (1.0 + t * 0.16, 1.0 - t * 0.3);
    let dim = 1.0 - eye.dim.clamp(0.0, 90.0) / 100.0;
    [s.red / 100.0 * tr * mr * dim, s.green / 100.0 * tg * mg * dim, s.blue / 100.0 * tb * mr * dim]
}

pub fn build_ramp(s: &ColorSettings, eye: EyeCare) -> [u16; 768] {
    let g = gains(s, eye);
    let curves = [&s.curve_r, &s.curve_g, &s.curve_b];
    let mut ramp = [0u16; 768];
    for i in 0..256 {
        let v = tone(s, i as f64 / 255.0);
        for c in 0..3 {
            let out = eval_curve(curves[c], (v * g[c]).clamp(0.0, 1.0));
            ramp[c * 256 + i] = (out.clamp(0.0, 1.0) * 65535.0).round() as u16;
        }
    }
    ramp
}

fn identity() -> [u16; 768] {
    let mut r = [0u16; 768];
    for i in 0..256 {
        let v = (i * 257) as u16;
        r[i] = v;
        r[256 + i] = v;
        r[512 + i] = v;
    }
    r
}

#[cfg(windows)]
mod sys {
    use super::Monitor;
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::{BOOL, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Gdi::{
        CreateDCW, DeleteDC, EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFO, MONITORINFOEXW,
    };
    use windows_sys::Win32::UI::ColorSystem::SetDeviceGammaRamp;

    unsafe extern "system" fn on_monitor(hmon: HMONITOR, _: HDC, _: *mut RECT, data: LPARAM) -> BOOL {
        let list = &mut *(data as *mut Vec<Monitor>);
        let mut mi: MONITORINFOEXW = std::mem::zeroed();
        mi.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
        if GetMonitorInfoW(hmon, &mut mi as *mut MONITORINFOEXW as *mut MONITORINFO) != 0 {
            let len = mi.szDevice.iter().position(|&c| c == 0).unwrap_or(mi.szDevice.len());
            let r = mi.monitorInfo.rcMonitor;
            list.push(Monitor {
                device: String::from_utf16_lossy(&mi.szDevice[..len]),
                width: r.right - r.left,
                height: r.bottom - r.top,
                primary: mi.monitorInfo.dwFlags & 1 != 0,
            });
        }
        1
    }

    pub fn monitors() -> Vec<Monitor> {
        let mut list: Vec<Monitor> = Vec::new();
        unsafe {
            EnumDisplayMonitors(std::ptr::null_mut(), std::ptr::null(), Some(on_monitor), &mut list as *mut _ as LPARAM);
        }
        list
    }

    pub fn set_ramp(device: &str, ramp: &[u16; 768]) -> bool {
        let wide: Vec<u16> = device.encode_utf16().chain(Some(0)).collect();
        unsafe {
            let hdc = CreateDCW(std::ptr::null(), wide.as_ptr(), std::ptr::null(), std::ptr::null());
            if hdc.is_null() {
                return false;
            }
            let ok = SetDeviceGammaRamp(hdc, ramp.as_ptr() as *const c_void) != 0;
            DeleteDC(hdc);
            ok
        }
    }
}

pub fn monitors() -> Vec<Monitor> {
    sys::monitors()
}

/// Devuelve false si Windows rechazó la rampa en algún monitor (límite de gamma).
/// Con HDR la rampa de gamma no hace nada: ahí todo pasa por la matriz de color.
pub fn apply(s: &ColorSettings, eye: EyeCare, monitor: Option<&str>) -> bool {
    let hdr_list = crate::win::hdr_displays();
    let targets: Vec<Monitor> = sys::monitors()
        .into_iter()
        .filter(|m| monitor.map_or(true, |t| m.device.eq_ignore_ascii_case(t)))
        .collect();
    let hdr = targets.iter().any(|m| hdr_list.iter().any(|h| h.eq_ignore_ascii_case(&m.device)));
    let ramp = if hdr { identity() } else { build_ramp(s, eye) };
    let mut ok = true;
    for m in &targets {
        ok &= sys::set_ramp(&m.device, &ramp);
    }
    crate::nvidia::apply(s.vibrance, monitor);
    crate::matrix::apply(s, eye, hdr, !crate::nvidia::supported());
    ok
}

/// Todos los monitores vuelven a sus colores originales.
pub fn reset_all() {
    crate::nvidia::reset_all();
    crate::matrix::reset();
    let id = identity();
    for m in sys::monitors() {
        sys::set_ramp(&m.device, &id);
    }
}
