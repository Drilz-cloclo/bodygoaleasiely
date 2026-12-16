-- Classement d'assiduité : participation volontaire (opt-in), sous pseudonyme.
-- Seules des métriques non sensibles sont partagées : points d'objectifs, série,
-- niveau, nombre de séances et de badges. Jamais de poids, de mesures, de photos
-- ni d'informations de santé.

create table if not exists public.leaderboard_entries (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pseudonym text not null check (char_length(btrim(pseudonym)) between 2 and 20),
  avatar text not null default '💪' check (char_length(avatar) between 1 and 8),
  week_start date not null,
  week_points integer not null default 0 check (week_points between 0 and 2000),
  goals_done integer not null default 0 check (goals_done between 0 and 200),
  goals_total integer not null default 0 check (goals_total between 0 and 200 and goals_done <= goals_total),
  sessions_week integer not null default 0 check (sessions_week between 0 and 21),
  streak integer not null default 0 check (streak between 0 and 3650),
  xp integer not null default 0 check (xp between 0 and 10000000),
  level integer not null default 1 check (level between 1 and 1000),
  badges integer not null default 0 check (badges between 0 and 200),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists leaderboard_pseudonym_unique on public.leaderboard_entries (lower(btrim(pseudonym)));
create index if not exists leaderboard_week_idx on public.leaderboard_entries (week_start, week_points desc);

alter table public.leaderboard_entries enable row level security;

-- Lecture : réservée aux personnes connectées (les participants se voient entre eux).
create policy "leaderboard_read" on public.leaderboard_entries
  for select to authenticated using (true);

-- Écriture : uniquement sa propre ligne.
create policy "leaderboard_insert_own" on public.leaderboard_entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "leaderboard_update_own" on public.leaderboard_entries
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "leaderboard_delete_own" on public.leaderboard_entries
  for delete to authenticated using (user_id = (select auth.uid()) or public.is_admin());

-- Horodatage côté serveur.
create or replace function public.leaderboard_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.joined_at := old.joined_at;
  end if;
  return new;
end;
$$;

drop trigger if exists leaderboard_touch on public.leaderboard_entries;
create trigger leaderboard_touch before insert or update on public.leaderboard_entries
  for each row execute function public.leaderboard_touch();

grant select, insert, update, delete on public.leaderboard_entries to authenticated;
revoke all on public.leaderboard_entries from anon;
