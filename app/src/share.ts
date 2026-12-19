import { t } from "./i18n";
// Códigos para compartir presets: "OG1-" + JSON comprimido (deflate) en base64url. Sin servidor.
import { DEFAULTS, withDefaults, type ColorSettings } from "./api";

const PREFIX = "OG1-";

function b64url(bytes: Uint8Array) {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function unb64url(s: string) {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function pipe(data: Uint8Array, t: CompressionStream | DecompressionStream) {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Sólo los valores que cambian respecto de lo normal, redondeados: códigos cortos. */
function compact(s: ColorSettings) {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(DEFAULTS) as (keyof ColorSettings)[]) {
    const v = s[k];
    const d = DEFAULTS[k];
    if (typeof v === "number") {
      const r = Math.round(v * 100) / 100;
      if (Math.abs(r - (d as number)) > 1e-6) out[k] = r;
    } else if (Array.isArray(v)) {
      if (v.length) out[k] = v.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]);
    } else if (v !== d) out[k] = v;
  }
  return out;
}

export async function encodeShare(name: string, s: ColorSettings) {
  const json = JSON.stringify({ n: name, s: compact(s) });
  const z = await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw"));
  return PREFIX + b64url(z);
}

export async function decodeShare(code: string): Promise<{ name: string; settings: ColorSettings }> {
  const raw = code.trim().replace(/\s+/g, "");
  const at = raw.indexOf(PREFIX);
  if (at < 0) throw new Error(t("El código tiene que empezar con OG1-"));
  const bytes = await pipe(unb64url(raw.slice(at + PREFIX.length)), new DecompressionStream("deflate-raw")).catch(() => {
    throw new Error(t("El código está incompleto o mal copiado"));
  });
  const obj = JSON.parse(new TextDecoder().decode(bytes)) as { n?: string; s?: Partial<ColorSettings> };
  const s = withDefaults(obj.s ?? {});
  // límites de seguridad: nada que deje la pantalla en negro
  const c = (v: number, a: number, b: number) => Math.min(Math.max(Number(v) || 0, a), b);
  s.gamma = c(s.gamma, 0.3, 3); s.brightness = c(s.brightness, -50, 50); s.contrast = c(s.contrast, -50, 50);
  s.blackLift = c(s.blackLift, 0, 30); s.temperature = c(s.temperature, 1000, 10000);
  s.red = c(s.red, 50, 150); s.green = c(s.green, 50, 150); s.blue = c(s.blue, 50, 150);
  s.vibrance = c(s.vibrance, 0, 100); s.exposure = c(s.exposure, -2, 2); s.shadows = c(s.shadows, -100, 100);
  s.highlights = c(s.highlights, -100, 100); s.tint = c(s.tint, -50, 50); s.filterStrength = c(s.filterStrength, 0, 100);
  if (!["none", "gray", "protan", "deutan", "tritan"].includes(s.filter)) s.filter = "none";
  for (const k of ["curve", "curveR", "curveG", "curveB"] as const) {
    const pts = (Array.isArray(s[k]) ? s[k].slice(0, 17) : []).map(([x, y]) => [c(x, 0, 1), c(y, 0, 1)] as [number, number]);
    pts.sort((a, b) => a[0] - b[0]);
    // una curva que deja todo casi negro no se acepta
    s[k] = pts.length >= 2 && Math.max(...pts.map((p) => p[1])) >= 0.3 ? pts : [];
  }
  return { name: (obj.n ?? t("Preset compartido")).slice(0, 40), settings: s };
}
