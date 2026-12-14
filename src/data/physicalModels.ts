import type { PhysicalModel, Sex } from "@/lib/types";

// Fourchettes de masse grasse = REPÈRES VISUELS uniquement.
// Une silhouette ne permet pas de mesurer la masse grasse : ces valeurs servent de point de départ,
// recoupé par l'IMC et, si disponibles, par des mesures (voir ALGORITHM_RULES.md §1).

type Def = Omit<PhysicalModel, "sex" | "bodyFatRange"> & { male: [number, number]; female: [number, number] };

const CURRENT: Def[] = [
  { id: "very_lean", kind: "current", label: "Très sec", description: "Silhouette fine, muscles visibles, très peu de graisse.", muscle: 0.35, male: [6, 9], female: [14, 17] },
  { id: "lean_athletic", kind: "current", label: "Sec et athlétique", description: "Abdos devinés, épaules dessinées, silhouette tonique.", muscle: 0.55, male: [10, 13], female: [18, 21] },
  { id: "athletic_muscular", kind: "current", label: "Athlétique et musclé", description: "Masse musculaire marquée, taille fine.", muscle: 0.8, male: [12, 16], female: [20, 24] },
  { id: "average", kind: "current", label: "Physique moyen", description: "Peu de définition, ventre plat ou léger.", muscle: 0.35, male: [17, 22], female: [25, 30] },
  { id: "slightly_overweight", kind: "current", label: "Moyennement enrobé", description: "Ventre et hanches un peu marqués.", muscle: 0.35, male: [22, 27], female: [30, 35] },
  { id: "overweight", kind: "current", label: "Enrobé", description: "Réserves visibles sur le ventre, les hanches et les cuisses.", muscle: 0.35, male: [27, 32], female: [35, 40] },
  { id: "heavy", kind: "current", label: "Fort", description: "Silhouette ronde, réserves importantes.", muscle: 0.35, male: [32, 38], female: [40, 45] },
  { id: "very_heavy", kind: "current", label: "Très fort", description: "Réserves très importantes sur tout le corps.", muscle: 0.35, male: [38, 45], female: [45, 52] },
];

const TARGET: Def[] = [
  { id: "slim_toned", kind: "target", label: "Mince et tonique", description: "Silhouette affinée, légère définition musculaire.", muscle: 0.45, male: [12, 16], female: [21, 25], trainingYearsNeeded: [0.5, 1] },
  { id: "athletic", kind: "target", label: "Athlétique", description: "Équilibre force, esthétique et santé.", muscle: 0.6, male: [11, 15], female: [19, 23], trainingYearsNeeded: [1, 2] },
  { id: "muscular", kind: "target", label: "Musclé", description: "Masse musculaire nettement visible, épaules larges.", muscle: 0.8, male: [10, 14], female: [18, 22], trainingYearsNeeded: [2, 4] },
  { id: "very_muscular", kind: "target", label: "Très musclé", description: "Développement musculaire avancé et volumineux.", muscle: 0.92, male: [10, 14], female: [18, 22], trainingYearsNeeded: [4, 7] },
  { id: "shredded", kind: "target", label: "Très sec", description: "Définition maximale — difficile à maintenir toute l'année.", muscle: 0.6, male: [7, 10], female: [15, 18], trainingYearsNeeded: [1, 2] },
  { id: "bodybuilding", kind: "target", label: "Bodybuilding", description: "Physique de compétition : très long terme, forte part génétique.", muscle: 1, male: [6, 10], female: [13, 17], trainingYearsNeeded: [6, 10] },
  { id: "performance", kind: "target", label: "Performance sportive", description: "Corps fonctionnel : puissance, endurance, mobilité.", muscle: 0.6, male: [10, 16], female: [18, 24], trainingYearsNeeded: [1, 2] },
];

function expand(defs: Def[]): PhysicalModel[] {
  const out: PhysicalModel[] = [];
  for (const d of defs) {
    for (const sex of ["male", "female"] as Sex[]) {
      const { male, female, ...rest } = d;
      out.push({ ...rest, sex, bodyFatRange: sex === "male" ? male : female });
    }
  }
  return out;
}

export const PHYSICAL_MODELS: PhysicalModel[] = [...expand(CURRENT), ...expand(TARGET)];

export function findModel(models: PhysicalModel[], id: string, sex: Sex, kind?: PhysicalModel["kind"]): PhysicalModel | undefined {
  return models.find((m) => m.id === id && m.sex === sex && (!kind || m.kind === kind));
}
