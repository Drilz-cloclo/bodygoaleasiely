/**
 * Visites guidées « projecteur » : la page s'assombrit, une zone est mise en avant
 * avec une courte explication. Une visite des onglets, puis une visite par page.
 *
 * Les cibles sont des sélecteurs CSS (attributs `data-tour` / `data-tab`).
 * Une liste = première cible visible (ex. barre latérale sur ordinateur, menu « Plus » sur mobile).
 * Les étapes dont la cible est absente (fonction réservée à un forfait, rôle admin…) sont ignorées :
 * une visite se lance dès qu'au moins une de ses zones est affichée.
 */

import { PAYWALL_ENABLED } from "@/lib/features";

export interface TourStep {
  target?: string | string[];
  title: string;
  text: string;
  tier?: "Premium" | "Elite";
}

export type TourId = "nav" | "dashboard" | "training" | "session" | "nutrition" | "progress" | "coach" | "goals" | "leaderboard" | "plan" | "settings";

const nav = (href: string) => [`[data-tour="nav-${href}"]`, `[data-tour="mnav-${href}"]`, `[data-tour="mnav-more"]`];
const tab = (v: string) => `[data-tab="${v}"]`;

export const TOURS: Record<TourId, { label: string; steps: TourStep[] }> = {
  nav: {
    label: "Visite des onglets",
    steps: [
      { title: "Petit tour des onglets", text: "En 30 secondes : où trouver chaque fonction. Tu peux passer à tout moment." },
      { target: nav("/app"), title: "Accueil", text: "Ton tableau de bord : poids moyen, calories, pas, séances et objectifs du jour." },
      { target: nav("/app/training"), title: "Entraînement", text: "Ton programme de la semaine, les séances à lancer, l'historique, tes records et la bibliothèque d'exercices." },
      { target: nav("/app/nutrition"), title: "Nutrition", text: "Ta liste d'aliments du jour, l'équilibre de la semaine, ton journal, des idées de repas et les courses." },
      { target: nav("/app/progress"), title: "Progrès", text: "Courbes de poids et de tour de taille, photos privées avant / après, bilans de la semaine et du mois." },
      { target: nav("/app/coach"), title: "Coach", text: "Pose tes questions, il répond avec tes données. Donne-lui ta dernière série : il te dit la charge suivante." },
      { target: nav("/app/goals"), title: "Objectifs", text: "Objectifs du jour, défis de la semaine, badges et série de jours actifs." },
      { target: nav("/app/leaderboard"), title: "Classement", text: "Gagne des points en remplissant tes objectifs et compare ta régularité aux autres, sous pseudonyme." },
      { target: nav("/app/plan"), title: "Mon plan", text: "Ton bilan complet : calories, macros, programme, hypothèses. Tu peux y refaire le questionnaire." },
      { target: nav("/app/settings"), title: "Paramètres", text: "Profil, rappel quotidien, abonnement, export et suppression de tes données." },
      { target: nav("/app/guide"), title: "Guide", text: "Le didacticiel de 3 minutes, et ces visites, à revoir quand tu veux." },
      { target: ['[data-tour="nav-admin"]', '[data-tour="mnav-admin"]'], title: "Administration", text: "Réservé aux administrateurs : contenus, paramètres du moteur et utilisateurs." },
      { target: '[data-tour="adjust"]', title: "Ajuster", text: "Écris ce que tu veux changer (« pas le mardi », « plus de machines ») : programme et nutrition s'adaptent tout de suite." },
      { target: ['[data-tour="nav-account"]', '[data-tour="tier-badge"]'], title: "Ton compte", text: PAYWALL_ENABLED ? "Ton forfait (Free, Premium ou Elite) et la synchronisation de tes données." : "Ton profil, la synchronisation de tes données et la déconnexion." },
      { title: "Et dans chaque page ?", text: "Chaque page a sa mini-visite. Elle se lance à ta première visite, et le bouton « Visite » en haut de page la remontre." },
    ],
  },
  dashboard: {
    label: "Visite de l'accueil",
    steps: [
      { target: '[data-tour="checkin"]', title: "Point du jour", text: "Note ton poids, tes pas ou ton sommeil en quelques secondes." },
      { target: '[data-tour="dash-kpis"]', title: "Tes chiffres du jour", text: "Touche une carte pour ajouter une mesure ou ouvrir le détail." },
      { target: '[data-tour="dash-weight"]', title: "Évolution du poids", text: "La moyenne sur 7 jours lisse les variations normales de la balance." },
      { target: '[data-tour="dash-goals"]', title: "Objectifs du jour", text: "Chaque action rapporte de l'XP et fait monter ton niveau." },
      { target: '[data-tour="dash-session"]', title: "Séance du jour", text: "« Commencer » ouvre le suivi série par série, avec les charges conseillées." },
      { target: '[data-tour="dash-macros"]', title: "Macros du jour", text: "Protéines, glucides et lipides mangés aujourd'hui, d'après ton journal." },
      { target: '[data-tour="dash-regularity"]', title: "Régularité", text: "Ta régularité sur 7 jours, ton sommeil moyen et tes derniers records." },
      { target: '[data-tour="dash-recal"]', title: "Recalibrage", text: "Le moteur compare ta tendance de poids à ton objectif et propose d'ajuster tes calories.", tier: "Premium" },
    ],
  },
  training: {
    label: "Visite de l'entraînement",
    steps: [
      { target: tab("program"), title: "Programme", text: "Ta semaine, les séances à lancer et tous les réglages du programme." },
      { target: '[data-tour="tr-week"]', title: "Ta semaine", text: "Tes jours d'entraînement, la prochaine séance et où tu en es du cycle." },
      { target: '[data-tour="tr-days"]', title: "Lancer une séance", text: "« Lancer » ouvre le suivi : charges conseillées, minuterie de repos, records." },
      { target: '[data-tour="tr-extra"]', title: "Séances en plus", text: "Un footing, un match, un rappel bras ? Ajoute-le : calories, volume et délai s'adaptent." },
      { target: '[data-tour="tr-split"]', title: "Organisation", text: "Full Body, Haut / Bas, PPL… et les muscles à prioriser." },
      { target: '[data-tour="tr-schedule"]', title: "Tes jours", text: "Jours fixes, ou mode flexible si ton emploi du temps change." },
      { target: '[data-tour="tr-detail"]', title: "Détail des séances", text: "⟲ remplace un exercice, « + » en ajoute un : la séance se réajuste toute seule." },
      { target: tab("history"), title: "Historique", text: "Toutes tes séances enregistrées." },
      { target: tab("records"), title: "Records & progrès", text: "Tes records et ta courbe de progression par exercice." },
      { target: tab("library"), title: "Exercices", text: "La bibliothèque : technique, muscles travaillés et alternatives." },
    ],
  },
  session: {
    label: "Visite de la séance",
    steps: [
      { target: '[data-tour="ses-ex"]', title: "L'exercice", text: "Séries, répétitions, RIR (répétitions gardées en réserve) et temps de repos." },
      { target: '[data-tour="ses-sug"]', title: "Charge conseillée", text: "Calculée à partir de tes dernières séances sur cet exercice." },
      { target: '[data-tour="ses-tools"]', title: "Technique et remplacement", text: "ⓘ montre la technique, ⟲ propose une alternative avec ton matériel." },
      { target: '[data-tour="ses-done"]', title: "Série faite", text: "Note ta charge et tes répétitions, puis coche : la minuterie de repos démarre." },
      { target: '[data-tour="ses-finish"]', title: "Terminer", text: "Enregistre la séance : tes records sont détectés automatiquement." },
    ],
  },
  nutrition: {
    label: "Visite de la nutrition",
    steps: [
      { target: tab("list"), title: "Ma liste du jour", text: "Combien de portions par groupe et quels aliments choisir, avec les quantités. « + » ajoute au journal." },
      { target: tab("balance"), title: "Équilibre semaine", text: "Ton bilan du lundi au dimanche, et quoi manger pour boucler la semaine." },
      { target: tab("journal"), title: "Journal", text: "Note ce que tu manges : base d'aliments ou produits du commerce." },
      { target: tab("today"), title: "Idées de repas", text: "Des repas tout prêts, calculés sur tes besoins." },
      { target: tab("week"), title: "Menus semaine", text: "Sept jours de menus, avec remplacement d'aliments.", tier: "Premium" },
      { target: tab("foods"), title: "Aliments", text: "Les valeurs nutritionnelles, et tes propres aliments." },
      { target: tab("recipes"), title: "Recettes", text: "Toutes les recettes, et les tiennes avec Premium." },
      { target: tab("shopping"), title: "Courses", text: "La liste générée depuis tes menus, avec le budget estimé.", tier: "Premium" },
    ],
  },
  progress: {
    label: "Visite des progrès",
    steps: [
      { target: '[data-tour="pg-checkin"]', title: "Point du jour", text: "Poids, tour de taille, pas et sommeil." },
      { target: tab("tracking"), title: "Suivi", text: "Courbes de poids et de tour de taille, et tout l'historique." },
      { target: tab("photos"), title: "Photos", text: "Privées, jamais partagées, avec un comparateur avant / après." },
      { target: tab("reviews"), title: "Bilans", text: "Le résumé de ta semaine et de ton mois." },
    ],
  },
  coach: {
    label: "Visite du coach",
    steps: [
      {
        target: '[data-tour="gate-ai_coach"]',
        title: "Coach IA",
        text: "Il répond à tes questions avec tes données et, en séance, te donne la charge exacte de la série suivante.",
        tier: "Premium",
      },
      { target: '[data-tour="coach-chat"]', title: "La conversation", text: "Le coach s'appuie sur tes vraies données et sépare faits, estimations et hypothèses." },
      { target: '[data-tour="coach-input"]', title: "Ta question", text: "En séance, écris par exemple « 120 kg × 12 au développé couché guidé » : il te donne la charge de la série suivante." },
      { target: '[data-tour="coach-faq"]', title: "Questions fréquentes", text: "Des questions toutes prêtes pour démarrer." },
    ],
  },
  goals: {
    label: "Visite des objectifs",
    steps: [
      { target: '[data-tour="goals-level"]', title: "Niveau", text: "Séances, journal, pas et pesées rapportent de l'XP." },
      { target: '[data-tour="goals-streak"]', title: "Série", text: "Tes jours actifs d'affilée. Un oubli par semaine ne la casse pas." },
      { target: '[data-tour="goals-coach"]', title: "Message du coach", text: "Si la semaine est difficile, il propose d'alléger : jamais de culpabilité." },
      { target: '[data-tour="goals-today"]', title: "Aujourd'hui", text: "Tes objectifs du jour." },
      { target: '[data-tour="goals-challenges"]', title: "Défis de la semaine", text: "Remis à zéro chaque lundi." },
      { target: '[data-tour="goals-badges"]', title: "Badges", text: "À débloquer au fil de tes progrès." },
    ],
  },
  leaderboard: {
    label: "Visite du classement",
    steps: [
      { target: '[data-tour="lb-hero"]', title: "Ton score de la semaine", text: "Tes points, ta ligue (Bronze → Diamant) et combien il t'en manque pour dépasser la personne devant toi." },
      { target: '[data-tour="lb-join"]', title: "Rejoindre", text: "Sous pseudonyme : seuls tes points et compteurs sont visibles, jamais ton poids ni tes photos." },
      { target: '[data-tour="lb-earn"]', title: "Gagner des points", text: "Chaque objectif du jour rempli rapporte des points. Touche-en un pour aller le remplir." },
      { target: ['[data-tour="lb-podium"]', '[data-tour="lb-board"]'], title: "Le classement", text: "Par points de la semaine, par série ou par niveau. Remise à zéro chaque lundi." },
    ],
  },
  plan: {
    label: "Visite du plan",
    steps: [
      { target: '[data-tour="plan-update"]', title: "Mettre à jour", text: "Ta situation change ? Refais le questionnaire : tout le plan est recalculé." },
      { target: '[data-tour="plan-energy"]', title: "Énergie et macros", text: "Tes calories et macros, ajustables dans des bornes sûres." },
      { target: '[data-tour="plan-program"]', title: "Programme", text: "Ton programme détaillé. « + » ajoute un exercice, le reste de la séance s'adapte." },
      { target: '[data-tour="plan-assumptions"]', title: "Hypothèses et limites", text: "Ce sur quoi reposent les estimations : rien n'est caché." },
    ],
  },
  settings: {
    label: "Visite des paramètres",
    steps: [
      { target: tab("profile"), title: "Profil", text: "Ton nom, ton objectif et tes réponses au questionnaire." },
      { target: tab("privacy"), title: "Confidentialité", text: "Consentements, export de toutes tes données et suppression du compte." },
      { target: tab("reminders"), title: "Rappels", text: "Un rappel par jour, à l'heure de ton choix." },
      { target: tab("subscription"), title: "Abonnement", text: "Free, Premium ou Elite : ce que chaque forfait inclut." },
    ],
  },
};

/** Visite de la page affichée (aucune pour le guide). */
export function tourIdForPath(path: string): TourId | null {
  if (path === "/app") return "dashboard";
  if (path.startsWith("/app/training/session/")) return "session";
  const m: [string, TourId][] = [
    ["/app/training", "training"],
    ["/app/nutrition", "nutrition"],
    ["/app/progress", "progress"],
    ["/app/coach", "coach"],
    ["/app/goals", "goals"],
    ["/app/leaderboard", "leaderboard"],
    ["/app/plan", "plan"],
    ["/app/settings", "settings"],
  ];
  return m.find(([p]) => path.startsWith(p))?.[1] ?? null;
}

export const TOUR_EVENT = "bge:tour";
export const TOURS_DONE_KEY = "bge.tours.done";
export const TOURS_OFF_KEY = "bge.tours.off";

export function toursDone(): TourId[] {
  try {
    const v = JSON.parse(localStorage.getItem(TOURS_DONE_KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
export function markTourDone(id: TourId) {
  const d = toursDone();
  if (!d.includes(id)) localStorage.setItem(TOURS_DONE_KEY, JSON.stringify([...d, id]));
}
export function resetTours() {
  localStorage.removeItem(TOURS_DONE_KEY);
  localStorage.removeItem(TOURS_OFF_KEY);
}
export function startTour(id: TourId, chain?: TourId | null) {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { id, chain } }));
}
