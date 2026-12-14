# Schéma de base de données

Source : `supabase/migrations/20261214000000_init.sql` (PostgreSQL / Supabase). Contenus initiaux : `supabase/seed.sql`.
Le schéma est testé dans `tests/db.test.ts` (PGlite) : création, politiques d'accès et isolation entre utilisateurs.

## Données utilisateur

Toutes ces tables ont `user_id` → `auth.users(id) on delete cascade` et la RLS activée : un utilisateur ne lit et n'écrit que ses lignes.

| Table | Contenu | Points notables |
|---|---|---|
| `profiles` | Nom affiché, forfait (`tier`), rôle, consentements santé et photos | Créé automatiquement à l'inscription ; déclencheur `protect_profile_columns` : rôle et forfait non modifiables par l'utilisateur |
| `questionnaires` | Réponses complètes (`answers` jsonb) | Historique conservé à chaque mise à jour |
| `goals` | Physique actuel, physique visé, objectif | Permet de suivre les changements d'objectif |
| `workout_programs` | Plan généré (`plan` jsonb), validé, calories appliquées, remplacements d'exercices | Un seul `active` à la fois |
| `meal_plans` | Menus de la semaine | Un seul `active` à la fois |
| `workout_sessions` | Séance : date, jour du programme, durée, forme du jour, notes | |
| `workout_sets` | Séries : exercice, charge, répétitions, RIR | `weight_kg >= 0`, `reps >= 0` |
| `food_logs` | Journal alimentaire : date, repas, aliment, grammes, copie des valeurs nutritionnelles | `0 < grams < 5000` |
| `progress_logs` | Poids, pas, sommeil, énergie, humeur, tour de taille, note | Une ligne par jour (`unique (user_id, date)`), bornes de validité |
| `progress_photos` | Date, pose, chemin dans le stockage | Fichier dans le bucket privé |
| `motivation_logs` | Points du jour, défis, ajustements d'objectifs | |
| `recommendations` | Recalibrages et conseils proposés, statut (en attente, appliqué, ignoré) | |
| `subscriptions` | Forfait, statut, identifiants Stripe, fin de période | Lecture seule pour l'utilisateur ; écrit uniquement par le serveur (webhook) |
| `consent_events` | Historique horodaté des consentements donnés et retirés | Preuve de consentement (RGPD) |

## Contenus administrables

Lecture pour tous (y compris visiteurs), écriture réservée aux administrateurs (`is_admin()`).

| Table | Contenu |
|---|---|
| `physical_models` | Physiques actuels et visés par sexe : libellé, description, repère de masse grasse, niveau musculaire, années d'entraînement, image |
| `exercises` | Mouvement, muscles, matériel, difficulté, consignes, conseils, contre-indications, média |
| `foods` | Valeurs pour 100 g, origine animale, allergènes, prix indicatif, unité, source ; `created_by` pour les aliments personnels |
| `recipes` | Repas, temps, ingrédients (jsonb), étapes, étiquettes ; `created_by` pour les recettes personnelles |
| `scientific_references` | Références utilisées par le moteur |
| `engine_rules` | Surcharges des paramètres du moteur (jsonb), auteur et date |

Aliments et recettes personnels : lisibles et modifiables uniquement par leur auteur (`created_by = auth.uid()`).
Les tables `physical_models`, `exercises`, `foods` et `recipes` ont une colonne `active` (les contenus inactifs ne sont pas chargés).

## Fonctions

| Fonction | Rôle |
|---|---|
| `is_admin()` | `security definer` : l'appelant a-t-il le rôle admin ? |
| `protect_profile_columns()` | Bloque la modification du rôle et du forfait par un non-admin |
| `handle_new_user()` | Crée le profil à l'inscription |
| `delete_my_data()` | Supprime toutes les données de l'appelant (droit à l'effacement) |

## Stockage

Bucket `progress-photos`, **privé**. Politique : un utilisateur n'accède qu'au dossier `<son id>/`. L'application n'affiche les photos
qu'avec des liens signés valables une heure. Les images sont réduites (1080 px) et réencodées en JPEG dans le navigateur avant envoi,
ce qui supprime les métadonnées.

## Suppression d'un compte

1. `delete_my_data()` puis suppression des fichiers du dossier photos (client, sous RLS).
2. `/api/account/delete` (service role, après vérification du jeton) : résiliation Stripe éventuelle, suppression des fichiers restants,
   suppression de l'utilisateur d'authentification ; les tables liées sont supprimées en cascade.
3. Les clés de l'application stockées dans le navigateur pour cet utilisateur sont effacées.

## Mode local

Sans Supabase, les mêmes structures sont stockées dans le navigateur : `bge.v1.data` (données utilisateur), `bge.v1.session`,
`bge.v1.content` (contenus modifiés par l'admin local), IndexedDB pour les photos, et des clés par utilisateur pour les brouillons,
la conversation du coach, la liste de courses et les rappels.
