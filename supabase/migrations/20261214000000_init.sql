-- BodyGoalEasiely — schéma initial
-- Toutes les tables utilisateur sont protégées par RLS : chaque utilisateur n'accède qu'à ses lignes.
-- Les contenus (exercices, aliments, recettes, modèles, règles, références) sont lisibles par tous
-- et modifiables uniquement par les administrateurs. Les abonnements ne sont écrits que par le serveur (service role).


-- ---------------------------------------------------------------------------
-- Profils (1-1 avec auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  tier text not null default 'free' check (tier in ('free', 'premium', 'elite')),
  role text not null default 'user' check (role in ('user', 'admin')),
  consent_health_data boolean not null default false,
  consent_photos boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Empêche un utilisateur de s'attribuer un rôle ou un forfait.
-- (Les écritures du service role ne passent pas par ce contrôle car auth.uid() est nul.)
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.tier is distinct from old.tier then
      raise exception 'Modification du rôle ou du forfait non autorisée';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Création automatique du profil à l'inscription
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Contenus administrables
-- ---------------------------------------------------------------------------
create table public.physical_models (
  id text not null,
  sex text not null check (sex in ('male', 'female')),
  kind text not null check (kind in ('current', 'target')),
  label text not null,
  description text not null default '',
  body_fat_min numeric not null,
  body_fat_max numeric not null,
  muscle numeric not null default 0.5,
  training_years_min numeric,
  training_years_max numeric,
  image_url text,
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (id, sex)
);

create table public.exercises (
  id text primary key,
  name text not null,
  pattern text not null,
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  equipment text[] not null default '{}',
  difficulty smallint not null check (difficulty between 1 and 3),
  compound boolean not null default false,
  load_type text not null default 'external' check (load_type in ('external', 'bodyweight', 'time')),
  instructions text[] not null default '{}',
  tips text[] not null default '{}',
  contraindications text[] not null default '{}',
  media_url text,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.foods (
  id text primary key,
  name text not null,
  category text not null,
  role text not null check (role in ('P', 'C', 'F', 'V', 'X')),
  kcal numeric not null check (kcal >= 0),
  protein numeric not null check (protein >= 0),
  carbs numeric not null check (carbs >= 0),
  fat numeric not null check (fat >= 0),
  fiber numeric not null default 0 check (fiber >= 0),
  animal text not null default 'none',
  allergens text[] not null default '{}',
  halal boolean,
  price_per_kg numeric not null default 0,
  unit_grams numeric,
  unit_label text,
  source text not null default '',
  created_by uuid references auth.users (id) on delete cascade, -- null = contenu public
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.recipes (
  id text primary key,
  name text not null,
  meal_types text[] not null default '{}',
  prep_minutes int not null default 15,
  ingredients jsonb not null default '[]',
  steps text[] not null default '{}',
  tags text[] not null default '{}',
  created_by uuid references auth.users (id) on delete cascade,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.scientific_references (
  id text primary key,
  title text not null,
  authors text not null,
  year int not null,
  source text not null,
  url text,
  used_for text not null default ''
);

create table public.engine_rules (
  id text primary key default 'default',
  config jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

-- ---------------------------------------------------------------------------
-- Données utilisateur
-- ---------------------------------------------------------------------------
create table public.questionnaires (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  answers jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.questionnaires (user_id, created_at desc);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  current_body text not null,
  target_body text not null,
  goal text not null,
  created_at timestamptz not null default now()
);
create index on public.goals (user_id, created_at desc);

create table public.workout_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan jsonb not null,
  validated boolean not null default false,
  calorie_override int,
  exercise_swaps jsonb not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.workout_programs (user_id, created_at desc);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plan jsonb not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.meal_plans (user_id, created_at desc);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  day_id text not null,
  day_name text not null,
  duration_min int,
  readiness jsonb,
  notes text,
  created_at timestamptz not null default now()
);
create index on public.workout_sessions (user_id, date desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  exercise_id text not null,
  set_index int not null,
  weight_kg numeric not null default 0 check (weight_kg >= 0),
  reps int not null default 0 check (reps >= 0),
  rir numeric,
  completed boolean not null default true
);
create index on public.workout_sets (session_id);
create index on public.workout_sets (user_id, exercise_id);

create table public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id text not null,
  grams numeric not null check (grams > 0 and grams < 5000),
  food_snapshot jsonb,
  created_at timestamptz not null default now()
);
create index on public.food_logs (user_id, date desc);

create table public.progress_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  weight_kg numeric check (weight_kg is null or (weight_kg > 20 and weight_kg < 400)),
  steps int check (steps is null or steps >= 0),
  sleep_hours numeric check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  energy smallint check (energy is null or energy between 1 and 5),
  mood smallint check (mood is null or mood between 1 and 5),
  waist_cm numeric,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  pose text not null check (pose in ('front', 'side', 'back')),
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table public.motivation_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kind text not null,
  value numeric,
  note text,
  created_at timestamptz not null default now()
);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kind text not null,
  title text not null,
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'applied', 'dismissed')),
  payload jsonb,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'premium', 'elite')),
  status text not null default 'inactive',
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table public.consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('health_data', 'photos', 'terms', 'reminders')),
  granted boolean not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.physical_models enable row level security;
alter table public.exercises enable row level security;
alter table public.foods enable row level security;
alter table public.recipes enable row level security;
alter table public.scientific_references enable row level security;
alter table public.engine_rules enable row level security;
alter table public.questionnaires enable row level security;
alter table public.goals enable row level security;
alter table public.workout_programs enable row level security;
alter table public.meal_plans enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;
alter table public.food_logs enable row level security;
alter table public.progress_logs enable row level security;
alter table public.progress_photos enable row level security;
alter table public.motivation_logs enable row level security;
alter table public.recommendations enable row level security;
alter table public.subscriptions enable row level security;
alter table public.consent_events enable row level security;

-- Profils
create policy "profil: lecture du sien ou admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profil: mise à jour du sien ou admin" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Contenus publics : lecture pour tous, écriture admin
do $$
declare t text;
begin
  foreach t in array array['physical_models', 'exercises', 'scientific_references', 'engine_rules'] loop
    execute format('create policy "contenu: lecture" on public.%I for select to anon, authenticated using (true)', t);
    execute format('create policy "contenu: écriture admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- Aliments et recettes : publics (created_by null) ou privés à leur auteur
do $$
declare t text;
begin
  foreach t in array array['foods', 'recipes'] loop
    execute format('create policy "contenu: lecture publique ou propre" on public.%I for select to anon, authenticated using (created_by is null or created_by = auth.uid() or public.is_admin())', t);
    execute format('create policy "contenu: création propre ou admin" on public.%I for insert to authenticated with check (created_by = auth.uid() or public.is_admin())', t);
    execute format('create policy "contenu: modification propre ou admin" on public.%I for update to authenticated using (created_by = auth.uid() or public.is_admin()) with check (created_by = auth.uid() or public.is_admin())', t);
    execute format('create policy "contenu: suppression propre ou admin" on public.%I for delete to authenticated using (created_by = auth.uid() or public.is_admin())', t);
  end loop;
end $$;

-- Données utilisateur : accès strictement limité au propriétaire
do $$
declare t text;
begin
  foreach t in array array['questionnaires', 'goals', 'workout_programs', 'meal_plans', 'workout_sessions', 'food_logs',
                           'progress_logs', 'progress_photos', 'motivation_logs', 'recommendations', 'consent_events'] loop
    execute format('create policy "propriétaire" on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Séries : propriétaire ET séance lui appartenant
create policy "propriétaire" on public.workout_sets for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = auth.uid()));

-- Abonnements : lecture du sien, écriture réservée au service role (webhook Stripe)
create policy "abonnement: lecture" on public.subscriptions for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- Stockage des photos de progression : bucket privé, un dossier par utilisateur
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('progress-photos', 'progress-photos', false)
  on conflict (id) do nothing;

create policy "photos: accès au dossier personnel" on storage.objects for all to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------
-- Droit à l'effacement : suppression de toutes les données de l'utilisateur courant
-- (le compte auth lui-même est supprimé côté serveur avec la clé service role)
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.workout_sets where user_id = auth.uid();
  delete from public.workout_sessions where user_id = auth.uid();
  delete from public.food_logs where user_id = auth.uid();
  delete from public.progress_logs where user_id = auth.uid();
  delete from public.progress_photos where user_id = auth.uid();
  delete from public.motivation_logs where user_id = auth.uid();
  delete from public.recommendations where user_id = auth.uid();
  delete from public.meal_plans where user_id = auth.uid();
  delete from public.workout_programs where user_id = auth.uid();
  delete from public.goals where user_id = auth.uid();
  delete from public.questionnaires where user_id = auth.uid();
  delete from public.consent_events where user_id = auth.uid();
  delete from public.foods where created_by = auth.uid();
  delete from public.recipes where created_by = auth.uid();
end;
$$;
