import { t } from "../i18n";
import { AnimatePresence, animate, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";

// Mismos resortes que Nido
export const spring = { type: "spring", stiffness: 520, damping: 38, mass: 0.8 } as const;
export const soft = { type: "spring", stiffness: 300, damping: 30 } as const;
export const pop = { type: "spring", bounce: 0.32, duration: 0.5 } as const;

// ---------------------------------------------------------------- íconos (trazo fino, como Nido)

export const ICONS = {
  paste: "M9 4h6v3H9z M8 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H16",
  download: "M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 19.5h14",
  monitor2: "M4 5h16v11H4z M9 20h6 M12 16v4",
  cloud: "M7 18.5a4.5 4.5 0 0 1-.5-8.97A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9.5Z",
  camera: "M4 8h3l2-2.5h6L17 8h3v11H4z M12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  color: "M12 3a9 9 0 1 0 0 18V3Z M12 3a9 9 0 0 1 0 18",
  moon: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
  game: "M7 9v4 M5 11h4 M15.5 10.5h.01 M17.5 12.5h.01 M7.5 6h9a4.5 4.5 0 0 1 4.4 5.4l-.9 4.4a2.5 2.5 0 0 1-4.3 1.2L14 15h-4l-1.7 2a2.5 2.5 0 0 1-4.3-1.2l-.9-4.4A4.5 4.5 0 0 1 7.5 6Z",
  keys: "M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9Z M7 10h.01 M11 10h.01 M15 10h.01 M8 14h8",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z",
  heart: "M19.5 12.6 12 20l-7.5-7.4A4.9 4.9 0 0 1 12 6.1a4.9 4.9 0 0 1 7.5 6.5Z",
  plus: "M12 5v14 M5 12h14",
  close: "M6 6l12 12 M18 6 6 18",
  min: "M5 12h14",
  max: "M6.5 6.5h11v11h-11z",
  folder: "M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z",
  reset: "M4 12a8 8 0 1 0 2.4-5.7L4 8.5 M4 4v4.5h4.5",
  eye: "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  warn: "M12 9v4 M12 17h.01 M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.5h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  lock: "M7 11V8a5 5 0 0 1 9.6-2 M5.5 11h13a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-6A1.5 1.5 0 0 1 5.5 11Z",
  check: "M5 12.5 10 17.5 19 7",
  chevron: "M7 10l5 5 5-5",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20 20l-4-4",
  upload: "M12 16V4 M7 9l5-5 5 5 M5 20h14",
  trash: "M4 7h16 M10 11v6 M14 11v6 M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12 M9 7V4h6v3",
  flag: "M5 21V4 M5 4h11l-2 4 2 4H5",
  community: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M2.5 19a5.5 5.5 0 0 1 11 0 M10.5 19a5.5 5.5 0 0 1 11 0",
  discord: "M8.5 7.5c2.3-.7 4.7-.7 7 0 M8 16.5c2.6.9 5.4.9 8 0 M7 6.5 5 8c-1.3 2.6-1.8 5.2-1.5 8.5 1.3 1.2 2.8 2 4.5 2.5l1-2 M17 6.5 19 8c1.3 2.6 1.8 5.2 1.5 8.5-1.3 1.2-2.8 2-4.5 2.5l-1-2 M9.5 13.2h.01 M14.5 13.2h.01",
  panel: "M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13Z M9 4v3.5a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1V4",
  monitor: "M3 5.5A1.5 1.5 0 0 1 4.5 4h15A1.5 1.5 0 0 1 21 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-10Z M8 21h8 M12 17v4",
};

export function Icon({ d, size = 16, className }: { d: string; size?: number; className?: string }) {
  return (
    <svg className={"icon " + (className ?? "")} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Kbd({ k }: { k: string }) {
  return <kbd>{k}</kbd>;
}

// ---------------------------------------------------------------- slider

type SliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  def: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
  /** se llena desde el valor normal (centro) hacia los costados */
  bipolar?: boolean;
  /** pista pintada (ej. calidez): reemplaza al relleno */
  track?: string;
  step?: number;
  /** color del relleno (canales R/G/B) */
  tint?: string;
};

export function Slider(p: SliderProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(false);
  const glide = useRef<ReturnType<typeof animate> | null>(null);
  const span = p.max - p.min;
  const pct = Math.min(Math.max((p.value - p.min) / span, 0), 1);
  const origin = p.bipolar ? (p.def - p.min) / span : 0;
  const from = Math.min(pct, origin);
  const to = Math.max(pct, origin);
  const atDefault = Math.abs(p.value - p.def) < span / 400;

  const set = (v: number) => {
    const step = p.step ?? 0;
    let x = Math.min(Math.max(v, p.min), p.max);
    if (step) x = Math.round(x / step) * step;
    p.onChange(x);
  };
  const fromPointer = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    set(p.min + ((clientX - r.left) / r.width) * span);
  };
  const glideTo = (target: number) => {
    glide.current?.stop();
    glide.current = animate(p.value, target, { ...soft, onUpdate: (v) => p.onChange(v) });
  };

  return (
    <div className="sl" data-drag={drag || undefined} style={p.tint ? ({ ["--fill" as string]: p.tint } as CSSProperties) : undefined}>
      <div className="sl-head">
        <span className="sl-label">{p.label}</span>
        <AnimatePresence initial={false}>
          {!atDefault && (
            <motion.button
              className="sl-reset"
              title={t("Volver al valor normal")}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={spring}
              onClick={() => glideTo(p.def)}
            >
              <Icon d={ICONS.reset} size={10} />
            </motion.button>
          )}
        </AnimatePresence>
        <span className="sl-val" data-changed={!atDefault || undefined}>{p.format(p.value)}</span>
      </div>
      <div
        ref={ref}
        className="sl-track"
        role="slider"
        tabIndex={0}
        aria-label={p.label}
        aria-valuemin={p.min}
        aria-valuemax={p.max}
        aria-valuenow={Math.round(p.value * 100) / 100}
        aria-valuetext={p.format(p.value)}
        onPointerDown={(e) => {
          glide.current?.stop();
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          setDrag(true);
          fromPointer(e.clientX);
        }}
        onPointerMove={(e) => drag && fromPointer(e.clientX)}
        onPointerUp={() => setDrag(false)}
        onPointerCancel={() => setDrag(false)}
        onDoubleClick={() => glideTo(p.def)}
        onKeyDown={(e) => {
          const step = (p.step || span / 100) * (e.shiftKey ? 10 : 1);
          if (e.key === "ArrowRight" || e.key === "ArrowUp") set(p.value + step);
          else if (e.key === "ArrowLeft" || e.key === "ArrowDown") set(p.value - step);
          else if (e.key === "Home") set(p.min);
          else if (e.key === "End") set(p.max);
          else if (e.key === "Backspace" || e.key === "Delete") glideTo(p.def);
          else return;
          e.preventDefault();
        }}
      >
        <div className="sl-ticks" />
        <div className="sl-rail" style={p.track ? { background: p.track } : undefined} data-track={p.track ? "" : undefined} />
        {!p.track && <div className="sl-fill" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />}
        {p.bipolar && <i className="sl-zero" style={{ left: `${origin * 100}%` }} />}
        <motion.div
          className="sl-thumb"
          style={{ left: `${pct * 100}%`, x: "-50%", y: "-50%" }}
          animate={{ scaleY: drag ? 1.25 : 1, scaleX: drag ? 1.5 : 1 }}
          transition={spring}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- interruptor (fila completa, como en Nido)

export function Toggle({ on, onChange, title, desc, lead }: {
  on: boolean; onChange: (v: boolean) => void; title: string; desc?: string; lead?: ReactNode;
}) {
  return (
    <button className="toggle" data-on={on} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      {lead}
      <div>
        <b>{title}</b>
        {desc && <span>{desc}</span>}
      </div>
      <span className="switch">
        <motion.i layout transition={spring} />
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- control segmentado con píldora que se desliza

export function Seg<T extends string | null>({ value, options, onChange, small }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; small?: boolean;
}) {
  const id = useId();
  return (
    <div className={"seg" + (small ? " seg-sm" : "")} role="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={String(o.value)} data-on={on} role="radio" aria-checked={on} onClick={() => onChange(o.value)}>
            {on && <motion.i layoutId={id + "pill"} className="seg-pill" transition={spring} />}
            <span>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- menú desplegable

export function Select({ value, options, onChange, placeholder }: {
  value: string; options: { value: string; label: string }[]; onChange: (v: string) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  const current = options.find((o) => o.value === value);
  return (
    <div className="select" ref={box} data-open={open}>
      <button className="select-btn" onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}>
        <span>{current?.label ?? placeholder ?? t("Elegir")}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={spring} className="select-chev">
          <Icon d={ICONS.chevron} size={14} />
        </motion.span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="menu"
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={spring}
            onMouseLeave={() => setHover(null)}
          >
            {options.map((o) => (
              <button
                key={o.value}
                className="menu-item"
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setHover(o.value)}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {hover === o.value && <motion.i layoutId={id + "hl"} className="menu-hl" transition={{ type: "spring", bounce: 0, visualDuration: 0.14 }} />}
                <span>{o.label}</span>
                {o.value === value && <Icon d={ICONS.check} size={14} className="menu-check" />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
