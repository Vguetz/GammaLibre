-- Galería v2: presets con los ajustes nuevos (vibrance, exposición, curvas, filtros),
-- capturas antes/después, juego por proceso (para sugerencias) y configuración en la nube.

-- ---------------------------------------------------------------- validación de valores

create or replace function public.og_valid_curve(c jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select c is null or (
    jsonb_typeof(c) = 'array'
    and jsonb_array_length(c) <= 17
    and not exists (
      select 1 from jsonb_array_elements(c) p
      where jsonb_typeof(p) <> 'array'
         or jsonb_array_length(p) <> 2
         or jsonb_typeof(p->0) <> 'number' or jsonb_typeof(p->1) <> 'number'
         or (p->>0)::numeric not between 0 and 1
         or (p->>1)::numeric not between 0 and 1
    )
  );
$$;

-- Los 8 valores de siempre son obligatorios; los nuevos son opcionales. Mismos rangos que la app.
create or replace function public.og_valid_settings(s jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(s) = 'object'
    and not exists (
      select 1 from jsonb_object_keys(s) k
      where k not in ('gamma','brightness','contrast','blackLift','temperature','red','green','blue',
                      'vibrance','exposure','shadows','highlights','tint',
                      'curve','curveR','curveG','curveB','filter','filterStrength')
    )
    and jsonb_typeof(s->'gamma') = 'number'       and (s->>'gamma')::numeric       between 0.3  and 3
    and jsonb_typeof(s->'brightness') = 'number'  and (s->>'brightness')::numeric  between -50  and 50
    and jsonb_typeof(s->'contrast') = 'number'    and (s->>'contrast')::numeric    between -50  and 50
    and jsonb_typeof(s->'blackLift') = 'number'   and (s->>'blackLift')::numeric   between 0    and 30
    and jsonb_typeof(s->'temperature') = 'number' and (s->>'temperature')::numeric between 1000 and 10000
    and jsonb_typeof(s->'red') = 'number'         and (s->>'red')::numeric         between 50   and 150
    and jsonb_typeof(s->'green') = 'number'       and (s->>'green')::numeric       between 50   and 150
    and jsonb_typeof(s->'blue') = 'number'        and (s->>'blue')::numeric        between 50   and 150
    and (s->'vibrance' is null       or (jsonb_typeof(s->'vibrance') = 'number'       and (s->>'vibrance')::numeric       between 0    and 100))
    and (s->'exposure' is null       or (jsonb_typeof(s->'exposure') = 'number'       and (s->>'exposure')::numeric       between -2   and 2))
    and (s->'shadows' is null        or (jsonb_typeof(s->'shadows') = 'number'        and (s->>'shadows')::numeric        between -100 and 100))
    and (s->'highlights' is null     or (jsonb_typeof(s->'highlights') = 'number'     and (s->>'highlights')::numeric     between -100 and 100))
    and (s->'tint' is null           or (jsonb_typeof(s->'tint') = 'number'           and (s->>'tint')::numeric           between -50  and 50))
    and (s->'filterStrength' is null or (jsonb_typeof(s->'filterStrength') = 'number' and (s->>'filterStrength')::numeric between 0    and 100))
    and (s->'filter' is null         or s->>'filter' in ('none','gray','protan','deutan','tritan'))
    and public.og_valid_curve(s->'curve')  and public.og_valid_curve(s->'curveR')
    and public.og_valid_curve(s->'curveG') and public.og_valid_curve(s->'curveB');
$$;

-- ---------------------------------------------------------------- presets: proceso del juego y capturas

alter table public.presets
  add column process    text check (process is null or process ~ '^[A-Za-z0-9 ._()+-]{1,60}$'),
  add column shot_before text check (shot_before is null or shot_before ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.jpg$'),
  add column shot_after  text check (shot_after  is null or shot_after  ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.jpg$');

create index presets_process_idx on public.presets (lower(process)) where not hidden;

grant insert (process, shot_before, shot_after) on public.presets to authenticated;
grant update (process, shot_before, shot_after) on public.presets to authenticated;

-- ---------------------------------------------------------------- capturas (Storage)

-- Lectura pública (para mostrarlas en la galería). Sólo JPEG, hasta 700 KB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('preset-shots', 'preset-shots', true, 716800, array['image/jpeg'])
on conflict (id) do nothing;

-- Subir y borrar: sólo cuentas reales, y sólo dentro de su propia carpeta "<id de usuario>/".
create policy "preset shots: subir a mi carpeta"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'preset-shots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
);

create policy "preset shots: borrar lo mío"
on storage.objects for delete to authenticated
using (
  bucket_id = 'preset-shots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- ---------------------------------------------------------------- configuración en la nube

-- Presets, perfiles de juego y atajos de cada usuario (sólo cuentas reales). Una fila por persona.
create table public.user_configs (
  user_id    uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 262144),
  updated_at timestamptz not null default now()
);

alter table public.user_configs enable row level security;

create policy "user configs: ver lo mío" on public.user_configs
for select to authenticated using (user_id = (select auth.uid()));

create policy "user configs: crear lo mío" on public.user_configs
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
);

create policy "user configs: actualizar lo mío" on public.user_configs
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "user configs: borrar lo mío" on public.user_configs
for delete to authenticated using (user_id = (select auth.uid()));

create or replace function public.og_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function public.og_touch_updated_at() from public, anon, authenticated;

create trigger user_configs_touch before update on public.user_configs
for each row execute function public.og_touch_updated_at();

revoke all on public.user_configs from anon;
grant select, delete on public.user_configs to authenticated;
grant insert (user_id, data) on public.user_configs to authenticated;
grant update (user_id, data) on public.user_configs to authenticated;
