import type { Allergen, Diet, Equipment, Goal, InjuryArea, Level, MealType, MedicalFlag, Muscle, Phase, TrainingLocation } from "./types";

export const APP_NAME = "BodyGoalEasiely";

export const GOAL_LABEL: Record<Goal, string> = {
  muscle_gain: "Prise de muscle",
  fat_loss: "Perte de graisse",
  recomposition: "Recomposition",
  strength: "Force",
  endurance: "Endurance",
};
export const LEVEL_LABEL: Record<Level, string> = { beginner: "Débutant", intermediate: "Intermédiaire", advanced: "Avancé" };
export const LOCATION_LABEL: Record<TrainingLocation, string> = { gym: "Salle complète", home_equipment: "Maison avec matériel", home_bodyweight: "Maison sans matériel" };
export const PHASE_LABEL: Record<Phase, string> = { cut: "Perte de graisse", lean_bulk: "Prise de muscle", recomp: "Recomposition", maintenance: "Maintien / performance" };
export const DIET_LABEL: Record<Diet, string> = { omnivore: "Omnivore", vegetarian: "Végétarien", vegan: "Végétalien", pescatarian: "Pescétarien", halal: "Halal", no_pork: "Sans porc" };
export const ALLERGEN_LABEL: Record<Allergen, string> = { gluten: "Gluten", lactose: "Lactose", nuts: "Fruits à coque", peanuts: "Arachides", eggs: "Œufs", fish: "Poisson", shellfish: "Crustacés", soy: "Soja" };
export const INJURY_LABEL: Record<InjuryArea, string> = { shoulder: "Épaule", knee: "Genou", lower_back: "Bas du dos", wrist_elbow: "Poignet / coude", hip: "Hanche", neck: "Cou", ankle: "Cheville" };
export const MEDICAL_LABEL: Record<MedicalFlag, string> = {
  pregnancy: "Grossesse ou post-partum",
  cardiac: "Problème cardiaque",
  hypertension: "Hypertension",
  diabetes: "Diabète",
  eating_disorder_history: "Antécédent de trouble alimentaire",
  recent_surgery: "Chirurgie récente",
  other: "Autre condition médicale",
};
export const MEAL_LABEL: Record<MealType, string> = { breakfast: "Petit-déjeuner", lunch: "Déjeuner", dinner: "Dîner", snack: "Collation" };
export const MUSCLE_LABEL: Record<Muscle, string> = {
  chest: "Pectoraux", lats: "Grand dorsal", upper_back: "Haut du dos", traps: "Trapèzes", front_delts: "Épaules (avant)", side_delts: "Épaules (latéral)", rear_delts: "Épaules (arrière)",
  biceps: "Biceps", triceps: "Triceps", forearms: "Avant-bras", abs: "Abdominaux", obliques: "Obliques", lower_back: "Lombaires", glutes: "Fessiers", quads: "Quadriceps",
  hamstrings: "Ischio-jambiers", adductors: "Adducteurs", calves: "Mollets", cardio: "Cardio",
};
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  barbell: "Barre", dumbbell: "Haltères", machine: "Machine", cable: "Poulie", bench: "Banc", pullup_bar: "Barre de traction", band: "Élastique", kettlebell: "Kettlebell", bodyweight: "Poids du corps", cardio_machine: "Machine cardio",
};
export const DAY_LABEL = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const DAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
