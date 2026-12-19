-- Galería de la comunidad de GammaLibre.
--
-- Quién puede hacer qué:
--   * Cualquiera (incluso sin sesión) ve los presets publicados.
--   * Cualquier sesión, también la anónima automática, puede votar, contar una descarga y reportar
--     (una vez por preset y por persona).
--   * Publicar, editar y borrar: sólo cuentas reales (Discord), y cada uno sólo lo suyo.
--   * Contadores, autor, "oficial" y "oculto" no los puede tocar el cliente: los mantienen triggers.

-- ---------------------------------------------------------------- validación de valores

-- Mismos rangos que los controles de la app: nadie puede subir algo que deje la pantalla negra.
create or replace function public.og_valid_settings(s jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(s) = 'object'
    and (select count(*) from jsonb_object_keys(s)) = 8
    and jsonb_typeof(s->'gamma') = 'number'       and (s->>'gamma')::numeric       between 0.3  and 3
    and jsonb_typeof(s->'brightness') = 'number'  and (s->>'brightness')::numeric  between -50  and 50
    and jsonb_typeof(s->'contrast') = 'number'    and (s->>'contrast')::numeric    between -50  and 50
    and jsonb_typeof(s->'blackLift') = 'number'   and (s->>'blackLift')::numeric   between 0    and 30
    and jsonb_typeof(s->'temperature') = 'number' and (s->>'temperature')::numeric between 1000 and 10000
    and jsonb_typeof(s->'red') = 'number'         and (s->>'red')::numeric         between 50   and 150
    and jsonb_typeof(s->'green') = 'number'       and (s->>'green')::numeric       between 50   and 150
    and jsonb_typeof(s->'blue') = 'number'        and (s->>'blue')::numeric        between 50   and 150;
$$;

-- ---------------------------------------------------------------- presets

create table public.presets (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid references auth.users (id) on delete cascade default auth.uid(),
  author_name   text not null default 'Anónimo',
  author_avatar text,
  name          text not null check (char_length(btrim(name)) between 1 and 40),
  game          text check (game is null or char_length(btrim(game)) between 1 and 40),
  description   text check (description is null or char_length(description) <= 280),
  settings      jsonb not null check (public.og_valid_settings(settings)),
  official      boolean not null default false,
  votes         integer not null default 0,
  downloads     integer not null default 0,
  reports       integer not null default 0,
  hidden        boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index presets_game_idx on public.presets (lower(game)) where not hidden;
create index presets_new_idx on public.presets (created_at desc) where not hidden;
create index presets_top_idx on public.presets (votes desc, created_at desc) where not hidden;
create index presets_author_idx on public.presets (author_id);

-- Autor sacado de la cuenta (no lo manda el cliente) y límite de publicaciones por día.
create or replace function public.og_presets_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid  uuid := auth.uid();
  meta jsonb;
begin
  if tg_op = 'INSERT' and uid is not null then
    if (select count(*) from public.presets
        where author_id = uid and created_at > now() - interval '1 day') >= 20 then
      raise exception 'Llegaste al límite de 20 presets publicados por día';
    end if;
    select raw_user_meta_data into meta from auth.users where id = uid;
    new.author_id     := uid;
    new.author_name   := left(coalesce(
                           meta->'custom_claims'->>'global_name',
                           meta->>'full_name',
                           meta->>'name',
                           meta->>'user_name',
                           'Anónimo'), 40);
    new.author_avatar := meta->>'avatar_url';
  end if;
  new.name := btrim(new.name);
  new.game := nullif(btrim(new.game), '');
  -- Los contadores (votos, descargas) no cuentan como "editado".
  if tg_op = 'INSERT'
     or (new.name, new.game, new.description, new.settings)
        is distinct from (old.name, old.game, old.description, old.settings) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger presets_before_write
  before insert or update on public.presets
  for each row execute function public.og_presets_before_write();

alter table public.presets enable row level security;

create policy "Ver presets publicados (o los propios)"
  on public.presets for select
  to anon, authenticated
  using (not hidden or author_id = (select auth.uid()));

create policy "Publicar con cuenta real"
  on public.presets for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false
  );

create policy "Editar lo propio"
  on public.presets for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "Borrar lo propio"
  on public.presets for delete
  to authenticated
  using (author_id = (select auth.uid()));

-- El cliente sólo puede escribir estas columnas; el resto lo manejan los triggers.
revoke all on public.presets from anon, authenticated;
grant select on public.presets to anon, authenticated;
grant insert (name, game, description, settings) on public.presets to authenticated;
grant update (name, game, description, settings) on public.presets to authenticated;
grant delete on public.presets to authenticated;

-- ---------------------------------------------------------------- votos

create table public.preset_votes (
  preset_id  uuid not null references public.presets (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (preset_id, user_id)
);
create index preset_votes_user_idx on public.preset_votes (user_id);

alter table public.preset_votes enable row level security;

create policy "Ver mis votos" on public.preset_votes for select
  to authenticated using (user_id = (select auth.uid()));
create policy "Votar" on public.preset_votes for insert
  to authenticated with check (user_id = (select auth.uid()));
create policy "Sacar mi voto" on public.preset_votes for delete
  to authenticated using (user_id = (select auth.uid()));

revoke all on public.preset_votes from anon, authenticated;
grant select, delete on public.preset_votes to authenticated;
grant insert (preset_id) on public.preset_votes to authenticated;

create or replace function public.og_count_votes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.presets set votes = votes + 1 where id = new.preset_id;
  else
    update public.presets set votes = greatest(votes - 1, 0) where id = old.preset_id;
  end if;
  return null;
end;
$$;

create trigger preset_votes_count
  after insert or delete on public.preset_votes
  for each row execute function public.og_count_votes();

-- ---------------------------------------------------------------- descargas (una por persona)

create table public.preset_downloads (
  preset_id  uuid not null references public.presets (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (preset_id, user_id)
);
create index preset_downloads_user_idx on public.preset_downloads (user_id);

alter table public.preset_downloads enable row level security;
revoke all on public.preset_downloads from anon, authenticated;
-- Sin políticas: sólo se escribe con la función de abajo.

create or replace function public.record_download(p_preset uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return;
  end if;
  insert into public.preset_downloads (preset_id, user_id)
  values (p_preset, uid)
  on conflict do nothing;
  if found then
    update public.presets set downloads = downloads + 1 where id = p_preset;
  end if;
end;
$$;

revoke execute on function public.record_download(uuid) from public, anon;
grant execute on function public.record_download(uuid) to authenticated;

-- ---------------------------------------------------------------- reportes

create table public.preset_reports (
  preset_id  uuid not null references public.presets (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reason     text check (reason is null or char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (preset_id, user_id)
);
create index preset_reports_user_idx on public.preset_reports (user_id);

alter table public.preset_reports enable row level security;

create policy "Reportar" on public.preset_reports for insert
  to authenticated with check (user_id = (select auth.uid()));
create policy "Ver mis reportes" on public.preset_reports for select
  to authenticated using (user_id = (select auth.uid()));

revoke all on public.preset_reports from anon, authenticated;
grant select on public.preset_reports to authenticated;
grant insert (preset_id, reason) on public.preset_reports to authenticated;

-- Con 3 reportes de personas distintas el preset se oculta solo (los oficiales no).
create or replace function public.og_count_reports()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.presets
     set reports = reports + 1,
         hidden  = hidden or (not official and reports + 1 >= 3)
   where id = new.preset_id;
  return null;
end;
$$;

create trigger preset_reports_count
  after insert on public.preset_reports
  for each row execute function public.og_count_reports();

-- Las funciones de triggers no se llaman desde la API.
revoke execute on function public.og_presets_before_write() from public, anon, authenticated;
revoke execute on function public.og_count_votes() from public, anon, authenticated;
revoke execute on function public.og_count_reports() from public, anon, authenticated;

-- ---------------------------------------------------------------- presets oficiales de arranque

insert into public.presets (author_id, author_name, name, game, description, settings, official) values
  (null, 'GammaLibre', 'Ver en lo oscuro', null, 'Levanta las sombras para ver enemigos en zonas oscuras sin lavar el resto.',
   '{"gamma":1.6,"brightness":4,"contrast":0,"blackLift":4,"temperature":6500,"red":100,"green":100,"blue":100}', true),
  (null, 'GammaLibre', 'Competitivo', null, 'Más gamma y contraste, con un blanco un poco más frío para que todo se lea mejor.',
   '{"gamma":1.45,"brightness":0,"contrast":12,"blackLift":2,"temperature":7200,"red":100,"green":100,"blue":100}', true),
  (null, 'GammaLibre', 'Alto contraste', null, 'Colores más marcados sin tocar el brillo.',
   '{"gamma":1.1,"brightness":0,"contrast":20,"blackLift":0,"temperature":6500,"red":100,"green":100,"blue":100}', true),
  (null, 'GammaLibre', 'Cálido', null, 'Un blanco más amarillo, cómodo para sesiones largas.',
   '{"gamma":1,"brightness":0,"contrast":0,"blackLift":0,"temperature":4800,"red":100,"green":100,"blue":100}', true),
  (null, 'GammaLibre', 'Frío', null, 'Un blanco más azulado y nítido.',
   '{"gamma":1,"brightness":0,"contrast":0,"blackLift":0,"temperature":8000,"red":100,"green":100,"blue":100}', true),
  (null, 'GammaLibre', 'Lectura nocturna', null, 'Cálido y un poco más oscuro para leer de noche.',
   '{"gamma":1,"brightness":-10,"contrast":0,"blackLift":0,"temperature":3400,"red":100,"green":100,"blue":100}', true);
