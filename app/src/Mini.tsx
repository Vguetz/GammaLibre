import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { api, gestureParts, latest, rampGradient, type ColorSettings, type Snapshot } from "./api";
import { ICONS, Icon, Slider, spring } from "./components/bits";
import { t } from "./i18n";

const signed = (v: number) => (Math.round(v) > 0 ? "+" : "") + Math.round(v);

/**
 * Panel chico, siempre encima del juego: presets, los controles que más se usan y
 * "mantener para comparar". Comparte el estado con la ventana principal (eventos "sync").
 */
export function Mini() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [eff, setEff] = useState<ColorSettings | null>(null);
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    void api.state().then((s) => { setSnap(s); setEff(s.effective); });
    const un = listen<Snapshot>("sync", (e) => { setSnap(e.payload); setEff(e.payload.effective); });
    return () => void un.then((f) => f());
  }, []);

  const send = useMemo(() => latest((s: ColorSettings) => api.setSettings(s).then(setSnap)), []);
  if (!snap || !eff) return null;

  const set = (k: keyof ColorSettings) => (v: number) => {
    const next = { ...eff, [k]: v };
    setEff(next);
    send(next);
  };
  const hold = (on: boolean) => {
    if (on === holding) return;
    setHolding(on);
    void api.holdOriginal(on);
  };
  const compareKey = snap.config.hotkeys.find((h) => h.action === "compare")?.gesture;
  const current = snap.selectedPreset ? t(snap.selectedPreset) : t("Personalizado");

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <motion.div
        className="mini"
        initial={{ opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
      >
        <header className="mini-top" data-tauri-drag-region>
          <i className="mini-ramp" style={{ background: rampGradient(eff, null, 0, 16) }} />
          <b data-tauri-drag-region>GammaLibre</b>
          <span className="mini-now" data-tauri-drag-region>{current}</span>
          <button className="mini-icon" title={t("Abrir GammaLibre")} onClick={() => void api.action("open")}>
            <Icon d={ICONS.max} size={12} />
          </button>
          <button className="mini-icon" title={t("Cerrar")} onClick={() => void getCurrentWindow().hide()}>
            <Icon d={ICONS.close} size={12} />
          </button>
        </header>

        <div className="mini-presets">
          {snap.config.presets.map((p) => {
            const on = snap.selectedPreset === p.name;
            return (
              <motion.button
                key={p.name}
                className="mini-preset"
                data-on={on || undefined}
                whileTap={{ scale: 0.95 }}
                onClick={() => void api.action("preset:" + p.name)}
              >
                <span className="mini-swatch" style={{ background: rampGradient(p.settings, null, 0, 10) }} />
                <span>{t(p.name)}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="mini-sliders">
          <Slider label={t("Gamma")} value={eff.gamma} min={0.3} max={3} def={1} format={(v) => v.toFixed(2)} onChange={set("gamma")} bipolar />
          <Slider label={t("Brillo")} value={eff.brightness} min={-50} max={50} def={0} format={signed} onChange={set("brightness")} bipolar />
          <Slider label={t("Contraste")} value={eff.contrast} min={-50} max={50} def={0} format={signed} onChange={set("contrast")} bipolar />
          <Slider
            label={snap.vibranceSupported ? t("Vibrance") : t("Saturación")}
            value={eff.vibrance ?? 50}
            min={0}
            max={100}
            def={50}
            format={(v) => `${Math.round(v)}%`}
            onChange={set("vibrance")}
          />
        </div>

        <motion.button
          className="mini-hold"
          data-on={holding || undefined}
          whileTap={{ scale: 0.97 }}
          onPointerDown={() => hold(true)}
          onPointerUp={() => hold(false)}
          onPointerLeave={() => hold(false)}
        >
          <Icon d={ICONS.eye} size={14} />
          {holding ? t("Viendo los colores originales") : t("Mantené para ver el original")}
        </motion.button>
        <p className="mini-hint">
          {compareKey
            ? <>{t("En el juego:")} {gestureParts(compareKey).map((k) => <kbd key={k}>{k}</kbd>)}</>
            : t("Asigná un atajo para comparar en Juegos → Atajos.")}
        </p>
      </motion.div>
    </MotionConfig>
  );
}
