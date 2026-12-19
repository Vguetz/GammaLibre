import { t } from "./i18n";
import { invoke } from "@tauri-apps/api/core";
import type { User } from "@supabase/supabase-js";
import { DEFAULTS, type ColorSettings } from "./api";
import { supabase } from "./supabase";

export type CommunityPreset = {
  id: string;
  author_id: string | null;
  author_name: string;
  author_avatar: string | null;
  name: string;
  game: string | null;
  description: string | null;
  settings: ColorSettings;
  official: boolean;
  votes: number;
  downloads: number;
  created_at: string;
  process: string | null;
  shot_before: string | null;
  shot_after: string | null;
};

export type Sort = "top" | "new" | "downloads";

const COLUMNS = "id,author_id,author_name,author_avatar,name,game,description,settings,official,votes,downloads,created_at,process,shot_before,shot_after";

/** Los presets viejos de la galería no traen los valores nuevos: se completan con los normales. */
const withDefaults = (p: CommunityPreset): CommunityPreset => ({ ...p, settings: { ...DEFAULTS, ...p.settings } });

/** Valores redondeados; lo que está en su valor normal no se manda. */
export function cleanSettings(s: ColorSettings): Partial<ColorSettings> {
  const r = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const out: Record<string, unknown> = {
    gamma: r(s.gamma), brightness: r(s.brightness, 1), contrast: r(s.contrast, 1), blackLift: r(s.blackLift, 1),
    temperature: Math.round(s.temperature), red: r(s.red, 1), green: r(s.green, 1), blue: r(s.blue, 1),
  };
  const opt: (keyof ColorSettings)[] = ["vibrance", "exposure", "shadows", "highlights", "tint", "filterStrength"];
  for (const k of opt) if (Math.abs((s[k] as number) - (DEFAULTS[k] as number)) > 0.005) out[k] = r(s[k] as number, 2);
  if (s.filter !== "none") out.filter = s.filter;
  for (const k of ["curve", "curveR", "curveG", "curveB"] as const)
    if (s[k]?.length) out[k] = s[k].slice(0, 17).map(([x, y]) => [r(x, 3), r(y, 3)]);
  return out as Partial<ColorSettings>;
}

/** URL pública de una captura. */
export const shotUrl = (path: string | null) =>
  path ? supabase.storage.from("preset-shots").getPublicUrl(path).data.publicUrl : null;

/** Presets de la comunidad para un juego (por nombre del proceso, p. ej. "cs2"). */
export async function countForProcess(process: string) {
  const { count, error } = await supabase
    .from("presets")
    .select("id", { count: "exact", head: true })
    .ilike("process", process.replace(/[%_]/g, ""));
  if (error) return 0;
  return count ?? 0;
}

export async function listPresets(sort: Sort, search: string): Promise<CommunityPreset[]> {
  let q = supabase.from("presets").select(COLUMNS).limit(120);
  const term = search.trim().replace(/[%,()*]/g, " ").trim();
  if (term) q = q.or(`name.ilike.%${term}%,game.ilike.%${term}%,author_name.ilike.%${term}%`);
  if (sort === "top") q = q.order("votes", { ascending: false }).order("created_at", { ascending: false });
  else if (sort === "downloads") q = q.order("downloads", { ascending: false }).order("created_at", { ascending: false });
  else q = q.order("created_at", { ascending: false });
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data as CommunityPreset[]).map(withDefaults);
}

/** Votar y contar descargas necesita una sesión; si no hay, se crea una anónima sin pedir nada. */
async function ensureSession(): Promise<User> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user;
  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error || !anon.user) throw new Error(error?.message ?? t("No se pudo crear la sesión"));
  return anon.user;
}

export async function myVotes(): Promise<Set<string>> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return new Set();
  const { data } = await supabase.from("preset_votes").select("preset_id").eq("user_id", s.session.user.id);
  return new Set((data ?? []).map((v) => v.preset_id as string));
}

export async function vote(id: string, on: boolean) {
  const user = await ensureSession();
  const { error } = on
    ? await supabase.from("preset_votes").insert({ preset_id: id })
    : await supabase.from("preset_votes").delete().eq("preset_id", id).eq("user_id", user.id);
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function recordDownload(id: string) {
  await ensureSession();
  await supabase.rpc("record_download", { p_preset: id });
}

export async function report(id: string, reason: string) {
  await ensureSession();
  const { error } = await supabase.from("preset_reports").insert({ preset_id: id, reason: reason || null });
  if (error && error.code !== "23505") throw new Error(error.message);
}

function b64ToBytes(b64: string) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

/** Sube las capturas a la carpeta del usuario. Devuelve las rutas. */
async function uploadShots(shots: { before: string; after: string }) {
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) throw new Error(t("Iniciá sesión con Discord para subir capturas"));
  const stamp = Date.now().toString(36);
  const paths = { before: `${uid}/${stamp}-antes.jpg`, after: `${uid}/${stamp}-despues.jpg` };
  for (const k of ["before", "after"] as const) {
    const { error } = await supabase.storage
      .from("preset-shots")
      .upload(paths[k], b64ToBytes(shots[k]), { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(t("No se pudo subir la captura: ") + error.message);
  }
  return paths;
}

export async function publish(p: {
  name: string; game: string; description: string; settings: ColorSettings; process?: string | null;
  shots?: { before: string; after: string } | null;
}) {
  const paths = p.shots ? await uploadShots(p.shots) : null;
  const { data, error } = await supabase
    .from("presets")
    .insert({
      name: p.name.trim(), game: p.game.trim() || null, description: p.description.trim() || null, settings: cleanSettings(p.settings),
      process: p.process?.trim() || null, shot_before: paths?.before ?? null, shot_after: paths?.after ?? null,
    })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return withDefaults(data as CommunityPreset);
}

export async function remove(id: string, shots?: (string | null)[]) {
  const files = (shots ?? []).filter((x): x is string => !!x);
  if (files.length) await supabase.storage.from("preset-shots").remove(files);
  const { error } = await supabase.from("presets").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- cuenta (Discord)

export type Account = { id: string; name: string; avatar: string | null } | null;

export function accountOf(user: User | null | undefined): Account {
  if (!user || user.is_anonymous) return null;
  const m = user.user_metadata ?? {};
  return {
    id: user.id,
    name: m.custom_claims?.global_name ?? m.full_name ?? m.name ?? m.user_name ?? t("Vos"),
    avatar: m.avatar_url ?? null,
  };
}

const REDIRECT = "http://127.0.0.1:54329/callback";

/** Abre Discord en el navegador; la app recibe la respuesta en el puerto local y arma la sesión. */
export async function signInWithDiscord() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true, scopes: "identify" },
  });
  if (error || !data.url) throw new Error(error?.message ?? t("No se pudo iniciar el login"));
  const code = await invoke<string>("oauth_signin", {
    url: data.url,
    texts: [t("Listo"), t("Ya podés volver a GammaLibre."), t("No se pudo iniciar sesión"), t("Volvé a GammaLibre y probá de nuevo.")],
  });
  const { error: e2 } = await supabase.auth.exchangeCodeForSession(code);
  if (e2) throw new Error(e2.message);
}

export async function signOut() {
  await supabase.auth.signOut();
}

// ---------------------------------------------------------------- configuración en la nube

export type CloudData = { presets: unknown; profiles: unknown; hotkeys: unknown; savedAt: string };

export async function cloudSave(data: Omit<CloudData, "savedAt">) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user || u.user.is_anonymous) throw new Error(t("Iniciá sesión con Discord para guardar en la nube"));
  const payload = { ...data, savedAt: new Date().toISOString() };
  const { error } = await supabase.from("user_configs").upsert({ user_id: u.user.id, data: payload });
  if (error) throw new Error(error.message);
  return payload.savedAt;
}

export async function cloudLoad(): Promise<CloudData | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user || u.user.is_anonymous) throw new Error(t("Iniciá sesión con Discord"));
  const { data, error } = await supabase.from("user_configs").select("data").eq("user_id", u.user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.data as CloudData) ?? null;
}
