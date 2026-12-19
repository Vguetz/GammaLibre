import { t, tNotice, TRAY_KEYS } from "./i18n";
import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { countForProcess } from "./gallery";
import { online } from "./prefs";
import { api, latest, rampGradient, type ColorSettings, type Snapshot } from "./api";
import { ICONS, Icon, spring } from "./components/bits";
import { CommunityPage } from "./Community";
import { ColorPage, GamesPage, SettingsPage } from "./pages";

type Tone = "info" | "warn";
type Action = { label: string; run: () => void };
type Toast = { id: number; text: string; tone: Tone; action?: Action };

type Ctx = {
  snap: Snapshot;
  setSnap: (s: Snapshot) => void;
  eff: ColorSettings;
  setEff: (s: ColorSettings) => void;
  nightK: number | null;
  toast: (text: string, tone?: Tone, action?: Action) => void;
  /** Búsqueda pedida desde afuera para la galería (p. ej. "cs2" al abrir el juego). */
  galleryQuery: string | null;
  setGalleryQuery: (q: string | null) => void;
};

const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);

const PAGES = [
  { id: "color", label: t("Color"), icon: ICONS.color },
  { id: "community", label: t("Comunidad"), icon: ICONS.community },
  { id: "games", label: t("Juegos"), icon: ICONS.game },
] as const;
type PageId = (typeof PAGES)[number]["id"] | "settings";

/** Programas que no son juegos: nunca se buscan sugerencias para ellos. */
const IGNORE = new Set(["explorer", "chrome", "msedge", "firefox", "opera", "brave", "discord", "steam", "steamwebhelper", "code", "spotify",
  "searchhost", "startmenuexperiencehost", "shellexperiencehost", "textinputhost", "applicationframehost", "windowsterminal", "powershell",
  "cmd", "taskmgr", "obs64", "epicgameslauncher", "battle.net", "riotclientservices", "whatsapp", "telegram", "notepad", "lockapp"]);

export function App() {
  const [snap, setSnapRaw] = useState<Snapshot | null>(null);
  const [eff, setEffRaw] = useState<ColorSettings | null>(null);
  const [page, setPage] = useState<PageId>("color");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const [galleryQuery, setGalleryQuery] = useState<string | null>(null);
  const toast = useCallback((text: string, tone: Tone = "info", action?: Action) => {
    const id = nextId.current++;
    setToasts((ts) => [...ts.filter((x) => x.text !== text), { id, text, tone, action }].slice(-3));
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), action ? 9000 : tone === "warn" ? 6000 : 3200);
  }, []);

  const setSnap = useCallback((s: Snapshot) => {
    setSnapRaw(s);
    setEffRaw(s.effective);
  }, []);

  // Mientras arrastrás, sólo se envía el último valor; la respuesta no pisa lo que estás moviendo.
  const send = useMemo(
    () =>
      latest((s: ColorSettings) =>
        api.setSettings(s).then((r) =>
          setSnapRaw((prev) => (prev ? { ...prev, applied: r.applied, selectedPreset: r.selectedPreset, config: r.config } : r)),
        ),
      ),
    [],
  );
  const setEff = useCallback((s: ColorSettings) => {
    setEffRaw(s);
    setSnapRaw((prev) => (prev ? { ...prev, selectedPreset: null } : prev));
    send(s);
  }, [send]);

  useEffect(() => {
    let alive = true;
    void api.state().then((s) => {
      if (!alive) return;
      setSnap(s);
      // la ventana aparece recién cuando ya está pintada
      requestAnimationFrame(() => requestAnimationFrame(() => void api.ready()));
    });
    const un1 = listen<Snapshot>("sync", (e) => setSnap(e.payload));
    const un2 = listen<string>("notice", (e) => toast(tNotice(e.payload)));
    void api.setLabels(Object.fromEntries(TRAY_KEYS.map((k) => [k, t(k)])));
    // Sugerencias: abrís un juego y hay presets de la comunidad para él
    const asked = new Set<string>();
    const un3 = listen<string>("foreground", async (e) => {
      const proc = e.payload.toLowerCase();
      if (!online("suggest") || asked.has(proc) || IGNORE.has(proc)) return;
      asked.add(proc);
      const n = await countForProcess(proc);
      if (!n) return;
      const text = (n === 1 ? t("1 preset de la comunidad para {game}", { game: e.payload }) : t("{n} presets de la comunidad para {game}", { n, game: e.payload }));
      toast(text, "info", { label: t("Ver"), run: () => { setGalleryQuery(proc); setPage("community"); void getCurrentWindow().show(); } });
      if (!(await getCurrentWindow().isVisible()) || !(await getCurrentWindow().isFocused())) {
        try {
          if (!(await isPermissionGranted())) await requestPermission();
          sendNotification({ title: "GammaLibre", body: t("{text}. Abrí GammaLibre → Comunidad para probarlos.", { text }) });
        } catch { /* sin notificaciones del sistema */ }
      }
    });
    return () => {
      alive = false;
      void un3.then((f) => f());
      void un1.then((f) => f());
      void un2.then((f) => f());
    };
  }, [setSnap, toast]);

  // Actualizaciones: se fija una vez al abrir (y cada 6 horas) si hay una versión nueva en GitHub.
  useEffect(() => {
    let asked = false;
    const look = async () => {
      if (asked || import.meta.env.DEV || !online("updates")) return;
      try {
        const up = await check();
        if (!up) return;
        toast(t("Hay una versión nueva: {v}", { v: up.version }), "info", {
          label: t("Actualizar"),
          run: async () => {
            asked = true;
            toast(t("Descargando la actualización…"));
            await api.holdOriginal(true); // la pantalla vuelve a lo normal mientras se instala
            await up.downloadAndInstall();
            await relaunch();
          },
        });
      } catch { /* sin internet o sin releases todavía */ }
    };
    const tm = setTimeout(() => void look(), 4000);
    const iv = setInterval(() => void look(), 6 * 3600 * 1000);
    return () => { clearTimeout(tm); clearInterval(iv); };
  }, [toast]);

  // Ctrl+1..5 cambia de página
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= PAGES.length) {
        setPage(PAGES[n - 1].id);
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!snap || !eff) return <div className="app" />;

  const nightK = snap.config.nightMode ? snap.config.nightTemperature : null;
  const ctx: Ctx = { snap, setSnap, eff, setEff, nightK, toast, galleryQuery, setGalleryQuery };

  return (
    <MotionConfig reducedMotion="user">
      <AppCtx.Provider value={ctx}>
        <div className="app">
          <TitleBar page={page} setPage={setPage} />
          <main className="main">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={page}
                className="page"
                data-page={page}
                initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, filter: "blur(2px)", transition: { duration: 0.14 } }}
                transition={spring}
              >
                {page === "color" && <ColorPage />}
                {page === "community" && <CommunityPage />}
                {page === "games" && <GamesPage />}
                {page === "settings" && <SettingsPage />}
              </motion.div>
            </AnimatePresence>
          </main>
          <StatusBar />
          <Toasts toasts={toasts} dismiss={(id) => setToasts((ts) => ts.filter((x) => x.id !== id))} />
        </div>
      </AppCtx.Provider>
    </MotionConfig>
  );
}

// ---------------------------------------------------------------- barra de título con pestañas

function TitleBar({ page, setPage }: { page: PageId; setPage: (p: PageId) => void }) {
  const win = getCurrentWindow();
  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="wordmark" data-tauri-drag-region>
        <img src="/logo.svg" alt="" />
        <span data-tauri-drag-region>GammaLibre</span>
      </div>
      <nav className="tabs">
        {PAGES.map((p, i) => {
          const on = p.id === page;
          return (
            <button key={p.id} className="tab" data-on={on} onClick={() => setPage(p.id)} title={`Ctrl+${i + 1}`}>
              {on && <motion.i layoutId="tab-bar" className="tab-bar" transition={spring} />}
              <span>{p.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="tb-fill" data-tauri-drag-region />
      <motion.button className="gear" whileTap={{ scale: 0.92 }} onClick={() => void api.togglePanel()} title={t("Panel en el juego")} aria-label={t("Panel en el juego")}>
        <Icon d={ICONS.panel} size={15} />
      </motion.button>
      <motion.button className="gear" data-on={page === "settings"} whileTap={{ scale: 0.92 }} onClick={() => setPage(page === "settings" ? "color" : "settings")} title={t("Ajustes")} aria-label={t("Ajustes")}>
        <motion.span animate={{ rotate: page === "settings" ? 90 : 0 }} transition={spring} style={{ display: "flex" }}>
          <Icon d={ICONS.gear} size={15} />
        </motion.span>
      </motion.button>
      <motion.button className="donate" whileTap={{ scale: 0.95 }} onClick={() => void api.donate()} title={t("GammaLibre es gratis. Si te sirve, podés apoyarlo.")}>
        <Icon d={ICONS.heart} size={13} />
        {t("Donar")}</motion.button>
      <div className="winctl">
        <button onClick={() => void win.minimize()} aria-label={t("Minimizar")}>
          <Icon d={ICONS.min} size={14} />
        </button>
        <button onClick={() => void win.toggleMaximize()} aria-label={t("Maximizar")}>
          <Icon d={ICONS.max} size={12} />
        </button>
        <button className="winctl-close" onClick={() => void win.close()} aria-label={t("Cerrar a la bandeja")} title={t("Sigue funcionando en la bandeja")}>
          <Icon d={ICONS.close} size={14} />
        </button>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- barra de estado: lo que está saliendo por tu pantalla ahora

function StatusBar() {
  const { snap, eff, nightK } = useApp();
  const monitorLabel = snap.config.monitor
    ? `Monitor ${Math.max(1, snap.monitors.findIndex((m) => m.device === snap.config.monitor) + 1)}`
    : snap.monitors.length > 1 ? `${snap.monitors.length} monitores` : t("Tu monitor");
  const what = snap.selectedPreset ? t(snap.selectedPreset) : t("Personalizado");
  const bits = [
    snap.config.nightMode && t("Luz azul {p}%", { p: Math.round(((6500 - snap.config.nightTemperature) / 4600) * 100) }),
    snap.config.dim > 0 && `Atenuado ${Math.round(snap.config.dim)}%`,
  ].filter(Boolean) as string[];
  return (
    <footer className="status" data-tauri-drag-region>
      <i className="status-ramp" style={{ background: rampGradient(eff, nightK, snap.config.dim, 24) }} />
      <i className="live-dot" data-game={!!snap.activeProfile || undefined} data-off={!snap.applied || undefined} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={(snap.activeProfile ?? "") + what}
          className="status-what"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={spring}
        >
          {snap.activeProfile && <em>{snap.activeProfile}.exe →</em>}
          {what}
        </motion.span>
      </AnimatePresence>
      {bits.map((b) => (
        <span key={b} className="status-chip">{b}</span>
      ))}
      <span className="status-fill" data-tauri-drag-region />
      <span className="status-mono">{monitorLabel}</span>
      <span className="status-mono">{snap.unlocked ? t("Rango completo") : t("Rango de Windows")}</span>
    </footer>
  );
}

// ---------------------------------------------------------------- avisos

function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="toasts">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            className="toast"
            data-tone={t.tone}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.94, transition: { duration: 0.18 } }}
            transition={spring}
            onClick={() => { t.action?.run(); dismiss(t.id); }}
          >
            <i className="toast-dot" />
            <span>{t.text}</span>
            {t.action && <b className="toast-action">{t.action.label} →</b>}
            <motion.i
              className="toast-life"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: t.action ? 9 : t.tone === "warn" ? 6 : 3.2, ease: "linear" }}
            />
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
