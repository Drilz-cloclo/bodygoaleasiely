import { NextResponse } from "next/server";
import { z } from "zod";
import { askAdjustLlm } from "@/lib/services/adjustLLM";
import { isLlmConfigured } from "@/lib/services/coachLLM";
import { getServiceClient, userFromRequest } from "@/lib/supabase/server";
import { EXERCISES } from "@/data/exercises";
import { FOODS } from "@/data/foods";

export const dynamic = "force-dynamic";

const Body = z.object({
  message: z.string().trim().min(2).max(1000),
  state: z.record(z.string(), z.unknown()),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) })).max(12).default([]),
  // Éléments personnalisés (ajoutés via l'admin ou par l'utilisateur) : id + nom uniquement.
  extraExercises: z.array(z.object({ id: z.string().max(80), name: z.string().max(120), pattern: z.string().max(40), equipment: z.array(z.string().max(30)).max(6) })).max(300).default([]),
  extraFoods: z.array(z.object({ id: z.string().max(80), name: z.string().max(120) })).max(500).default([]),
});

// Limitation en mémoire (par instance) : 30 demandes / 10 min par utilisateur ou IP,
// et un plafond quotidien global en mode sans compte (déploiement de démonstration).
const hits = new Map<string, number[]>();
let day = { date: "", count: 0 };
function limited(key: string) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  list.push(now);
  hits.set(key, list);
  return list.length > 30;
}
function dailyCapReached() {
  const today = new Date().toISOString().slice(0, 10);
  if (day.date !== today) day = { date: today, count: 0 };
  day.count++;
  return day.count > Number(process.env.AI_DAILY_LIMIT ?? 300);
}

/**
 * POST /api/adjust — ajustement du programme en langage naturel.
 * Sans clé : 501 { fallback: true } → le navigateur utilise l'analyseur à règles.
 * Mode Supabase : jeton obligatoire, forfaits Premium et Elite.
 */
export async function POST(req: Request) {
  if (!isLlmConfigured()) return NextResponse.json({ fallback: true, reason: "not_configured" }, { status: 501 });

  let key = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const service = getServiceClient();
    const user = await userFromRequest(req);
    if (!user || !service) return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    const { data: profile } = await service.from("profiles").select("tier").eq("id", user.id).single();
    if (profile?.tier !== "elite" && profile?.tier !== "premium") return NextResponse.json({ fallback: true, reason: "tier", message: "L'ajustement par IA est inclus dans les forfaits Premium et Elite." }, { status: 200 });
    key = user.id;
  } else if (dailyCapReached()) {
    return NextResponse.json({ fallback: true, reason: "rate_limited", message: "Limite quotidienne de l'IA atteinte sur ce serveur." }, { status: 200 });
  }
  if (limited(key)) return NextResponse.json({ fallback: true, reason: "rate_limited", message: "Beaucoup de demandes en peu de temps : réessaie dans quelques minutes." }, { status: 200 });

  const raw = await req.text();
  if (raw.length > 120_000) return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(raw || "{}");
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  const { message, state, history, extraExercises, extraFoods } = parsed.data;

  const clean = (s: string) => s.replace(/[|\n\r]/g, " ");
  const exercises = [...EXERCISES.map((e) => ({ id: e.id, name: e.name, pattern: e.pattern, equipment: e.equipment as string[] })), ...extraExercises]
    .map((e) => `${clean(e.id)}|${clean(e.name)}|${clean(e.pattern)}|${e.equipment.map(clean).join("+")}`)
    .join("\n");
  const foods = [...FOODS.map((f) => ({ id: f.id, name: f.name })), ...extraFoods].map((f) => `${clean(f.id)}|${clean(f.name)}`).join("\n");

  const result = await askAdjustLlm(message, state, { exercises, foods }, history);
  if (!result.ok) return NextResponse.json({ fallback: true, reason: result.reason, message: result.message }, { status: 200 });
  return NextResponse.json({ reply: result.reply, actions: result.actions, source: "llm" });
}
