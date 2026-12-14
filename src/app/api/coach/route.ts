import { NextResponse } from "next/server";
import { z } from "zod";
import { askCoachLlm, isLlmConfigured } from "@/lib/services/coachLLM";
import { getServiceClient, userFromRequest } from "@/lib/supabase/server";
import type { CoachContext } from "@/lib/engine/coach";

export const dynamic = "force-dynamic";

const Body = z.object({
  question: z.string().trim().min(2).max(1000),
  context: z.record(z.string(), z.unknown()),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(20).default([]),
});

// Limitation simple en mémoire (par instance) : 20 questions / 10 min par utilisateur ou IP.
const hits = new Map<string, number[]>();
function rateLimited(key: string) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  hits.set(key, list);
  return list.length > 20;
}

/**
 * POST /api/coach
 * - Sans clé ANTHROPIC_API_KEY : 501 { fallback: true } → le navigateur affiche la réponse du coach à règles.
 * - Mode Supabase : jeton obligatoire et forfait Elite vérifié côté serveur.
 */
export async function POST(req: Request) {
  if (!isLlmConfigured()) return NextResponse.json({ fallback: true, reason: "not_configured" }, { status: 501 });

  let userKey = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const service = getServiceClient();
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const user = await userFromRequest(req);
    if (!user || !service) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    const { data: profile } = await service.from("profiles").select("tier").eq("id", user.id).single();
    if (profile?.tier !== "elite") return NextResponse.json({ error: "Le coach IA est inclus dans le forfait Elite." }, { status: 403 });
    userKey = user.id;
  }
  if (rateLimited(userKey)) return NextResponse.json({ fallback: true, reason: "rate_limited", message: "Trop de questions en peu de temps : réessaie dans quelques minutes." }, { status: 429 });

  const raw = await req.text();
  if (raw.length > 60_000) return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
  const parsed = Body.safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  const result = await askCoachLlm(parsed.data.question, parsed.data.context as unknown as CoachContext, parsed.data.history);
  if (!result.ok) return NextResponse.json({ fallback: true, reason: result.reason, message: result.message }, { status: 200 });
  return NextResponse.json({ answer: result.text, source: "llm" });
}
