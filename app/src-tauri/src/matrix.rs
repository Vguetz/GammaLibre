//! Matriz de color de pantalla completa (API de Magnificación de Windows, la misma de los
//! "Filtros de color" de Windows). Funciona con cualquier placa y también con HDR.
//! Se usa para: blanco y negro, modos para daltónicos, saturación sin NVIDIA y el modo HDR.
use crate::config::ColorSettings;
use crate::gamma::{gains, EyeCare};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Mutex, OnceLock};

type M3 = [[f64; 3]; 3];
const I3: M3 = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
const LUMA: [f64; 3] = [0.2126, 0.7152, 0.0722];

fn mul(a: &M3, b: &M3) -> M3 {
    let mut r = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            r[i][j] = (0..3).map(|k| a[i][k] * b[k][j]).sum();
        }
    }
    r
}
fn lerp(a: &M3, b: &M3, t: f64) -> M3 {
    let mut r = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            r[i][j] = a[i][j] + (b[i][j] - a[i][j]) * t;
        }
    }
    r
}
fn saturation(k: f64) -> M3 {
    let gray = [LUMA, LUMA, LUMA];
    lerp(&gray, &I3, k)
}

/// Simulación de Machado et al. (2009), severidad 1.
fn simulation(kind: &str) -> Option<M3> {
    Some(match kind {
        "protan" => [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
        "deutan" => [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
        "tritan" => [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
        _ => return None,
    })
}

/// Daltonización: lo que el ojo no distingue se pasa a canales que sí ve.
fn filter(kind: &str, strength: f64) -> M3 {
    let t = (strength / 100.0).clamp(0.0, 1.0);
    if kind == "gray" {
        return lerp(&I3, &saturation(0.0), t);
    }
    let Some(sim) = simulation(kind) else { return I3 };
    let shift: M3 = if kind == "tritan" {
        [[1.0, 0.0, 0.7], [0.0, 1.0, 0.7], [0.0, 0.0, 0.0]]
    } else {
        [[0.0, 0.0, 0.0], [0.7, 1.0, 0.0], [0.7, 0.0, 1.0]]
    };
    let err = lerp(&I3, &sim, 1.0); // sim
    let mut e = [[0.0; 3]; 3];
    for i in 0..3 {
        for j in 0..3 {
            e[i][j] = I3[i][j] - err[i][j];
        }
    }
    let d = mul(&shift, &e);
    let mut m = I3;
    for i in 0..3 {
        for j in 0..3 {
            m[i][j] += d[i][j];
        }
    }
    lerp(&I3, &m, t)
}

/// Matriz final (vector columna) + desplazamiento. `hdr`: también aplica lo que en SDR hace la rampa.
pub fn compose(s: &ColorSettings, eye: EyeCare, hdr: bool, software_saturation: bool) -> (M3, [f64; 3]) {
    let mut m = I3;
    let mut off = [0.0; 3];
    if hdr {
        let g = gains(s, eye);
        let k = 2f64.powf(s.exposure.clamp(-3.0, 3.0)) * (1.0 + s.contrast / 100.0);
        let o = 0.5 * (1.0 - (1.0 + s.contrast / 100.0)) + s.brightness / 100.0 + s.black_lift / 100.0 * 0.5;
        for c in 0..3 {
            m[c][c] = g[c] * k;
            off[c] = o * g[c];
        }
    }
    if software_saturation && (s.vibrance - 50.0).abs() > 0.5 {
        m = mul(&saturation(s.vibrance.clamp(0.0, 100.0) / 50.0), &m);
        // el desplazamiento es gris: no cambia con la saturación
    }
    if s.filter != "none" {
        let f = filter(&s.filter, s.filter_strength);
        let mut o2 = [0.0; 3];
        for i in 0..3 {
            o2[i] = (0..3).map(|k| f[i][k] * off[k]).sum();
        }
        off = o2;
        m = mul(&f, &m);
    }
    (m, off)
}

fn is_identity(m: &M3, off: &[f64; 3]) -> bool {
    (0..3).all(|i| off[i].abs() < 1e-4 && (0..3).all(|j| (m[i][j] - I3[i][j]).abs() < 1e-4))
}

#[cfg(windows)]
fn worker() -> Sender<Option<[f32; 25]>> {
    use windows_sys::Win32::UI::Magnification::{MagInitialize, MagSetFullscreenColorEffect, MagUninitialize, MAGCOLOREFFECT};
    let (tx, rx) = channel::<Option<[f32; 25]>>();
    std::thread::spawn(move || {
        let mut active = false;
        while let Ok(mut msg) = rx.recv() {
            while let Ok(newer) = rx.try_recv() {
                msg = newer; // sólo importa el último
            }
            unsafe {
                match msg {
                    Some(t) => {
                        if !active {
                            active = MagInitialize() != 0;
                        }
                        if active {
                            let eff = MAGCOLOREFFECT { transform: t };
                            MagSetFullscreenColorEffect(&eff);
                        }
                    }
                    None if active => {
                        let mut id = [0f32; 25];
                        for i in 0..5 {
                            id[i * 6] = 1.0;
                        }
                        MagSetFullscreenColorEffect(&MAGCOLOREFFECT { transform: id });
                        MagUninitialize();
                        active = false;
                    }
                    None => {}
                }
            }
        }
    });
    tx
}

fn sender() -> &'static Mutex<Sender<Option<[f32; 25]>>> {
    static TX: OnceLock<Mutex<Sender<Option<[f32; 25]>>>> = OnceLock::new();
    TX.get_or_init(|| Mutex::new(worker()))
}

static LAST: Mutex<Option<[f32; 25]>> = Mutex::new(None);

/// Aplica la matriz (o la quita si no hace falta). Sólo manda cambios reales.
pub fn apply(s: &ColorSettings, eye: EyeCare, hdr: bool, software_saturation: bool) {
    let (m, off) = compose(s, eye, hdr, software_saturation);
    let msg = if is_identity(&m, &off) {
        None
    } else {
        // Windows usa vector fila: salida = entrada × T. T[fila*5+col].
        let mut t = [0f32; 25];
        for r in 0..3 {
            for c in 0..3 {
                t[r * 5 + c] = m[c][r] as f32;
            }
        }
        t[18] = 1.0; // alfa
        for c in 0..3 {
            t[20 + c] = off[c] as f32;
        }
        t[24] = 1.0;
        Some(t)
    };
    let mut last = LAST.lock().unwrap();
    if *last != msg {
        *last = msg;
        let _ = sender().lock().unwrap().send(msg);
    }
}

pub fn reset() {
    let mut last = LAST.lock().unwrap();
    if last.is_some() {
        *last = None;
        let _ = sender().lock().unwrap().send(None);
        std::thread::sleep(std::time::Duration::from_millis(60));
    }
}
