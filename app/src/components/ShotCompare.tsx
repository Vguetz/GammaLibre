import { useEffect, useMemo, useRef, useState } from "react";
import { api, latest, withDefaults, type ColorSettings } from "../api";
import { t } from "../i18n";

const N = 33; // lado de la tabla de color que manda Rust (capture::LUT_N)
const MAX_W = 1280; // ancho de trabajo: alcanza para el visor y recalcula rápido

/** Aplica la tabla de color (interpolación trilineal) a una imagen. */
function applyLut(src: Uint8ClampedArray, out: Uint8ClampedArray, lut: Uint8Array) {
  const S = (N - 1) / 255;
  const N2 = N * N;
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] * S, g = src[i + 1] * S, b = src[i + 2] * S;
    const r0 = r | 0, g0 = g | 0, b0 = b | 0;
    const r1 = r0 < N - 1 ? r0 + 1 : r0, g1 = g0 < N - 1 ? g0 + 1 : g0, b1 = b0 < N - 1 ? b0 + 1 : b0;
    const fr = r - r0, fg = g - g0, fb = b - b0;
    const c000 = (r0 + g0 * N + b0 * N2) * 3, c100 = (r1 + g0 * N + b0 * N2) * 3;
    const c010 = (r0 + g1 * N + b0 * N2) * 3, c110 = (r1 + g1 * N + b0 * N2) * 3;
    const c001 = (r0 + g0 * N + b1 * N2) * 3, c101 = (r1 + g0 * N + b1 * N2) * 3;
    const c011 = (r0 + g1 * N + b1 * N2) * 3, c111 = (r1 + g1 * N + b1 * N2) * 3;
    for (let ch = 0; ch < 3; ch++) {
      const x00 = lut[c000 + ch] + (lut[c100 + ch] - lut[c000 + ch]) * fr;
      const x10 = lut[c010 + ch] + (lut[c110 + ch] - lut[c010 + ch]) * fr;
      const x01 = lut[c001 + ch] + (lut[c101 + ch] - lut[c001 + ch]) * fr;
      const x11 = lut[c011 + ch] + (lut[c111 + ch] - lut[c011 + ch]) * fr;
      const y0 = x00 + (x10 - x00) * fg;
      const y1 = x01 + (x11 - x01) * fg;
      out[i + ch] = y0 + (y1 - y0) * fb;
    }
    out[i + 3] = 255;
  }
}

/**
 * Captura del juego partida al medio: a la izquierda el original, a la derecha con tus ajustes.
 * La línea se arrastra; el lado derecho se recalcula en vivo cuando movés los controles.
 */
export function ShotCompare({ src, s, holding }: { src: string; s: ColorSettings; holding: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const base = useRef<ImageData | null>(null);
  const [ready, setReady] = useState(false);
  const [split, setSplit] = useState(0.5);
  const url = `data:image/jpeg;base64,${src}`;

  // Cargar la captura una vez, a tamaño de trabajo
  useEffect(() => {
    setReady(false);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, MAX_W / img.width);
      const w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = canvas.current;
      if (!c) return;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, w, h);
      base.current = ctx.getImageData(0, 0, w, h);
      setReady(true);
    };
    img.src = url;
  }, [url]);

  // Recalcular el lado derecho: sólo la última petición cuenta
  const render = useMemo(
    () =>
      latest(async (v: ColorSettings) => {
        const src = base.current, c = canvas.current;
        if (!src || !c) return;
        const lut = new Uint8Array(await api.colorLut(withDefaults(v)));
        const out = new ImageData(src.width, src.height);
        applyLut(src.data, out.data, lut);
        c.getContext("2d")!.putImageData(out, 0, 0);
      }),
    [],
  );
  useEffect(() => {
    if (ready) render(s);
  }, [ready, s, render]);

  const drag = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    setSplit(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  };

  return (
    <div
      className="shot"
      ref={box}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }}
      onPointerMove={(e) => e.buttons === 1 && drag(e)}
    >
      <img className="shot-img" src={url} alt="" draggable={false} />
      <canvas
        className="shot-img shot-after"
        ref={canvas}
        data-hidden={holding || !ready || undefined}
        style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}
      />
      <div className="shot-divider" style={{ left: `${split * 100}%` }} data-hidden={holding || undefined}>
        <i />
      </div>
      <span className="shot-tag shot-tag-l">{t("Original")}</span>
      {!holding && <span className="shot-tag shot-tag-r">{t("Con tus ajustes")}</span>}
    </div>
  );
}
