// Traducciones: el texto en español es la clave. Cada idioma es un JSON { "texto en español": "traducción" }.
// Si falta una traducción se muestra el español. Cambiar de idioma recarga la ventana.

export const LANGS = [
  { code: "es", name: "Español" },
  { code: "en", name: "English" },
  { code: "pt", name: "Português (Brasil)" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
  { code: "it", name: "Italiano" },
  { code: "nl", name: "Nederlands" },
  { code: "pl", name: "Polski" },
  { code: "cs", name: "Čeština" },
  { code: "sv", name: "Svenska" },
  { code: "tr", name: "Türkçe" },
  { code: "ru", name: "Русский" },
  { code: "uk", name: "Українська" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "zh-CN", name: "简体中文" },
  { code: "zh-TW", name: "繁體中文" },
] as const;

export type Lang = (typeof LANGS)[number]["code"];
const KEY = "og.lang";

const files = import.meta.glob<Record<string, string>>("./locales/*.json", { eager: true, import: "default" });
const dict = (code: string) => files[`./locales/${code}.json`];

function detect(system: string): Lang {
  const langs = [system, ...(navigator.languages?.length ? navigator.languages : [navigator.language])].filter(Boolean);
  for (const l of langs) {
    const low = l.toLowerCase();
    if (low.startsWith("zh")) return /tw|hk|mo|hant/.test(low) ? "zh-TW" : "zh-CN";
    const base = low.split("-")[0];
    const hit = LANGS.find((x) => x.code === base);
    if (hit) return hit.code;
  }
  return "en";
}

/** "auto" o un código fijo elegido en Ajustes. */
export function langSetting(): Lang | "auto" {
  const v = localStorage.getItem(KEY);
  return v && LANGS.some((l) => l.code === v) ? (v as Lang) : "auto";
}

export let lang: Lang = "es";
let table: Record<string, string> = {};

/** Se llama una vez al arrancar, con el idioma de Windows (o "" si no se sabe). */
export function initLang(system = "") {
  const s = langSetting();
  lang = s === "auto" ? detect(system) : s;
  table = lang === "es" ? {} : dict(lang) ?? {};
  document.documentElement.lang = lang;
}
initLang(); // valor provisional hasta que main.tsx pase el idioma de Windows

export function setLang(v: Lang | "auto") {
  if (v === "auto") localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, v);
  location.reload();
}

/** Traduce un texto en español. `{nombre}` se reemplaza con params. */
export function t(es: string, params?: Record<string, string | number>): string {
  let s = table[es] || es;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  return s;
}

/** Avisos que llegan armados desde Rust. */
export function tNotice(text: string): string {
  let m = text.match(/^Perfil activo: (.+) → (.+)$/);
  if (m) return t("Perfil activo: {game} → {preset}", { game: m[1], preset: t(m[2]) });
  m = text.match(/^Preset: (.+)$/);
  if (m) return t("Preset: ") + t(m[1]);
  return t(text);
}

/** Textos de la bandeja (los arma Rust; se los mandamos ya traducidos). */
export const TRAY_KEYS = [
  "Abrir GammaLibre", "Presets", "Luz azul", "Restablecer colores", "♥ Donar", "Salir", "Panel en el juego",
  "Normal", "Ver en lo oscuro", "Competitivo", "Alto contraste", "Cálido", "Frío", "Lectura nocturna", "Contraste",
];
// Para que el extractor los incluya en el catálogo:
void [
  t("Abrir GammaLibre"), t("♥ Donar"), t("Salir"), t("Normal"), t("Ver en lo oscuro"), t("Competitivo"),
  t("Alto contraste"), t("Cálido"), t("Frío"), t("Lectura nocturna"), t("Contraste"), t("Colores restablecidos"),
  t("Luz azul activada"), t("Luz azul desactivada"), t("Luz azul activada (horario)"), t("Luz azul desactivada (horario)"),
  t("Colores normales restaurados"), t("Perfil activo: {game} → {preset}"),
];
