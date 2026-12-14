import { NextResponse } from "next/server";
import { getServiceClient, userFromRequest } from "@/lib/supabase/server";
import { appUrl, isStripeConfigured, stripeRequest } from "@/lib/services/stripe";

export const dynamic = "force-dynamic";

/** Ouvre le portail client Stripe (changer de carte, résilier). */
export async function POST(req: Request) {
  if (!isStripeConfigured()) return NextResponse.json({ error: "Le paiement en ligne n'est pas configuré." }, { status: 501 });
  const service = getServiceClient();
  const user = await userFromRequest(req);
  if (!user || !service) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const { data: sub } = await service.from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!sub?.stripe_customer_id) return NextResponse.json({ error: "Aucun abonnement payant associé à ce compte." }, { status: 404 });
  try {
    const s = await stripeRequest<{ url: string }>("billing_portal/sessions", {
      customer: sub.stripe_customer_id,
      return_url: `${appUrl(req)}/app/settings?tab=subscription`,
    });
    return NextResponse.json({ url: s.url });
  } catch (e) {
    console.error("[stripe/portal]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Portail indisponible." }, { status: 502 });
  }
}
