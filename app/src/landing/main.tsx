import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "../styles.css";
import "./landing.css";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { StrictMode, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { buildRamp, DEFAULTS, rampGradient, sameSettings, type ColorSettings } from "../api";
import { Curve } from "../components/Curve";
import { ICONS, Icon, Seg, Slider, spring } from "../components/bits";

const REPO = "Vguetz/GammaLibre";
const DONATE = "https://ko-fi.com/lucasgomez38167";

type Lang = "es" | "en";

// Los mismos presets que trae la app al instalarla.
const PRESETS: { id: string; es: string; en: string; s: Partial<ColorSettings> }[] = [
  { id: "normal", es: "Normal", en: "Normal", s: {} },
  { id: "dark", es: "Ver en lo oscuro", en: "See in the dark", s: { gamma: 1.6, brightness: 4, blackLift: 4 } },
  { id: "comp", es: "Competitivo", en: "Competitive", s: { gamma: 1.45, contrast: 12, blackLift: 2, temperature: 7200, vibrance: 70 } },
  { id: "hc", es: "Alto contraste", en: "High contrast", s: { gamma: 1.1, contrast: 20 } },
  { id: "warm", es: "Cálido", en: "Warm", s: { temperature: 4800 } },
];
const full = (s: Partial<ColorSettings>): ColorSettings => ({ ...DEFAULTS, ...s });

const T = {
  es: {
    title: "GammaLibre — gamma, brillo y vibrance para jugar",
    navTry: "Probala",
    navMore: "Qué más hace",
    donate: "Donar",
    download: "Descargar",
    h1: "Ajustá la gamma de tu pantalla para ver en lo oscuro.",
    lead: "GammaLibre es gratis y de código abierto. Presets por juego, vibrance de NVIDIA y presets hechos por otros jugadores. Para Windows 10 y 11.",
    dlLong: "Descargar para Windows",
    code: "Código en GitHub",
    smartscreen: "Si Windows muestra «Windows protegió su PC», tocá «Más información» y después «Ejecutar de todas formas». El instalador todavía no tiene firma paga.",
    updates: "se actualiza sola",
    presets: "Presets",
    light: "Luz",
    color: "Color",
    gamma: "Gamma",
    brightness: "Brillo",
    contrast: "Contraste",
    shadows: "Sombras",
    lift: "Levantar negros",
    vibrance: "Vibrance",
    temp: "Temperatura",
    reset: "Restablecer",
    compare: "Comparar",
    hint: "Elegí un preset o mové los controles. Mantené Espacio (o el botón Comparar) para ver la foto original.",
    original: "Original",
    output: "Salida",
    custom: "Personalizado",
    credit: "Foto: Tyler Casey en Unsplash",
    moreH: "En tu PC hace más",
    more: [
      ["Perfiles por juego", "Abrís el juego y se aplica su preset. Con Alt+Tab vuelve tu escritorio."],
      ["Vibrance de NVIDIA", "La misma del panel de NVIDIA, por juego. En AMD e Intel usa saturación por software."],
      ["Curvas por canal", "Exposición, sombras, luces y curvas editables para rojo, verde y azul."],
      ["Comunidad", "Presets por juego con foto de antes y después. Los probás en tu pantalla antes de guardarlos."],
      ["Atajos", "Teclado, botones laterales del mouse y Stream Deck, sin salir del juego."],
      ["Luz azul y filtros", "Filtro nocturno con horario, blanco y negro y modos para daltonismo."],
      ["Archivos .cube", "Exportás tu preset para que OBS muestre lo mismo que ves vos."],
      ["Monitor", "Brillo, contraste y nitidez del propio monitor, sin tocar sus botones."],
    ],
    safeH: "Lo que no hace",
    safe: [
      "No se mete en los juegos: usa la rampa de gamma de Windows y la librería oficial de NVIDIA.",
      "No pide cuenta ni tiene versión paga.",
      "Al salir, la pantalla vuelve a como estaba.",
    ],
    footDonate: "GammaLibre es gratis. Si te sirve, podés apoyarlo.",
    license: "Software libre bajo licencia GPL v3. No está afiliada a NVIDIA, AMD, Valve ni a ningún juego.",
    privacy: "Privacidad",
    signing: "Política de firma (Code signing policy)",
    signpath: "Firma de código para Windows: SignPath Foundation (en trámite).",
  },
  en: {
    title: "GammaLibre — gamma, brightness and vibrance for gaming",
    navTry: "Try it",
    navMore: "What else it does",
    donate: "Donate",
    download: "Download",
    h1: "Tune your screen's gamma to see in the dark.",
    lead: "GammaLibre is free and open source. Per-game presets, NVIDIA vibrance and presets made by other players. For Windows 10 and 11.",
    dlLong: "Download for Windows",
    code: "Code on GitHub",
    smartscreen: "If Windows shows “Windows protected your PC”, click “More info” and then “Run anyway”. The installer isn't paid-signed yet.",
    updates: "updates itself",
    presets: "Presets",
    light: "Light",
    color: "Color",
    gamma: "Gamma",
    brightness: "Brightness",
    contrast: "Contrast",
    shadows: "Shadows",
    lift: "Lift blacks",
    vibrance: "Vibrance",
    temp: "Temperature",
    reset: "Reset",
    compare: "Compare",
    hint: "Pick a preset or move the controls. Hold Space (or the Compare button) to see the original photo.",
    original: "Original",
    output: "Output",
    custom: "Custom",
    credit: "Photo: Tyler Casey on Unsplash",
    moreH: "On your PC it does more",
    more: [
      ["Per-game profiles", "Open the game and its preset kicks in. Alt+Tab brings your desktop back."],
      ["NVIDIA vibrance", "The same one as the NVIDIA panel, per game. On AMD and Intel it uses software saturation."],
      ["Per-channel curves", "Exposure, shadows, highlights and editable curves for red, green and blue."],
      ["Community", "Per-game presets with before and after shots. Try them on your screen before saving."],
      ["Hotkeys", "Keyboard, mouse side buttons and Stream Deck, without leaving the game."],
      ["Blue light and filters", "Scheduled night filter, black and white, and colorblind modes."],
      [".cube files", "Export your preset so OBS shows what you see."],
      ["Monitor", "Your monitor's own brightness, contrast and sharpness, without touching its buttons."],
    ],
    safeH: "What it doesn't do",
    safe: [
      "It doesn't touch your games: it uses the Windows gamma ramp and NVIDIA's official library.",
      "No account, no paid version.",
      "When you quit, your screen goes back to how it was.",
    ],
    footDonate: "GammaLibre is free. If it helps you, you can support it.",
    license: "Free software under the GPL v3 license. Not affiliated with NVIDIA, AMD, Valve or any game.",
    privacy: "Privacy",
    signing: "Code signing policy",
    signpath: "Windows code signing: SignPath Foundation (application in progress).",
  },
} as const;

const signed = (v: number) => (Math.round(v) > 0 ? "+" : "") + Math.round(v);
const pct = (v: number) => `${Math.round(v)}%`;
const VIB_TRACK = "linear-gradient(90deg, #8a8a8a, #b9a6a0 50%, #ff4d6d 70%, #ffb020 85%, #2fe07a)";
const TEMP_TRACK = "linear-gradient(90deg, #ff9a4a, #ffd2a1 35%, #f6f3ee 50%, #cfe0ff 70%, #9cc2ff)";

const stagger = (i: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { ...spring, delay: 0.05 + i * 0.05 },
});

// ---------------------------------------------------------------- la foto, pasada por la misma rampa que usa la app

function useScreen(s: ColorSettings, holding: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const source = useRef<ImageData | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.src = "galpon.jpg";
    img.onload = () => {
      const w = Math.min(1280, img.naturalWidth);
      const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
      const c = canvas.current!;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      source.current = ctx.getImageData(0, 0, w, h);
      setReady(true);
    };
  }, []);

  useEffect(() => {
    if (!ready || !source.current) return;
    const id = requestAnimationFrame(() => {
      const src = source.current!;
      const ctx = canvas.current!.getContext("2d")!;
      if (holding) return ctx.putImageData(src, 0, 0);
      const ramp = buildRamp(s);
      const lut = ramp.map((ch) => Uint8ClampedArray.from(ch, (v) => v * 255));
      const k = (s.vibrance ?? 50) / 50; // saturación: igual que el camino por software de la app
      const out = new ImageData(src.width, src.height);
      const a = src.data, o = out.data;
      for (let i = 0; i < a.length; i += 4) {
        let r = lut[0][a[i]], g = lut[1][a[i + 1]], b = lut[2][a[i + 2]];
        if (k !== 1) {
          const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          r = y + (r - y) * k; g = y + (g - y) * k; b = y + (b - y) * k;
        }
        o[i] = r; o[i + 1] = g; o[i + 2] = b; o[i + 3] = 255;
      }
      ctx.putImageData(out, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [s, holding, ready]);

  return { canvas, ready };
}

// ---------------------------------------------------------------- página

function Landing() {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem("og-lang");
    if (saved === "es" || saved === "en") return saved;
    return (navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en";
  });
  const t = T[lang];
  const setLang = (l: Lang) => { localStorage.setItem("og-lang", l); setLangState(l); };
  useEffect(() => { document.documentElement.lang = lang; document.title = t.title; }, [lang, t.title]);

  const [s, setS] = useState<ColorSettings>(() => full(PRESETS[1].s));
  const [holding, setHolding] = useState(false);
  const { canvas, ready } = useScreen(s, holding);
  const active = PRESETS.find((p) => sameSettings(full(p.s), s));
  const set = (k: keyof ColorSettings) => (v: number) => setS((cur) => ({ ...cur, [k]: v }));

  // Espacio = comparar, como en la app
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, button, a")) return;
      e.preventDefault();
      setHolding(true);
    };
    const off = (e: KeyboardEvent) => e.code === "Space" && setHolding(false);
    addEventListener("keydown", on);
    addEventListener("keyup", off);
    return () => { removeEventListener("keydown", on); removeEventListener("keyup", off); };
  }, []);

  // instalador de la última versión
  const [release, setRelease] = useState<{ url: string; tag: string; size: number } | null>(null);
  useEffect(() => {
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rel) => {
        const exe = rel.assets.find((a: { name: string }) => /setup\.exe$/i.test(a.name));
        if (exe) setRelease({ url: exe.browser_download_url, tag: rel.tag_name, size: exe.size });
      })
      .catch(() => {});
  }, []);
  const dlUrl = release?.url ?? `https://github.com/${REPO}/releases/latest`;
  const mb = release ? (release.size / 1048576).toFixed(1) : null;
  const size = mb ? (lang === "es" ? mb.replace(".", ",") : mb) + " MB" : null;

  const shown = holding ? DEFAULTS : s;
  const status = holding ? t.original : active ? active[lang] : t.custom;

  return (
    <MotionConfig reducedMotion="user">
      <div className="lp">
        <header className="lp-top">
          <a className="wordmark" href="#">
            <img src="logo.svg" alt="" />
            <span>GammaLibre</span>
          </a>
          <nav className="lp-nav">
            <a href="#probala">{t.navTry}</a>
            <a href="#mas">{t.navMore}</a>
            <a href={`https://github.com/${REPO}`} target="_blank" rel="noopener">GitHub</a>
          </nav>
          <div className="tb-fill" />
          <Seg small value={lang} options={[{ value: "es" as Lang, label: "ES" }, { value: "en" as Lang, label: "EN" }]} onChange={setLang} />
          <a className="donate" href={DONATE} target="_blank" rel="noopener">
            <Icon d={ICONS.heart} size={13} />
            {t.donate}
          </a>
          <a className="btn btn-primary lp-dl-sm" href={dlUrl}>{t.download}</a>
        </header>

        <main>
          <section className="lp-hero">
            <motion.h1 {...stagger(0)}>{t.h1}</motion.h1>
            <motion.p className="lp-lead" {...stagger(1)}>{t.lead}</motion.p>
            <motion.div className="lp-cta" {...stagger(2)}>
              <motion.a className="btn btn-primary lp-dl" href={dlUrl} whileTap={{ scale: 0.97 }}>
                <Icon d={ICONS.download} size={15} />
                {t.dlLong}
              </motion.a>
              <a className="btn" href={`https://github.com/${REPO}`} target="_blank" rel="noopener">{t.code}</a>
              <span className="lp-meta">
                {[release?.tag ?? "v2", size, t.updates].filter(Boolean).join(" · ")}
              </span>
            </motion.div>
            <motion.p className="lp-note" {...stagger(3)}>{t.smartscreen}</motion.p>
          </section>

          <motion.section className="lp-tool" id="probala" {...stagger(4)}>
            <div className="lp-screen-col">
              <div className="lp-screen" data-ready={ready || undefined}>
                <canvas ref={canvas} aria-label={t.credit} role="img" />
                <AnimatePresence>
                  {holding && (
                    <motion.span className="curve-flag" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={spring}>
                      {t.original}
                    </motion.span>
                  )}
                </AnimatePresence>
                <span className="lp-credit">{t.credit}</span>
              </div>
              <div className="lp-under">
                <div className="ramps">
                  <div className="ramp-row"><span>{t.original}</span><i style={{ background: rampGradient(DEFAULTS, null, 0, 16) }} /></div>
                  <div className="ramp-row"><span>{t.output}</span><i style={{ background: rampGradient(shown, null, 0, 16) }} /></div>
                </div>
                <button
                  className="hold"
                  data-on={holding}
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                >
                  <Icon d={ICONS.eye} size={14} />
                  {t.compare}
                  <kbd>Space</kbd>
                </button>
              </div>
              <p className="lp-hint">{t.hint}</p>
            </div>

            <aside className="lp-inspector">
              <div className="group">
                <div className="label"><span>{t.presets}</span></div>
                <div className="lp-presets">
                  {PRESETS.map((p) => {
                    const on = active?.id === p.id;
                    return (
                      <button key={p.id} className="preset" data-on={on} onClick={() => setS(full(p.s))}>
                        <span className="preset-swatch" style={{ background: rampGradient(full(p.s), null, 0, 12) }} />
                        <span className="preset-name">{p[lang]}</span>
                        {on && <motion.i layoutId="lp-preset-mark" className="preset-mark" transition={spring} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lp-curve">
                <Curve s={shown} nightK={null} dim={0} />
              </div>

            </aside>

            <div className="lp-sliders">
              <div className="group">
                <div className="label">
                  <span>{t.light}</span>
                  <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => setS(DEFAULTS)}>
                    <Icon d={ICONS.reset} size={12} />
                    {t.reset}
                  </motion.button>
                </div>
                <Slider label={t.gamma} value={s.gamma} min={0.3} max={3} def={1} format={(v) => v.toFixed(2)} onChange={set("gamma")} bipolar />
                <Slider label={t.brightness} value={s.brightness} min={-50} max={50} def={0} format={signed} onChange={set("brightness")} bipolar />
                <Slider label={t.contrast} value={s.contrast} min={-50} max={50} def={0} format={signed} onChange={set("contrast")} bipolar />
                <Slider label={t.shadows} value={s.shadows} min={-100} max={100} def={0} format={signed} onChange={set("shadows")} bipolar />
                <Slider label={t.lift} value={s.blackLift} min={0} max={30} def={0} format={pct} onChange={set("blackLift")} />
              </div>
              <div className="group">
                <div className="label"><span>{t.color}</span></div>
                <Slider label={t.vibrance} value={s.vibrance} min={0} max={100} def={50} format={pct} onChange={set("vibrance")} track={VIB_TRACK} />
                <Slider label={t.temp} value={s.temperature} min={1000} max={10000} def={6500} format={(v) => `${Math.round(v / 50) * 50}K`} onChange={set("temperature")} track={TEMP_TRACK} />
              </div>
            </div>

            <footer className="status lp-status">
              <i className="status-ramp" style={{ background: rampGradient(shown, null, 0, 24) }} />
              <i className="live-dot" />
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={status} className="status-what" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={spring}>
                  {status}
                </motion.span>
              </AnimatePresence>
              <span className="status-fill" />
              <span className="status-mono">gamma {shown.gamma.toFixed(2)}</span>
              <span className="status-mono">vibrance {Math.round(shown.vibrance)}%</span>
            </footer>
          </motion.section>

          <section className="lp-more" id="mas">
            <div className="lp-more-col">
              <h2>{t.moreH}</h2>
              <div className="list">
                {t.more.map(([b, d]) => (
                  <div className="setting" key={b}>
                    <div><b>{b}</b><span>{d}</span></div>
                  </div>
                ))}
              </div>
            </div>
            <div className="lp-more-col">
              <h2>{t.safeH}</h2>
              <ul className="lp-safe">
                {t.safe.map((x) => <li key={x}>{x}</li>)}
              </ul>
              <img className="lp-shot" src="app.png" alt="GammaLibre" loading="lazy" width={1136} height={769} />
            </div>
          </section>
        </main>

        <footer className="lp-foot">
          <div className="about">
            <img src="logo.svg" alt="" />
            <div>
              <b>GammaLibre</b>
              <span>{t.footDonate}</span>
            </div>
            <a className="btn" href={DONATE} target="_blank" rel="noopener">
              <Icon d={ICONS.heart} size={13} />
              {t.donate}
            </a>
            <a className="btn btn-primary" href={dlUrl}>{t.dlLong}</a>
          </div>
          <p className="lp-legal">{t.license} · {t.credit}</p>
          <p className="lp-legal lp-links">
            <a href={`https://github.com/${REPO}/blob/main/PRIVACY.md`}>{t.privacy}</a>
            <a href={`https://github.com/${REPO}/blob/main/CODE_SIGNING.md`}>{t.signing}</a>
            <a href="https://signpath.org">{t.signpath}</a>
          </p>
        </footer>
      </div>
    </MotionConfig>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Landing />
  </StrictMode>,
);
