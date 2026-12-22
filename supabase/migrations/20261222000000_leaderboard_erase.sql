-- Droit à l'effacement : « Supprimer mes données » retire aussi la ligne du classement.
create or replace function public.delete_my_data()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.leaderboard_entries where user_id = auth.uid();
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
