-- BodyGoalEasiely — comptes utilisateurs
-- 1. Droits explicites pour l'API (les règles RLS de la migration initiale restent le vrai contrôle d'accès).
-- 2. Suppression du compte par l'utilisateur lui-même, sans clé service role côté serveur.

grant usage on schema public to anon, authenticated;
grant select on public.physical_models, public.exercises, public.foods, public.recipes,
  public.scientific_references, public.engine_rules to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.delete_my_data() to authenticated;

-- Droit à l'effacement : supprime l'identifiant de connexion de l'utilisateur courant.
-- Toutes les tables personnelles sont liées à auth.users avec « on delete cascade ».
-- Les photos du stockage sont supprimées avant par l'application (API Storage).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Authentification requise';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Les fonctions de déclencheur ne doivent pas être appelables par l'API.
-- (is_admin reste exécutable : les règles RLS l'appellent avec les droits de l'utilisateur, et elle renvoie faux pour un visiteur.)
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.protect_profile_columns() from public, anon, authenticated;
