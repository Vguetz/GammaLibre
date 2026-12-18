// Prueba la conexión con Supabase y que las reglas de seguridad hagan lo que deben.
// Uso: node scripts/check-supabase.mjs <SUPABASE_URL> <PUBLISHABLE_KEY>
import { createClient } from "@supabase/supabase-js";

const [url, key] = process.argv.slice(2);
if (!url || !key) {
  console.error("Uso: node scripts/check-supabase.mjs <url> <publishable_key>");
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const ok = (msg) => console.log("  ✓ " + msg);
const bad = (msg) => { console.log("  ✗ " + msg); process.exitCode = 1; };

console.log("1. Leer presets sin sesión");
const { data: list, error: e1 } = await sb.from("presets").select("id,name,author_name,official,votes,downloads").order("created_at");
if (e1) bad(e1.message); else { ok(`${list.length} presets`); for (const p of list) console.log(`     · ${p.name} — ${p.author_name}`); }

console.log("2. Publicar sin sesión (debe fallar)");
const { error: e2 } = await sb.from("presets").insert({ name: "spam", settings: {} });
e2 ? ok("rechazado: " + e2.message) : bad("¡se pudo publicar sin sesión!");

console.log("3. Sesión anónima");
const { data: anon, error: e3 } = await sb.auth.signInAnonymously();
if (e3) { bad(e3.message); process.exit(1); }
ok("usuario anónimo " + anon.user.id.slice(0, 8));

const target = list?.[0];
console.log("4. Votar y contar descarga");
const { error: e4 } = await sb.from("preset_votes").insert({ preset_id: target.id });
e4 ? bad(e4.message) : ok("voto guardado");
const { error: e4b } = await sb.from("preset_votes").insert({ preset_id: target.id });
e4b ? ok("segundo voto rechazado (uno por persona)") : bad("se pudo votar dos veces");
const { error: e5 } = await sb.rpc("record_download", { p_preset: target.id });
e5 ? bad(e5.message) : ok("descarga contada");
await sb.rpc("record_download", { p_preset: target.id });
const { data: after } = await sb.from("presets").select("votes,downloads").eq("id", target.id).single();
after.votes === target.votes + 1 && after.downloads === target.downloads + 1
  ? ok(`contadores: ${after.votes} voto, ${after.downloads} descarga (la repetida no suma)`)
  : bad(`contadores raros: ${JSON.stringify(after)}`);

console.log("5. Cosas que un anónimo no puede hacer");
const { error: e6 } = await sb.from("presets").insert({ name: "spam", settings: target && { gamma: 1, brightness: 0, contrast: 0, blackLift: 0, temperature: 6500, red: 100, green: 100, blue: 100 } });
e6 ? ok("publicar como anónimo: rechazado") : bad("un anónimo pudo publicar");
const { data: upd } = await sb.from("presets").update({ name: "hackeado" }).eq("id", target.id).select();
!upd?.length ? ok("editar un preset ajeno: rechazado") : bad("pudo editar un preset ajeno");
const { error: e8 } = await sb.from("presets").update({ votes: 9999 }).eq("id", target.id);
e8 ? ok("tocar los contadores: rechazado") : bad("pudo cambiar los votos a mano");

console.log("6. Limpiar la prueba");
const { error: e9 } = await sb.from("preset_votes").delete().eq("preset_id", target.id);
e9 ? bad(e9.message) : ok("voto de prueba borrado");
