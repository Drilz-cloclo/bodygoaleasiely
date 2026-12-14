import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase/server";
import { tierForPrice, verifyStripeSignature } from "@/lib/services/stripe";
import type { Tier } from "@/lib/types";

export const dynamic = "force-dynamic";

interface StripeEvent {
  type: string;
  data: { object: Record<string, unknown> };
}

interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  metadata?: { user_id?: string };
  current_period_end?: number;
  items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
}

const ACTIVE = new Set(["active", "trialing", "past_due"]);

/** Reçoit les événements Stripe et met à jour le forfait (seule voie d'écriture des abonnements). */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const service = getServiceClient();
  if (!secret || !service) return NextResponse.json({ error: "Non configuré" }, { status: 501 });
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), secret)) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 400 });
  }
  const event = JSON.parse(payload) as StripeEvent;

  async function apply(userId: string, tier: Tier, fields: Record<string, unknown>) {
    await service!.from("subscriptions").upsert({ user_id: userId, tier, updated_at: new Date().toISOString(), ...fields });
    await service!.from("profiles").update({ tier }).eq("id", userId);
  }

  try {
    if (event.type === "checkout.session.completed") {
      const s = event.data.object as { client_reference_id?: string; customer?: string; subscription?: string; metadata?: { user_id?: string; tier?: Tier } };
      const userId = s.metadata?.user_id ?? s.client_reference_id;
      const tier = s.metadata?.tier;
      if (userId && (tier === "premium" || tier === "elite")) {
        await apply(userId, tier, { status: "active", stripe_customer_id: s.customer ?? null, stripe_subscription_id: s.subscription ?? null });
      }
    } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const sub = event.data.object as unknown as StripeSubscription;
      let userId = sub.metadata?.user_id;
      if (!userId) {
        const { data } = await service.from("subscriptions").select("user_id").eq("stripe_customer_id", sub.customer).maybeSingle();
        userId = data?.user_id;
      }
      if (userId) {
        const active = event.type !== "customer.subscription.deleted" && ACTIVE.has(sub.status);
        const item = sub.items?.data?.[0];
        const periodEnd = sub.current_period_end ?? item?.current_period_end;
        await apply(userId, active ? tierForPrice(item?.price?.id) : "free", {
          status: sub.status,
          stripe_customer_id: sub.customer,
          stripe_subscription_id: sub.id,
          current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
        });
      }
    }
  } catch (e) {
    console.error("[stripe/webhook]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Traitement impossible" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
