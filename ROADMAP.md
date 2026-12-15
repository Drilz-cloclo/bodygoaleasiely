# Feuille de route

## Livré (version 1)

- Landing, authentification (Supabase ou mode local), questionnaire de 35 écrans avec sauvegarde automatique
- 8 physiques actuels + « Je ne sais pas », 7 physiques visés, par sexe, comparaison actuel → visé
- Moteur algorithmique testé : composition corporelle, dépense, stratégie, calories et macros, délai, sécurité, entraînement,
  progression, fatigue, recalibrage, menus, remplacements, courses, gamification
- Bilan modifiable avant validation (calories bornées, remplacement d'exercices)
- Espaces entraînement, nutrition, progrès, coach, objectifs, plan et paramètres
- Coach IA (Anthropic) avec repli sur l'analyse du moteur
- Administration des contenus, des règles (avec garde-fous), des utilisateurs et des forfaits
- Forfaits Free / Premium / Elite, paiement Stripe facultatif
- RGPD : consentements horodatés, export, suppression complète, photos privées sans métadonnées
- Application installable (PWA) : manifeste, icônes, service worker, pages visitées disponibles hors ligne
- 120+ tests automatisés (moteur, base de données, services) ; parcours de bout en bout vérifié

## Livré (version 1.1)

- Parc de machines de salle (tirages vertical et horizontal machine, développé guidé Smith, presses convergentes, leg curl, hip thrust
  machine, abducteurs…) et préférence machines / poids libres
- Jours d'entraînement modifiables à tout moment et planning flexible (rotation, objectif hebdomadaire)
- Liste d'aliments du jour avec portions et quantités, jour d'entraînement / repos ; base étendue à 134 aliments
- Fenêtre « Ajuster » : demandes en langage naturel appliquées instantanément (IA ou analyseur local), annulables
- Champ libre « Autre chose à savoir ? » transmis à l'IA

## Livré (version 1.2)

- Organisation du programme au choix (Full Body, Haut/Bas, PPL, Haut/Bas + PPL, Arnold, Pecs-Biceps / Dos-Triceps / Jambes /
  Épaules, un muscle par jour), avec recommandation et explication des compromis
- Points faibles (plus de volume et de fréquence) et points forts (volume d'entretien, séance en double remplacée)
- Abdos à chaque séance ; durée de séance respectée en réduisant d'abord ce qui n'est pas prioritaire
- L'ajustement comprend ces demandes (« les jambes c'est mon point fort », « moi j'aime pecs-biceps / dos-triceps… ») et affiche
  la nouvelle semaine avec la durée de chaque séance

## Avant une mise en production commerciale

- [ ] Compléter les mentions légales (éditeur, hébergeur, médiateur) et faire relire CGU et politique de confidentialité par un juriste
- [ ] Analyse d'impact (AIPD) : données de santé traitées à grande échelle
- [ ] Hébergeur et région Supabase dans l'Union européenne ; accords de sous-traitance (Supabase, Anthropic, Stripe)
- [ ] Relecture des règles nutritionnelles par un diététicien et du programme par un coach diplômé
- [ ] Remplacer le limiteur de débit en mémoire de `/api/coach` et `/api/adjust` par un stockage partagé (Redis, Upstash) en multi-instance
- [ ] Rendus 3D ou photos sous licence pour les physiques (import par l'admin déjà prévu)
- [ ] Médias des exercices (illustrations ou vidéos sous licence)
- [ ] Surveillance des erreurs et journalisation (sans données de santé)
- [ ] Suite de tests de bout en bout Playwright intégrée à l'intégration continue

## Prochaines évolutions

- Notifications push (service worker) : les rappels actuels ne s'affichent que lorsque l'application est ouverte
- Mode hors ligne complet (saisie hors ligne puis synchronisation)
- Import des pas et du sommeil (Apple Santé, Google Health Connect)
- Scan de code-barres (Open Food Facts) dans le journal alimentaire
- Plans spécifiques : retour de blessure (avec professionnel), sport en compétition, post-partum (après avis médical)
- Comparateur de photos avec superposition et alignement
- Traductions (anglais, espagnol)
- Export PDF du bilan pour un professionnel de santé
- Historique des versions des règles du moteur et retour arrière depuis l'admin
