// Vérifie la migration SQL et les politiques RLS sur un vrai moteur PostgreSQL (PGlite, en mémoire).
// Les schémas `auth` et `storage` de Supabase sont simulés au minimum nécessaire.
import { describe, expect, it, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";

const STUBS = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
`;

const GRANTS = `
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
grant all on storage.objects to authenticated;
grant execute on all functions in schema public, auth, storage to anon, authenticated, service_role;
`;

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222";
let db: PGlite;

async function as(user: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false);`);
  await db.exec(`set role ${user ? "authenticated" : "anon"};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUBS);
  await db.exec(readFileSync(path.resolve(import.meta.dirname, "../supabase/migrations/20261214000000_init.sql"), "utf8"));
  await db.exec(GRANTS);
  await db.exec(readFileSync(path.resolve(import.meta.dirname, "../supabase/seed.sql"), "utf8"));
  await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@test', '{"display_name":"Alice"}'), ('${B}', 'b@test', '{}');`);
  await db.exec(`insert into public.exercises (id, name, pattern, difficulty) values ('squat', 'Squat', 'squat', 2);`);
}, 60000);

describe("migration et RLS", () => {
  it("le seed généré s'exécute et remplit les contenus", async () => {
    const r = await db.query<{ n: number }>(`select (select count(*) from public.foods)::int + (select count(*) from public.recipes)::int as n`);
    expect(r.rows[0].n).toBeGreaterThan(90);
  });

  it("crée automatiquement le profil à l'inscription", async () => {
    const r = await db.query<{ display_name: string; tier: string }>(`select display_name, tier from public.profiles where id = $1`, [A]);
    expect(r.rows[0]).toEqual({ display_name: "Alice", tier: "free" });
  });

  it("un utilisateur ne voit que ses propres données", async () => {
    await as(A, `insert into public.progress_logs (user_id, date, weight_kg) values ($1, '2026-12-01', 80)`, [A]);
    await as(B, `insert into public.progress_logs (user_id, date, weight_kg) values ($1, '2026-12-01', 60)`, [B]);
    const ra = await as(A, `select weight_kg from public.progress_logs`);
    expect(ra.rows).toHaveLength(1);
    const anon = await as(null, `select * from public.progress_logs`);
    expect(anon.rows).toHaveLength(0);
  });

  it("impossible d'écrire des données au nom d'un autre utilisateur", async () => {
    await expect(as(A, `insert into public.food_logs (user_id, date, meal, food_id, grams) values ($1, '2026-12-01', 'lunch', 'rice', 100)`, [B])).rejects.toThrow();
  });

  it("une série ne peut être rattachée qu'à sa propre séance", async () => {
    const s = await as(B, `insert into public.workout_sessions (user_id, date, day_id, day_name) values ($1, '2026-12-01', 'FB_A', 'Full Body A') returning id`, [B]);
    const sessionB = (s.rows[0] as { id: string }).id;
    await expect(as(A, `insert into public.workout_sets (session_id, user_id, exercise_id, set_index) values ($1, $2, 'squat', 0)`, [sessionB, A])).rejects.toThrow();
  });

  it("un utilisateur ne peut pas s'attribuer le rôle admin ni un forfait payant", async () => {
    await expect(as(A, `update public.profiles set role = 'admin' where id = $1`, [A])).rejects.toThrow(/non autorisée/);
    await expect(as(A, `update public.profiles set tier = 'elite' where id = $1`, [A])).rejects.toThrow(/non autorisée/);
    const ok = await as(A, `update public.profiles set display_name = 'Alice B' where id = $1 returning display_name`, [A]);
    expect(ok.rows).toHaveLength(1);
  });

  it("contenus : lecture publique, écriture réservée aux admins", async () => {
    const r = await as(null, `select id from public.exercises where id in ('squat', 'x')`);
    expect(r.rows).toHaveLength(1);
    await expect(as(A, `insert into public.exercises (id, name, pattern, difficulty) values ('x', 'X', 'core', 1)`)).rejects.toThrow();
    await db.exec(`update public.profiles set role = 'admin' where id = '${B}'`); // via superuser (équivalent service role)
    await as(B, `insert into public.exercises (id, name, pattern, difficulty) values ('x', 'X', 'core', 1)`);
    const r2 = await as(null, `select id from public.exercises where id in ('squat', 'x')`);
    expect(r2.rows).toHaveLength(2);
  });

  it("aliments personnels privés à leur auteur", async () => {
    await as(A, `insert into public.foods (id, name, category, role, kcal, protein, carbs, fat, created_by) values ('a_food', 'Perso', 'other', 'X', 100, 1, 1, 1, $1)`, [A]);
    const otherUser = await db.query(`select 1`); // garde-fou syntaxique
    expect(otherUser.rows).toHaveLength(1);
    await db.exec(`update public.profiles set role = 'user' where id = '${B}'`);
    const rb = await as(B, `select id from public.foods where id = 'a_food'`);
    expect(rb.rows).toHaveLength(0);
  });

  it("abonnements non modifiables par l'utilisateur", async () => {
    await db.exec(`insert into public.subscriptions (user_id, tier, status) values ('${A}', 'premium', 'active')`);
    const r = await as(A, `update public.subscriptions set tier = 'elite' where user_id = $1 returning tier`, [A]);
    expect(r.rows).toHaveLength(0);
  });

  it("photos : accès limité au dossier personnel", async () => {
    await as(A, `insert into storage.objects (bucket_id, name) values ('progress-photos', $1)`, [`${A}/front.jpg`]);
    await expect(as(A, `insert into storage.objects (bucket_id, name) values ('progress-photos', $1)`, [`${B}/front.jpg`])).rejects.toThrow();
    const rb = await as(B, `select name from storage.objects`);
    expect(rb.rows).toHaveLength(0);
  });

  it("droit à l'effacement : delete_my_data supprime uniquement les données de l'appelant", async () => {
    await as(A, `select public.delete_my_data()`);
    const ra = await db.query(`select count(*)::int as n from public.progress_logs where user_id = $1`, [A]);
    const rb = await db.query(`select count(*)::int as n from public.progress_logs where user_id = $1`, [B]);
    expect((ra.rows[0] as { n: number }).n).toBe(0);
    expect((rb.rows[0] as { n: number }).n).toBe(1);
  });
});
