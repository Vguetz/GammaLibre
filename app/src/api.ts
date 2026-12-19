import { t } from "./i18n";
import { invoke } from "@tauri-apps/api/core";

export type ColorSettings = {
  gamma: number;
  brightness: number;
  contrast: number;
  blackLift: number;
  temperature: number;
  red: number;
  green: number;
  blue: number;
  /** Vibrance digital de NVIDIA, 0..100 (50 = normal). */
  vibrance: number;
  exposure: number;
  shadows: number;
  highlights: number;
  tint: number;
  curve: Pt[];
  curveR: Pt[];
  curveG: Pt[];
  curveB: Pt[];
  filter: Filter;
  filterStrength: number;
};

export type Pt = [number, number];
export type Filter = "none" | "gray" | "protan" | "deutan" | "tritan";
export type CurveKey = "curve" | "curveR" | "curveG" | "curveB";

export const DEFAULTS: ColorSettings = {
  gamma: 1, brightness: 0, contrast: 0, blackLift: 0, temperature: 6500, red: 100, green: 100, blue: 100, vibrance: 50,
  exposure: 0, shadows: 0, highlights: 0, tint: 0,
  curve: [], curveR: [], curveG: [], curveB: [],
  filter: "none", filterStrength: 100,
};

/** Completa valores que falten (presets viejos o de la galería). */
export const withDefaults = (s: Partial<ColorSettings>): ColorSettings => ({ ...DEFAULTS, ...s });

export type Preset = { name: string; settings: ColorSettings };
export type GameProfile = { processName: string; presetName: string };
export type Hotkey = { gesture: string; action: string };
export type Monitor = { device: string; width: number; height: number; primary: boolean };

export type Config = {
  current: ColorSettings;
  presets: Preset[];
  profiles: GameProfile[];
  profilesEnabled: boolean;
  hotkeys: Hotkey[];
  monitor: string | null;
  nightMode: boolean;
  nightTemperature: number;
  dim: number;
  nightSchedule: "off" | "sun" | "custom";
  nightFrom: number;
  nightTo: number;
  lat: number | null;
  lon: number | null;
};

export type Snapshot = {
  config: Config;
  effective: ColorSettings;
  activeProfile: string | null;
  selectedPreset: string | null;
  monitors: Monitor[];
  unlocked: boolean;
  vibranceSupported: boolean;
  /** Monitores con HDR activado ("\\\\.\\DISPLAY1"). */
  hdr: string[];
  startup: boolean;
  applied: boolean;
  hotkeyFailures: string[];
};

export const api = {
  state: () => invoke<Snapshot>("get_state"),
  ready: () => invoke("ready"),
  setSettings: (settings: ColorSettings) => invoke<Snapshot>("set_settings", { settings }),
  action: (name: string) => invoke("action", { name }),
  setEye: (nightMode: boolean, nightTemperature: number, dim: number) =>
    invoke<Snapshot>("set_eye", { nightMode, nightTemperature, dim }),
  setMonitor: (monitor: string | null) => invoke<Snapshot>("set_monitor", { monitor }),
  setLabels: (labels: Record<string, string>) => invoke<void>("set_labels", { labels }),
  savePreset: (name: string) => invoke<Snapshot>("save_preset", { name }),
  deletePreset: (name: string) => invoke<Snapshot>("delete_preset", { name }),
  setProfiles: (enabled: boolean, profiles: GameProfile[]) => invoke<Snapshot>("set_profiles", { enabled, profiles }),
  setHotkeys: (hotkeys: Hotkey[]) => invoke<Snapshot>("set_hotkeys", { hotkeys }),
  setStartup: (on: boolean) => invoke<Snapshot>("set_startup", { on }),
  unlock: () => invoke<boolean>("unlock_range"),
  holdOriginal: (on: boolean) => invoke("hold_original", { on }),
  captureScreen: (delay: number) => invoke<string>("capture_screen", { delay }),
  colorLut: (settings: ColorSettings) => invoke<ArrayBuffer>("color_lut", { settings }),
  togglePanel: () => invoke("toggle_panel"),
  donate: () => invoke("open_donate"),
  exportCube: (settings: ColorSettings, name: string, path: string) => invoke("export_cube", { settings, name, path }),
  importCube: (path: string) => invoke<{ settings: ColorSettings; score: number; title: string | null }>("import_cube", { path }),
  monitorHw: () => invoke<MonitorHw[]>("monitor_hw"),
  monitorHwSet: (device: string, feature: HwFeature, value: number) => invoke<boolean>("monitor_hw_set", { device, feature, value }),
  captureShots: (settings: ColorSettings, delay: number) => invoke<{ before: string; after: string }>("capture_shots", { settings, delay }),
  setSchedule: (mode: string, from: number, to: number, lat: number | null, lon: number | null) =>
    invoke<Snapshot>("set_schedule", { mode, from, to, lat, lon }),
  importConfig: (presets: Preset[], profiles: GameProfile[], hotkeys: Hotkey[]) =>
    invoke<Snapshot>("import_config", { presets, profiles, hotkeys }),
  scheduleInfo: () => invoke<{ lat: number; lon: number; sunrise: number | null; sunset: number | null }>("schedule_info"),
};

export type HwFeature = "brightness" | "contrast" | "sharpness";
export type MonitorHw = { device: string; name: string } & Partial<Record<HwFeature, { value: number; max: number } | null>>;

/** Envía sólo el último valor: mientras arrastrás un control no se acumulan llamadas. */
export function latest<T>(send: (v: T) => Promise<unknown>) {
  let pending: { v: T } | null = null;
  let busy = false;
  return (v: T) => {
    pending = { v };
    if (busy) return;
    busy = true;
    void (async () => {
      while (pending) {
        const next = pending.v;
        pending = null;
        try { await send(next); } catch { /* el siguiente intento lo corrige */ }
      }
      busy = false;
    })();
  };
}

// ---------------------------------------------------------------- misma matemática que el backend (para dibujar al instante)

function rawKelvin(k: number): [number, number, number] {
  const t = Math.min(Math.max(k, 1000), 40000) / 100;
  const c = (v: number) => Math.min(Math.max(v, 0), 255);
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [c(r), c(g), c(b)];
}

export function kelvin(k: number): [number, number, number] {
  const [r, g, b] = rawKelvin(k);
  const [r0, g0, b0] = rawKelvin(6500);
  return [r / r0, g / g0, b / b0];
}

/** Interpolación cúbica monótona (igual que el backend). */
export function evalCurve(pts: Pt[], x: number): number {
  const n = pts.length;
  if (n < 2) return x;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / Math.max(pts[i + 1][0] - pts[i][0], 1e-6));
  const m = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let i = 0;
  while (i < n - 2 && x >= pts[i + 1][0]) i++;
  const h = Math.max(pts[i + 1][0] - pts[i][0], 1e-6);
  const t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
}

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

/** Luz antes de separar canales: exposición, gamma, sombras/luces, contraste, brillo, negros, curva general. */
export function tone(s: ColorSettings, x: number) {
  let v = x * Math.pow(2, clamp(s.exposure ?? 0, -3, 3));
  v = Math.pow(Math.max(v, 0), 1 / clamp(s.gamma, 0.1, 5));
  const u = clamp(v, 0, 1);
  v += ((s.shadows ?? 0) / 100) * 0.14 * 6.75 * u * (1 - u) ** 2 + ((s.highlights ?? 0) / 100) * 0.14 * 6.75 * u * u * (1 - u);
  v = (v - 0.5) * (1 + s.contrast / 100) + 0.5;
  v += s.brightness / 100;
  const lift = clamp(s.blackLift, 0, 50) / 100;
  v = lift + v * (1 - lift);
  return evalCurve(s.curve ?? [], clamp(v, 0, 1));
}

/** Rampa normalizada 0..1: ramp[c][i] para c = R,G,B e i = 0..255. */
export function buildRamp(s: ColorSettings, nightK: number | null = null, dim = 0): number[][] {
  let [tr, tg, tb] = kelvin(s.temperature);
  if (nightK != null) {
    const [nr, ng, nb] = kelvin(nightK);
    tr *= nr; tg *= ng; tb *= nb;
  }
  const t = clamp(s.tint ?? 0, -50, 50) / 100;
  const mr = 1 + t * 0.16, mg = 1 - t * 0.3;
  const d = 1 - clamp(dim, 0, 90) / 100;
  const gains = [(s.red / 100) * tr * mr * d, (s.green / 100) * tg * mg * d, (s.blue / 100) * tb * mr * d];
  const curves = [s.curveR ?? [], s.curveG ?? [], s.curveB ?? []];
  const out: number[][] = [[], [], []];
  for (let i = 0; i < 256; i++) {
    const v = tone(s, i / 255);
    for (let c = 0; c < 3; c++) out[c].push(clamp(evalCurve(curves[c], clamp(v * gains[c], 0, 1)), 0, 1));
  }
  return out;
}

/** Degradé CSS de negro a blanco pasado por la rampa: muestra el efecto de un preset. */
export function rampGradient(s: ColorSettings, nightK: number | null = null, dim = 0, stops = 10) {
  const r = buildRamp(s, nightK, dim);
  const parts: string[] = [];
  for (let k = 0; k <= stops; k++) {
    const i = Math.round((k * 255) / stops);
    const ch = (c: number) => Math.round(r[c][i] * 255);
    parts.push(`rgb(${ch(0)} ${ch(1)} ${ch(2)}) ${((k / stops) * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${parts.join(", ")})`;
}

export function sameSettings(a: ColorSettings, b: ColorSettings) {
  return JSON.stringify(withDefaults(a)) === JSON.stringify(withDefaults(b)) ||
    (Object.keys(DEFAULTS) as (keyof ColorSettings)[]).every((k) => {
      const x = a[k] ?? DEFAULTS[k], y = b[k] ?? DEFAULTS[k];
      return typeof x === "number" && typeof y === "number" ? Math.abs(x - y) < 1e-6 : JSON.stringify(x) === JSON.stringify(y);
    });
}


// ---------------------------------------------------------------- atajos

const MOD_ORDER = ["Ctrl", "Alt", "Shift", "Win"];

export function prettyKey(k: string) {
  if (/^Digit\d$/.test(k)) return k.slice(5);
  if (/^Key[A-Z]$/.test(k)) return k.slice(3);
  if (/^Numpad\d$/.test(k)) return "Num " + k.slice(6);
  if (k === "Super") return "Win";
  if (k === "Mouse3") return t("Rueda");
  if (k === "Mouse4") return t("Mouse atrás");
  if (k === "Mouse5") return t("Mouse adelante");
  return k;
}

export function gestureParts(g: string) {
  return g.split("+").map(prettyKey);
}

type KeyLike = { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean; code: string };

export function gestureFromEvent(e: KeyLike): { mods: string[]; key: string | null } {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Win");
  const isMod = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(e.code);
  return { mods: MOD_ORDER.filter((m) => mods.includes(m)), key: isMod ? null : e.code };
}

export function actionLabel(a: string) {
  if (a === "reset") return t("Restablecer colores");
  if (a === "night") return t("Modo noche");
  if (a === "compare") return t("Mantener para comparar");
  if (a === "panel") return t("Abrir o cerrar el panel en el juego");
  if (a.startsWith("preset:")) return a.slice(7);
  return a;
}
