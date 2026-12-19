import { LANGS, langSetting, setLang, t, type Lang } from "./i18n";
import { open, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  actionLabel, api, DEFAULTS, gestureFromEvent, gestureParts, rampGradient,
  withDefaults, type ColorSettings, type CurveKey, type Filter, type GameProfile, type Hotkey, type HwFeature, type Preset, type MonitorHw, type Pt,
} from "./api";
import { decodeShare, encodeShare } from "./share";
import { accountOf, cloudLoad, cloudSave, signInWithDiscord, type Account } from "./gallery";
import { supabase } from "./supabase";
import { online, setOnline, PRIVACY_URL } from "./prefs";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useApp } from "./App";
import { Curve, CurveEditor } from "./components/Curve";
import { ShotCompare } from "./components/ShotCompare";

/** Última captura del juego: sobrevive a cambiar de pestaña. */
let lastShot: string | null = null;
import { ICONS, Icon, Kbd, Seg, Select, Slider, Toggle, pop, spring } from "./components/bits";

const signed = (v: number) => (Math.round(v) > 0 ? "+" : "") + Math.round(v);
const pct = (v: number) => `${Math.round(v)}%`;
const WARM_TRACK = "linear-gradient(90deg, #f4f1ec, #ffd9a8 45%, #ffad5c 75%, #ff8a3d)";
const VIB_TRACK = "linear-gradient(90deg, #8a8a8a, #b9a6a0 50%, #ff4d6d 70%, #ffb020 85%, #2fe07a)";
const TINT_TRACK = "linear-gradient(90deg, #4fd27a, #cfe9d6 40%, #f1eef0 50%, #ecc9ea 60%, #e05ad6)";
const FILTERS: { value: Filter; label: string; help: string }[] = [
  { value: "none", label: t("Ninguno"), help: "" },
  { value: "gray", label: "B y N", help: t("Blanco y negro: toda la pantalla en grises.") },
  { value: "protan", label: t("Protan"), help: t("Para quien confunde el rojo (protanopía): separa rojos de verdes.") },
  { value: "deutan", label: t("Deutan"), help: t("Para quien confunde el verde (deuteranopía, la más común): separa verdes de rojos.") },
  { value: "tritan", label: t("Tritan"), help: t("Para quien confunde azul y amarillo (tritanopía).") },
];
const TEMP_TRACK = "linear-gradient(90deg, #ff9a4a, #ffd2a1 35%, #f6f3ee 50%, #cfe0ff 70%, #9cc2ff)";

/** Etiqueta de sección: texto chico, sin cajas alrededor. */
function Label({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="label">
      <span>{children}</span>
      {aside}
    </div>
  );
}

/** Entrada escalonada para los bloques de una página. */
const stagger = (i: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { ...spring, delay: 0.04 + i * 0.045 },
});

// ================================================================ COLOR

export function ColorPage() {
  const { snap, eff, setEff, nightK, setSnap, toast } = useApp();
  const [holding, setHolding] = useState(false);
  const holdRef = useRef(false);
  const set = (k: keyof ColorSettings) => (v: number) => setEff({ ...eff, [k]: v });
  const [editing, setEditing] = useState<CurveKey | null>(null);
  const [shot, setShot] = useState<string | null>(lastShot);
  const [view, setView] = useState<"curve" | "shot">(lastShot ? "shot" : "curve");
  const [capturing, setCapturing] = useState(false);
  const capture = async () => {
    setCapturing(true);
    toast(t("Pasá al juego: la captura se saca en 3 segundos."));
    try {
      const b64 = await api.captureScreen(3);
      lastShot = b64;
      setShot(b64);
      setView("shot");
      setEditing(null);
    } catch (e) {
      toast(String(e), "warn");
    } finally {
      setCapturing(false);
    }
  };
  const showShot = view === "shot" && shot != null;
  const hdrOn = snap.hdr.length > 0 && (snap.config.monitor == null || snap.hdr.includes(snap.config.monitor));

  const hold = (on: boolean) => {
    if (holdRef.current === on) return;
    holdRef.current = on;
    setHolding(on);
    void api.holdOriginal(on);
  };

  // Mantener la barra espaciadora = ver el original
  useEffect(() => {
    const typing = () => {
      const t = document.activeElement;
      return t instanceof HTMLInputElement || (t instanceof HTMLElement && t.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || typing()) return;
      e.preventDefault();
      hold(true);
    };
    const up = (e: KeyboardEvent) => e.code === "Space" && hold(false);
    const blur = () => hold(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      if (holdRef.current) void api.holdOriginal(false);
    };
  }, []);

  const monitorOptions = [
    { value: null as string | null, label: snap.monitors.length > 1 ? t("Todos") : t("Tu monitor") },
    ...(snap.monitors.length > 1
      ? snap.monitors.map((m, i) => ({ value: m.device as string | null, label: `${i + 1}${m.primary ? " ★" : ""}` }))
      : []),
  ];

  const shown = holding ? DEFAULTS : eff;

  return (
    <div className="split">
      <section className="visor">
        <motion.div className="visor-top" {...stagger(0)}>
          {monitorOptions.length > 1 ? (
            <Seg small value={snap.config.monitor} options={monitorOptions} onChange={(m) => void api.setMonitor(m).then(setSnap)} />
          ) : (
            <span />
          )}
          {showShot ? <span /> : <Seg
            small
            value={editing}
            options={[
              { value: null as CurveKey | null, label: t("Ver") },
              { value: "curve" as CurveKey | null, label: t("Curva") },
              { value: "curveR" as CurveKey | null, label: "R" },
              { value: "curveG" as CurveKey | null, label: "G" },
              { value: "curveB" as CurveKey | null, label: "B" },
            ]}
            onChange={setEditing}
          />}
          <div className="visor-actions">
            {shot && (
              <Seg
                small
                value={view}
                options={[
                  { value: "curve" as const, label: t("Curva") },
                  { value: "shot" as const, label: t("Captura") },
                ]}
                onChange={(v) => { setView(v); if (v === "shot") setEditing(null); }}
              />
            )}
            <motion.button
              className="ghost-btn"
              whileTap={{ scale: 0.94 }}
              disabled={capturing}
              onClick={() => void capture()}
              title={t("Saca una captura del juego para comparar el original con tus ajustes")}
            >
              {capturing ? <span className="spinner" /> : <Icon d={ICONS.camera} size={13} />}
              {shot ? t("Nueva captura") : t("Capturar juego")}
            </motion.button>
          <motion.button
            className="hold"
            data-on={holding}
            whileTap={{ scale: 0.96 }}
            onPointerDown={() => hold(true)}
            onPointerUp={() => hold(false)}
            onPointerLeave={() => hold(false)}
          >
            <Icon d={ICONS.eye} size={14} />
            <span>{holding ? t("Original") : t("Comparar")}</span>
            <kbd>{t("Espacio")}</kbd>
          </motion.button>
          </div>
        </motion.div>

        <motion.div className="curve-box" data-holding={holding || undefined} data-shot={showShot || undefined} {...stagger(1)}>
          {showShot ? <ShotCompare src={shot} s={eff} holding={holding} /> : <>
          <Curve s={shown} nightK={holding ? null : nightK} dim={holding ? 0 : snap.config.dim} />
          {editing && !holding && (
            <CurveEditor which={editing} points={eff[editing] as Pt[]} onChange={(p) => setEff({ ...eff, [editing]: p })} />
          )}
          <div className="axis axis-x"><span>0</span><span>{t("entrada")}</span><span>255</span></div>
          <div className="axis axis-y"><span>{t("salida")}</span></div>
          </>}
          <AnimatePresence>
            {holding && (
              <motion.div className="curve-flag" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={spring}>
                {t("Viendo los colores originales")}</motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <AnimatePresence initial={false}>
          {editing && (
            <motion.div className="curve-tools" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring}>
              <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => setEff({ ...eff, [editing]: [] })}>
                <Icon d={ICONS.reset} size={12} />
                {t("Curva recta")}</motion.button>
              {(["curve", "curveR", "curveG", "curveB"] as CurveKey[]).some((k) => eff[k]?.length) && (
                <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => setEff({ ...eff, curve: [], curveR: [], curveG: [], curveB: [] })}>
                  {t("Todas rectas")}</motion.button>
              )}
              <span className="hint">{t("Clic: agregar punto · arrastrar: mover · doble clic: borrar")}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div className="ramps" {...stagger(2)}>
          <div className="ramp-row">
            <span>{t("Original")}</span>
            <i style={{ background: rampGradient(DEFAULTS, null, 0, 16) }} />
          </div>
          <div className="ramp-row">
            <span>{t("Salida")}</span>
            <i style={{ background: rampGradient(shown, holding ? null : nightK, holding ? 0 : snap.config.dim, 16) }} />
          </div>
        </motion.div>

        <motion.div {...stagger(3)}>
          <Presets onSaved={(n) => toast(`Preset "${n}" guardado`)} />
        </motion.div>
      </section>

      <aside className="inspector">
        <AnimatePresence initial={false}>
          {!snap.applied && (
            <motion.div className="banner" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring}>
              <div className="banner-in">
                <Icon d={ICONS.warn} size={15} />
                <span>{snap.unlocked ? t("Windows no aceptó valores tan extremos.") : t("Windows bloquea valores tan fuertes.")}</span>
                {!snap.unlocked && <UnlockButton small />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {hdrOn && (
            <motion.div className="banner" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring}>
              <div className="banner-in">
                <span><b>{t("HDR activado.")}</b> {t("Con HDR, Windows ignora la gamma: se aplican exposición, brillo, contraste, color, saturación y filtros. Gamma, sombras, luces y curvas no.")}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <BlueLight i={1} />

        <motion.div className="group" {...stagger(1)}>
          <Label
            aside={
              <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => void api.action("reset")}>
                <Icon d={ICONS.reset} size={12} />
                {t("Restablecer")}</motion.button>
            }
          >
            {t("Luz")}</Label>
          <Slider label={t("Exposición")} value={eff.exposure} min={-2} max={2} def={0} format={(v) => (v > 0.005 ? "+" : "") + v.toFixed(2) + t(" EV")} onChange={set("exposure")} bipolar />
          <Slider label={t("Gamma")} value={eff.gamma} min={0.3} max={3} def={1} format={(v) => v.toFixed(2)} onChange={set("gamma")} bipolar />
          <Slider label={t("Brillo")} value={eff.brightness} min={-50} max={50} def={0} format={signed} onChange={set("brightness")} bipolar />
          <Slider label={t("Contraste")} value={eff.contrast} min={-50} max={50} def={0} format={signed} onChange={set("contrast")} bipolar />
          <Slider label={t("Sombras")} value={eff.shadows} min={-100} max={100} def={0} format={signed} onChange={set("shadows")} bipolar />
          <Slider label={t("Luces")} value={eff.highlights} min={-100} max={100} def={0} format={signed} onChange={set("highlights")} bipolar />
          <Slider label={t("Levantar negros")} value={eff.blackLift} min={0} max={30} def={0} format={pct} onChange={set("blackLift")} />
        </motion.div>

        <motion.div className="group" {...stagger(2)}>
          <Label>{t("Color")}</Label>
          <Slider label={t("Temperatura")} value={eff.temperature} min={1000} max={10000} def={6500} format={(v) => `${Math.round(v / 50) * 50}K`} onChange={set("temperature")} track={TEMP_TRACK} />
          <Slider label={t("Tinte")} value={eff.tint} min={-50} max={50} def={0} format={(v) => (Math.round(v) === 0 ? "0" : Math.round(v) > 0 ? `+${Math.round(v)} magenta` : `${Math.round(v)} verde`)} onChange={set("tint")} track={TINT_TRACK} />
          <Slider label={t("Rojo")} value={eff.red} min={50} max={150} def={100} format={pct} onChange={set("red")} bipolar tint="#ff5c5c" />
          <Slider label={t("Verde")} value={eff.green} min={50} max={150} def={100} format={pct} onChange={set("green")} bipolar tint="#3fe08a" />
          <Slider label={t("Azul")} value={eff.blue} min={50} max={150} def={100} format={pct} onChange={set("blue")} bipolar tint="#4b95ff" />
        </motion.div>

        <motion.div className="group" {...stagger(3)}>
          <Label aside={<span className="vendor">{snap.vibranceSupported ? "NVIDIA" : t("Cualquier placa")}</span>}>{t("Saturación")}</Label>
          <Slider label={snap.vibranceSupported ? t("Vibrance") : t("Saturación")} value={eff.vibrance ?? 50} min={0} max={100} def={50} format={(v) => `${Math.round(v)}%`} onChange={set("vibrance")} track={VIB_TRACK} />
        </motion.div>

        <motion.div className="group" {...stagger(4)}>
          <Label>{t("Filtros")}</Label>
          <Seg
            small
            value={eff.filter}
            options={FILTERS.map((f) => ({ value: f.value, label: f.label }))}
            onChange={(f: Filter) => setEff({ ...eff, filter: f })}
          />
          <AnimatePresence initial={false}>
            {eff.filter !== "none" && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring}>
                <p className="tip">{FILTERS.find((f) => f.value === eff.filter)?.help}</p>
                <Slider label={t("Intensidad")} value={eff.filterStrength} min={0} max={100} def={100} format={pct} onChange={set("filterStrength")} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        <p className="tip">{t("Doble clic en un control lo vuelve a su valor normal.")}</p>
      </aside>
    </div>
  );
}

function Presets({ onSaved }: { onSaved: (name: string) => void }) {
  const { snap, setSnap, toast } = useApp();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [menu, setMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const [incoming, setIncoming] = useState<{ name: string; settings: ColorSettings; note?: string } | null>(null);
  const [pasting, setPasting] = useState(false);
  const [code, setCode] = useState("");
  const { eff, setEff } = useApp();
  const before = useRef<ColorSettings | null>(null);

  /** Muestra un preset que llega de afuera (código o .cube) en la pantalla, sin guardarlo todavía. */
  const preview = (name: string, settings: ColorSettings, note?: string) => {
    if (!before.current) before.current = eff;
    setIncoming({ name, settings, note });
    setEff(settings);
  };
  const cancelPreview = () => {
    if (before.current) setEff(before.current);
    before.current = null;
    setIncoming(null);
  };
  const keepPreview = async () => {
    if (!incoming) return;
    let n = incoming.name.trim() || t("Preset");
    while (snap.config.presets.some((p) => p.name.toLowerCase() === n.toLowerCase())) n += " 2";
    setSnap(await api.savePreset(n));
    before.current = null;
    setIncoming(null);
    onSaved(n);
  };

  const importCube = async () => {
    const path = await open({ multiple: false, filters: [{ name: t("LUT .cube"), extensions: ["cube"] }] });
    if (typeof path !== "string") return;
    try {
      const r = await api.importCube(path);
      const file = path.split(/[\\/]/).pop()!.replace(/\.cube$/i, "");
      preview(r.title || file, r.settings, t("Parecido con la LUT original: {p}%", { p: r.score }));
    } catch (e) {
      toast(String(e));
    }
  };
  const exportCube = async (name: string, settings: ColorSettings) => {
    const path = await saveDialog({ defaultPath: `${name}.cube`, filters: [{ name: t("LUT .cube"), extensions: ["cube"] }] });
    if (!path) return;
    try {
      await api.exportCube(settings, name, path);
      toast(`Exportado: ${path.split(/[\\/]/).pop()}`);
    } catch (e) {
      toast(String(e));
    }
  };
  const copyCode = async (name: string, settings: ColorSettings) => {
    await navigator.clipboard.writeText(await encodeShare(name, settings));
    toast(t("Código copiado: pegalo en Discord, Reddit o donde quieras"));
  };
  const paste = async (text: string) => {
    try {
      const r = await decodeShare(text);
      setPasting(false);
      setCode("");
      preview(r.name, r.settings, t("Código de preset"));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const save = async () => {
    const n = name.trim();
    if (!n) return setNaming(false);
    setSnap(await api.savePreset(n));
    setName("");
    setNaming(false);
    onSaved(n);
  };

  return (
    <div className="presets-wrap">
      <Label
        aside={
          <div className="preset-tools">
            <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => setPasting((v) => !v)} title={t("Pegar un código OG1-…")}>
              <Icon d={ICONS.paste} size={12} />
              {t("Pegar código")}</motion.button>
            <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => void importCube()} title={t("Importar una LUT de DaVinci Resolve, Adobe, etc.")}>
              <Icon d={ICONS.upload} size={12} />
              {t("Importar .cube")}</motion.button>
            <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={() => void exportCube(snap.selectedPreset ?? "GammaLibre", withDefaults(eff))} title={t("Para el filtro LUT de OBS: el stream se ve como tu pantalla")}>
              <Icon d={ICONS.download} size={12} />
              {t("Exportar .cube")}</motion.button>
          </div>
        }
      >
        {t("Presets")}</Label>

      <AnimatePresence initial={false}>
        {pasting && (
          <motion.form
            className="paste-row"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
            onSubmit={(e) => {
              e.preventDefault();
              void paste(code);
            }}
          >
            <input autoFocus className="field mono" placeholder={t("OG1-…")} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setPasting(false)} />
            <motion.button type="submit" className="btn" whileTap={{ scale: 0.95 }} disabled={!code.trim()}>{t("Probar")}</motion.button>
          </motion.form>
        )}
        {incoming && (
          <motion.div className="incoming" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={spring}>
            <span className="preset-swatch" style={{ background: rampGradient(incoming.settings, null, 0, 12) }} />
            <div className="incoming-text">
              <input className="incoming-name" value={incoming.name} onChange={(e) => setIncoming({ ...incoming, name: e.target.value })} />
              <span>{incoming.note ? incoming.note + " · " : ""}{t("Ya lo estás viendo en tu pantalla")}</span>
            </div>
            <motion.button className="ghost-btn" whileTap={{ scale: 0.94 }} onClick={cancelPreview}>{t("Descartar")}</motion.button>
            <motion.button className="btn btn-primary" whileTap={{ scale: 0.95 }} onClick={() => void keepPreview()}>{t("Guardar")}</motion.button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="presets">
        {snap.config.presets.map((p, i) => {
          const on = snap.selectedPreset === p.name;
          return (
            <motion.button
              key={p.name}
              layout
              className="preset"
              data-on={on}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring, delay: 0.12 + Math.min(i * 0.03, 0.24) }}
              whileTap={{ scale: 0.96 }}
              onClick={() => void api.action("preset:" + p.name)}
              onContextMenu={(e) => {
                e.preventDefault();
                setMenu({ name: p.name, x: e.clientX, y: e.clientY });
              }}
            >
              <span className="preset-swatch" style={{ background: rampGradient(p.settings, null, 0, 12) }} />
              <span className="preset-name">
                {t(p.name)}
              </span>
              {on && <motion.i layoutId="preset-mark" className="preset-mark" transition={spring} />}
            </motion.button>
          );
        })}

        <motion.div layout className="preset preset-new" transition={spring}>
          <AnimatePresence mode="popLayout" initial={false}>
            {naming ? (
              <motion.form
                key="f"
                className="preset-form"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={spring}
                onSubmit={(e) => {
                  e.preventDefault();
                  void save();
                }}
              >
                <input
                  autoFocus
                  placeholder={t("Nombre")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Escape" && setNaming(false)}
                  onBlur={() => !name.trim() && setNaming(false)}
                />
                <button type="submit" className="preset-ok" aria-label={t("Guardar")}>
                  <Icon d={ICONS.check} size={13} />
                </button>
              </motion.form>
            ) : (
              <motion.button
                key="b"
                className="preset-add"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={spring}
                onClick={() => setNaming(true)}
              >
                <span className="preset-swatch preset-swatch-new">
                  <Icon d={ICONS.plus} size={14} />
                </span>
                <span className="preset-name">{t("Guardar actual")}</span>
              </motion.button>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      <AnimatePresence>
        {menu && (
          <motion.div
            className="menu ctx"
            style={{ left: menu.x, top: menu.y }}
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
            transition={spring}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              className="menu-item"
              onClick={async () => {
                setSnap(await api.savePreset(menu.name));
                toast(t("\"{name}\" ahora usa los valores actuales", { name: menu.name }));
                setMenu(null);
              }}
            >
              <span>{t("Actualizar con lo actual")}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => {
                const p = snap.config.presets.find((x) => x.name === menu.name);
                if (p) void copyCode(p.name, withDefaults(p.settings));
                setMenu(null);
              }}
            >
              <span>{t("Copiar código para compartir")}</span>
            </button>
            <button
              className="menu-item"
              onClick={() => {
                const p = snap.config.presets.find((x) => x.name === menu.name);
                if (p) void exportCube(p.name, withDefaults(p.settings));
                setMenu(null);
              }}
            >
              <span>{t("Exportar .cube (OBS)")}</span>
            </button>
            <button
              className="menu-item danger"
              onClick={async () => {
                setSnap(await api.deletePreset(menu.name));
                toast(`Preset "${menu.name}" borrado`);
                setMenu(null);
              }}
            >
              <span>{t("Borrar")}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ================================================================ DESCANSO VISUAL

/** Luz azul: un interruptor y un slider. 0% = 6500K (normal), 100% = 1900K (muy cálido). */
const bluePct = (k: number) => Math.round(((6500 - k) / 4600) * 100);
function BlueLight({ i }: { i: number }) {
  const { snap, setSnap } = useApp();
  const c = snap.config;
  const send = (night: boolean, k: number) => {
    setSnap({ ...snap, config: { ...c, nightMode: night, nightTemperature: k } });
    void api.setEye(night, k, c.dim).then(setSnap);
  };
  return (
    <motion.div className="group" {...stagger(i)}>
      <Toggle on={c.nightMode} onChange={(v) => send(v, c.nightTemperature)} title={t("Luz azul")} desc={t("Filtro cálido para descansar la vista")} />
      <motion.div animate={{ opacity: c.nightMode ? 1 : 0.35 }} transition={spring}>
        <Slider
          label={t("Intensidad")}
          value={bluePct(c.nightTemperature)}
          min={0}
          max={100}
          def={67}
          format={pct}
          onChange={(v) => send(c.nightMode, Math.round(6500 - v * 46))}
          track={WARM_TRACK}
        />
      </motion.div>
    </motion.div>
  );
}

/** Atenuar toda la pantalla, por encima de cualquier preset. */
function DimGroup({ i }: { i: number }) {
  const { snap, setSnap } = useApp();
  const c = snap.config;
  return (
    <motion.div className="group" {...stagger(i)}>
      <Label>{t("Pantalla")}</Label>
      <Slider
        label={t("Atenuar")}
        value={c.dim}
        min={0}
        max={80}
        def={0}
        format={pct}
        onChange={(v) => {
          setSnap({ ...snap, config: { ...c, dim: v } });
          void api.setEye(c.nightMode, c.nightTemperature, v).then(setSnap);
        }}
      />
    </motion.div>
  );
}

const hhmm = (m: number) => {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
};
const fromHhmm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** Modo noche automático: a la puesta del sol o en un horario fijo. */
function Schedule() {
  const { snap, setSnap } = useApp();
  const c = snap.config;
  const [info, setInfo] = useState<{ lat: number; lon: number; sunrise: number | null; sunset: number | null } | null>(null);
  const [where, setWhere] = useState(false);
  useEffect(() => {
    void api.scheduleInfo().then(setInfo);
  }, [c.nightSchedule, c.lat, c.lon]);
  const send = (mode: string, from = c.nightFrom, to = c.nightTo, lat = c.lat, lon = c.lon) =>
    void api.setSchedule(mode, from, to, lat, lon).then(setSnap);

  return (
    <motion.div className="group" {...stagger(3)}>
      <Label>{t("Luz azul automática")}</Label>
      <Seg
        small
        value={c.nightSchedule}
        options={[
          { value: "off" as const, label: t("Manual") },
          { value: "sun" as const, label: t("Atardecer") },
          { value: "custom" as const, label: t("Horario") },
        ]}
        onChange={(m) => send(m)}
      />
      <AnimatePresence initial={false} mode="popLayout">
        {c.nightSchedule === "sun" && info && (
          <motion.div key="sun" className="sched" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
            <p className="tip">
              {info.sunset != null && info.sunrise != null
                ? <>{t("Hoy se prende a las")}{" "}<b>{hhmm(info.sunset)}</b> {t("y se apaga a las")}{" "}<b>{hhmm(info.sunrise)}</b>.</>
                : t("Hoy no hay puesta de sol en tu ubicación.")}{" "}
              <button className="link" onClick={() => setWhere((v) => !v)}>{where ? t("Listo") : t("Cambiar ubicación")}</button>
            </p>
            {where && (
              <div className="sched-row">
                <label>{t("Latitud")}<input className="field mono" type="number" step="0.1" defaultValue={info.lat.toFixed(1)} onBlur={(e) => send("sun", c.nightFrom, c.nightTo, Number(e.target.value), c.lon ?? info.lon)} /></label>
                <label>{t("Longitud")}<input className="field mono" type="number" step="0.1" defaultValue={info.lon.toFixed(1)} onBlur={(e) => send("sun", c.nightFrom, c.nightTo, c.lat ?? info.lat, Number(e.target.value))} /></label>
              </div>
            )}
          </motion.div>
        )}
        {c.nightSchedule === "custom" && (
          <motion.div key="custom" className="sched-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
            <label>{t("Desde")}<input className="field mono" type="time" value={hhmm(c.nightFrom)} onChange={(e) => send("custom", fromHhmm(e.target.value), c.nightTo)} /></label>
            <label>{t("Hasta")}<input className="field mono" type="time" value={hhmm(c.nightTo)} onChange={(e) => send("custom", c.nightFrom, fromHhmm(e.target.value))} /></label>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ================================================================ PERFILES DE JUEGO

export function GamesPage() {
  const { snap, setSnap, toast } = useApp();
  const c = snap.config;
  const presetOpts = c.presets.map((p) => ({ value: p.name, label: p.name }));
  const [exe, setExe] = useState("");
  const [preset, setPreset] = useState(c.presets[1]?.name ?? c.presets[0]?.name ?? "");

  const save = (enabled: boolean, profiles: GameProfile[]) => {
    setSnap({ ...snap, config: { ...c, profilesEnabled: enabled, profiles } });
    void api.setProfiles(enabled, profiles).then(setSnap);
  };
  const add = () => {
    const name = exe.trim().replace(/\.exe$/i, "");
    if (!name) return toast(t("Escribí el nombre del juego o elegí su .exe"), "warn");
    save(c.profilesEnabled, [...c.profiles.filter((p) => p.processName.toLowerCase() !== name.toLowerCase()), { processName: name, presetName: preset }]);
    setExe("");
    toast(`${name}.exe → ${preset}`);
  };
  const browse = async () => {
    const f = await open({ title: t("Elegí el .exe del juego"), filters: [{ name: t("Ejecutables"), extensions: ["exe"] }] });
    if (typeof f === "string") setExe(f.split(/[\\/]/).pop()!.replace(/\.exe$/i, ""));
  };

  return (
    <div className="column">
      <motion.header className="col-head" {...stagger(0)}>
        <h1>{t("Juegos")}</h1>
        <p>{t("Cuando el juego pasa a primer plano se aplica su preset. Al salir o con Alt+Tab, vuelve lo de siempre.")}</p>
      </motion.header>

      <motion.div {...stagger(1)}>
        <Toggle on={c.profilesEnabled} onChange={(v) => save(v, c.profiles)} title={t("Cambio automático")} desc={t("Detecta el juego que tenés abierto")} />
      </motion.div>

      <motion.div className="table" {...stagger(2)}>
        <Label aside={<span className="count">{c.profiles.length}</span>}>{t("Juegos")}</Label>
        <form className="add-row" onSubmit={(e) => { e.preventDefault(); add(); }}>
          <div className="field grow">
            <input placeholder={t("Nombre del .exe, ej: cs2")} value={exe} onChange={(e) => setExe(e.target.value)} />
            <button type="button" className="field-btn" onClick={() => void browse()} title={t("Buscar el .exe")}>
              <Icon d={ICONS.folder} size={14} />
            </button>
          </div>
          <Select value={preset} options={presetOpts} onChange={setPreset} />
          <motion.button type="submit" className="btn btn-primary" whileTap={{ scale: 0.96 }}>
            {t("Agregar")}</motion.button>
        </form>

        {c.profiles.length === 0 && <p className="empty-note">{t("Todavía no agregaste ningún juego.")}</p>}
        <div className="rows">
          <AnimatePresence initial={false}>
            {c.profiles.map((p) => {
              const live = snap.activeProfile?.toLowerCase() === p.processName.toLowerCase();
              const ps = c.presets.find((x) => x.name === p.presetName);
              return (
                <motion.div
                  key={p.processName}
                  layout
                  className="row"
                  data-live={live || undefined}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={spring}
                >
                  <div className="row-in">
                    <span className="row-name">
                      {p.processName}
                      <small>{t(".exe")}</small>
                    </span>
                    <AnimatePresence>
                      {live && (
                        <motion.span className="row-live" initial={{ opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                          <i className="live-dot" data-game /> {t("en juego")}</motion.span>
                      )}
                    </AnimatePresence>
                    <span className="row-swatch" style={{ background: ps ? rampGradient(ps.settings, null, 0, 10) : undefined }} />
                    <Select
                      value={p.presetName}
                      options={presetOpts}
                      onChange={(v) => save(c.profilesEnabled, c.profiles.map((x) => (x === p ? { ...x, presetName: v } : x)))}
                    />
                    <button className="row-x" aria-label={t("Quitar")} onClick={() => save(c.profilesEnabled, c.profiles.filter((x) => x !== p))}>
                      <Icon d={ICONS.close} size={12} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </motion.div>

      <KeysSection />
    </div>
  );
}

// ================================================================ ATAJOS

function KeyCapture({ value, onChange }: { value: string | null; onChange: (g: string | null) => void }) {
  const [focus, setFocus] = useState(false);
  const [mods, setMods] = useState<string[]>([]);
  const parts = value ? gestureParts(value) : mods;
  return (
    <div
      className="capture"
      tabIndex={0}
      data-focus={focus || undefined}
      onFocus={() => setFocus(true)}
      onBlur={() => { setFocus(false); setMods([]); }}
      onKeyDown={(e) => {
        e.preventDefault();
        if (e.key === "Escape") { onChange(null); setMods([]); return; }
        const g = gestureFromEvent(e);
        if (!g.key) { setMods(g.mods); onChange(null); return; }
        onChange([...g.mods, g.key].join("+"));
        setMods([]);
      }}
      onKeyUp={(e) => !value && setMods(gestureFromEvent(e).mods)}
      onMouseDown={(e) => {
        if (!focus) return;
        const btn = ({ 1: "Mouse3", 3: "Mouse4", 4: "Mouse5" } as Record<number, string>)[e.button];
        if (!btn) return;
        e.preventDefault();
        onChange([...gestureFromEvent({ ...e, code: "" }).mods, btn].join("+"));
        setMods([]);
      }}
      onAuxClick={(e) => e.preventDefault()}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {parts.length === 0 ? (
          <motion.span key="ph" className="capture-ph" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {focus ? t("Presioná teclas o un botón del mouse…") : t("Clic acá y presioná las teclas")}
          </motion.span>
        ) : (
          parts.map((k, i) => (
            <motion.span key={k + i} layout initial={{ opacity: 0, scale: 0.6, y: 4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={pop}>
              <Kbd k={k} />
            </motion.span>
          ))
        )}
      </AnimatePresence>
    </div>
  );
}

function KeysSection() {
  const { snap, setSnap, toast } = useApp();
  const c = snap.config;
  const [gesture, setGesture] = useState<string | null>(null);
  const actions = [
    ...c.presets.map((p) => ({ value: "preset:" + p.name, label: t("Preset: ") + t(p.name) })),
    { value: "night", label: t("Alternar luz azul") },
    { value: "reset", label: t("Restablecer colores") },
    { value: "compare", label: t("Mantener para comparar") },
    { value: "panel", label: t("Abrir o cerrar el panel en el juego") },
  ];
  const [action, setAction] = useState(actions[0].value);

  const save = async (list: Hotkey[]) => {
    setSnap({ ...snap, config: { ...c, hotkeys: list } });
    const s = await api.setHotkeys(list);
    setSnap(s);
    if (s.hotkeyFailures.length) toast(t("Algún atajo ya lo usa otro programa"), "warn");
  };

  return (
    <>
      <motion.header className="col-head col-head-sub" {...stagger(3)}>
        <h1>{t("Atajos")}</h1>
        <p>{t("Funcionan en cualquier lado, también dentro del juego.")}</p>
      </motion.header>

      <motion.div className="table" {...stagger(4)}>
        <Label aside={<span className="count">{c.hotkeys.length}</span>}>{t("Atajos")}</Label>
        <div className="add-row">
          <KeyCapture value={gesture} onChange={setGesture} />
          <Select value={action} options={actions} onChange={setAction} />
          <motion.button
            className="btn btn-primary"
            whileTap={{ scale: 0.96 }}
            disabled={!gesture}
            onClick={() => {
              if (!gesture) return;
              void save([...c.hotkeys.filter((h) => h.gesture !== gesture), { gesture, action }]);
              setGesture(null);
            }}
          >
            {t("Agregar")}</motion.button>
        </div>

        {c.hotkeys.length === 0 && <p className="empty-note">{t("No tenés atajos todavía.")}</p>}
        <div className="rows">
          <AnimatePresence initial={false}>
            {c.hotkeys.map((h) => {
              const failed = snap.hotkeyFailures.includes(h.gesture);
              return (
                <motion.div
                  key={h.gesture}
                  layout
                  className="row"
                  data-failed={failed || undefined}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={spring}
                >
                  <div className="row-in">
                    <span className="keys">{gestureParts(h.gesture).map((k, i) => <Kbd key={i} k={k} />)}</span>
                    <span className="row-action">{actionLabel(h.action)}</span>
                    {failed && <span className="row-warn" title={t("Otro programa ya usa esta combinación")}>{t("en uso")}</span>}
                    <button className="row-x" aria-label={t("Quitar")} onClick={() => void save(c.hotkeys.filter((x) => x !== h))}>
                      <Icon d={ICONS.close} size={12} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </motion.div>
    </>
  );
}

// ================================================================ AJUSTES

function UnlockButton({ small }: { small?: boolean }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <motion.button
      className={"btn" + (small ? " btn-sm" : "")}
      whileTap={{ scale: 0.96 }}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const ok = await api.unlock();
        setBusy(false);
        toast(ok ? t("Listo. Reiniciá la PC para que tenga efecto") : t("Se canceló el permiso de administrador"), ok ? "info" : "warn");
      }}
    >
      {busy ? <span className="spinner" /> : <Icon d={ICONS.lock} size={13} />}
      {t("Desbloquear")}</motion.button>
  );
}


const HW_LABEL: Record<HwFeature, string> = { brightness: t("Brillo del monitor"), contrast: t("Contraste del monitor"), sharpness: t("Nitidez") };

/** Brillo, contraste y nitidez reales del monitor (DDC/CI), no de la imagen. */
function MonitorHardware() {
  const { toast } = useApp();
  const [list, setList] = useState<MonitorHw[] | null>(null);
  const timers = useRef<Record<string, number>>({});
  useEffect(() => {
    void api.monitorHw().then(setList);
  }, []);

  const change = (dev: string, f: HwFeature, v: number) => {
    setList((l) => l && l.map((m) => (m.device === dev && m[f] ? { ...m, [f]: { ...m[f]!, value: v } } : m)));
    const key = dev + f;
    window.clearTimeout(timers.current[key]);
    // el monitor tarda en responder: se manda al soltar o cada tanto
    timers.current[key] = window.setTimeout(() => {
      void api.monitorHwSet(dev, f, Math.round(v)).then((ok) => !ok && toast(t("El monitor no aceptó el cambio"), "warn"));
    }, 120);
  };

  return (
    <motion.div className="group" {...stagger(2)}>
      <Label>{t("Monitor (ajustes reales del equipo)")}</Label>
      {list == null ? (
        <p className="tip">{t("Preguntándole a tus monitores…")}</p>
      ) : list.every((m) => !m.brightness && !m.contrast && !m.sharpness) ? (
        <p className="tip">{t("Tus monitores no responden por DDC/CI. Algunos lo tienen apagado en su menú (buscá \"DDC/CI\" en los ajustes del monitor).")}</p>
      ) : (
        list.map((m, i) => (
          <div key={m.device} className="hw">
            <span className="hw-name">{i + 1}. {m.name || m.device}</span>
            {(["brightness", "contrast", "sharpness"] as HwFeature[]).map((f) =>
              m[f] ? (
                <Slider key={f} label={HW_LABEL[f]} value={m[f]!.value} min={0} max={m[f]!.max} def={m[f]!.value} step={1} format={(v) => String(Math.round(v))} onChange={(v) => change(m.device, f, v)} />
              ) : null,
            )}
          </div>
        ))
      )}
    </motion.div>
  );
}


/** Presets, perfiles y atajos guardados en tu cuenta de Discord: los recuperás en otra PC. */
function CloudSync() {
  const { snap, setSnap, toast } = useApp();
  const [account, setAccount] = useState<Account>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setAccount(accountOf(data.session?.user)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setAccount(accountOf(s?.user)));
    return () => sub.subscription.unsubscribe();
  }, []);
  const run = async (what: string, f: () => Promise<void>) => {
    setBusy(what);
    try { await f(); } catch (e) { toast((e as Error).message, "warn"); }
    setBusy(null);
  };
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });

  return (
    <motion.div className="list" {...stagger(3)}>
      <div className="setting">
        <div>
          <b>{t("Nube")}</b>
          <span>
            {account
              ? <>{t("Guardá tus presets, perfiles de juego y atajos en tu cuenta (")}{account.name}{t(") y recuperalos en otra PC.")}{saved && <> {t("Último guardado:")}{" "}{when(saved)}.</>}</>
              : t("Entrá con Discord para guardar tus presets, perfiles y atajos en la nube.")}
          </span>
        </div>
        {account ? (
          <div className="row-btns">
            <motion.button className="btn" whileTap={{ scale: 0.96 }} disabled={!!busy} onClick={() => void run("up", async () => {
              const at = await cloudSave({ presets: snap.config.presets, profiles: snap.config.profiles, hotkeys: snap.config.hotkeys });
              setSaved(at);
              toast(t("Guardado en la nube"));
            })}>
              {busy === "up" ? <span className="spinner" /> : <Icon d={ICONS.upload} size={13} />}
              {t("Guardar")}</motion.button>
            <motion.button className="btn" whileTap={{ scale: 0.96 }} disabled={!!busy} onClick={() => void run("down", async () => {
              const d = await cloudLoad();
              if (!d) return toast(t("Todavía no guardaste nada en la nube"));
              setSnap(await api.importConfig(d.presets as Preset[], d.profiles as GameProfile[], d.hotkeys as Hotkey[]));
              toast(t("Traído de la nube (guardado el {date})", { date: when(d.savedAt) }));
            })}>
              {busy === "down" ? <span className="spinner" /> : <Icon d={ICONS.download} size={13} />}
              {t("Traer")}</motion.button>
          </div>
        ) : (
          <motion.button className="btn discord" whileTap={{ scale: 0.96 }} disabled={!!busy} onClick={() => void run("login", signInWithDiscord)}>
            {busy === "login" ? <span className="spinner" /> : <Icon d={ICONS.discord} size={13} />}
            {t("Entrar con Discord")}</motion.button>
        )}
      </div>
    </motion.div>
  );
}

export function SettingsPage() {
  const { snap, setSnap, toast } = useApp();
  return (
    <div className="column">
      <motion.header className="col-head" {...stagger(0)}>
        <h1>{t("Ajustes")}</h1>
      </motion.header>

      <motion.div className="list" {...stagger(1)}>
        <div className="setting">
          <div>
            <b>{t("Idioma")}</b>
            <span>{t("Automático usa el idioma de Windows.")}</span>
          </div>
          <Select
            value={langSetting()}
            options={[{ value: "auto", label: t("Automático") }, ...LANGS.map((l) => ({ value: l.code, label: l.name }))]}
            onChange={(v) => setLang(v as Lang | "auto")}
          />
        </div>
        <OnlineSettings />
        <Toggle
          on={snap.startup}
          onChange={(v) => void api.setStartup(v).then(setSnap).catch((e) => toast(t("No se pudo cambiar: ") + e, "warn"))}
          title={t("Iniciar con Windows")}
          desc={t("Arranca escondido en la bandeja y aplica tus colores")}
        />
        <div className="setting">
          <div>
            <b>{t("Rango completo")}</b>
            <span>{t("Windows limita cuánto se puede mover la gamma. Esto saca el límite. Pide permiso de administrador y reiniciar una vez.")}</span>
          </div>
          {snap.unlocked ? (
            <span className="pill-ok">
              <Icon d={ICONS.check} size={12} /> {t("Activado")}</span>
          ) : (
            <UnlockButton />
          )}
        </div>
      </motion.div>

      <DimGroup i={2} />
      <Schedule />
      <MonitorHardware />
      <CloudSync />

      <motion.div className="list" {...stagger(3)}>
        <div className="setting">
          <div>
            <b>{t("Stream Deck")}</b>
            <span>{t("Instalá el plugin de GammaLibre (carpeta")}{" "}<code>{t("streamdeck")}</code>{t(") para cambiar presets, el modo noche y mover gamma, brillo o vibrance con teclas y perillas.")}</span>
          </div>
          <span className="pill-ok mono">127.0.0.1:54330</span>
        </div>
      </motion.div>

      <motion.div className="about" {...stagger(4)}>
        <img src="/logo.svg" alt="" />
        <div>
          <b>{t("GammaLibre 2.0")}</b>
          <span>{t("Gratis, sin funciones bloqueadas y sin inyectarse en los juegos. Usa la rampa de gamma de Windows, así que anda con cualquier placa de video.")}</span>
        </div>
        <motion.button className="btn" whileTap={{ scale: 0.96 }} onClick={() => void api.donate()}>
          <Icon d={ICONS.heart} size={13} />
          {t("Donar")}</motion.button>
      </motion.div>
    </div>
  );
}

/** Lo que la app hace en internet sin que se lo pidan: se puede apagar. */
function OnlineSettings() {
  const [updates, setUpdates] = useState(() => online("updates"));
  const [suggest, setSuggest] = useState(() => online("suggest"));
  return (
    <>
      <Toggle
        on={updates}
        onChange={(v) => { setOnline("updates", v); setUpdates(v); }}
        title={t("Buscar actualizaciones")}
        desc={t("Se fija en GitHub si hay una versión nueva al abrir la app y cada 6 horas.")}
      />
      <Toggle
        on={suggest}
        onChange={(v) => { setOnline("suggest", v); setSuggest(v); }}
        title={t("Sugerencias por juego")}
        desc={t("Al abrir un juego, consulta en la galería si hay presets para ese juego (se envía el nombre del .exe).")}
      />
      <div className="setting">
        <div>
          <b>{t("Privacidad")}</b>
          <span>{t("Qué datos usa la app y cuándo se conecta a internet.")}</span>
        </div>
        <button className="btn btn-sm" onClick={() => void openUrl(PRIVACY_URL)}>{t("Ver")}</button>
      </div>
    </>
  );
}
