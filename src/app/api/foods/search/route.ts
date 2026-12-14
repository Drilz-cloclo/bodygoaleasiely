import { NextResponse } from "next/server";
import { searchOpenFoodFacts } from "@/lib/services/openFoodFacts";

export const dynamic = "force-dynamic";

// Recherche externe d'aliments (Open Food Facts). Toujours une réponse exploitable :
// en cas d'échec, `available: false` et une liste vide — l'interface garde la base locale.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) return NextResponse.json({ available: true, items: [] });
  if (process.env.OFF_DISABLED === "1") return NextResponse.json({ available: false, items: [], reason: "Recherche externe désactivée." });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const items = await searchOpenFoodFacts(q, ctrl.signal);
    return NextResponse.json({ available: true, items }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (e) {
    return NextResponse.json({ available: false, items: [], reason: e instanceof Error && e.name === "AbortError" ? "Délai dépassé" : "Service indisponible" });
  } finally {
    clearTimeout(timer);
  }
}
