# BodyGoalEasily

Application web de transformation physique pour adultes (18 ans et plus), hommes et femmes.
L'utilisateur choisit son **physique actuel** et son **physique visé** sur des modèles visuels, répond à un questionnaire de 2 à 3 minutes,
et obtient un plan complet : calories, macros, programme d'entraînement, menus, liste de courses et suivi.

Les calculs viennent d'un **moteur algorithmique déterministe** fondé sur des formules publiées (voir `ALGORITHM_RULES.md` et
`SCIENTIFIC_REFERENCES.md`). L'IA générative n'intervient que dans le coach conversationnel (forfait Elite), pour expliquer : elle ne calcule rien.

> BodyGoalEasily ne fait pas de diagnostic, ne garantit aucun résultat et n'applique jamais de régime extrême.

## Fonctionnalités

| Espace | Contenu |
|---|---|
| Accueil (`/`) | Présentation, méthode, forfaits, FAQ |
| Questionnaire (`/onboarding`) | Jusqu'à 40 écrans, une question par écran, sauvegarde automatique, questions conditionnelles, alertes de sécurité |
| Bilan (`/bilan`) | Analyse, hypothèses et limites, calories et macros ajustables dans des bornes sûres, programme modifiable avant validation |
| Tableau de bord (`/app`) | Poids et moyenne 7 jours, calories, macros, pas, séances, records, sommeil, régularité, recalibrage |
| Entraînement (`/app/training`) | Programme, organisation au choix (Full Body, Haut/Bas, PPL, Arnold, Pecs-Biceps / Dos-Triceps…), points faibles et points forts, abdos à chaque séance, jours fixes modifiables ou planning flexible (séance suivante quand tu peux), préférence machines / poids libres, 129 exercices dont le parc de machines d'une grande salle, mésocycle et décharge, saisie des séries (charge, répétitions, RIR), minuterie de repos, records, historique, bibliothèque d'exercices, remplacement d'exercice, **ajout d'exercices** (bouton « + » sous chaque séance dans Mon plan : la séance et le volume de la semaine sont réajustés) |
| Nutrition (`/app/nutrition`) | **Liste d'aliments du jour** (portions par groupe, aliments classés avec quantités, jour d'entraînement / repos), **équilibre de la semaine** (bilan du lundi au dimanche d'après le journal ; le dimanche, la journée à manger pour boucler la semaine au plus près de la cible, dans des bornes sûres), journal, idées de repas et menus de la semaine, recettes, base de 134 aliments + Open Food Facts, aliments et recettes personnels, remplacement intelligent, liste de courses et budget |
| Ajuster (bouton flottant) | Demande en langage naturel (« je ne peux pas le mardi », « plus de machines », « les jambes c'est mon point fort, priorise dos et pecs », « je n'aime pas le thon ») appliquée instantanément au programme et à la nutrition, annulable |
| Progrès (`/app/progress`) | Courbes, tour de taille, photos privées, comparateur avant/après, bilans hebdomadaire et mensuel |
| Coach (`/app/coach`) | Coach IA fondé sur les données réelles ; en séance, charge exacte de la série suivante à partir de « 120 kg × 12 au développé couché guidé » ; séance du jour avec charges ; modifications de programme applicables d'un geste ; repli automatique sur l'analyse du moteur |
| Séances en plus (Entraînement) | Muscu en plus, rappel ciblé (1 à 3 groupes) ou cardio (course, vélo, natation, sport, HIIT…), chaque semaine ou cette semaine seulement. Aperçu avant/après : calories, glucides, délai estimé, volume, « sur 1 an ». Choix « adapter » ou « garder mes calories » (dans les garde-fous). Les ponctuelles s'ajoutent à l'équilibre de la semaine et disparaissent la semaine suivante |
| Classement (`/app/leaderboard`) | Participation volontaire sous pseudonyme : points gagnés en remplissant ses propres objectifs (objectifs du jour, journées parfaites, défis, série), ligues Bronze → Diamant, podium, « X pts pour dépasser Y », tris semaine / série / niveau, remise à zéro chaque lundi. Nécessite un compte |
| Objectifs (`/app/goals`) | Objectifs du jour, défis de la semaine, badges, niveaux, série avec joker, propositions d'allègement |
| Guide (`/app/guide`, public : `/guide`) | Didacticiel de 3 minutes en 9 étapes : aperçus d'interface (marqués « Exemple »), forfait concerné par chaque option, bouton « Essayer » vers l'écran réel ; invitation sur l'accueil jusqu'à ce qu'il soit terminé |
| Visites guidées (`src/components/tour`) | La page s'assombrit et une zone est mise en avant avec une courte explication : d'abord une visite des onglets (barre latérale, ou barre du bas + menu « Plus » sur mobile, bouton Ajuster, forfait), puis une mini-visite de chaque page (cartes de l'accueil, onglets de Nutrition, réglages de l'entraînement, séance en cours…) à sa première ouverture. Bouton « Visite » en haut de chaque page pour la revoir, « Ne plus proposer » pour couper les lancements automatiques, « Revoir toutes les visites » dans le Guide |
| Paramètres (`/app/settings`) | Profil, consentements, export JSON, suppression du compte, rappels, abonnement |
| Administration (`/admin`) | Utilisateurs et forfaits, exercices, aliments, recettes, modèles et images, références, règles du moteur |

Forfaits : **Free** (questionnaire, programme initial, calories, macros et liste d'aliments, ajustements par commandes simples, suivi de base), **Premium** (ajustement par IA, menus, recettes, courses,
statistiques complètes, recalibrage automatique, personnalisation), **Elite** (coach IA, analyses approfondies, programmes spécialisés,
photos et comparateur). La répartition se modifie dans `src/lib/features.ts`.

## Démarrage rapide (mode local, sans aucun service)

```bash
npm install
```

```bash
npm run dev
```

Ouvrir http://localhost:3000. Sans variable d'environnement, l'application fonctionne en **mode local** : les données restent dans le
navigateur (localStorage et IndexedDB pour les photos). L'utilisateur local est administrateur et peut changer de forfait librement
(démonstration), ce qui permet de tester toutes les fonctionnalités.

## Installer l'application (PWA)

BodyGoalEasily est une application web installable. Une fois en ligne sur une adresse **HTTPS** :

- **iPhone / iPad** : ouvrir le site dans Safari → Partager → « Sur l'écran d'accueil ».
- **Android** : Chrome → menu ⋮ → « Installer l'application ».
- **Windows / Mac / Linux** : Chrome ou Edge → icône d'installation dans la barre d'adresse (ou menu → « Installer BodyGoalEasily ») ;
  Safari sur Mac : Fichier → « Ajouter au Dock ».

Un bouton « Installer l'application » apparaît aussi dans Paramètres quand le navigateur le permet. L'application s'ouvre en plein écran,
avec des raccourcis (séance, journal, point du jour), et les pages déjà visitées restent accessibles hors ligne
(`public/sw.js` ; les routes `/api` et les services externes ne sont jamais mis en cache).

En mode local, les données restent sur chaque appareil : pour retrouver les mêmes données sur téléphone et ordinateur, configurer Supabase.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` puis `npm start` | Build et serveur de production |
| `npm test` | Tests unitaires et base de données (Vitest + PGlite) |
| `npm run typecheck` | Vérification TypeScript |
| `npm run lint` | ESLint |
| `npm run db:seed:generate` | Régénère `supabase/seed.sql` à partir des contenus de `src/data` |

## Configuration des services

Toutes les variables sont décrites dans `.env.example` (à copier en `.env.local`). Les clés secrètes ne sont lues que par les routes
serveur ; aucune n'est préfixée `NEXT_PUBLIC_`, et la route `/api/status` n'indique que leur présence.

### Supabase (comptes, base de données, photos)

1. Créer un projet sur supabase.com (offre gratuite suffisante pour démarrer).
2. Exécuter `supabase/migrations/20261214000000_init.sql` (éditeur SQL, ou `supabase db push` avec la CLI).
3. Exécuter `supabase/seed.sql` pour charger exercices, aliments, recettes, modèles et références.
4. Renseigner `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`.
5. Créer son compte dans l'application, puis se donner le rôle administrateur dans l'éditeur SQL :
   `update public.profiles set role = 'admin' where id = '<identifiant de l'utilisateur>';`

Le bucket `progress-photos` est privé ; chaque utilisateur n'accède qu'à son dossier, via des liens signés temporaires.

### Coach IA et ajustement IA (Anthropic)

- Production : définir `ANTHROPIC_API_KEY` côté serveur (clé créée dans la console Anthropic). Sur Vercel : Project → Settings →
  Environment Variables, puis redéployer. La même clé active le coach (`/api/coach`) et l'ajustement en langage naturel (`/api/adjust`).
- Sans compte Supabase (mode local), les routes IA ne peuvent pas vérifier l'identité : un plafond quotidien global protège la clé
  (`AI_DAILY_LIMIT`, 300 demandes par défaut et par instance). Pour un usage public, configurer Supabase (forfaits vérifiés côté serveur).
- Développement local sans clé : se connecter avec `ant auth login` (compte Claude Console), puis définir `COACH_LLM_ENABLED=1`.
- Avec Supabase, l'identité et le forfait sont vérifiés avec le jeton de la personne et la clé publique (la RLS ne laisse lire que
  son propre profil) : la clé service role n'est pas nécessaire pour les routes IA.
- Modèle : `claude-opus-5-5` par défaut, modifiable avec `COACH_MODEL`.
- Le **repli côté serveur** est activé (`fallbacks: "default"`) : si le modèle principal décline une demande, l'API la reroute vers un
  autre modèle. Si la réponse reste un refus, l'application affiche l'analyse du moteur à la place.
- Sans configuration, le coach répond avec l'analyse du moteur à règles, clairement signalée comme telle, et la fenêtre « Ajuster »
  utilise l'analyseur de commandes local (gratuit, hors ligne).

### Forfaits payants (désactivés pendant le lancement)

- Par défaut, `PAYWALL_ENABLED` est faux (`src/lib/features.ts`) : tout le monde a l'accès complet (équivalent Elite), sans prix,
  onglet Abonnement ni mention de forfait ; les routes IA ne vérifient pas le forfait.
- Pour réactiver les forfaits : `NEXT_PUBLIC_PAYWALL=1` dans les variables Vercel, puis redéployer. Le forfait enregistré de chaque
  compte (`profiles.tier`) est conservé et reprend effet.

### Stripe (facultatif)

1. Créer deux prix récurrents mensuels (Premium, Elite) et renseigner `STRIPE_PRICE_PREMIUM`, `STRIPE_PRICE_ELITE`, `STRIPE_SECRET_KEY`.
2. Créer un webhook vers `https://<domaine>/api/stripe/webhook` avec les événements `checkout.session.completed`,
   `customer.subscription.updated` et `customer.subscription.deleted` ; renseigner `STRIPE_WEBHOOK_SECRET`.
3. Activer le portail client Stripe (résiliation, moyen de paiement).

Sans Stripe, un administrateur attribue les forfaits depuis `/admin`. L'intégration utilise l'API REST de Stripe (aucune dépendance) et
vérifie la signature HMAC de chaque webhook.

### Open Food Facts

Recherche gratuite activée par défaut, sans donnée personnelle (seul le texte recherché est envoyé). `OFF_DISABLED=1` la désactive.
Si le service est injoignable, l'application le signale et propose la base locale ou la saisie manuelle.

## Sécurité et données personnelles

- Row Level Security sur toutes les tables ; un déclencheur empêche un utilisateur de modifier son rôle ou son forfait.
- Consentements explicites et horodatés (données de santé, photos, rappels) ; retirer le consentement photos supprime les photos.
- Photos redimensionnées et réencodées dans le navigateur avant envoi (métadonnées EXIF, dont GPS, supprimées).
- Export JSON complet et suppression définitive du compte (données, photos, identifiant de connexion, résiliation Stripe).
- Classement : opt-in avec consentement, pseudonyme, uniquement des compteurs (points, objectifs remplis, séances, série, niveau, badges) ; jamais de poids, mesures, photos ni données de santé. Lecture réservée aux personnes connectées, écriture de sa seule ligne (RLS), suppression en quittant le classement, avec « Supprimer mes données » et avec le compte. Les scores sont calculés par l'application de chaque participant (bornés en base) : un administrateur peut retirer une ligne anormale.
- Garde-fous caloriques non administrables (voir `ALGORITHM_RULES.md`).
- Pages légales à compléter avec l'identité de l'éditeur avant mise en production : `/legal/privacy`, `/legal/terms`.

## Documentation

- `ARCHITECTURE.md` : structure, flux de données, choix techniques
- `DATABASE_SCHEMA.md` : tables, politiques d'accès, stockage
- `ALGORITHM_RULES.md` : toutes les règles du moteur et leurs paramètres
- `SCIENTIFIC_REFERENCES.md` : sources et limites
- `ROADMAP.md` : suite du projet

## Stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · composants de style shadcn/ui · Supabase · Recharts · Zod · Vitest.
