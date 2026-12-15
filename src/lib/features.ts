import type { Tier } from "./types";

// Fonctionnalités par forfait. Modifier ce tableau suffit à changer la monétisation.
export type Feature =
  | "questionnaire"
  | "initial_program"
  | "basic_tracking"
  | "advanced_nutrition"
  | "custom_programs"
  | "full_stats"
  | "auto_adaptation"
  | "ai_coach"
  | "ai_adjust"
  | "deep_analysis"
  | "specialized_programs"
  | "advanced_tracking";

export const TIER_FEATURES: Record<Tier, Feature[]> = {
  free: ["questionnaire", "initial_program", "basic_tracking"],
  premium: ["questionnaire", "initial_program", "basic_tracking", "advanced_nutrition", "custom_programs", "full_stats", "auto_adaptation", "ai_adjust"],
  elite: [
    "questionnaire", "initial_program", "basic_tracking", "advanced_nutrition", "custom_programs", "full_stats", "auto_adaptation",
    "ai_adjust", "ai_coach", "deep_analysis", "specialized_programs", "advanced_tracking",
  ],
};

export const TIER_INFO: Record<Tier, { name: string; price: string; tagline: string; perks: string[] }> = {
  free: {
    name: "Free",
    price: "0 €",
    tagline: "Pour démarrer",
    perks: ["Questionnaire et profil physique", "Programme initial personnalisé", "Calories, macros et liste d'aliments du jour", "Ajustements instantanés (commandes simples)", "Suivi du poids et des séances"],
  },
  premium: {
    name: "Premium",
    price: "9,99 € / mois",
    tagline: "Pour progresser",
    perks: ["Ajustement par IA en langage naturel", "Menus et recettes personnalisés", "Liste de courses et remplacements intelligents", "Statistiques complètes", "Recalibrage automatique des calories", "Personnalisation du programme"],
  },
  elite: {
    name: "Elite",
    price: "19,99 € / mois",
    tagline: "Accompagnement complet",
    perks: ["Tout Premium", "Coach IA conversationnel", "Analyse approfondie et bilans mensuels", "Programmes spécialisés", "Suivi avancé : photos et comparateur"],
  },
};

export function hasFeature(tier: Tier | undefined, feature: Feature): boolean {
  return TIER_FEATURES[tier ?? "free"].includes(feature);
}

export function requiredTier(feature: Feature): Tier {
  if (TIER_FEATURES.free.includes(feature)) return "free";
  if (TIER_FEATURES.premium.includes(feature)) return "premium";
  return "elite";
}
