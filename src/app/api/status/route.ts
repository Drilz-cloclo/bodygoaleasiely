import { NextResponse } from "next/server";
import { isLlmConfigured } from "@/lib/services/coachLLM";
import { isStripeConfigured } from "@/lib/services/stripe";

export const dynamic = "force-dynamic";

/** État des intégrations (sans jamais renvoyer de secret). */
export function GET() {
  return NextResponse.json({
    supabase: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    supabaseServer: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    coachLlm: isLlmConfigured(),
    stripe: isStripeConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    openFoodFacts: process.env.OFF_DISABLED !== "1",
  });
}
