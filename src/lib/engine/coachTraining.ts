import type { Exercise, PrescribedExercise, Questionnaire, TrainingProgram, UserData, WorkoutDay } from "@/lib/types";
import type { EngineConfig } from "./config";
import { norm } from "./adjust";
import { applyMesocycle, e1rm, lastSetsFor, mesocycleWeek, roundLoad, suggestLoad } from "./progression";
import { nextSession } from "./schedule";
import { schemeFor } from "./training";

// Réponses « en séance » du coach : à partir d'une série décrite en langage courant
// (« 120 kg, 12 reps en première série au développé couché guidé »), le moteur calcule
// la charge des séries suivantes et de la prochaine séance. Aucun modèle de langage requis.

/* ----------------------------------- Lecture ----------------------------------- */

const NUMBER_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13,
  quatorze: 14, quinze: 15, seize: 16, "dix-sept": 17, "dix-huit": 18, "dix-neuf": 19, vingt: 20, trente: 30,
};
const ORDINALS: Record<string, number> = { premiere: 1, "1re": 1, "1ere": 1, "1er": 1, deuxieme: 2, seconde: 2, "2e": 2, "2eme": 2, troisieme: 3, "3e": 3, "3eme": 3, quatrieme: 4, "4e": 4, "4eme": 4, cinquieme: 5, "5e": 5, "5eme": 5 };

/** Abréviations courantes de salle → mots des noms d'exercices. */
const ALIASES: [RegExp, string][] = [
  [/\bdc\b|\bbench( press)?\b/g, "developpe couche"],
  [/\bdi\b/g, "developpe incline"],
  [/\bdm\b|\bmilitaire\b/g, "developpe militaire"],
  [/\bsdt\b|\bdeadlift\b/g, "souleve de terre"],
  [/\brdl\b/g, "souleve de terre roumain"],
  [/\bsmith\b|\bcadre guide\b|\bmachine guidee?\b/g, "guide smith"],
  [/\bpresse a? ?jambes?\b|\bleg press\b/g, "presse a cuisses"],
  [/\blat pull ?down\b|\btirage poitrine\b|\btirage nuque\b/g, "tirage vertical"],
  [/\btirage assis\b|\bseated row\b/g, "tirage horizontal"],
  [/\bpec fly\b|\bbutterfly\b/g, "pec deck"],
  [/\bpull ?ups?\b/g, "tractions"],
  [/\bhip ?thrusts?\b/g, "hip thrust"],
];

const GENERIC = new Set(["barre", "haltere", "poulie", "guide", "smith", "assi", "debout", "unilateral", "incline", "prise", "serree", "elastique", "poid", "corp", "convergente", "banc", "haut", "bas", "basse", "bra", "jambe", "sol", "mur", "chaise", "tendu", "allonge", "vers", "face", "assiste", "dos"]);
const STOP = new Set(["le", "la", "les", "de", "du", "des", "au", "aux", "a", "en", "et", "sur", "avec", "pour", "machine"]);
const words = (s: string) =>
  norm(s)
    .replace(/[()/,.-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(s|x)$/, ""));

/** Exercice le plus probable cité dans la phrase (priorité à ceux du programme). */
export function findExercise(text: string, exercises: Exercise[], inProgram: Set<string>): Exercise | null {
  let t = norm(text);
  for (const [re, rep] of ALIASES) t = t.replace(re, rep);
  const tw = new Set(words(t));
  let best: { ex: Exercise; score: number } | null = null;
  for (const ex of exercises) {
    const nw = words(ex.name);
    if (!nw.length) continue;
    const hit = nw.filter((w) => tw.has(w)).length;
    if (!hit) continue;
    const ratio = hit / nw.length;
    // Un seul mot commun : accepté s'il est distinctif (« squat », « tractions », « rowing »), avec moins de poids.
    if (hit < Math.min(2, nw.length) && nw.filter((w) => tw.has(w)).every((w) => GENERIC.has(w))) continue;
    const score = hit * 2 + ratio + (inProgram.has(ex.id) ? 1.5 : 0) - (nw.length - hit) * 0.3;
    if (!best || score > best.score) best = { ex, score };
  }
  return best?.ex ?? null;
}

export interface SetReport {
  exercise: Exercise | null;
  weightKg: number | null;
  reps: number | null;
  setIndex: number | null;
  rir: number | null;
  toFailure: boolean;
}

export function parseSetReport(text: string, exercises: Exercise[], inProgram: Set<string>): SetReport {
  let t = norm(text);
  for (const [w, n] of Object.entries(NUMBER_WORDS)) t = t.replace(new RegExp(`\\b${w}\\b(?=\\s*(reps?|repetitions?|fois|series?|en reserve)|$)`, "g"), String(n));
  t = t.replace(/(\d),(\d)/g, "$1.$2");
  let weightKg: number | null = null;
  let reps: number | null = null;
  const combo = t.match(/(\d{1,3}(?:\.\d+)?)\s*(?:kg|kilos?)?\s*[x×*]\s*(\d{1,2})\b/);
  if (combo) {
    weightKg = Number(combo[1]);
    reps = Number(combo[2]);
  }
  const w = t.match(/(\d{1,3}(?:\.\d+)?)\s*(?:kg|kilos?|kgs)\b/) ?? t.match(/\b(?:mis|charge(?: de)?|a|avec)\s+(\d{2,3}(?:\.\d+)?)\b(?!\s*(?:reps?|repetitions?|fois|series?|min|minutes|s\b|sec))/);
  if (weightKg === null && w) weightKg = Number(w[1]);
  if (reps === null) {
    const r =
      t.match(/(\d{1,2})\s*(?:reps?|repetitions?|rep\b|fois)\b/) ??
      t.match(/(?:j'en ai|j en ai|ai)\s+(?:fait|fais|mis|enchaine|sorti|reussi|tenu)\s+(\d{1,2})\b(?!\s*(?:kg|kilos?))/) ??
      t.match(/(?:fait|fais|reussi)\s+(\d{1,2})\b(?!\s*(?:kg|kilos?|series?))/);
    if (r) reps = Number(r[1]);
  }
  let setIndex: number | null = null;
  const si = t.match(/\b(premiere|1re|1ere|1er|deuxieme|seconde|2e|2eme|troisieme|3e|3eme|quatrieme|4e|4eme|cinquieme|5e|5eme|derniere)\s+serie/) ?? t.match(/\bserie\s*(?:n°|no|numero)?\s*(\d)\b/);
  if (si) setIndex = si[1] === "derniere" ? -1 : (ORDINALS[si[1]] ?? Number(si[1]));
  const toFailure = /\b(max|maximum|echec|a fond|plus rien|pu plus|pouvais plus|pouvait plus|limite|au taquet|a bloc)\b/.test(t);
  let rir: number | null = toFailure ? 0 : null;
  const rr = t.match(/(?:rir|il m'en restait|j'en avais encore|encore)\s*(\d)/) ?? t.match(/(\d)\s*(?:reps?\s*)?en reserve/);
  if (rr) rir = Number(rr[1]);
  return { exercise: findExercise(t, exercises, inProgram), weightKg, reps, setIndex, rir, toFailure };
}

/* ------------------------------------ Calcul ------------------------------------ */

export interface Prescription {
  day: WorkoutDay | null;
  p: PrescribedExercise;
  inProgram: boolean;
}

/** Prescription de l'exercice dans le programme (semaine du cycle appliquée), sinon prescription par défaut. */
export function prescriptionFor(exercise: Exercise, program: TrainingProgram, q: Questionnaire, cfg: EngineConfig, today = new Date()): Prescription {
  const week = mesocycleWeek(program.generatedAt, cfg, today);
  for (const day of program.days) {
    const p = day.exercises.find((x) => x.exerciseId === exercise.id);
    if (p) return { day, p: applyMesocycle([p], q.level, week, cfg)[0], inProgram: true };
  }
  const role = exercise.compound ? "secondary" : "accessory";
  const sch = schemeFor(q.goal, q.level, role);
  return { day: null, inProgram: false, p: { slotId: "hors-programme", exerciseId: exercise.id, pattern: exercise.pattern, role, sets: 3, repRange: sch.reps, rir: 2, restSec: sch.rest } };
}

const fmtKg = (kg: number) => `${kg.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kg`;
const fmtRest = (s: number) => (s >= 120 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);

/** Charge pour faire `reps` répétitions en gardant `rir` en réserve, d'après un 1RM estimé. */
export const loadFor = (oneRm: number, reps: number, rir: number) => oneRm / (1 + (reps + rir) / 30);

export interface SetAdvice {
  nextWeightKg: number;
  nextReps: number;
  rir: number;
  remainingSets: number;
  nextSessionKg: number;
  e1rmKg: number;
  verdict: "above" | "in_range" | "below";
  text: string;
}

export function adviseAfterSet(report: SetReport & { exercise: Exercise; weightKg: number; reps: number }, pres: Prescription): SetAdvice {
  const { exercise, weightKg, reps } = report;
  const [lo, hi] = pres.p.repRange;
  // Marge visée = celle du programme (semaine du cycle), entre 1 et 3 répétitions.
  const targetRir = Math.min(3, Math.max(1, pres.p.rir));
  // Répétitions en réserve sur la série décrite : déclarées, sinon on suppose ~1 (série dure).
  const doneRir = report.rir ?? 1;
  const oneRm = e1rm(weightKg, reps + doneRir);
  // Fatigue sur les séries suivantes de la même séance (repos complet) : plus marquée après une série à l'échec.
  const fatigue = doneRir <= 0 ? 0.97 : doneRir === 1 ? 0.98 : 0.99;
  const verdict = reps > hi ? "above" : reps < lo ? "below" : "in_range";
  const step = exercise.equipment.includes("dumbbell") && !exercise.equipment.includes("machine") ? 2 : 2.5;
  const fatigued = oneRm * fatigue;
  // Charge : au-dessus de la fourchette on monte, dedans on garde (double progression), en dessous on baisse.
  let next = weightKg;
  if (verdict === "above") next = Math.max(roundLoad(weightKg + step, exercise.equipment), roundLoad(loadFor(fatigued, Math.round((lo + hi) / 2), targetRir), exercise.equipment));
  if (verdict === "below") next = Math.min(roundLoad(weightKg - step, exercise.equipment), roundLoad(loadFor(fatigued, lo + 1, targetRir), exercise.equipment));
  // Répétitions attendues à cette charge, avec la marge visée.
  const predicted = Math.floor(30 * (fatigued / next - 1) - targetRir);
  // Série propre dans la fourchette (pas à l'échec) : on refait le même nombre de répétitions.
  const nextReps = verdict === "in_range" && doneRir >= 1 ? reps : Math.min(hi, Math.max(lo, predicted));
  const done = report.setIndex && report.setIndex > 0 ? report.setIndex : 1;
  const remainingSets = Math.max(0, pres.p.sets - done);
  // Prochaine séance (frais) : charge pour le bas de la fourchette + 1, puis double progression.
  const nextSessionReps = Math.min(hi, lo + 1);
  const nextSession = roundLoad(loadFor(oneRm, nextSessionReps, targetRir), exercise.equipment);
  const delta = next - weightKg;

  const headline =
    remainingSets > 0 || report.setIndex === null
      ? `**Prochaine série : ${fmtKg(next)} × ${nextReps} répétitions**, en gardant ${targetRir} répétition${targetRir > 1 ? "s" : ""} en réserve${pres.p.restSec ? `, après ${fmtRest(pres.p.restSec)} de repos` : ""}.`
      : `**Séance terminée sur cet exercice.** La prochaine fois, commence à **${fmtKg(nextSession)} × ${nextSessionReps}**.`;
  const lines: string[] = [];
  lines.push(
    `Ta série : ${fmtKg(weightKg)} × ${reps}${report.toFailure ? " à l'échec" : report.rir !== null ? ` (${report.rir} en réserve)` : ""} → 1RM estimé ≈ ${fmtKg(Math.round(oneRm))} (formule d'Epley).`,
  );
  const target = `${pres.inProgram ? `Ton programme prévoit` : `Repère pour ton objectif :`} ${pres.p.sets} séries de ${lo}-${hi} répétitions à ${pres.p.rir} en réserve${pres.day ? ` (${pres.day.name})` : ""}.`;
  lines.push(target);
  if (verdict === "above")
    lines.push(
      delta > 0
        ? `${reps} répétitions, c'est au-dessus de ta fourchette : la charge est trop légère pour la cible, on monte de ${fmtKg(delta)}${report.toFailure ? " (fatigue d'une série à fond déjà prise en compte)" : ""}.`
        : `${reps} répétitions, c'est au-dessus de ta fourchette, mais après une série à fond la fatigue compte : garde ${fmtKg(weightKg)} pour cette séance et monte la prochaine fois.`,
    );
  else if (verdict === "below") lines.push(`${reps} répétitions, c'est sous ta fourchette : charge trop lourde aujourd'hui, on redescend pour rester dans la cible.`);
  else lines.push(report.toFailure ? `Dans la fourchette : garde ${fmtKg(weightKg)}. Après une série à fond, attends-toi à ${nextReps} répétitions environ sur la suivante, c'est normal.` : `Dans la fourchette : garde ${fmtKg(weightKg)} et refais ${reps} répétitions ; quand toutes tes séries atteignent ${hi}, la charge monte (double progression).`);
  if (remainingSets > 0) lines.push(`Séries restantes : ${remainingSets}. Si tu dépasses ${hi} répétitions, ajoute ${fmtKg(step)} ; si tu tombes sous ${lo}, retire ${fmtKg(step * 2)}.`);
  if (remainingSets > 0 || report.setIndex === null) lines.push(`Prochaine séance : commence à ${fmtKg(nextSession)} × ${nextSessionReps} et monte de ${fmtKg(step)} quand toutes les séries atteignent ${hi} répétitions.`);
  if (report.toFailure && exercise.equipment.includes("barbell") && !exercise.equipment.includes("machine")) lines.push("À la barre libre, garde l'échec complet pour les machines ou avec un pareur.");
  return { nextWeightKg: next, nextReps, rir: targetRir, remainingSets, nextSessionKg: nextSession, e1rmKg: Math.round(oneRm * 10) / 10, verdict, text: `${headline}\n\n${lines.map((l) => `- ${l}`).join("\n")}` };
}

/* ------------------------------- Réponses du coach ------------------------------- */

const isLoadQuestion = (t: string) => /(combien|quel(le)? (poids|charge)|je (mets|met|prends|dois mettre)|je fais quoi|que faire|je dois faire quoi|faire quoi|monter|augmenter|baisser|descendre|passer a|prochaine serie|serie suivante|mtn|maintenant)/.test(t);

/**
 * Réponse « entraînement » du coach à règles. Renvoie null si la question n'en relève pas.
 */
export function trainingAnswer(question: string, data: UserData, exercises: Exercise[], cfg: EngineConfig, today = new Date()): string | null {
  const q = data.questionnaire;
  const plan = data.plan;
  if (!q || !plan) return null;
  const program = plan.training;
  const t = norm(question);
  const inProgram = new Set(program.days.flatMap((d) => d.exercises.map((x) => x.exerciseId)));
  const report = parseSetReport(question, exercises, inProgram);

  // 1. Série décrite (charge + répétitions) → charge suivante.
  if (report.weightKg !== null && report.reps !== null && report.reps > 0 && report.reps <= 50) {
    if (!report.exercise) {
      const oneRm = e1rm(report.weightKg, report.reps + (report.rir ?? 1));
      return `**Sur quel exercice ?** Avec ${fmtKg(report.weightKg)} × ${report.reps}, ton 1RM estimé est ≈ ${fmtKg(Math.round(oneRm))}. Donne-moi le nom de l'exercice (ex. « développé couché guidé ») pour que je compare à ta fourchette prévue et te donne la charge exacte.`;
    }
    const pres = prescriptionFor(report.exercise, program, q, cfg, today);
    const advice = adviseAfterSet({ ...report, exercise: report.exercise, weightKg: report.weightKg, reps: report.reps }, pres);
    return `${advice.text.replace("**Prochaine série", `**${report.exercise.name} — prochaine série`)}`;
  }

  // 2. « Combien je mets au squat ? » → charge suggérée d'après l'historique.
  if (report.exercise && (isLoadQuestion(t) || report.weightKg !== null)) {
    const pres = prescriptionFor(report.exercise, program, q, cfg, today);
    const [lo, hi] = pres.p.repRange;
    const s = suggestLoad(pres.p, report.exercise, data.workouts);
    const last = lastSetsFor(report.exercise.id, data.workouts);
    if (s.weightKg !== null) {
      return [
        `**${report.exercise.name} : ${fmtKg(s.weightKg)} × ${s.targetReps}** (${pres.p.sets} séries, ${pres.p.rir} répétitions en réserve).`,
        "",
        `- ${s.message}`,
        last ? `- Dernière fois (${last.date}) : ${last.sets.map((x) => `${x.weightKg} × ${x.reps}`).join(", ")}.` : "",
        `- Fourchette prévue : ${lo}-${hi} répétitions.`,
      ]
        .filter((x) => x !== "")
        .join("\n");
    }
    if (report.weightKg !== null) {
      return `**${report.exercise.name}** : pour te donner la charge exacte, dis-moi combien de répétitions tu as faites à ${fmtKg(report.weightKg)} (ex. « ${report.weightKg} kg, 10 reps, il m'en restait 2 »). Ta fourchette prévue : ${pres.p.sets} × ${lo}-${hi}.`;
    }
    return `**${report.exercise.name}** : pas encore de série enregistrée. Fais une première série de ${lo}-${hi} répétitions avec une charge qui te laisse ${pres.p.rir} répétitions en réserve, puis écris-moi « X kg, N reps » : je calcule la charge des séries suivantes.`;
  }

  // 3. Séance du jour.
  if (/((ma|la) seance|seance (du jour|d'aujourd'hui|aujourd'hui|de demain|suivante|prochaine)|aujourd'hui je fais|je fais quoi aujourd'hui|quelle seance|prochaine seance|qu'est-ce que je fais)/.test(t)) {
    const next = nextSession(program, data.workouts, today);
    if (!next.day) return `**Pas de séance prévue aujourd'hui.** ${next.hint}`;
    const week = mesocycleWeek(program.generatedAt, cfg, today);
    const exs = applyMesocycle(next.day.exercises, q.level, week, cfg);
    const byId = new Map(exercises.map((e) => [e.id, e]));
    return [
      `**${next.day.name}** (≈ ${next.day.estimatedMinutes} min)${week.isDeload ? " — semaine d'allègement" : ""} :`,
      "",
      ...exs.map((p) => {
        const ex = byId.get(p.exerciseId);
        const s = ex ? suggestLoad(p, ex, data.workouts) : null;
        return `- ${ex?.name ?? p.exerciseId} : ${p.sets} × ${p.repRange[0]}-${p.repRange[1]}${s?.weightKg ? ` à ${fmtKg(s.weightKg)}` : ""}, ${p.rir} en réserve, repos ${fmtRest(p.restSec)}`;
      }),
    ].join("\n");
  }
  return null;
}
