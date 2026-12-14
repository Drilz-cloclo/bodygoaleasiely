import { NextResponse } from "next/server";
import { z } from "zod";
import { getServiceClient, userFromRequest } from "@/lib/supabase/server";
import { appUrl, isStripeConfigured, priceForTier, stripeRequest } from "@/lib/services/stripe";

export const dynamic = "force-dynamic";

const Body = z.object({ tier: z.enum(["premium", "elite"]) });

/** Crée une session Stripe Checkout (abonnement) pour l'utilisateur connecté. */
export async function POST(req: Request) {
  if (!isStripeConfigured()) return NextResponse.json({ error: "Le paiement en ligne n'est pas configuré." }, { status: 501 });
  const service = getServiceClient();
  const user = await userFromRequest(req);
  if (!user || !service) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Forfait invalide." }, { status: 400 });
  const price = priceForTier(parsed.data.tier)!;

  const { data: sub } = await service.from("subscriptions").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  const base = appUrl(req);
  try {
    const session = await stripeRequest<{ url: string }>("checkout/sessions", {
      mode: "subscription",
      line_items: { 0: { price, quantity: 1 } },
      success_url: `${base}/app/settings?tab=subscription&checkout=success`,
      cancel_url: `${base}/app/settings?tab=subscription&checkout=cancel`,
      client_reference_id: user.id,
      customer: sub?.stripe_customer_id ?? undefined,
      customer_email: sub?.stripe_customer_id ? undefined : user.email,
      metadata: { user_id: user.id, tier: parsed.data.tier },
      subscription_data: { metadata: { user_id: user.id, tier: parsed.data.tier } },
      allow_promotion_codes: "true",
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("[stripe/checkout]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Impossible de démarrer le paiement." }, { status: 502 });
  }
}
