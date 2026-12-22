import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Client serveur avec la clé service role : contourne la RLS.
// À n'utiliser que dans des routes serveur, après avoir vérifié l'identité de l'appelant.
export function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Vérifie le jeton d'accès envoyé par le navigateur et renvoie l'utilisateur. */
export async function userFromRequest(req: Request) {
  const sb = getServiceClient();
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!sb || !token) return null;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/**
 * Identité et forfait de l'appelant, sans clé service role : le jeton de la personne est vérifié
 * auprès de Supabase, puis son profil est lu avec ce même jeton (la RLS n'autorise que sa propre ligne).
 */
export async function callerTier(req: Request): Promise<{ id: string; tier: string } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!url || !anon || !token) return null;
  const service = getServiceClient();
  const sb = service ?? createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  const { data: profile } = await sb.from("profiles").select("tier").eq("id", data.user.id).single();
  return { id: data.user.id, tier: (profile?.tier as string | undefined) ?? "free" };
}
