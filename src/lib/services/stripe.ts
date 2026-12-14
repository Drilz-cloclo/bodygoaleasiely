import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Tier } from "@/lib/types";

// Intégration Stripe minimale via l'API REST (aucune dépendance supplémentaire).
// Variables : STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PREMIUM, STRIPE_PRICE_ELITE, NEXT_PUBLIC_APP_URL.

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && process.env.STRIPE_PRICE_PREMIUM && process.env.STRIPE_PRICE_ELITE);
}

export function priceForTier(tier: Tier): string | undefined {
  if (tier === "premium") return process.env.STRIPE_PRICE_PREMIUM;
  if (tier === "elite") return process.env.STRIPE_PRICE_ELITE;
  return undefined;
}

export function tierForPrice(priceId: string | undefined): Tier {
  if (priceId && priceId === process.env.STRIPE_PRICE_ELITE) return "elite";
  if (priceId && priceId === process.env.STRIPE_PRICE_PREMIUM) return "premium";
  return "free";
}

/** Encode un objet imbriqué au format attendu par Stripe (a[b][0]=c). */
export function formEncode(obj: Record<string, unknown>, prefix = ""): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") out.push(...formEncode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export async function stripeRequest<T>(path: string, body?: Record<string, unknown>, method: "POST" | "GET" | "DELETE" = "POST"): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: body ? formEncode(body).join("&") : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe ${res.status}`);
  return json;
}

/**
 * Vérifie la signature d'un webhook Stripe (en-tête Stripe-Signature : t=...,v1=...).
 * Tolérance : 5 minutes, pour limiter le rejeu.
 */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000), tolerance = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(nowSec - t) > tolerance) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const signatures = header
    .split(",")
    .filter((p) => p.trim().startsWith("v1="))
    .map((p) => p.trim().slice(3));
  return signatures.some((sig) => {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

export function appUrl(req: Request) {
  return process.env.NEXT_PUBLIC_APP_URL ?? new URL(req.url).origin;
}
