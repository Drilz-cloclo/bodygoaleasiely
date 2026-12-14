import { NextResponse } from "next/server";
import { getServiceClient, userFromRequest } from "@/lib/supabase/server";
import { isStripeConfigured, stripeRequest } from "@/lib/services/stripe";

export const dynamic = "force-dynamic";

/**
 * Supprime le compte d'authentification de l'appelant (les tables liées sont supprimées en cascade).
 * Résilie aussi l'abonnement Stripe éventuel pour ne plus rien facturer.
 */
export async function POST(req: Request) {
  const service = getServiceClient();
  if (!service) return NextResponse.json({ error: "Suppression serveur non configurée." }, { status: 501 });
  const user = await userFromRequest(req);
  if (!user) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });

  const { data: sub } = await service.from("subscriptions").select("stripe_subscription_id").eq("user_id", user.id).maybeSingle();
  if (sub?.stripe_subscription_id && isStripeConfigured()) {
    try {
      await stripeRequest(`subscriptions/${encodeURIComponent(sub.stripe_subscription_id)}`, undefined, "DELETE");
    } catch (e) {
      console.error("[account/delete] résiliation Stripe", e instanceof Error ? e.message : e);
    }
  }
  // Photos : suppression du dossier de l'utilisateur dans le bucket privé
  const files = await service.storage.from("progress-photos").list(user.id);
  if (files.data?.length) await service.storage.from("progress-photos").remove(files.data.map((f) => `${user.id}/${f.name}`));

  const { error } = await service.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
