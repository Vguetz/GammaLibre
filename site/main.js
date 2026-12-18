// OpenGamma — landing
const REPO = "Vguetz/OpenGamma";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── link directo al instalador de la última versión ─────────────────────
fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rel) => {
    const exe = rel.assets.find((a) => /setup\.exe$/i.test(a.name));
    if (!exe) return;
    document.querySelectorAll(".dl-link").forEach((a) => (a.href = exe.browser_download_url));
    const mb = (exe.size / 1048576).toFixed(1);
    document.getElementById("ver").textContent = `${rel.tag_name} · ${mb} MB`;
    document.querySelector(".meta").textContent = `${rel.tag_name} · ${mb} MB · se actualiza sola`;
  })
  .catch(() => {});

// ── aparecer al hacer scroll ────────────────────────────────────────────
const io = new IntersectionObserver(
  (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))),
  { rootMargin: "0px 0px -8% 0px" },
);
document.querySelectorAll(".reveal").forEach((el, i) => {
  el.style.transitionDelay = `${Math.min(i % 6, 5) * 60}ms`;
  io.observe(el);
});

// ── antes / después ─────────────────────────────────────────────────────
const cmp = document.getElementById("compare");
const handle = cmp.querySelector(".handle");
// el lado "con OpenGamma" es la misma escena con el preset aplicado
cmp.querySelector(".scene.after").innerHTML = cmp.querySelector(".scene svg").outerHTML;
const setX = (p) => {
  p = Math.max(0, Math.min(100, p));
  cmp.style.setProperty("--x", p + "%");
  handle.setAttribute("aria-valuenow", Math.round(p));
};
let dragging = false;
const fromEvent = (e) => {
  const r = cmp.getBoundingClientRect();
  setX(((e.clientX - r.left) / r.width) * 100);
};
cmp.addEventListener("pointerdown", (e) => {
  dragging = true;
  cmp.classList.remove("anim");
  cmp.classList.add("drag");
  cmp.setPointerCapture(e.pointerId);
  fromEvent(e);
});
cmp.addEventListener("pointermove", (e) => dragging && fromEvent(e));
const stop = () => { dragging = false; cmp.classList.remove("drag"); };
cmp.addEventListener("pointerup", stop);
cmp.addEventListener("pointercancel", stop);
handle.addEventListener("keydown", (e) => {
  const now = Number(handle.getAttribute("aria-valuenow"));
  if (e.key === "ArrowLeft") setX(now - 5);
  if (e.key === "ArrowRight") setX(now + 5);
});
// pequeña demostración al entrar en pantalla
if (!reduce) {
  setX(82);
  new IntersectionObserver((es, o) => {
    if (!es[0].isIntersecting) return;
    o.disconnect();
    setTimeout(() => { cmp.classList.add("anim"); setX(38); }, 500);
    setTimeout(() => { setX(50); setTimeout(() => cmp.classList.remove("anim"), 900); }, 1500);
  }, { threshold: 0.5 }).observe(cmp);
}

// ── curva animada ───────────────────────────────────────────────────────
// Misma idea que la app: cada preset es una curva por canal (entrada → salida).
const PRESETS = [
  { gamma: 1, bright: 0, contrast: 0, lift: 0, r: 1, g: 1, b: 1 },
  { gamma: 1.75, bright: 6, contrast: -6, lift: 6, r: 1, g: 1, b: 1 },
  { gamma: 1.35, bright: 4, contrast: 14, lift: 3, r: 0.98, g: 1, b: 1.04 },
  { gamma: 1.05, bright: 0, contrast: 4, lift: 0, r: 1.06, g: 0.97, b: 0.82 },
  { gamma: 0.9, bright: -4, contrast: 30, lift: 0, r: 1, g: 1, b: 1 },
];
const tone = (p, x) => {
  let y = Math.pow(x, 1 / p.gamma);
  y = (y - 0.5) * (1 + p.contrast / 100) + 0.5 + p.bright / 100;
  y = p.lift / 100 + y * (1 - p.lift / 100);
  return Math.max(0, Math.min(1, y));
};
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], t)]));

const cv = document.getElementById("curve");
const ctx = cv.getContext("2d");
const rampEl = document.getElementById("ramp");
const names = [...document.querySelectorAll("#presetNames li")];
let cur = { ...PRESETS[0] };
let from = cur, to = cur, t0 = 0, idx = 0, auto = true;
const DUR = 900;
const easeOut = (t) => 1 - Math.pow(1 - t, 4);

function fit() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const w = cv.clientWidth || 640;
  cv.width = w * dpr;
  cv.height = w * (440 / 640) * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function draw() {
  const w = cv.clientWidth || 640, h = w * (440 / 640);
  ctx.clearRect(0, 0, w, h);
  // grilla
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gx = Math.round((w * i) / 4) + 0.5, gy = Math.round((h * i) / 4) + 0.5;
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }
  ctx.setLineDash([2, 5]);
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w, 0); ctx.stroke();
  ctx.setLineDash([]);
  // canales
  const ch = [["r", "255,92,92"], ["g", "63,224,138"], ["b", "75,149,255"]];
  ctx.globalCompositeOperation = "lighter";
  for (const [k, col] of ch) {
    ctx.strokeStyle = `rgba(${col},0.95)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const x = i / 96, y = Math.min(1, tone(cur, x) * cur[k]);
      const px = x * w, py = h - y * (h - 2) - 1;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
  // rampa de salida
  const stops = [];
  for (let i = 0; i <= 12; i++) {
    const x = i / 12, y = tone(cur, x);
    const c = (m) => Math.round(Math.min(1, y * m) * 255);
    stops.push(`rgb(${c(cur.r)} ${c(cur.g)} ${c(cur.b)}) ${(x * 100).toFixed(1)}%`);
  }
  rampEl.style.background = `linear-gradient(90deg, ${stops.join(",")})`;
}
function go(i) {
  idx = i;
  from = { ...cur };
  to = PRESETS[i];
  t0 = performance.now();
  names.forEach((n, j) => n.classList.toggle("on", j === i));
  if (reduce) { cur = { ...to }; draw(); }
}
function frame(now) {
  const t = Math.max(0, Math.min(1, (now - t0) / DUR));
  cur = mix(from, to, easeOut(t));
  draw();
  requestAnimationFrame(frame);
}
fit();
addEventListener("resize", () => { fit(); draw(); });
names.forEach((n, i) => n.addEventListener("click", () => { auto = false; go(i); }));
go(1);
if (!reduce) requestAnimationFrame(frame); else draw();
setInterval(() => auto && go((idx + 1) % PRESETS.length), 2800);
