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
