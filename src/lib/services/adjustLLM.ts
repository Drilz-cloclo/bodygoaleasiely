import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ACTION_TYPES, type AdjustAction } from "@/lib/engine/adjust";
import { SPLIT_CATALOG } from "@/lib/engine/training";
import { COACH_MODEL } from "./coachLLM";

// Ajustement en langage naturel : le modèle transforme la demande en actions structurées.
// Il ne calcule rien lui-même : le moteur de l'application valide et applique les actions.

const SYSTEM = `Tu es l'assistant d'ajustement de BodyGoalEasily, une application de fitness et de nutrition.
Ta mission : transformer ce que dit la personne en modifications concrètes de son programme, via l'outil apply_adjustments.

Règles :
- Appelle apply_adjustments dès que la demande implique un changement (planning, jours, durée, organisation des séances, points faibles/forts, matériel, exercices, aliments, régime, allergies, repas, calories, pas, douleurs, objectif). Tu peux combiner plusieurs actions.
- N'utilise que des identifiants présents dans les catalogues fournis (exercices, aliments). Jours : 0 = lundi … 6 = dimanche.
- Si les jours d'entraînement de la personne changent d'une semaine à l'autre, utilise set_schedule_mode avec "flexible".
- Pour un exercice à remplacer, exclus-le (exclude_exercises) : le moteur choisit automatiquement une alternative compatible avec le matériel et les douleurs. Pour « plus de machines », utilise set_equipment_pref "machines".
- Pour AJOUTER un exercice à une séance (« rajoute du curl incliné à la séance pecs »), utilise add_exercises : ids = l'exercice, text = l'id de la séance du programme (program[].id) ; sans séance précisée, laisse text vide et le moteur choisit la séance qui travaille ce muscle. Le moteur réajuste la séance (temps) et le volume de la semaine. Pour enlever un exercice ajouté (addedExercises), utilise remove_added_exercises.
- Organisation des séances : plusieurs découpages mènent au même objectif. Si la personne décrit l'organisation qu'elle aime (« pecs-biceps / dos-triceps / jambes / épaules », « PPL », « haut/bas »…), utilise set_split avec l'identifiant le plus proche ; s'il faut changer le nombre de séances, le moteur l'ajuste. Si elle cite des noms seulement comme exemples, ne change pas l'organisation.
- Points faibles (« en retard », « à prioriser ») : add_priority_muscles. Points forts ou « trop de séances de X » : add_maintain_muscles ; le moteur remplace alors la 2e séance de ce groupe par une séance points faibles et garde un volume d'entretien. « Abdos à chaque séance » : set_abs_every_session 1.
- Le moteur ajuste lui-même le nombre de séries et d'exercices pour tenir dans la durée de séance ; n'invente pas de volume.
- Calories : le moteur borne toujours les valeurs (plancher de sécurité, déficit maximal). N'encourage jamais un régime extrême. Pour la faim, préfère adjust_calories de +100 à +200.
- Douleur : ajoute la zone (add_injuries) et conseille de consulter un professionnel si elle persiste. Ne pose jamais de diagnostic.
- « Rajoute une séance » (muscu, chaque semaine) : set_sessions_per_week +1. Cardio, sport à côté ou rappel ciblé : add_extra_session. Objectif (sécher, prise de masse, force…) : set_goal.
- Toute information utile qui ne correspond à aucune action (horaires, contraintes, goûts) : add_note.
- "reply" : 1 à 3 phrases en français, tutoiement, ton chaleureux et concret, qui disent ce qui change. Ne promets jamais de résultat.
- Si la demande est une simple question sans changement, réponds dans "reply" avec une liste d'actions vide.`;

const nullable = (t: object) => ({ anyOf: [t, { type: "null" }] });

const TOOL: Anthropic.Beta.Messages.BetaTool = {
  name: "apply_adjustments",
  description: "Applique immédiatement des ajustements au programme d'entraînement et à la nutrition de la personne, puis lui répond.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["reply", "actions"],
    properties: {
      reply: { type: "string", description: "Réponse courte à afficher, en français." },
      actions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["type", "text", "number", "days", "ids"],
          properties: {
            type: { type: "string", enum: [...ACTION_TYPES] },
            text: nullable({ type: "string" }),
            number: nullable({ type: "number" }),
            days: nullable({ type: "array", items: { type: "integer" } }),
            ids: nullable({ type: "array", items: { type: "string" } }),
          },
        },
      },
    },
  },
};

const ACTION_GUIDE = `Actions (champs non utilisés = null) :
set_schedule_mode text "fixed"|"flexible" · set_training_days days · avoid_training_days days · set_sessions_per_week number 2–6 · set_session_minutes number (30/45/60/90)
set_equipment_pref text "machines"|"free"|"mixed" · set_location text "gym"|"home_equipment"|"home_bodyweight"
exclude_exercises ids · include_exercises ids · add_exercises ids + text (id de séance, facultatif) · remove_added_exercises ids · dislike_foods ids · like_foods ids
set_diet text "omnivore"|"vegetarian"|"vegan"|"pescatarian"|"halal"|"no_pork" · add_allergies / remove_allergies ids parmi gluten, lactose, nuts, peanuts, eggs, fish, shellfish, soy
set_meals_per_day number 2–5 · set_calories number · adjust_calories number (-300..300) · reset_calories · set_steps number
add_injuries / remove_injuries ids parmi shoulder, knee, lower_back, wrist_elbow, hip, neck, ankle · set_goal text muscle_gain|fat_loss|recomposition|strength|endurance · add_note text
set_split text parmi ${SPLIT_CATALOG.map((c) => `${c.id} (${c.name}, ${c.minDays === c.maxDays ? c.minDays : `${c.minDays}-${c.maxDays}`} séances)`).join(", ")}, ou "auto" (recommandation du moteur)
add_priority_muscles / add_maintain_muscles ids parmi chest, back, shoulders, arms, legs, glutes, abs · clear_muscle_priorities · set_abs_every_session number 1|0
add_extra_session text "cardio"|"booster"|"full" + number minutes (20/30/45/60/90) + days [jour] facultatif + ids : pour cardio un type parmi walk, run, bike, swim, rowing, hiit, sport, elliptical et l'intensité "light"|"hard" (sinon modérée) ; pour booster 1 à 3 groupes musculaires ; ajoute "once" si c'est seulement cette semaine. Une activité pratiquée à côté (foot le mardi, vélo…) = add_extra_session cardio, une action par jour.
remove_extra_sessions ids parmi cardio, booster, full · set_level text "up"|"down"|"beginner"|"intermediate"|"advanced" (programme trop dur / épuisé / reprise → down ; trop facile → up)`;

export type AdjustTurn = { role: "user" | "assistant"; content: string };

export type AdjustLlmResult =
  | { ok: true; reply: string; actions: AdjustAction[] }
  | { ok: false; reason: "refusal" | "rate_limited" | "auth" | "unavailable"; message: string };

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ maxRetries: 2, timeout: 60_000 }));

export async function askAdjustLlm(message: string, state: unknown, catalog: { exercises: string; foods: string }, history: AdjustTurn[]): Promise<AdjustLlmResult> {
  // Catalogues stables en premier (mis en cache), puis l'état courant et la demande.
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    {
      role: "user",
      content: [
        { type: "text", text: `${ACTION_GUIDE}\n\nCatalogue des exercices (id|nom|schéma|matériel) :\n${catalog.exercises}\n\nCatalogue des aliments (id|nom) :\n${catalog.foods}`, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Situation actuelle (JSON) :\n${JSON.stringify(state)}` },
      ],
    },
    { role: "assistant", content: "Bien reçu. J'utiliserai uniquement ces identifiants." },
    ...history.slice(-6).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: message },
  ];
  try {
    const response = await getClient().beta.messages.create({
      model: COACH_MODEL,
      max_tokens: 8000,
      system: SYSTEM,
      thinking: { type: "adaptive" },
      output_config: { effort: "low" },
      tools: [TOOL],
      tool_choice: { type: "auto" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages,
    });
    if (response.stop_reason === "refusal") return { ok: false, reason: "refusal", message: "Cette demande ne peut pas être traitée par l'IA." };
    const tool = response.content.find((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use" && b.name === TOOL.name);
    const text = response.content
      .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!tool) return { ok: true, reply: text || "D'accord.", actions: [] };
    const input = tool.input as { reply?: unknown; actions?: unknown };
    const actions = Array.isArray(input.actions) ? (input.actions as AdjustAction[]).filter((a) => a && ACTION_TYPES.includes(a.type)) : [];
    return { ok: true, reply: typeof input.reply === "string" && input.reply ? input.reply : text || "C'est ajusté.", actions };
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { ok: false, reason: "rate_limited", message: "L'IA est très sollicitée, réessaie dans un instant." };
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { ok: false, reason: "auth", message: "Clé d'API invalide (configuration serveur)." };
    if (e instanceof Anthropic.APIError) return { ok: false, reason: "unavailable", message: `IA indisponible (${e.status ?? "réseau"}).` };
    return { ok: false, reason: "unavailable", message: "IA indisponible." };
  }
}
