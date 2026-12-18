import { motion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { buildRamp, evalCurve, type ColorSettings, type CurveKey, type Pt } from "../api";
import { soft, spring } from "./bits";

const W = 600;
const H = 220;
const STEP = 4; // misma cantidad de puntos siempre: así el trazo se transforma suave

function path(values: number[]) {
  let d = "";
  for (let i = 0; i <= 256; i += STEP) {
    const k = Math.min(i, 255);
    d += `${i === 0 ? "M" : "L"}${((k / 255) * W).toFixed(1)} ${(H - values[k] * H).toFixed(1)} `;
  }
  return d.trim();
}

/** Curva de salida en vivo, por canal. Los canales se suman con "screen": juntos dan blanco. */
export function Curve({ s, nightK, dim }: { s: ColorSettings; nightK: number | null; dim: number }) {
  const { r, g, b, area } = useMemo(() => {
    const ramp = buildRamp(s, nightK, dim);
    const luma = ramp[0].map((_, i) => (ramp[0][i] + ramp[1][i] + ramp[2][i]) / 3);
    return { r: path(ramp[0]), g: path(ramp[1]), b: path(ramp[2]), area: path(luma) + ` L${W} ${H} L0 ${H} Z` };
  }, [s, nightK, dim]);

  return (
    <svg className="curve" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id="curve-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.10" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[1, 2, 3, 4, 5, 6, 7].map((k) => (
        <g key={k} className="curve-grid" data-major={k % 2 === 0 || undefined}>
          <line x1={(W * k) / 8} x2={(W * k) / 8} y1={0} y2={H} />
          <line x1={0} x2={W} y1={(H * k) / 8} y2={(H * k) / 8} />
        </g>
      ))}
      <line className="curve-id" x1={0} y1={H} x2={W} y2={0} />
      <motion.path d={area} animate={{ d: area }} transition={soft} fill="url(#curve-area)" />
      <g className="curve-lines">
        <motion.path d={r} animate={{ d: r }} transition={soft} stroke="#ff4d4d" />
        <motion.path d={g} animate={{ d: g }} transition={soft} stroke="#2fe07a" />
        <motion.path d={b} animate={{ d: b }} transition={soft} stroke="#3d8bff" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------- editor de curva

const ID: Pt[] = [[0, 0], [1, 1]];
const COLORS: Record<CurveKey, string> = { curve: "#ffffff", curveR: "#ff4d4d", curveG: "#2fe07a", curveB: "#3d8bff" };

/** Puntos arrastrables sobre el gráfico. Clic en vacío: punto nuevo. Doble clic en un punto: se borra. */
export function CurveEditor({ points, which, onChange }: { points: Pt[]; which: CurveKey; onChange: (p: Pt[]) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const pts = points.length >= 2 ? points : ID;

  const toPt = (e: { clientX: number; clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect();
    const c = (v: number) => Math.min(Math.max(v, 0), 1);
    return [c((e.clientX - r.left) / r.width), c(1 - (e.clientY - r.top) / r.height)];
  };

  const move = (i: number, p: Pt, list = pts) => {
    const next = list.map((q) => [...q] as Pt);
    const last = next.length - 1;
    const lo = i === 0 ? 0 : next[i - 1][0] + 0.02;
    const hi = i === last ? 1 : next[i + 1][0] - 0.02;
    next[i] = [i === 0 ? 0 : i === last ? 1 : Math.min(Math.max(p[0], lo), hi), p[1]];
    onChange(next);
  };

  const d = useMemo(() => {
    let s = "";
    for (let k = 0; k <= 64; k++) {
      const x = k / 64;
      s += `${k ? "L" : "M"}${(x * W).toFixed(1)} ${(H - evalCurve(pts, x) * H).toFixed(1)} `;
    }
    return s;
  }, [pts]);

  return (
    <div
      ref={box}
      className="curve-edit"
      style={{ ["--c" as string]: COLORS[which] }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const p = toPt(e);
        let i = pts.findIndex((q) => q[0] > p[0]);
        if (i <= 0) i = pts.length - 1;
        if (pts.length >= 17) return;
        const next = [...pts.slice(0, i), p, ...pts.slice(i)];
        box.current!.setPointerCapture(e.pointerId);
        setActive(i);
        onChange(next);
      }}
      onPointerMove={(e) => active != null && move(active, toPt(e))}
      onPointerUp={() => setActive(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <path d={d} />
      </svg>
      {pts.map(([x, y], i) => (
        <motion.span
          key={i}
          className="cpt"
          data-active={active === i || undefined}
          style={{ left: `${x * 100}%`, top: `${(1 - y) * 100}%` }}
          initial={{ scale: 0 }}
          animate={{ scale: active === i ? 1.35 : 1 }}
          transition={spring}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.button !== 0) return;
            box.current!.setPointerCapture(e.pointerId);
            setActive(i);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (i === 0 || i === pts.length - 1) return;
            onChange(pts.filter((_, k) => k !== i));
          }}
        />
      ))}
    </div>
  );
}
