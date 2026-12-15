import type { Exercise, Food, UserData } from "@/lib/types";
import type { EngineConfig } from "./config";
import { adherence, dailyIntake, daysBetween, recalibrate, toISODate, weightSeries, weightTrendPerWeek } from "./adaptation";
import { detectPerformanceDecline, mesocycleWeek, personalRecords } from "./progression";
import { alternativesFor, LOCATION_EQUIPMENT } from "./training";
import { trainingAnswer } from "./coachTraining";

/**
 * Contexte transmis au coach (règles locales ou modèle de langage).
 * Séparation stricte : `facts` = données enregistrées ; `estimates` = sorties du moteur ; `analysis` = calculs du moteur sur les données.
 */
export interface CoachContext {
  today: string;
  profile: Record<string, unknown>;
  facts: {
    weighIns14d: { date: string; weightKg: number }[];
    latest7dAverageKg: number | null;
    workoutsLast14d: number;
    recentWorkouts: { date: string; session: string; completedSets: number }[];
    foodLogDays14d: number;
    avgLoggedKcal14d: number | null;
    avgLoggedProtein14d: number | null;
    avgSteps7d: number | null;
    avgSleep7d: number | null;
    personalRecords: { exercise: string; weightKg: number; reps: number; date: string }[];
  };
  estimates: {
    phase: string;
    tdeeKcal: number;
    caloriesTarget: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    stepsTarget: number;
    bodyFatPct: number;
    bodyFatConfidence: string;
    timelineWeeks: [number, number];
    split: string;
  };
  analysis: {
    weightTrendKgPerWeek: number | null;
    recalibration: { status: string; recommendedCalories: number; deltaKcal: number; reason: string };
    adherence7d: number;
    performanceDecline: string[];
    mesocycleWeek: number;
    deloadWeek: boolean;
    /** Calcul du moteur pour la question posée (charges, séance du jour…), si elle en relève. */
    engineAnswer?: string | null;
  };
  /** Programme détaillé : prescription de chaque séance et dernières séries enregistrées. */
  program?: { day: string; minutes: number; exercises: { name: string; sets: number; reps: string; rir: number; restSec: number; last?: string }[] }[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

export function buildCoachContext(data: UserData, foods: Map<string, Food>, exercises: Map<string, Exercise>, cfg: EngineConfig, today = new Date()): CoachContext | null {
  const q = data.questionnaire;
  const plan = data.plan;
  if (!q || !plan) return null;
  const end = toISODate(today);
  const within = (d: string, n: number) => daysBetween(d, end) >= 0 && daysBetween(d, end) < n;
  const series = weightSeries(data.progress);
  const trend = weightTrendPerWeek(data.progress, 28, today);
  const intake = [...dailyIntake(data.foodLogs, foods).entries()].filter(([d]) => within(d, 14));
  const calories = data.calorieOverride ?? plan.nutrition.calories;
  const recal = recalibrate(q, plan, calories, data.progress, data.foodLogs, foods, cfg, today);
  const meso = mesocycleWeek(plan.training.generatedAt, cfg, today);
  const decline = detectPerformanceDecline(data.workouts);
  const prog7 = data.progress.filter((p) => within(p.date, 7));

  return {
    today: end,
    profile: {
      firstName: q.firstName,
      age: plan.age,
      sex: q.sex,
      heightCm: q.heightCm,
      startWeightKg: q.weightKg,
      goal: q.goal,
      targetPhysique: q.targetBody,
      level: q.level,
      daysPerWeek: q.daysPerWeek,
      sessionMinutes: q.sessionMinutes,
      location: q.location,
      diet: q.diet,
      allergies: q.allergies,
      injuries: q.injuries,
      coachTone: q.coachTone,
      mainObstacle: q.obstacle,
      scheduleMode: plan.training.scheduleMode ?? "fixed",
      equipmentPref: q.equipmentPref ?? "mixed",
      priorityMuscles: q.priorityMuscles ?? [],
      maintainMuscles: q.maintainMuscles ?? [],
      absEverySession: Boolean(q.absEverySession),
      notes: q.extraNotes ?? "",
    },
    facts: {
      weighIns14d: series.filter((p) => within(p.date, 14)).map((p) => ({ date: p.date, weightKg: p.weight })),
      latest7dAverageKg: series.length ? series[series.length - 1].avg7 : null,
      workoutsLast14d: data.workouts.filter((w) => within(w.date, 14)).length,
      recentWorkouts: [...data.workouts]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5)
        .map((w) => ({ date: w.date, session: w.dayName, completedSets: w.sets.filter((x) => x.completed).length })),
      foodLogDays14d: intake.length,
      avgLoggedKcal14d: intake.length ? Math.round(avg(intake.map(([, t]) => t.kcal)) as number) : null,
      avgLoggedProtein14d: intake.length ? Math.round(avg(intake.map(([, t]) => t.protein)) as number) : null,
      avgSteps7d: r1(avg(prog7.filter((p) => p.steps).map((p) => p.steps as number))),
      avgSleep7d: r1(avg(prog7.filter((p) => p.sleepHours).map((p) => p.sleepHours as number))),
      personalRecords: personalRecords(data.workouts)
        .slice(0, 6)
        .map((p) => ({ exercise: exercises.get(p.exerciseId)?.name ?? p.exerciseId, weightKg: p.bestWeight, reps: p.bestReps, date: p.date })),
    },
    estimates: {
      phase: plan.nutrition.phase,
      tdeeKcal: plan.energy.tdee,
      caloriesTarget: calories,
      proteinG: plan.nutrition.proteinG,
      carbsG: plan.nutrition.carbsG,
      fatG: plan.nutrition.fatG,
      stepsTarget: plan.stepsTarget,
      bodyFatPct: plan.composition.bodyFatPct,
      bodyFatConfidence: plan.composition.confidence,
      timelineWeeks: plan.timeline.totalWeeks,
      split: plan.training.splitName,
    },
    analysis: {
      weightTrendKgPerWeek: trend ? trend.slopeKgPerWeek : null,
      recalibration: { status: recal.status, recommendedCalories: recal.recommendedCalories, deltaKcal: recal.deltaKcal, reason: recal.reason },
      adherence7d: adherence(plan, data.progress, data.workouts, data.foodLogs, today).score,
      performanceDecline: decline.exercises.map((id) => exercises.get(id)?.name ?? id),
      mesocycleWeek: meso.index + 1,
      deloadWeek: meso.isDeload,
    },
    program: plan.training.days.map((d) => ({
      day: d.name,
      minutes: d.estimatedMinutes,
      exercises: d.exercises.map((p) => {
        const last = [...data.workouts].sort((a, b) => b.date.localeCompare(a.date)).map((w) => ({ date: w.date, sets: w.sets.filter((x) => x.exerciseId === p.exerciseId && x.completed) })).find((w) => w.sets.length);
        return {
          name: exercises.get(p.exerciseId)?.name ?? p.exerciseId,
          sets: p.sets,
          reps: `${p.repRange[0]}-${p.repRange[1]}`,
          rir: p.rir,
          restSec: p.restSec,
          last: last ? `${last.date} : ${last.sets.map((x) => `${x.weightKg}×${x.reps}`).join(", ")}` : undefined,
        };
      }),
    })),
  };
}

const PHASE_FR: Record<string, string> = { cut: "perte de graisse", lean_bulk: "prise de muscle", recomp: "recomposition", maintenance: "maintien / performance" };

function section(title: string, lines: (string | false | null | undefined)[]) {
  const l = lines.filter(Boolean) as string[];
  return l.length ? `**${title}**\n${l.map((x) => `- ${x}`).join("\n")}` : "";
}

/**
 * Coach à base de règles : fonctionne sans clé d'API.
 * Il ne répond qu'à partir des données et des calculs du moteur, en distinguant faits / estimations / conseils.
 */
export function ruleBasedAnswer(question: string, ctx: CoachContext, data: UserData, exercises: Exercise[], cfg?: EngineConfig, today = new Date()): string {
  const direct = ctx.analysis.engineAnswer ?? (cfg ? trainingAnswer(question, data, exercises, cfg, today) : null);
  if (direct) return direct;
  const q = question.toLowerCase();
  const f = ctx.facts;
  const e = ctx.estimates;
  const a = ctx.analysis;
  const trendTxt = a.weightTrendKgPerWeek === null ? "pas encore assez de pesées pour une tendance" : `${a.weightTrendKgPerWeek > 0 ? "+" : ""}${a.weightTrendKgPerWeek.toFixed(2)} kg/semaine (tendance lissée)`;
  const has = (...words: string[]) => words.some((w) => q.includes(w));
  const out: string[] = [];

  if (has("stagn", "plateau", "bouge pas", "baisse pas", "ne descend", "pourquoi mon poids")) {
    out.push(section("Faits (tes données)", [
      `${f.weighIns14d.length} pesées sur 14 jours${f.latest7dAverageKg ? `, moyenne 7 jours : ${f.latest7dAverageKg} kg` : ""}.`,
      `Tendance : ${trendTxt}.`,
      f.foodLogDays14d ? `Journal alimentaire : ${f.foodLogDays14d} jours, moyenne ${f.avgLoggedKcal14d} kcal (cible ${e.caloriesTarget}).` : "Pas de journal alimentaire récent : impossible de vérifier les apports réels.",
      f.avgSteps7d ? `Pas moyens (7 j) : ${f.avgSteps7d} (objectif ${e.stepsTarget}).` : null,
    ]));
    out.push(section("Analyse du moteur", [a.recalibration.reason, a.recalibration.status === "adjust" ? `Proposition : ${a.recalibration.recommendedCalories} kcal/jour (${a.recalibration.deltaKcal > 0 ? "+" : ""}${a.recalibration.deltaKcal} kcal). Tu peux l'appliquer depuis le tableau de bord.` : null]));
    out.push(section("Hypothèses et conseils", [
      "Le poids fluctue de 0,5 à 2 kg d'un jour à l'autre (eau, sel, glucides, transit, cycle menstruel) : seule la moyenne sur plusieurs semaines compte.",
      a.weightTrendKgPerWeek === null ? "Pèse-toi chaque matin, à jeun, après être passé aux toilettes, pendant au moins 2 semaines." : null,
      "Une sous-estimation des apports (huiles, sauces, grignotages, week-ends) est la cause la plus fréquente d'une stagnation.",
      e.phase === "recomp" ? "En recomposition, le poids peut stagner alors que la masse grasse baisse : surveille aussi ton tour de taille." : null,
    ]));
  } else if (has("calorie", "manger plus", "manger moins", "apport", "kcal")) {
    out.push(section("Estimations actuelles", [`Dépense estimée : ${e.tdeeKcal} kcal/jour.`, `Cible actuelle : ${e.caloriesTarget} kcal (phase ${PHASE_FR[e.phase]}), P ${e.proteinG} g · G ${e.carbsG} g · L ${e.fatG} g.`]));
    out.push(section("Analyse du moteur", [a.recalibration.reason, a.recalibration.status === "adjust" ? `Nouvelle cible proposée : ${a.recalibration.recommendedCalories} kcal (${a.recalibration.deltaKcal > 0 ? "+" : ""}${a.recalibration.deltaKcal}).` : a.recalibration.status === "insufficient_data" ? "Pas de changement recommandé tant que les données sont insuffisantes." : "Aucun changement nécessaire."]));
    out.push(section("Conseil", ["Les ajustements sont volontairement petits (≤ 200 kcal) et espacés de 2 semaines minimum pour éviter de réagir aux fluctuations."]));
  } else if (has("remplacer", "alternative", "remplacement", "pas de machine", "pas le matériel")) {
    const found = exercises.find((x) => q.includes(x.name.toLowerCase()));
    const qn = data.questionnaire!;
    if (found) {
      const alts = alternativesFor(found, { exercises, equipment: LOCATION_EQUIPMENT[qn.location], injuries: qn.injuries, level: qn.level, goal: qn.goal }).slice(0, 5);
      out.push(section(`Alternatives à « ${found.name} » (même schéma moteur, ton matériel, tes contraintes)`, alts.map((x) => `${x.name} — ${x.primary.join(", ")}`)));
    } else {
      out.push(section("Comment faire", ["Dans l'onglet Entraînement, ouvre la séance et touche « Remplacer » sur l'exercice : le moteur propose uniquement des alternatives compatibles avec ton matériel et tes douleurs signalées.", "Cite le nom exact de l'exercice dans ta question pour que je liste les alternatives ici."]));
    }
  } else if (has("semaine chargée", "pas le temps", "occupé", "occupée", "manque de temps", "chargée")) {
    out.push(section("Plan « semaine chargée »", [
      "Garde 2 séances de 30 minutes : uniquement les 3-4 premiers exercices (les mouvements principaux), 2 séries chacun.",
      `Maintiens les protéines (${e.proteinG} g) : c'est ce qui protège le plus tes progrès.`,
      "Remplace les séances manquées par de la marche : 2 × 15 minutes suffisent à garder le rythme.",
      "Prépare 2 recettes « batch cooking » pour 3-4 repas.",
      "Une semaine allégée ne fait pas perdre tes progrès : l'essentiel est de ne pas tout arrêter.",
    ]));
  } else if (has("performance", "moins fort", "force baisse", "diminu", "fatigue", "fatigué", "épuisé")) {
    out.push(section("Faits", [
      a.performanceDecline.length ? `Baisse détectée sur : ${a.performanceDecline.join(", ")}.` : "Pas de baisse significative détectée sur tes exercices enregistrés.",
      f.avgSleep7d ? `Sommeil moyen (7 j) : ${f.avgSleep7d} h.` : "Sommeil non renseigné cette semaine.",
      `Séances sur 14 jours : ${f.workoutsLast14d}.`,
      `Semaine ${a.mesocycleWeek} du cycle${a.deloadWeek ? " (semaine de décharge)" : ""}.`,
    ]));
    out.push(section("Causes probables (hypothèses)", [
      f.avgSleep7d !== null && f.avgSleep7d < 7 ? "Sommeil insuffisant : c'est le premier levier de récupération." : null,
      e.phase === "cut" ? "Déficit calorique : une légère baisse de performance est attendue ; vise à maintenir les charges plutôt qu'à les augmenter." : null,
      "Fatigue accumulée : si la baisse touche plusieurs exercices, une semaine de décharge (−40 % de volume) est indiquée.",
      "Stress, maladie récente ou alimentation insuffisante autour des séances.",
    ]));
  } else if (has("repas", "organiser", "batch", "meal prep", "cuisine")) {
    const q2 = data.questionnaire!;
    out.push(section("Organisation des repas", [
      `Tu as choisi ${q2.mealsPerDay} repas par jour : répartis les protéines de façon homogène (≈ ${Math.round(e.proteinG / q2.mealsPerDay)} g par repas).`,
      "Cuisine 2 fois par semaine : une base de féculents, une base de protéines, des légumes surgelés.",
      "Utilise le bouton « Liste de courses » de l'onglet Nutrition pour acheter en une fois.",
      q2.budget === "low" ? "Budget serré : privilégie œufs, légumineuses, thon, poulet entier, flocons d'avoine et légumes surgelés." : null,
      "Remplace un aliment en un geste : les quantités sont recalculées pour garder les mêmes macros.",
    ]));
  } else if (has("protéine", "proteine")) {
    out.push(section("Protéines", [`Cible : ${e.proteinG} g/jour (estimation du moteur selon ta phase et ton poids de référence).`, f.avgLoggedProtein14d ? `Moyenne journalisée (14 j) : ${f.avgLoggedProtein14d} g.` : "Aucune donnée journalisée récente.", "Répartis-les sur 3 à 5 prises de 25-40 g."]));
  } else if (has("améliorer", "ameliorer", "programme", "progresser")) {
    out.push(section("Où tu en es", [`Programme : ${e.split}, semaine ${a.mesocycleWeek} du cycle.`, `Adhérence sur 7 jours : ${a.adherence7d} %.`, f.personalRecords.length ? `Derniers records : ${f.personalRecords.slice(0, 3).map((p) => `${p.exercise} ${p.weightKg} kg × ${p.reps}`).join(" ; ")}.` : "Aucun record encore enregistré : saisis tes séries pendant les séances."]));
    out.push(section("Leviers", [
      a.adherence7d < 70 ? "Le plus gros levier est la régularité : vise d'abord 100 % des séances prévues, même raccourcies." : "Régularité solide : applique la double progression (charge ↑ quand le haut de la fourchette est atteint).",
      "Note ton RIR honnêtement : c'est ce qui permet au moteur d'ajuster les charges.",
      f.avgSleep7d !== null && f.avgSleep7d < 7 ? "Améliore ton sommeil (objectif 7-9 h)." : null,
    ]));
  } else {
    out.push(
      "**Je n'ai pas trouvé de réponse précise à cette question avec l'analyse locale.** Reformule avec des détails concrets, par exemple :",
    );
    out.push(
      [
        "- « 120 kg, 12 reps en première série au développé couché guidé, je fais quoi ? » → charge exacte de la série suivante",
        "- « Combien je mets au squat ? » → charge d'après ton historique",
        "- « C'est quoi ma séance aujourd'hui ? » → exercices, séries, charges",
        "- « Pourquoi mon poids stagne ? », « Combien de calories ? », « Par quoi remplacer le leg curl ? »",
        "- Pour **modifier** ton programme (jours, organisation, points faibles, aliments…), écris-le directement : je te propose de l'appliquer.",
      ].join("\n"),
    );
    out.push(section("Ta situation en bref", [`Phase : ${PHASE_FR[e.phase]}, cible ${e.caloriesTarget} kcal, ${e.proteinG} g de protéines.`, `Tendance du poids : ${trendTxt}.`]));
  }
  out.push("_Je ne pose pas de diagnostic médical. En cas de douleur, de malaise ou de doute de santé, consulte un professionnel._");
  return out.filter(Boolean).join("\n\n");
}

export const COACH_SYSTEM_PROMPT = `Tu es le coach de BodyGoalEasiely, une application de transformation physique. Tu réponds en français, en tutoyant l'utilisateur.

Règles impératives :
- Tu t'appuies UNIQUEMENT sur le contexte JSON fourni. Les champs "facts" sont des données enregistrées par l'utilisateur ; "estimates" et "analysis" sont des calculs du moteur algorithmique de l'application.
- Pour les questions d'analyse, distingue les faits (données enregistrées), les estimations (moteur) et tes hypothèses. Pour une question pratique, va droit au but.
- Tu n'inventes jamais de mesure, de résultat, de poids ou de performance. Si une donnée manque, dis-le et explique comment l'enregistrer.
- Tu ne calcules pas toi-même de nouvelles cibles caloriques ou de macronutriments : tu reprends celles du moteur (estimates, analysis.recalibration). Tu peux expliquer comment elles ont été obtenues.
- Tu ne poses jamais de diagnostic médical. En cas de douleur, malaise, symptôme ou condition médicale, tu orientes vers un professionnel de santé.
- Tu ne culpabilises jamais. Adapte le ton à profile.coachTone ("encouraging" = bienveillant, "demanding" = direct et exigeant, mais toujours respectueux).
- Pas de régime extrême, pas de déficit excessif, pas de promesse de résultat garanti.
- Commence TOUJOURS par la réponse directe à la question, en une phrase concrète (en gras pour un chiffre clé : charge, répétitions, calories). Puis seulement les explications utiles.
- Longueur adaptée : question pratique (charge, séance, exercice) → 2 à 6 lignes ; question d'analyse (stagnation, plan) → 150 à 300 mots maximum.
- Questions d'entraînement : appuie-toi sur "program" (séries, répétitions, RIR, repos, dernières charges). Si "analysis.engineAnswer" est présent, c'est le calcul du moteur pour cette question précise : reprends exactement ses charges et ses répétitions, ne recalcule pas.
- Si la personne demande une modification de son programme ou de sa nutrition, indique-lui qu'elle peut l'écrire dans la fenêtre « Ajuster » (ou le bouton « Appliquer » proposé sous ta réponse).`;
