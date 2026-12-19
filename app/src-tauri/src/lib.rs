mod config;
mod gamma;
mod nvidia;
mod matrix;
mod cube;
mod ddc;
mod mouse;
mod capture;
mod sun;
mod http;
mod win;

use config::{AppConfig, ColorSettings, GameProfile, HotkeyBinding, Preset};
use gamma::{EyeCare, Monitor};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent, Wry};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use tauri_plugin_opener::OpenerExt;

// TODO: poné acá tu link de donaciones (Ko-fi, PayPal.me, link de pago de Mercado Pago...).
pub const DONATE_URL: &str = "https://ko-fi.com/lucasgomez38167";

/// Estado de la app. `profile` es el preset de un juego que está en primer plano.
struct Core {
    cfg: AppConfig,
    profile: Option<(String, ColorSettings)>,
    selected: Option<String>,
    dirty: bool,
    applied: bool,
    hotkey_failures: Vec<String>,
    /// "Mantené para ver el original": colores de fábrica mientras está activo.
    bypass: bool,
    /// Último estado que pidió el horario del modo noche (sólo se actúa en los cambios).
    schedule_last: Option<bool>,
    /// Último proceso en primer plano (para sugerir presets de la comunidad).
    last_fg: Option<String>,
}

impl Core {
    fn effective(&self) -> &ColorSettings {
        self.profile.as_ref().map(|p| &p.1).unwrap_or(&self.cfg.current)
    }
    fn effective_mut(&mut self) -> &mut ColorSettings {
        match &mut self.profile {
            Some(p) => &mut p.1,
            None => &mut self.cfg.current,
        }
    }
    fn eye(&self) -> EyeCare {
        EyeCare { night_kelvin: self.cfg.night_mode.then_some(self.cfg.night_temperature), dim: self.cfg.dim }
    }
    fn apply(&mut self) -> bool {
        if self.bypass {
            gamma::reset_all();
            return true;
        }
        self.applied = gamma::apply(self.effective(), self.eye(), self.cfg.monitor.as_deref());
        self.applied
    }
    fn find_preset(&self, name: &str) -> Option<&Preset> {
        self.cfg.presets.iter().find(|p| p.name.eq_ignore_ascii_case(name))
    }
    fn set_effective(&mut self, s: ColorSettings, selected: Option<String>) {
        *self.effective_mut() = s;
        self.selected = selected;
        self.dirty = true;
        self.apply();
    }
    fn snapshot(&self) -> Snapshot {
        Snapshot {
            config: self.cfg.clone(),
            effective: self.effective().clone(),
            active_profile: self.profile.as_ref().map(|p| p.0.clone()),
            selected_preset: self.selected.clone(),
            monitors: gamma::monitors(),
            unlocked: win::range_unlocked(),
            vibrance_supported: nvidia::supported(),
            hdr: win::hdr_displays(),
            startup: win::startup_enabled(),
            applied: self.applied,
            hotkey_failures: self.hotkey_failures.clone(),
        }
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    config: AppConfig,
    effective: ColorSettings,
    active_profile: Option<String>,
    selected_preset: Option<String>,
    monitors: Vec<Monitor>,
    unlocked: bool,
    vibrance_supported: bool,
    hdr: Vec<String>,
    startup: bool,
    applied: bool,
    hotkey_failures: Vec<String>,
}

type Shared = Mutex<Core>;
struct HotkeyMap(Mutex<HashMap<u32, String>>);
struct StartHidden(bool);

fn sync(app: &AppHandle, core: &Core) {
    let _ = app.emit("sync", core.snapshot());
    refresh_tray(app, core);
}

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

fn notice(app: &AppHandle, text: impl Into<String>) {
    let _ = app.emit("notice", text.into());
}

// ---------------------------------------------------------------- acciones compartidas (UI, atajos, bandeja)

fn run_action(app: &AppHandle, action: &str) {
    let state = app.state::<Shared>();
    let mut core = state.lock().unwrap();
    let msg = match action {
        "reset" => {
            // "Restablecer" = pantalla normal de verdad: también apaga luz azul y atenuar.
            core.cfg.night_mode = false;
            core.cfg.dim = 0.0;
            let normal = core.find_preset("Normal").map(|p| p.name.clone());
            core.set_effective(ColorSettings::default(), normal);
            "Colores restablecidos".to_string()
        }
        "night" => {
            core.cfg.night_mode = !core.cfg.night_mode;
            core.dirty = true;
            core.apply();
            if core.cfg.night_mode { "Luz azul activada" } else { "Luz azul desactivada" }.to_string()
        }
        "compare" => {
            // desde el mouse o el Stream Deck alterna; desde el teclado es "mantener" (ver el manejador de atajos)
            core.bypass = !core.bypass;
            core.apply();
            return;
        }
        "panel" => {
            drop(core);
            toggle_mini(app);
            return;
        }
        "open" => {
            drop(core);
            show_main(app);
            return;
        }
        a if a.starts_with("preset:") => {
            let Some(p) = core.find_preset(&a["preset:".len()..]).cloned() else { return };
            core.set_effective(p.settings, Some(p.name.clone()));
            format!("Preset: {}", p.name)
        }
        _ => return,
    };
    sync(app, &core);
    notice(app, msg);
}

// ---------------------------------------------------------------- comandos para la interfaz

#[tauri::command]
fn get_state(state: State<Shared>) -> Snapshot {
    state.lock().unwrap().snapshot()
}

#[tauri::command]
fn ready(app: AppHandle, hidden: State<StartHidden>) {
    if !hidden.0 {
        show_main(&app);
    }
}

#[tauri::command]
fn set_settings(app: AppHandle, window: tauri::WebviewWindow, state: State<Shared>, settings: ColorSettings) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.set_effective(settings, None);
    refresh_tray(&app, &core);
    let snap = core.snapshot();
    // la ventana que movió el control ya lo sabe; la otra (app o panel) se actualiza
    let other = if window.label() == "mini" { "main" } else { "mini" };
    let _ = app.emit_to(other, "sync", snap.clone());
    snap
}

#[tauri::command]
fn action(app: AppHandle, name: String) {
    run_action(&app, &name);
}

#[tauri::command]
fn set_eye(state: State<Shared>, night_mode: bool, night_temperature: f64, dim: f64) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.cfg.night_mode = night_mode;
    core.cfg.night_temperature = night_temperature;
    core.cfg.dim = dim;
    core.dirty = true;
    core.apply();
    core.snapshot()
}

#[tauri::command]
fn set_monitor(state: State<Shared>, monitor: Option<String>) -> Snapshot {
    let mut core = state.lock().unwrap();
    gamma::reset_all(); // el monitor que deja de estar elegido vuelve a la normalidad
    core.cfg.monitor = monitor;
    core.dirty = true;
    core.apply();
    core.snapshot()
}

#[tauri::command]
fn save_preset(app: AppHandle, state: State<Shared>, name: String) -> Snapshot {
    let mut core = state.lock().unwrap();
    let settings = core.effective().clone();
    let existing = core.cfg.presets.iter().position(|p| p.name.eq_ignore_ascii_case(&name));
    let final_name = match existing {
        Some(i) => {
            core.cfg.presets[i].settings = settings;
            core.cfg.presets[i].name.clone()
        }
        None => {
            core.cfg.presets.push(Preset { name: name.clone(), settings });
            name
        }
    };
    core.selected = Some(final_name);
    core.dirty = true;
    refresh_tray(&app, &core);
    core.snapshot()
}

#[tauri::command]
fn delete_preset(app: AppHandle, state: State<Shared>, name: String) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.cfg.presets.retain(|p| p.name != name);
    if core.selected.as_deref() == Some(name.as_str()) {
        core.selected = None;
    }
    core.dirty = true;
    refresh_tray(&app, &core);
    core.snapshot()
}

#[tauri::command]
fn set_profiles(state: State<Shared>, enabled: bool, profiles: Vec<GameProfile>) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.cfg.profiles_enabled = enabled;
    core.cfg.profiles = profiles;
    core.dirty = true;
    core.snapshot()
}

#[tauri::command]
fn set_hotkeys(app: AppHandle, state: State<Shared>, hotkeys: Vec<HotkeyBinding>) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.hotkey_failures = register_hotkeys(&app, &hotkeys);
    core.cfg.hotkeys = hotkeys;
    core.dirty = true;
    core.snapshot()
}

#[tauri::command]
fn set_startup(state: State<Shared>, on: bool) -> Result<Snapshot, String> {
    win::set_startup(on).map_err(|e| e.to_string())?;
    Ok(state.lock().unwrap().snapshot())
}

#[tauri::command]
async fn unlock_range(app: AppHandle) -> bool {
    // espera al diálogo de administrador sin bloquear la interfaz
    let ok = tauri::async_runtime::spawn_blocking(win::unlock_range).await.unwrap_or(false);
    let state = app.state::<Shared>();
    let core = state.lock().unwrap();
    sync(&app, &core);
    ok
}

#[tauri::command]
fn hold_original(state: State<Shared>, on: bool) {
    let mut core = state.lock().unwrap();
    core.bypass = on;
    core.apply();
}

/// Login con Discord: abre el navegador y espera a que Supabase vuelva a http://127.0.0.1:54329/callback.
/// Devuelve el código (PKCE) para que el frontend lo cambie por una sesión.
/// Idioma de Windows (ej. "es-AR"). El WebView2 a veces informa inglés aunque Windows esté en otro idioma.
#[tauri::command]
fn system_lang() -> String {
    use windows_sys::Win32::Globalization::GetUserDefaultLocaleName;
    let mut buf = [0u16; 85];
    let n = unsafe { GetUserDefaultLocaleName(buf.as_mut_ptr(), buf.len() as i32) };
    if n > 1 { String::from_utf16_lossy(&buf[..(n as usize - 1)]) } else { String::new() }
}

#[tauri::command]
fn set_labels(app: AppHandle, state: State<Shared>, labels: std::collections::HashMap<String, String>) {
    let mut core = state.lock().unwrap();
    if core.cfg.labels != labels {
        core.cfg.labels = labels;
        core.dirty = true;
    }
    refresh_tray(&app, &core);
}

#[tauri::command]
async fn oauth_signin(app: AppHandle, url: String, texts: Option<Vec<String>>) -> Result<String, String> {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::time::{Duration, Instant};

    if !url.starts_with("https://hfindnbqrzfcspcjfnvk.supabase.co/auth/v1/") {
        return Err("URL de login inesperada".into());
    }
    let listener = TcpListener::bind("127.0.0.1:54329").map_err(|e| format!("No pude abrir el puerto 54329: {e}"))?;
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    app.opener().open_url(&url, None::<&str>).map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let deadline = Instant::now() + Duration::from_secs(300);
        loop {
            if Instant::now() > deadline {
                return Err("Se venció el tiempo para iniciar sesión".to_string());
            }
            let (mut stream, _) = match listener.accept() {
                Ok(c) => c,
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(120));
                    continue;
                }
                Err(e) => return Err(e.to_string()),
            };
            let _ = stream.set_nonblocking(false);
            let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
            let mut buf = [0u8; 8192];
            let n = stream.read(&mut buf).unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]);
            let path = req.split_whitespace().nth(1).unwrap_or("");
            if !path.starts_with("/callback") {
                let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                continue;
            }
            let query = path.split_once('?').map(|x| x.1).unwrap_or("");
            let param = |k: &str| {
                query.split('&').find_map(|kv| {
                    let (a, b) = kv.split_once('=')?;
                    (a == k).then(|| decode(b))
                })
            };
            let result = match (param("code"), param("error_description")) {
                (Some(code), _) => Ok(code),
                (None, Some(err)) => Err(err),
                _ => Err("Discord no devolvió un código".into()),
            };
            let tx = |i: usize, d: &str| texts.as_ref().and_then(|v| v.get(i)).map(|s| html_escape(s)).unwrap_or_else(|| d.to_string());
            let (title, msg) = match &result {
                Ok(_) => (tx(0, "Listo"), tx(1, "Ya podés volver a GammaLibre.")),
                Err(_) => (tx(2, "No se pudo iniciar sesión"), tx(3, "Volvé a GammaLibre y probá de nuevo.")),
            };
            let html = format!(
                "<!doctype html><meta charset=utf-8><title>GammaLibre</title><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#ededee;font:15px system-ui\"><div style=\"text-align:center\"><h1 style=\"font-weight:600;letter-spacing:-.02em\">{title}</h1><p style=\"color:#8a8a90\">{msg}</p></div><script>setTimeout(()=>window.close(),1500)</script>"
            );
            let _ = write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                html.len(),
                html
            );
            return result;
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

pub(crate) fn decode_pub(s: &str) -> String {
    decode(s)
}

fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < b.len() => {
                let hex = |c: u8| (c as char).to_digit(16);
                match (hex(b[i + 1]), hex(b[i + 2])) {
                    (Some(h), Some(l)) => { out.push((h * 16 + l) as u8); i += 2; }
                    _ => out.push(b'%'),
                }
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

#[tauri::command]
fn open_donate(app: AppHandle) {
    let _ = app.opener().open_url(DONATE_URL, None::<&str>);
}

#[tauri::command]
fn quit(app: AppHandle) {
    exit_app(&app);
}


// ---------------------------------------------------------------- archivos .cube, monitor, capturas, horario

#[tauri::command]
fn export_cube(settings: ColorSettings, name: String, path: String) -> Result<(), String> {
    std::fs::write(&path, cube::export(&settings, &name)).map_err(|e| e.to_string())
}

#[tauri::command]
fn import_cube(path: String) -> Result<cube::Imported, String> {
    let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    cube::import(&text)
}

#[tauri::command]
async fn monitor_hw() -> Vec<ddc::MonitorHw> {
    tauri::async_runtime::spawn_blocking(ddc::read_all).await.unwrap_or_default()
}

#[tauri::command]
async fn monitor_hw_set(device: String, feature: String, value: u32) -> bool {
    let code = match feature.as_str() {
        "brightness" => ddc::BRIGHTNESS,
        "contrast" => ddc::CONTRAST,
        "sharpness" => ddc::SHARPNESS,
        _ => return false,
    };
    tauri::async_runtime::spawn_blocking(move || ddc::set(&device, code, value)).await.unwrap_or(false)
}

#[derive(Serialize)]
struct Shots {
    before: String,
    after: String,
}

/// Esconde la ventana, espera unos segundos (para que pases al juego) y captura antes/después.
#[tauri::command]
async fn capture_shots(app: AppHandle, settings: ColorSettings, delay: u64) -> Result<Shots, String> {
    use base64::Engine;
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    let res = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(Duration::from_millis(delay.min(10) * 1000 + 300));
        capture::shots(&settings)
    })
    .await
    .map_err(|e| e.to_string())?;
    show_main(&app);
    let (b, a) = res?;
    let enc = base64::engine::general_purpose::STANDARD;
    Ok(Shots { before: enc.encode(b), after: enc.encode(a) })
}

/// Captura del juego para comparar en la app: la pantalla vuelve a sus colores de fábrica
/// mientras se saca, así el "antes" es lo que manda el juego.
#[tauri::command]
async fn capture_screen(app: AppHandle, delay: u64) -> Result<String, String> {
    use base64::Engine;
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.hide();
    }
    let h = app.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(Duration::from_millis(delay.min(10) * 1000 + 300));
        set_bypass(&h, true);
        std::thread::sleep(Duration::from_millis(200));
        let r = capture::grab_jpeg(1600);
        set_bypass(&h, false);
        r
    })
    .await
    .map_err(|e| e.to_string())?;
    show_main(&app);
    Ok(base64::engine::general_purpose::STANDARD.encode(res?))
}

/// Tabla de color de unos ajustes, en bytes crudos (ver capture::lut_bytes).
#[tauri::command]
fn color_lut(settings: ColorSettings) -> tauri::ipc::Response {
    tauri::ipc::Response::new(capture::lut_bytes(&settings))
}

#[tauri::command]
fn toggle_panel(app: AppHandle) {
    toggle_mini(&app);
}

/// Colores de fábrica mientras está activo (comparar), sin tocar lo guardado.
fn set_bypass(app: &AppHandle, on: bool) {
    let state = app.state::<Shared>();
    let mut core = state.lock().unwrap();
    if core.bypass != on {
        core.bypass = on;
        core.apply();
    }
}

/// Panel flotante para usar dentro del juego: arriba al centro del monitor principal.
fn toggle_mini(app: &AppHandle) {
    let Some(w) = app.get_webview_window("mini") else { return };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        return;
    }
    if let (Ok(Some(m)), Ok(size)) = (w.primary_monitor(), w.outer_size()) {
        let pos = m.position();
        let x = pos.x + (m.size().width as i32 - size.width as i32) / 2;
        let _ = w.set_position(tauri::PhysicalPosition::new(x, pos.y + 8));
    }
    let _ = w.show();
    let _ = w.set_always_on_top(true);
}

/// Trae presets, perfiles y atajos guardados en la nube (reemplaza los locales).
#[tauri::command]
fn import_config(app: AppHandle, state: State<Shared>, presets: Vec<Preset>, profiles: Vec<GameProfile>, hotkeys: Vec<HotkeyBinding>) -> Snapshot {
    let mut core = state.lock().unwrap();
    if !presets.is_empty() {
        core.cfg.presets = presets;
    }
    core.cfg.profiles = profiles;
    core.hotkey_failures = register_hotkeys(&app, &hotkeys);
    core.cfg.hotkeys = hotkeys;
    core.dirty = true;
    refresh_tray(&app, &core);
    core.snapshot()
}

#[tauri::command]
fn set_schedule(state: State<Shared>, mode: String, from: f64, to: f64, lat: Option<f64>, lon: Option<f64>) -> Snapshot {
    let mut core = state.lock().unwrap();
    core.cfg.night_schedule = mode;
    core.cfg.night_from = from;
    core.cfg.night_to = to;
    core.cfg.lat = lat;
    core.cfg.lon = lon;
    core.dirty = true;
    core.schedule_last = None; // que se evalúe ya
    core.snapshot()
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScheduleInfo {
    lat: f64,
    lon: f64,
    sunrise: Option<f64>,
    sunset: Option<f64>,
}

#[tauri::command]
fn schedule_info(state: State<Shared>) -> ScheduleInfo {
    let core = state.lock().unwrap();
    let (dlat, dlon) = sun::default_location();
    let (lat, lon) = (core.cfg.lat.unwrap_or(dlat), core.cfg.lon.unwrap_or(dlon));
    let t = sun::sun_times(lat, lon);
    ScheduleInfo { lat, lon, sunrise: t.map(|x| x.0), sunset: t.map(|x| x.1) }
}

/// Ventana del modo noche que corresponde ahora según el horario (None = horario apagado).
fn schedule_wants(cfg: &AppConfig) -> Option<bool> {
    let now = sun::minutes_now();
    match cfg.night_schedule.as_str() {
        "custom" => Some(sun::in_window(now, cfg.night_from, cfg.night_to)),
        "sun" => {
            let (dlat, dlon) = sun::default_location();
            let (sr, ss) = sun::sun_times(cfg.lat.unwrap_or(dlat), cfg.lon.unwrap_or(dlon))?;
            Some(sun::in_window(now, ss, sr))
        }
        _ => None,
    }
}

// ---------------------------------------------------------------- atajos globales

fn register_hotkeys(app: &AppHandle, list: &[HotkeyBinding]) -> Vec<String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let map = app.state::<HotkeyMap>();
    let mut map = map.0.lock().unwrap();
    map.clear();
    let mut failed = Vec::new();
    for b in list {
        if mouse::is_mouse(&b.gesture) {
            continue; // los botones del mouse los atiende mouse.rs
        }
        let text = config::normalize_gesture(&b.gesture).replace("Win+", "Super+");
        match text.parse::<Shortcut>() {
            Ok(sc) => {
                let id = sc.id();
                if gs.register(sc).is_ok() {
                    map.insert(id, b.action.clone());
                } else {
                    failed.push(b.gesture.clone());
                }
            }
            Err(_) => failed.push(b.gesture.clone()),
        }
    }
    failed
}


// ---------------------------------------------------------------- API local (Stream Deck)

fn local_api(app: &AppHandle, method: &str, path: &str, params: &[(String, String)]) -> (u16, String) {
    let get = |k: &str| params.iter().find(|p| p.0 == k).map(|p| p.1.clone());
    match (method, path) {
        ("GET", "/state") => {
            let state = app.state::<Shared>();
            let core = state.lock().unwrap();
            let body = serde_json::json!({
                "presets": core.cfg.presets.iter().map(|p| p.name.clone()).collect::<Vec<_>>(),
                "selected": core.selected,
                "nightMode": core.cfg.night_mode,
                "settings": core.effective(),
            });
            (200, body.to_string())
        }
        ("POST", "/preset") => match get("name") {
            Some(n) => { run_action(app, &format!("preset:{n}")); (200, "{\"ok\":true}".into()) }
            None => (400, "{\"error\":\"falta name\"}".into()),
        },
        ("POST", "/action") => match get("name").as_deref() {
            Some(a @ ("reset" | "night")) => { run_action(app, a); (200, "{\"ok\":true}".into()) }
            _ => (400, "{\"error\":\"acción desconocida\"}".into()),
        },
        ("POST", "/adjust") => {
            let (Some(key), Some(delta)) = (get("key"), get("delta").and_then(|d| d.parse::<f64>().ok())) else {
                return (400, "{\"error\":\"faltan key/delta\"}".into());
            };
            let state = app.state::<Shared>();
            let mut core = state.lock().unwrap();
            let mut s = core.effective().clone();
            let (v, lo, hi) = match key.as_str() {
                "gamma" => (&mut s.gamma, 0.3, 3.0),
                "brightness" => (&mut s.brightness, -50.0, 50.0),
                "contrast" => (&mut s.contrast, -50.0, 50.0),
                "exposure" => (&mut s.exposure, -2.0, 2.0),
                "shadows" => (&mut s.shadows, -100.0, 100.0),
                "vibrance" => (&mut s.vibrance, 0.0, 100.0),
                "temperature" => (&mut s.temperature, 1000.0, 10000.0),
                _ => return (400, "{\"error\":\"key desconocida\"}".into()),
            };
            *v = (*v + delta).clamp(lo, hi);
            let value = *v;
            core.set_effective(s, None);
            sync(app, &core);
            (200, serde_json::json!({ "ok": true, "value": value }).to_string())
        }
        _ => (404, "{\"error\":\"no existe\"}".into()),
    }
}

// ---------------------------------------------------------------- ventana y bandeja

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn exit_app(app: &AppHandle) {
    {
        let state = app.state::<Shared>();
        let core = state.lock().unwrap();
        core.cfg.save();
    }
    gamma::reset_all();
    nvidia::forget();
    app.exit(0);
}

fn tray_menu(app: &AppHandle, core: &Core) -> tauri::Result<Menu<Wry>> {
    let l = |k: &str| core.cfg.labels.get(k).cloned().unwrap_or_else(|| k.to_string());
    let open = MenuItem::with_id(app, "open", l("Abrir GammaLibre"), true, None::<&str>)?;
    let presets = Submenu::with_id(app, "presets", l("Presets"), true)?;
    for p in &core.cfg.presets {
        presets.append(&MenuItem::with_id(app, format!("preset:{}", p.name), l(&p.name), true, None::<&str>)?)?;
    }
    let night = CheckMenuItem::with_id(app, "night", l("Luz azul"), true, core.cfg.night_mode, None::<&str>)?;
    let reset = MenuItem::with_id(app, "reset", l("Restablecer colores"), true, None::<&str>)?;
    let panel = MenuItem::with_id(app, "panel", l("Panel en el juego"), true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let donate = MenuItem::with_id(app, "donate", l("♥ Donar"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", l("Salir"), true, None::<&str>)?;
    Menu::with_items(app, &[&open, &panel, &presets, &night, &reset, &sep, &donate, &quit])
}

fn refresh_tray(app: &AppHandle, core: &Core) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), tray_menu(app, core)) {
        let _ = tray.set_menu(Some(menu));
    }
}

// ---------------------------------------------------------------- vigilante en segundo plano

/// Cada segundo: perfil del juego en primer plano. Cada 3: reaplicar (juegos y cambios de pantalla
/// resetean la gamma). Guarda la configuración cuando cambió.
fn watcher(app: AppHandle) {
    let own = std::env::current_exe().ok().and_then(|p| p.file_stem().map(|s| s.to_string_lossy().into_owned()));
    let mut tick: u64 = 0;
    loop {
        std::thread::sleep(Duration::from_secs(1));
        tick += 1;
        let state = app.state::<Shared>();
        let mut core = state.lock().unwrap();

        if core.dirty {
            core.cfg.save();
            core.dirty = false;
        }

        if tick % 20 == 1 {
            let wants = schedule_wants(&core.cfg);
            if wants.is_some() && wants != core.schedule_last {
                let on = wants.unwrap();
                let changed = core.cfg.night_mode != on;
                core.schedule_last = wants;
                if changed {
                    core.cfg.night_mode = on;
                    core.dirty = true;
                    core.apply();
                    sync(&app, &core);
                    notice(&app, if on { "Luz azul activada (horario)" } else { "Luz azul desactivada (horario)" });
                }
            } else if wants.is_none() {
                core.schedule_last = None;
            }
        }

        let fg = win::foreground_process();
        if !matches!((&fg, &own), (Some(a), Some(b)) if a.eq_ignore_ascii_case(b)) && fg != core.last_fg {
            core.last_fg = fg.clone();
            if let Some(name) = &fg {
                let _ = app.emit("foreground", name.clone());
            }
        }
        let is_own = matches!((&fg, &own), (Some(a), Some(b)) if a.eq_ignore_ascii_case(b));
        if !is_own {
            let wanted = if core.cfg.profiles_enabled {
                fg.as_ref().and_then(|name| {
                    core.cfg.profiles.iter().find(|p| p.process_name.eq_ignore_ascii_case(name)).and_then(|prof| {
                        core.find_preset(&prof.preset_name).map(|pr| (prof.process_name.clone(), pr.clone()))
                    })
                })
            } else {
                None
            };
            let current = core.profile.as_ref().map(|p| p.0.clone());
            match wanted {
                Some((proc_name, preset)) if current.as_deref() != Some(proc_name.as_str()) => {
                    core.profile = Some((proc_name.clone(), preset.settings.clone()));
                    core.selected = Some(preset.name.clone());
                    core.apply();
                    sync(&app, &core);
                    notice(&app, format!("Perfil activo: {proc_name} → {}", preset.name));
                    continue;
                }
                None if current.is_some() => {
                    core.profile = None;
                    core.selected = None;
                    core.apply();
                    sync(&app, &core);
                    notice(&app, "Colores normales restaurados");
                    continue;
                }
                _ => {}
            }
        }

        if tick % 3 == 0 {
            core.apply();
        }
    }
}

// ---------------------------------------------------------------- arranque

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let start_hidden = std::env::args().any(|a| a == "--minimized");
    let cfg = AppConfig::load();
    win::migrate_startup();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // `gammalibre.exe --panel` abre o cierra el panel en el juego (accesos directos, Stream Deck).
            if args.iter().any(|a| a == "--panel") {
                toggle_mini(app);
            } else {
                show_main(app);
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    let action = app.state::<HotkeyMap>().0.lock().unwrap().get(&shortcut.id()).cloned();
                    let Some(a) = action else { return };
                    if a == "compare" {
                        // mantener apretado = colores originales; al soltar vuelven tus ajustes
                        set_bypass(app, event.state() == ShortcutState::Pressed);
                        return;
                    }
                    if event.state() == ShortcutState::Pressed {
                        run_action(app, &a);
                    }
                })
                .build(),
        )
        .manage(Mutex::new(Core {
            cfg,
            profile: None,
            selected: None,
            dirty: false,
            applied: true,
            hotkey_failures: vec![],
            bypass: false,
            schedule_last: None,
            last_fg: None,
        }))
        .manage(HotkeyMap(Mutex::new(HashMap::new())))
        .manage(StartHidden(start_hidden))
        .invoke_handler(tauri::generate_handler![
            get_state, ready, set_settings, action, set_eye, set_monitor, save_preset, delete_preset,
            set_profiles, set_hotkeys, set_startup, unlock_range, hold_original, open_donate, oauth_signin, set_labels, system_lang, capture_screen, color_lut, toggle_panel, quit,
            export_cube, import_cube, monitor_hw, monitor_hw_set, capture_shots, set_schedule, schedule_info, import_config
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            {
                let state = app.state::<Shared>();
                let mut core = state.lock().unwrap();
                let hotkeys = core.cfg.hotkeys.clone();
                core.hotkey_failures = register_hotkeys(&handle, &hotkeys);
                core.apply();
                let menu = tray_menu(&handle, &core)?;
                TrayIconBuilder::with_id("main")
                    .icon(app.default_window_icon().cloned().expect("icono"))
                    .tooltip("GammaLibre")
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id().as_ref() {
                        "open" => show_main(app),
                        "panel" => toggle_mini(app),
                        "donate" => {
                            let _ = app.opener().open_url(DONATE_URL, None::<&str>);
                        }
                        "quit" => exit_app(app),
                        other => run_action(app, other),
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                            show_main(tray.app_handle());
                        }
                    })
                    .build(app)?;
            }

            // Cerrar la ventana no apaga la app: sigue aplicando los colores desde la bandeja.
            for label in ["main", "mini"] {
            if let Some(w) = app.get_webview_window(label) {
                let w2 = w.clone();
                w.on_window_event(move |e| {
                    if let WindowEvent::CloseRequested { api, .. } = e {
                        api.prevent_close();
                        let _ = w2.hide();
                    }
                });
            }
            }

            let h2 = handle.clone();
            mouse::start(move |gesture| {
                let action = {
                    let state = h2.state::<Shared>();
                    let core = state.lock().unwrap();
                    core.cfg.hotkeys.iter().find(|h| h.gesture.eq_ignore_ascii_case(&gesture)).map(|h| h.action.clone())
                };
                if let Some(a) = action {
                    run_action(&h2, &a);
                }
            });
            let h3 = handle.clone();
            http::serve(move |method, path, params| local_api(&h3, method, path, params));

            std::thread::spawn(move || watcher(handle));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("no se pudo iniciar GammaLibre");

    app.run(|_app, event| {
        if let RunEvent::Exit = event {
            gamma::reset_all();
            nvidia::forget();
        }
    });
}
