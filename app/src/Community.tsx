import { t } from "./i18n";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, rampGradient, sameSettings, withDefaults, type ColorSettings } from "./api";
import { encodeShare } from "./share";
import { useApp } from "./App";
import {
  accountOf, listPresets, myVotes, publish, recordDownload, remove, report, signInWithDiscord, signOut, vote,
  shotUrl, type Account, type CommunityPreset, type Sort,
} from "./gallery";
import { Curve } from "./components/Curve";
import { ICONS, Icon, Seg, Select, spring } from "./components/bits";
import { supabase } from "./supabase";

const SORTS: { value: Sort; label: string }[] = [
  { value: "top", label: t("Populares") },
  { value: "new", label: t("Nuevos") },
  { value: "downloads", label: t("Más usados") },
];

const same = (a: ColorSettings, b: ColorSettings) => sameSettings(a, b);

export function CommunityPage() {
  const { snap, setSnap, eff, setEff, toast, galleryQuery, setGalleryQuery } = useApp();
  const [items, setItems] = useState<CommunityPreset[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>("top");
  const [search, setSearch] = useState("");
  const [game, setGame] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [votes, setVotes] = useState<Set<string>>(new Set());
  const [account, setAccount] = useState<Account>(null);
  const [publishing, setPublishing] = useState(false);

  // Lo que tenías antes de empezar a probar presets: se restaura si te vas sin guardar.
  const original = useRef<ColorSettings | null>(null);
  const effRef = useRef(eff);
  effRef.current = eff;
  const setEffRef = useRef(setEff);
  setEffRef.current = setEff;

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setAccount(accountOf(data.session?.user)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setAccount(accountOf(s?.user)));
    void myVotes().then(setVotes);
    return () => {
      sub.subscription.unsubscribe();
      if (original.current) setEffRef.current(original.current);
    };
  }, []);

  // llegaste desde una sugerencia ("3 presets para cs2")
  useEffect(() => {
    if (galleryQuery) {
      setSearch(galleryQuery);
      setGalleryQuery(null);
    }
  }, [galleryQuery, setGalleryQuery]);

  const load = useCallback(() => {
    setFailed(null);
    listPresets(sort, search)
      .then(setItems)
      .catch((e) => setFailed(String(e.message ?? e)));
  }, [sort, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const games = useMemo(() => {
    const count = new Map<string, { label: string; n: number }>();
    for (const p of items ?? []) {
      if (!p.game) continue;
      const k = p.game.toLowerCase();
      const c = count.get(k) ?? { label: p.game, n: 0 };
      c.n++;
      count.set(k, c);
    }
    return [...count.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10);
  }, [items]);

  const shown = (items ?? []).filter((p) => !game || p.game?.toLowerCase() === game);
  const current = items?.find((p) => p.id === selected) ?? null;
  const previewing = !!original.current && !!current && same(eff, current.settings);

  const pick = (p: CommunityPreset) => {
    setPublishing(false);
    if (selected === p.id) return;
    if (!original.current) original.current = effRef.current;
    setSelected(p.id);
    setEff(p.settings);
  };

  const restore = () => {
    if (original.current) setEff(original.current);
    original.current = null;
    setSelected(null);
  };

  const save = async (p: CommunityPreset) => {
    const taken = snap.config.presets.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
    const name = taken && !same(taken.settings, p.settings) ? `${p.name} (${p.author_name})`.slice(0, 40) : p.name;
    await api.setSettings(p.settings);
    setSnap(await api.savePreset(name));
    original.current = null;
    toast(t("\"{name}\" quedó en tus presets", { name }));
    void recordDownload(p.id).then(() =>
      setItems((list) => list?.map((x) => (x.id === p.id ? { ...x, downloads: x.downloads + 1 } : x)) ?? null),
    ).catch(() => {});
  };

  const toggleVote = async (p: CommunityPreset) => {
    const on = !votes.has(p.id);
    const next = new Set(votes);
    if (on) next.add(p.id); else next.delete(p.id);
    setVotes(next);
    setItems((list) => list?.map((x) => (x.id === p.id ? { ...x, votes: x.votes + (on ? 1 : -1) } : x)) ?? null);
    try {
      await vote(p.id, on);
    } catch (e) {
      toast(t("No se pudo votar: ") + (e as Error).message, "warn");
      load();
      void myVotes().then(setVotes);
    }
  };

  return (
    <div className="split">
      <section className="visor gallery">
        <motion.div className="gal-top" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <div className="field search">
            <Icon d={ICONS.search} size={14} className="search-icon" />
            <input placeholder={t("Buscar por juego, nombre o autor")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Seg small value={sort} options={SORTS} onChange={setSort} />
        </motion.div>

        {games.length > 0 && (
          <motion.div className="chips" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.04 }}>
            {[{ k: null as string | null, label: t("Todos") }, ...games.map(([k, v]) => ({ k, label: v.label }))].map((c) => (
              <button key={c.k ?? "all"} className="chip" data-on={game === c.k} onClick={() => setGame(c.k)}>
                {game === c.k && <motion.i layoutId="chip-pill" className="chip-pill" transition={spring} />}
                <span>{c.label}</span>
              </button>
            ))}
          </motion.div>
        )}

        {failed ? (
          <div className="gal-empty">
            <b>{t("No se pudo cargar la comunidad")}</b>
            <span>{failed}</span>
            <button className="btn btn-sm" onClick={load}>{t("Reintentar")}</button>
          </div>
        ) : items === null ? (
          <div className="cgrid">
            {Array.from({ length: 8 }, (_, i) => <div key={i} className="ccard skeleton" style={{ animationDelay: `${i * 60}ms` }} />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="gal-empty">
            <b>{search ? t("Nada con esa búsqueda") : t("Todavía no hay presets acá")}</b>
            <span>{t("Podés ser el primero en publicar uno.")}</span>
          </div>
        ) : (
          <div className="cgrid">
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((p, i) => {
                const on = p.id === selected;
                return (
                  <motion.button
                    key={p.id}
                    layout
                    className="ccard"
                    data-on={on}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ ...spring, delay: Math.min(i * 0.02, 0.2) }}
                    whileTap={{ scale: 0.975 }}
                    onClick={() => pick(p)}
                  >
                    <span
                      className="ccard-swatch"
                      data-shot={p.shot_after ? true : undefined}
                      style={{ background: p.shot_after ? `center / cover url("${shotUrl(p.shot_after)}")` : rampGradient(p.settings, null, 0, 14) }}
                    >
                      <AnimatePresence>
                        {on && previewing && (
                          <motion.em initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring}>
                            {t("en tu pantalla")}</motion.em>
                        )}
                      </AnimatePresence>
                    </span>
                    <span className="ccard-name">{p.official ? t(p.name) : p.name}</span>
                    <span className="ccard-meta">
                      <span>{p.game ?? t("General")}</span>
                      <span className="ccard-stats">
                        <span data-on={votes.has(p.id) || undefined}>▲ {p.votes}</span>
                        <span>↓ {p.downloads}</span>
                      </span>
                    </span>
                    {on && <motion.i layoutId="ccard-mark" className="preset-mark" transition={spring} />}
                  </motion.button>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      <aside className="inspector">
        <AccountRow account={account} />
        <AnimatePresence mode="popLayout" initial={false}>
          {publishing ? (
            <Publish key="pub" account={account} onDone={(p) => { setPublishing(false); if (p) { setItems((l) => [p, ...(l ?? [])]); toast(t("\"{name}\" publicado", { name: p.name })); } }} />
          ) : current ? (
            <Detail
              key={current.id}
              p={current}
              voted={votes.has(current.id)}
              previewing={previewing}
              own={!!account && account.id === current.author_id}
              onVote={() => void toggleVote(current)}
              onSave={() => void save(current)}
              onRestore={restore}
              onRetry={() => setEff(current.settings)}
              onRemoved={() => { setItems((l) => l?.filter((x) => x.id !== current.id) ?? null); restore(); toast(t("Preset borrado")); }}
              onReported={() => toast(t("Gracias, lo vamos a revisar"))}
            />
          ) : (
            <motion.div key="intro" className="gal-intro" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={spring}>
              <b>{t("Probá antes de guardar")}</b>
              <p>{t("Tocá cualquier preset y se aplica en tu pantalla al instante. Si te gusta lo guardás; si no, volvés a lo tuyo con un clic.")}</p>
            </motion.div>
          )}
        </AnimatePresence>
        {!publishing && (
          <motion.button className="btn publish-btn" whileTap={{ scale: 0.97 }} onClick={() => setPublishing(true)}>
            <Icon d={ICONS.upload} size={14} />
            {t("Publicar un preset")}</motion.button>
        )}
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- detalle del preset elegido

function Detail(p: {
  p: CommunityPreset; voted: boolean; previewing: boolean; own: boolean;
  onVote: () => void; onSave: () => void; onRestore: () => void; onRetry: () => void; onRemoved: () => void; onReported: () => void;
}) {
  const { toast } = useApp();
  const [confirm, setConfirm] = useState<"report" | "delete" | null>(null);
  const x = p.p;
  return (
    <motion.div className="detail" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }} transition={spring}>
      {x.shot_before && x.shot_after ? (
        <BeforeAfter before={shotUrl(x.shot_before)!} after={shotUrl(x.shot_after)!} />
      ) : (
        <div className="detail-curve">
          <Curve s={x.settings} nightK={null} dim={0} />
        </div>
      )}
      <div className="detail-head">
        <h2>{x.official ? t(x.name) : x.name}</h2>
        <motion.button className="vote" data-on={p.voted} whileTap={{ scale: 0.88 }} onClick={p.onVote} title={p.voted ? t("Sacar voto") : t("Votar")}>
          <motion.span key={String(p.voted)} initial={{ y: p.voted ? 6 : -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>▲</motion.span>
          <span className="vote-n">{x.votes}</span>
        </motion.button>
      </div>
      <div className="detail-meta">
        {x.author_avatar ? <img src={x.author_avatar} alt="" /> : <i className="avatar-ph">{x.author_name[0]}</i>}
        <span>{x.author_name}</span>
        {x.official && <em className="tag">{t("oficial")}</em>}
        <span className="dot">·</span>
        <span>{x.game ?? t("General")}</span>
      </div>
      {x.description && <p className="detail-desc">{x.official ? t(x.description) : x.description}</p>}
      <div className="detail-nums">
        <span>{t("gamma")}{" "}<b>{x.settings.gamma.toFixed(2)}</b></span>
        <span>{t("contraste")}{" "}<b>{x.settings.contrast > 0 ? "+" : ""}{Math.round(x.settings.contrast)}</b></span>
        <span>{t("brillo")}{" "}<b>{x.settings.brightness > 0 ? "+" : ""}{Math.round(x.settings.brightness)}</b></span>
        <span>{t("negros")}{" "}<b>{Math.round(x.settings.blackLift)}%</b></span>
        <span>{t("temp")}{" "}<b>{Math.round(x.settings.temperature)}{t("K")}</b></span>
        {Math.abs(x.settings.vibrance - 50) > 0.5 && <span>{t("vibrance")}{" "}<b>{Math.round(x.settings.vibrance)}%</b></span>}
        {Math.abs(x.settings.exposure) > 0.005 && <span>{t("exposición")}{" "}<b>{x.settings.exposure.toFixed(2)}</b></span>}
        {x.settings.filter !== "none" && <span>{t("filtro")}{" "}<b>{x.settings.filter}</b></span>}
        <span>↓ <b>{x.downloads}</b></span>
      </div>

      <div className="detail-actions">
        <motion.button className="btn btn-primary" whileTap={{ scale: 0.97 }} onClick={p.onSave}>
          <Icon d={ICONS.plus} size={14} />
          {t("Guardar en mis presets")}</motion.button>
        {p.previewing ? (
          <motion.button className="btn" whileTap={{ scale: 0.97 }} onClick={p.onRestore}>{t("Volver a lo mío")}</motion.button>
        ) : (
          <motion.button className="btn" whileTap={{ scale: 0.97 }} onClick={p.onRetry}>{t("Probar de nuevo")}</motion.button>
        )}
        <motion.button
          className="btn"
          whileTap={{ scale: 0.97 }}
          title={t("Copiar código para compartir")}
          onClick={async () => {
            await navigator.clipboard.writeText(await encodeShare(x.name, withDefaults(x.settings)));
            toast(t("Código copiado"));
          }}
        >
          <Icon d={ICONS.paste} size={14} />
        </motion.button>
      </div>

      <div className="detail-foot">
        <AnimatePresence mode="popLayout" initial={false}>
          {confirm ? (
            <motion.div key="c" className="confirm" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={spring}>
              <span>{confirm === "delete" ? t("¿Borrar tu preset?") : t("¿Reportar este preset?")}</span>
              <button className="ghost-btn" onClick={() => setConfirm(null)}>{t("No")}</button>
              <button
                className="ghost-btn danger"
                onClick={async () => {
                  try {
                    if (confirm === "delete") { await remove(x.id, [x.shot_before, x.shot_after]); p.onRemoved(); }
                    else { await report(x.id, ""); p.onReported(); }
                  } catch (e) {
                    toast((e as Error).message, "warn");
                  }
                  setConfirm(null);
                }}
              >
                {t("Sí")}</button>
            </motion.div>
          ) : p.own ? (
            <motion.button key="d" className="ghost-btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirm("delete")}>
              <Icon d={ICONS.trash} size={12} /> {t("Borrar")}</motion.button>
          ) : !x.official ? (
            <motion.button key="r" className="ghost-btn" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirm("report")}>
              <Icon d={ICONS.flag} size={12} /> {t("Reportar")}</motion.button>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------- cuenta

function AccountRow({ account }: { account: Account }) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  if (account)
    return (
      <div className="acct">
        {account.avatar ? <img src={account.avatar} alt="" /> : <i className="avatar-ph">{account.name[0]}</i>}
        <span>{account.name}</span>
        <button className="ghost-btn" onClick={() => void signOut()}>{t("Salir")}</button>
      </div>
    );
  return (
    <motion.button
      className="btn discord"
      whileTap={{ scale: 0.97 }}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await signInWithDiscord();
          toast(t("Sesión iniciada"));
        } catch (e) {
          toast(String((e as Error).message ?? e), "warn");
        }
        setBusy(false);
      }}
    >
      {busy ? <span className="spinner" /> : <Icon d={ICONS.discord} size={15} />}
      {busy ? t("Esperando a Discord…") : t("Entrar con Discord")}
    </motion.button>
  );
}

// ---------------------------------------------------------------- publicar

function Publish({ account, onDone }: { account: Account; onDone: (p: CommunityPreset | null) => void }) {
  const { snap, eff, toast } = useApp();
  const opts = [{ value: "__now", label: t("Lo que tengo ahora") }, ...snap.config.presets.filter((p) => p.name !== "Normal").map((p) => ({ value: p.name, label: p.name }))];
  const [src, setSrc] = useState(snap.selectedPreset && snap.selectedPreset !== "Normal" ? snap.selectedPreset : "__now");
  const [name, setName] = useState(src === "__now" ? "" : src);
  const [game, setGame] = useState(snap.activeProfile ?? "");
  const [process, setProcess] = useState(snap.activeProfile ?? "");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<{ before: string; after: string } | null>(null);
  const [capturing, setCapturing] = useState<number | null>(null);

  const capture = async () => {
    for (let n = 3; n > 0; n--) {
      setCapturing(n);
      await new Promise((r) => setTimeout(r, 700));
    }
    setCapturing(null);
    try {
      setShots(await api.captureShots(withDefaults(settings), 3));
    } catch (e) {
      toast(String(e), "warn");
    }
  };
  const settings = src === "__now" ? eff : snap.config.presets.find((p) => p.name === src)?.settings ?? eff;

  return (
    <motion.form
      className="pub"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}
      transition={spring}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return toast(t("Ponele un nombre"), "warn");
        setBusy(true);
        try {
          onDone(await publish({ name, game, description: desc, settings, process: process.replace(/\.exe$/i, ""), shots }));
        } catch (err) {
          toast(t("No se pudo publicar: ") + (err as Error).message, "warn");
        }
        setBusy(false);
      }}
    >
      <div className="pub-head">
        <b>{t("Publicar")}</b>
        <button type="button" className="ghost-btn" onClick={() => onDone(null)}>{t("Cancelar")}</button>
      </div>
      <span className="pub-swatch" style={{ background: rampGradient(settings, null, 0, 14) }} />
      <label>{t("Qué preset")}</label>
      <Select value={src} options={opts} onChange={(v) => { setSrc(v); if (v !== "__now") setName(v); }} />
      <label>{t("Nombre")}</label>
      <div className="field"><input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Ej: Ver enemigos en Dust")} /></div>
      <label>{t("Juego")}</label>
      <div className="field"><input maxLength={40} value={game} onChange={(e) => setGame(e.target.value)} placeholder="Ej: CS2 (vacío = general)" /></div>
      <label>{t("Proceso del juego")}{" "}<span className="opt">{t("para sugerirlo cuando lo abran")}</span></label>
      <div className="field"><input maxLength={60} value={process} onChange={(e) => setProcess(e.target.value)} placeholder={t("Ej: cs2 (el .exe, sin la extensión)")} /></div>
      <label>{t("Captura antes / después")}{" "}<span className="opt">{t("opcional")}</span></label>
      {shots ? (
        <div className="pub-shots">
          <img src={`data:image/jpeg;base64,${shots.before}`} alt={t("Antes")} />
          <img src={`data:image/jpeg;base64,${shots.after}`} alt={t("Después")} />
          <button type="button" className="ghost-btn" onClick={() => setShots(null)}>{t("Quitar")}</button>
        </div>
      ) : (
        <motion.button type="button" className="btn" whileTap={{ scale: 0.97 }} onClick={() => void capture()} disabled={capturing != null}>
          <Icon d={ICONS.camera} size={14} />
          {capturing != null ? t("Pasá al juego… {s}", { s: capturing }) : t("Capturar pantalla")}
        </motion.button>
      )}
      <p className="pub-hint">{t("La ventana se esconde unos segundos: poné el juego adelante. Se captura tu monitor principal y se calcula cómo se ve con el preset.")}</p>
      <label>{t("Descripción")}</label>
      <div className="field area"><textarea maxLength={280} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t("Para qué sirve, en qué monitor lo probaste…")} /></div>
      {account ? (
        <motion.button type="submit" className="btn btn-primary" whileTap={{ scale: 0.97 }} disabled={busy}>
          {busy ? <span className="spinner dark" /> : <Icon d={ICONS.upload} size={14} />}
          {t("Publicar como")}{" "}{account.name}
        </motion.button>
      ) : (
        <p className="pub-note">{t("Para publicar, entrá con Discord arriba. Así cada preset tiene autor y se frena el spam.")}</p>
      )}
    </motion.form>
  );
}

/** Comparador antes/después: arrastrá la línea. */
function BeforeAfter({ before, after }: { before: string; after: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const at = (x: number) => {
    const r = box.current!.getBoundingClientRect();
    setPos(Math.min(Math.max(((x - r.left) / r.width) * 100, 0), 100));
  };
  return (
    <div
      ref={box}
      className="ba"
      onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); at(e.clientX); }}
      onPointerMove={(e) => e.buttons && at(e.clientX)}
    >
      <img src={after} alt={t("Con el preset")} draggable={false} />
      <img src={before} alt={t("Original")} draggable={false} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <i className="ba-line" style={{ left: `${pos}%` }} />
      <span className="ba-tag l">{t("Original")}</span>
      <span className="ba-tag r">{t("Con el preset")}</span>
    </div>
  );
}
