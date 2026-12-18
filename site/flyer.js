// OpenGamma — el volante
const REPO = "Vguetz/OpenGamma";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── textos ES / EN ──────────────────────────────────────────────────────
const EN = {
  "nav.rules": "House rules",
  "nav.errata": "Errata",
  "hero.a": "See in the dark.",
  "hero.b": "Free.",
  "hero.note": "really, no Pro version",
  "hero.sub": "OpenGamma tunes your screen's gamma, brightness, contrast and vibrance while you play. For Windows 10 and 11.",
  "cta.dl": "Download for Windows",
  "cta.meta": "updates itself",
  "cta.code": "Read the code on GitHub",
  "demo.ask": "How many can you see?",
  "demo.slider": "Gamma",
  "demo.found": "in sight",
  "demo.cap": "Sample scene, photocopied. Drag the tape or pick a preset: the app does this in your game.",
  "p.normal": "Normal",
  "p.dark": "See in the dark",
  "p.comp": "Competitive",
  "what.h": "What's in it",
  "w1.b": "Per-game profiles.", "w1.t": "Open the game and its preset kicks in. Alt+Tab and your desktop is back.",
  "w2.b": "NVIDIA vibrance.", "w2.t": "The same one as the NVIDIA panel, per game. On AMD and Intel, software saturation.",
  "w3.b": "Shadows, highlights and curves.", "w3.t": "Lift the shadows without blowing out the sky.",
  "w4.b": "Community presets.", "w4.t": "Per game, with before and after shots. Try them before you save them.",
  "w5.b": "Hotkeys, mouse and Stream Deck.", "w5.t": "Switch presets without leaving the game.",
  "w6.b": "Blue light and filters.", "w6.t": "Scheduled night filter, black and white, and colorblind modes.",
  "w7.b": ".cube files.", "w7.t": "Export your preset so OBS shows what you see.",
  "w8.b": "Updates itself.", "w8.t": "When a new version ships, it tells you.",
  "what.app": "this is the app",
  "rules.h": "House rules",
  "r1": "It's free, with no Pro version and no trial period.",
  "r2": "You use it without creating any account.",
  "r3": "The code is on GitHub: anyone can check it.",
  "r4": "It doesn't touch your games: it uses Windows and NVIDIA features.",
  "r5": "When you quit, your screen goes back to how it was.",
  "r6": "If it helps, buy us a coffee.",
  "r6.a": "Donate on Ko-fi",
  "steps.h": "How to install",
  "s1": "Download the installer.",
  "s2": "If Windows warns you, click “More info”, then “Run anyway”.",
  "s3": "Pick a preset and get back to your match.",
  "err.h": "Errata",
  "e1": "The installer isn't paid-signed yet. That's why Windows shows “Windows protected your PC”.",
  "e2": "With HDR on, Windows ignores gamma. OpenGamma applies exposure, color and filters another way.",
  "e3": "Native vibrance is NVIDIA only. On AMD and Intel it uses software saturation.",
  "e4": "Every game has its rules. If a tournament bans image tweaks, respect it.",
  "tabs.note": "tear one off",
  "tab.a": "Download",
  "err.stamp": "Read first",
  "legal": "MIT license. Not affiliated with NVIDIA, AMD, Valve or any game.",
  "title": "OpenGamma — see in the dark, free",
};
const ES = {};
document.querySelectorAll("[data-i18n]").forEach((el) => (ES[el.dataset.i18n] = el.textContent));
ES["tab.a"] = "Descargar";
ES.title = document.title;

let lang = localStorage.getItem("og-lang") || ((navigator.language || "es").toLowerCase().startsWith("es") ? "es" : "en");

function setLang(l) {
  lang = l;
  const dict = l === "en" ? EN : ES;
  document.documentElement.lang = l;
  document.title = dict.title;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const v = dict[el.dataset.i18n];
    if (v != null) el.textContent = v;
  });
  document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l)));
  buildTabs();
  setVersion();
}
document.querySelectorAll(".lang button").forEach((b) =>
  b.addEventListener("click", () => {
    localStorage.setItem("og-lang", b.dataset.lang);
    setLang(b.dataset.lang);
  }),
);

// ── link directo al instalador ──────────────────────────────────────────
let installer = `https://github.com/${REPO}/releases/latest`;
let release = null;
function setVersion() {
  if (!release) return;
  const mb = release.size / 1048576;
  const size = lang === "es" ? mb.toFixed(1).replace(".", ",") : mb.toFixed(1);
  document.querySelectorAll(".ver").forEach((el) => (el.textContent = `${release.tag} · ${size} MB`));
}
fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((rel) => {
    const exe = rel.assets.find((a) => /setup\.exe$/i.test(a.name));
    if (!exe) return;
    installer = exe.browser_download_url;
    release = { tag: rel.tag_name, size: exe.size };
    document.querySelectorAll(".dl-link, .tab").forEach((a) => (a.href = installer));
    setVersion();
  })
  .catch(() => {});

// ── tiras para arrancar ─────────────────────────────────────────────────
const tabs = document.getElementById("tabs");
function buildTabs() {
  const label = (lang === "en" ? EN : ES)["tab.a"];
  tabs.innerHTML = "";
  for (let i = 0; i < 10; i++) {
    const a = document.createElement("a");
    a.className = "tab";
    a.href = installer;
    a.innerHTML = `<b>OpenGamma</b>${label}`;
    a.addEventListener("click", () => {
      if (reduce) return;
      a.classList.add("torn");
      setTimeout(() => a.classList.add("gone"), 900);
    });
    tabs.appendChild(a);
  }
}

// ── la captura: gamma de verdad con un filtro SVG ───────────────────────
const range = document.getElementById("g");
const funcs = ["fr", "fg", "fb"].map((id) => document.getElementById(id));
const marks = [...document.querySelectorAll(".mk")];
const presets = [...document.querySelectorAll(".ticks button")];
const rg = document.getElementById("rg");
const rf = document.getElementById("rf");
const THRESH = [1.55, 1.8, 2.05]; // a partir de qué gamma se distingue cada uno

function apply(g) {
  funcs.forEach((f) => f.setAttribute("exponent", (1 / g).toFixed(3)));
  rg.textContent = g.toFixed(2);
  let n = 0;
  marks.forEach((m, i) => {
    const on = g >= THRESH[i];
    m.classList.toggle("on", on);
    if (on) n++;
  });
  rf.textContent = `${n}/3`;
  presets.forEach((p) => p.setAttribute("aria-checked", String(Math.abs(Number(p.dataset.g) - g) < 0.02)));
}
range.addEventListener("input", () => apply(Number(range.value)));

let anim = 0;
function glide(to) {
  cancelAnimationFrame(anim);
  if (reduce) { range.value = to; apply(to); return; }
  const from = Number(range.value), t0 = performance.now(), dur = 700;
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - t, 4);
    const v = from + (to - from) * e;
    range.value = v;
    apply(v);
    if (t < 1) anim = requestAnimationFrame(step);
  };
  anim = requestAnimationFrame(step);
}
presets.forEach((p) => p.addEventListener("click", () => glide(Number(p.dataset.g))));

setLang(lang);
apply(1);
