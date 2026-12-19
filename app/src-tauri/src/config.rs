//! Configuración: mismo archivo que la versión anterior (%APPDATA%\GammaLibre\config.json).
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ColorSettings {
    pub gamma: f64,       // 0.3 .. 3.0
    pub brightness: f64,  // -50 .. 50 %
    pub contrast: f64,    // -50 .. 50 %
    pub black_lift: f64,  // 0 .. 30 %
    pub temperature: f64, // 1000 .. 10000 K (6500 = neutro)
    pub red: f64,         // 50 .. 150 %
    pub green: f64,
    pub blue: f64,
    pub vibrance: f64,    // 0 .. 100 % (NVIDIA; 50 = normal)
    pub exposure: f64,    // -2 .. 2 EV
    pub shadows: f64,     // -100 .. 100
    pub highlights: f64,  // -100 .. 100
    pub tint: f64,        // -50 (verde) .. 50 (magenta)
    /// Curvas editables: puntos (entrada, salida) 0..1, ordenados. Vacía = sin curva.
    pub curve: Vec<[f64; 2]>,
    pub curve_r: Vec<[f64; 2]>,
    pub curve_g: Vec<[f64; 2]>,
    pub curve_b: Vec<[f64; 2]>,
    /// Filtro de pantalla completa: "none" | "gray" | "protan" | "deutan" | "tritan".
    pub filter: String,
    pub filter_strength: f64, // 0 .. 100
}

impl Default for ColorSettings {
    fn default() -> Self {
        Self { gamma: 1.0, brightness: 0.0, contrast: 0.0, black_lift: 0.0, temperature: 6500.0, red: 100.0, green: 100.0, blue: 100.0, vibrance: 50.0,
            exposure: 0.0, shadows: 0.0, highlights: 0.0, tint: 0.0,
            curve: vec![], curve_r: vec![], curve_g: vec![], curve_b: vec![],
            filter: "none".into(), filter_strength: 100.0 }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Preset {
    pub name: String,
    pub settings: ColorSettings,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct GameProfile {
    pub process_name: String, // sin ".exe"
    pub preset_name: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct HotkeyBinding {
    pub gesture: String, // "Ctrl+Alt+Digit1"
    pub action: String,  // "preset:<nombre>" | "reset" | "night"
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppConfig {
    pub current: ColorSettings,
    pub presets: Vec<Preset>,
    pub profiles: Vec<GameProfile>,
    pub profiles_enabled: bool,
    pub hotkeys: Vec<HotkeyBinding>,
    pub monitor: Option<String>,
    pub night_mode: bool,
    pub night_temperature: f64,
    pub dim: f64,
    /// Modo noche automático: "off" | "sun" (atardecer → amanecer) | "custom".
    pub night_schedule: String,
    pub night_from: f64, // minutos desde las 00:00
    pub night_to: f64,
    pub lat: Option<f64>,
    pub lon: Option<f64>,
    /// Textos de la bandeja ya traducidos (los manda la interfaz). Clave: el texto en español.
    pub labels: std::collections::HashMap<String, String>,
}

fn preset(name: &str, f: impl FnOnce(&mut ColorSettings)) -> Preset {
    let mut s = ColorSettings::default();
    f(&mut s);
    Preset { name: name.into(), settings: s }
}

fn hotkey(g: &str, a: &str) -> HotkeyBinding {
    HotkeyBinding { gesture: g.into(), action: a.into() }
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            current: ColorSettings::default(),
            presets: vec![
                preset("Normal", |_| {}),
                preset("Ver en lo oscuro", |s| { s.gamma = 1.6; s.brightness = 4.0; s.black_lift = 4.0 }),
                preset("Competitivo", |s| { s.gamma = 1.45; s.contrast = 12.0; s.black_lift = 2.0; s.temperature = 7200.0; s.vibrance = 70.0 }),
                preset("Alto contraste", |s| { s.gamma = 1.1; s.contrast = 20.0 }),
                preset("Cálido", |s| s.temperature = 4800.0),
                preset("Frío", |s| s.temperature = 8000.0),
                preset("Lectura nocturna", |s| { s.temperature = 3400.0; s.brightness = -10.0 }),
            ],
            profiles: vec![],
            profiles_enabled: true,
            hotkeys: vec![
                hotkey("Ctrl+Alt+Digit1", "preset:Normal"),
                hotkey("Ctrl+Alt+Digit2", "preset:Ver en lo oscuro"),
                hotkey("Ctrl+Alt+Digit3", "preset:Competitivo"),
                hotkey("Ctrl+Alt+KeyN", "night"),
            ],
            monitor: None,
            night_mode: false,
            night_temperature: 3400.0,
            dim: 0.0,
            night_schedule: "off".into(),
            night_from: 21.0 * 60.0,
            night_to: 7.0 * 60.0,
            lat: None,
            lon: None,
            labels: Default::default(),
        }
    }
}

pub fn path() -> PathBuf {
    let base = std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    let dir = base.join("GammaLibre");
    // Hasta la 2.1.0 la app se llamaba OpenGamma: la primera vez, traemos su configuración.
    static MIGRATE: std::sync::Once = std::sync::Once::new();
    MIGRATE.call_once(|| {
        let old = base.join("OpenGamma");
        if !dir.exists() && old.is_dir() {
            if std::fs::create_dir_all(&dir).is_ok() {
                if let Ok(entries) = std::fs::read_dir(&old) {
                    for e in entries.flatten() {
                        if e.path().is_file() {
                            let _ = std::fs::copy(e.path(), dir.join(e.file_name()));
                        }
                    }
                }
            }
        }
    });
    dir.join("config.json")
}

/// La versión WPF guardaba las claves en PascalCase ("BlackLift"): las pasamos a camelCase.
fn camelize(v: Value) -> Value {
    match v {
        Value::Object(map) => Value::Object(
            map.into_iter()
                .map(|(k, v)| {
                    let mut c = k.chars();
                    let key = match c.next() {
                        Some(f) => f.to_lowercase().collect::<String>() + c.as_str(),
                        None => k,
                    };
                    (key, camelize(v))
                })
                .collect(),
        ),
        Value::Array(a) => Value::Array(a.into_iter().map(camelize).collect()),
        other => other,
    }
}

/// Atajos de la versión WPF ("Ctrl+Alt+D1", "NumPad1", "Win") al formato nuevo.
pub fn normalize_gesture(g: &str) -> String {
    let mut parts: Vec<String> = g.split('+').map(|s| s.trim().to_string()).collect();
    if let Some(last) = parts.last_mut() {
        let l = last.clone();
        if l.len() == 2 && l.starts_with('D') && l.as_bytes()[1].is_ascii_digit() {
            *last = format!("Digit{}", &l[1..]);
        } else if let Some(n) = l.strip_prefix("NumPad") {
            *last = format!("Numpad{n}");
        } else if l.len() == 1 && l.as_bytes()[0].is_ascii_alphabetic() {
            *last = format!("Key{}", l.to_ascii_uppercase());
        }
    }
    parts.join("+")
}

impl AppConfig {
    pub fn load() -> Self {
        let Ok(text) = std::fs::read_to_string(path()) else { return Self::default() };
        let Ok(raw) = serde_json::from_str::<Value>(&text) else { return Self::default() };
        let mut cfg: AppConfig = serde_json::from_value(camelize(raw)).unwrap_or_default();
        for h in &mut cfg.hotkeys {
            h.gesture = normalize_gesture(&h.gesture);
        }
        cfg
    }

    pub fn save(&self) {
        let p = path();
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(json) = serde_json::to_string_pretty(self) {
            let _ = std::fs::write(p, json);
        }
    }
}
