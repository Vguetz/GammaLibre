//! Archivos .cube: exportar un preset para OBS / editores, e importar LUTs de DaVinci o Adobe.
use crate::config::ColorSettings;
use crate::gamma::{build_ramp, EyeCare};
use crate::matrix::compose;
use serde::Serialize;

const NONE: EyeCare = EyeCare { night_kelvin: None, dim: 0.0 };

/// Lo mismo que ve tu pantalla, como función de color (rampa + saturación + filtro).
pub fn pipeline_pub(s: &ColorSettings) -> impl Fn([f64; 3]) -> [f64; 3] {
    pipeline(s)
}

fn pipeline(s: &ColorSettings) -> impl Fn([f64; 3]) -> [f64; 3] {
    let ramp = build_ramp(s, NONE);
    let (m, off) = compose(s, NONE, false, true);
    move |c: [f64; 3]| {
        let mut o = [0.0; 3];
        for ch in 0..3 {
            let x = c[ch].clamp(0.0, 1.0) * 255.0;
            let i = (x.floor() as usize).min(254);
            let t = x - i as f64;
            let a = ramp[ch * 256 + i] as f64 / 65535.0;
            let b = ramp[ch * 256 + i + 1] as f64 / 65535.0;
            o[ch] = a + (b - a) * t;
        }
        let mut r = [0.0; 3];
        for i in 0..3 {
            r[i] = ((0..3).map(|k| m[i][k] * o[k]).sum::<f64>() + off[i]).clamp(0.0, 1.0);
        }
        r
    }
}

pub fn export(s: &ColorSettings, title: &str) -> String {
    const N: usize = 33;
    let f = pipeline(s);
    let mut out = format!("# Creado con GammaLibre\nTITLE \"{}\"\nLUT_3D_SIZE {N}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n", title.replace('"', "'"));
    for b in 0..N {
        for g in 0..N {
            for r in 0..N {
                let k = |v: usize| v as f64 / (N - 1) as f64;
                let c = f([k(r), k(g), k(b)]);
                out += &format!("{:.6} {:.6} {:.6}\n", c[0], c[1], c[2]);
            }
        }
    }
    out
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Imported {
    pub settings: ColorSettings,
    /// 0..100: cuánto se parece lo que podemos aplicar en pantalla a la LUT original.
    pub score: f64,
    pub title: Option<String>,
}

struct Lut {
    size: usize,
    is_3d: bool,
    min: [f64; 3],
    max: [f64; 3],
    data: Vec<[f64; 3]>,
}

impl Lut {
    fn sample(&self, c: [f64; 3]) -> [f64; 3] {
        let n = self.size;
        let norm = |v: f64, k: usize| ((v - self.min[k]) / (self.max[k] - self.min[k]).max(1e-9)).clamp(0.0, 1.0) * (n - 1) as f64;
        if !self.is_3d {
            let mut o = [0.0; 3];
            for k in 0..3 {
                let x = norm(c[k], k);
                let i = (x.floor() as usize).min(n - 2);
                let t = x - i as f64;
                o[k] = self.data[i][k] + (self.data[i + 1][k] - self.data[i][k]) * t;
            }
            return o;
        }
        // trilineal
        let (x, y, z) = (norm(c[0], 0), norm(c[1], 1), norm(c[2], 2));
        let (i, j, k) = ((x.floor() as usize).min(n - 2), (y.floor() as usize).min(n - 2), (z.floor() as usize).min(n - 2));
        let (tx, ty, tz) = (x - i as f64, y - j as f64, z - k as f64);
        let at = |r: usize, g: usize, b: usize| self.data[r + g * n + b * n * n];
        let mut o = [0.0; 3];
        for ch in 0..3 {
            let l = |a: f64, b: f64, t: f64| a + (b - a) * t;
            let c00 = l(at(i, j, k)[ch], at(i + 1, j, k)[ch], tx);
            let c10 = l(at(i, j + 1, k)[ch], at(i + 1, j + 1, k)[ch], tx);
            let c01 = l(at(i, j, k + 1)[ch], at(i + 1, j, k + 1)[ch], tx);
            let c11 = l(at(i, j + 1, k + 1)[ch], at(i + 1, j + 1, k + 1)[ch], tx);
            o[ch] = l(l(c00, c10, ty), l(c01, c11, ty), tz);
        }
        o
    }
}

fn parse(text: &str) -> Result<(Lut, Option<String>), String> {
    let mut size = 0;
    let mut is_3d = true;
    let mut min = [0.0; 3];
    let mut max = [1.0; 3];
    let mut title = None;
    let mut data = Vec::new();
    for line in text.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with('#') {
            continue;
        }
        let mut it = l.split_whitespace();
        let first = it.next().unwrap_or("");
        let nums = |it: std::str::SplitWhitespace| -> Vec<f64> { it.filter_map(|x| x.parse().ok()).collect() };
        match first {
            "TITLE" => title = Some(l[5..].trim().trim_matches('"').to_string()),
            "LUT_3D_SIZE" => { size = it.next().and_then(|x| x.parse().ok()).unwrap_or(0); is_3d = true; }
            "LUT_1D_SIZE" => { size = it.next().and_then(|x| x.parse().ok()).unwrap_or(0); is_3d = false; }
            "DOMAIN_MIN" => { let v = nums(it); if v.len() == 3 { min = [v[0], v[1], v[2]]; } }
            "DOMAIN_MAX" => { let v = nums(it); if v.len() == 3 { max = [v[0], v[1], v[2]]; } }
            "LUT_1D_INPUT_RANGE" | "LUT_3D_INPUT_RANGE" => {
                let v = nums(it);
                if v.len() == 2 { min = [v[0]; 3]; max = [v[1]; 3]; }
            }
            _ => {
                if let (Ok(r), Some(Ok(g)), Some(Ok(b))) = (first.parse::<f64>(), it.next().map(str::parse::<f64>), it.next().map(str::parse::<f64>)) {
                    data.push([r, g, b]);
                }
            }
        }
    }
    let expected = if is_3d { size * size * size } else { size };
    if size < 2 || data.len() < expected {
        return Err("El archivo no parece un .cube válido".into());
    }
    data.truncate(expected);
    Ok((Lut { size, is_3d, min, max, data }, title))
}

/// Se aproxima la LUT con lo que la pantalla puede hacer: una curva por canal + saturación.
pub fn import(text: &str) -> Result<Imported, String> {
    let (lut, title) = parse(text)?;
    let lo = lut.min;
    let hi = lut.max;
    let at = |t: f64| [lo[0] + (hi[0] - lo[0]) * t, lo[1] + (hi[1] - lo[1]) * t, lo[2] + (hi[2] - lo[2]) * t];
    const P: usize = 17;
    let mut curves: [Vec<[f64; 2]>; 3] = [vec![], vec![], vec![]];
    for i in 0..P {
        let t = i as f64 / (P - 1) as f64;
        let o = lut.sample(at(t));
        for ch in 0..3 {
            curves[ch].push([t, o[ch].clamp(0.0, 1.0)]);
        }
    }
    // monotonía: una curva de pantalla no puede bajar
    for c in curves.iter_mut() {
        for i in 1..c.len() {
            if c[i][1] < c[i - 1][1] {
                c[i][1] = c[i - 1][1];
            }
        }
    }
    let mut s = ColorSettings::default();
    s.curve_r = curves[0].clone();
    s.curve_g = curves[1].clone();
    s.curve_b = curves[2].clone();

    // saturación que mejor explica la LUT (mínimos cuadrados) y error final
    const G: usize = 9;
    let curve_only = pipeline(&s);
    let luma = |c: [f64; 3]| 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    let mut samples = Vec::new();
    for b in 0..G {
        for g in 0..G {
            for r in 0..G {
                let k = |v: usize| v as f64 / (G - 1) as f64;
                let input = [k(r), k(g), k(b)];
                let real = if lut.is_3d { lut.sample([lo[0] + (hi[0] - lo[0]) * input[0], lo[1] + (hi[1] - lo[1]) * input[1], lo[2] + (hi[2] - lo[2]) * input[2]]) } else { lut.sample(input) };
                samples.push((curve_only(input), real));
            }
        }
    }
    // se prueba cada saturación y se queda la que menos error da (con el recorte en 0..1 incluido)
    let inputs: Vec<[f64; 3]> = (0..G * G * G)
        .map(|i| {
            let k = |v: usize| v as f64 / (G - 1) as f64;
            [k(i % G), k((i / G) % G), k(i / (G * G))]
        })
        .collect();
    let error_for = |s: &ColorSettings| -> f64 {
        let f = pipeline(s);
        let mut err = 0.0;
        for (input, (_, t)) in inputs.iter().zip(&samples) {
            let o = f(*input);
            err += (0..3).map(|ch| (o[ch] - t[ch].clamp(0.0, 1.0)).powi(2)).sum::<f64>() / 3.0;
        }
        err / samples.len() as f64
    };
    let _ = luma;
    let mut best = (f64::MAX, 50.0);
    for v in (0..=50).map(|i| i as f64 * 2.0) {
        s.vibrance = v;
        let e = error_for(&s);
        if e < best.0 {
            best = (e, v);
        }
    }
    s.vibrance = best.1;
    let rmse = best.0.sqrt();
    let score = (100.0 * (1.0 - rmse / 0.15)).clamp(0.0, 100.0).round();
    Ok(Imported { settings: s, score, title })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ida_y_vuelta() {
        let mut s = ColorSettings::default();
        s.gamma = 1.45;
        s.contrast = 12.0;
        s.temperature = 7200.0;
        s.vibrance = 70.0;
        let text = export(&s, "Competitivo");
        assert!(text.contains("LUT_3D_SIZE 33"));
        assert_eq!(text.lines().filter(|l| l.split_whitespace().count() == 3 && l.chars().next().unwrap().is_ascii_digit()).count(), 33 * 33 * 33);
        let back = import(&text).unwrap();
        println!("score={} vib={}", back.score, back.settings.vibrance);
        assert!(back.score >= 90.0, "score {}", back.score);
        assert!((back.settings.vibrance - 70.0).abs() <= 6.0, "vib {}", back.settings.vibrance);
        assert_eq!(back.title.as_deref(), Some("Competitivo"));
    }

    #[test]
    fn lut_1d() {
        let mut t = String::from("LUT_1D_SIZE 3\n");
        t += "0 0 0\n0.6 0.5 0.4\n1 1 1\n";
        let r = import(&t).unwrap();
        let mid = r.settings.curve_r.iter().find(|p| (p[0] - 0.5).abs() < 0.01).unwrap()[1];
        assert!((mid - 0.6).abs() < 0.01);
        assert!(r.score > 95.0, "score {}", r.score);
    }

    #[test]
    fn invalido() {
        assert!(import("hola").is_err());
    }
}
