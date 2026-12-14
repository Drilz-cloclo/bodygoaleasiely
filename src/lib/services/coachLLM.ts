import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { COACH_SYSTEM_PROMPT, type CoachContext } from "@/lib/engine/coach";

// Appel au modèle de langage — serveur uniquement : la clé ANTHROPIC_API_KEY n'est jamais exposée au navigateur.
// Le moteur algorithmique reste la seule source des calculs ; le modèle reformule et explique.

export const COACH_MODEL = process.env.COACH_MODEL ?? "claude-opus-5-5";

/**
 * Le coach IA est actif si une clé est fournie (production) ou, en développement local après
 * `ant auth login`, si COACH_LLM_ENABLED=1 (le SDK lit alors le profil de connexion).
 */
export function isLlmConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.COACH_LLM_ENABLED === "1");
}

export type CoachTurn = { role: "user" | "assistant"; content: string };

export type CoachLlmResult =
  | { ok: true; text: string; model: string }
  | { ok: false; reason: "refusal" | "rate_limited" | "auth" | "unavailable" | "empty"; message: string };

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 60_000 }));

export async function askCoachLlm(question: string, ctx: CoachContext, history: CoachTurn[]): Promise<CoachLlmResult> {
  // Contexte JSON stable en tête (mis en cache), puis l'historique récent et la question.
  const contextBlock = `Contexte de l'utilisateur (JSON généré par le moteur de l'application) :\n${JSON.stringify(ctx)}`;
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    { role: "user", content: [{ type: "text", text: contextBlock, cache_control: { type: "ephemeral" } }] },
    { role: "assistant", content: "Contexte bien reçu. Je m'appuierai uniquement sur ces données." },
    ...history.slice(-8).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ];
  try {
    const response = await getClient().beta.messages.create({
      model: COACH_MODEL,
      max_tokens: 16000,
      system: COACH_SYSTEM_PROMPT,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      // Repli côté serveur si le modèle principal décline une requête (activé par défaut).
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    });
    if (response.stop_reason === "refusal") {
      return { ok: false, reason: "refusal", message: "Le coach IA ne peut pas répondre à cette question. Voici l'analyse du moteur." };
    }
    const text = response.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!text) return { ok: false, reason: "empty", message: "Réponse vide du coach IA." };
    return { ok: true, text, model: response.model };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, reason: "rate_limited", message: "Le coach IA est très sollicité. Réessaie dans un instant." };
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: "auth", message: "Clé d'API du coach IA invalide (configuration serveur)." };
    if (e instanceof Anthropic.APIError) return { ok: false, reason: "unavailable", message: `Coach IA indisponible (${e.status ?? "réseau"}).` };
    return { ok: false, reason: "unavailable", message: "Coach IA indisponible." };
  }
}
