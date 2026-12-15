# Architecture

## Vue d'ensemble

```
Navigateur (React, App Router)
 ├─ Pages : landing, auth, onboarding, bilan, /app/*, /admin, /legal/*
 ├─ AppProvider ── état global + actions métier
 │    ├─ Repository (données personnelles) ── LocalRepository | SupabaseRepository
 │    └─ ContentRepository (contenus administrables) ── LocalContentRepository | SupabaseContentRepository
 └─ Moteur algorithmique (src/lib/engine) ── fonctions pures, exécutées côté client

Serveur Next.js (routes /api, clés secrètes uniquement ici)
 ├─ /api/coach            → Anthropic (coach IA, Elite)
 ├─ /api/foods/search     → Open Food Facts
 ├─ /api/stripe/*         → Stripe (checkout, portail, webhook)
 ├─ /api/account/delete   → Supabase service role
 └─ /api/status           → présence des intégrations (booléens)
```

## Principes

1. **Le moteur est la source de vérité des calculs.** `src/lib/engine` ne dépend ni du réseau ni de l'IA : mêmes entrées, mêmes sorties.
   Il est entièrement testé (`tests/`). Le coach IA reçoit les résultats du moteur et les explique.
2. **Deux modes de stockage, une seule interface.** `Repository` et `ContentRepository` (`src/lib/store/repository.ts`) ont une
   implémentation navigateur et une implémentation Supabase. Le mode est choisi au démarrage selon la présence des variables Supabase.
   Le mode local permet d'utiliser et de tester l'application sans aucun service payant.
3. **Contenus administrables sans changer le code.** Exercices, aliments, recettes, modèles physiques, images, références et
   paramètres du moteur sont des données (`src/data` par défaut, tables Supabase en production) éditées depuis `/admin`.
   Les formulaires d'administration sont décrits de façon déclarative (`src/components/admin/schemas.ts`).
4. **Monétisation par configuration.** `src/lib/features.ts` associe chaque fonctionnalité à un forfait ; `FeatureGate` affiche une
   explication et un lien vers l'abonnement plutôt qu'un bouton inactif.
5. **Secrets côté serveur.** Les clés service role, Anthropic et Stripe ne sont lues que dans des modules `server-only`.
   Le navigateur n'utilise que la clé publique Supabase, protégée par la Row Level Security.

## Arborescence

```
src/
  app/                    pages et routes API (App Router)
    onboarding/           questionnaire + animation de génération
    bilan/                rapport modifiable avant validation
    app/                  espace connecté (layout avec AppShell et garde d'accès)
    admin/                administration (rôle admin)
    legal/                confidentialité, conditions, sources
    api/                  routes serveur
  components/
    ui/                   composants de base (Button, Card, Dialog, Tabs, Switch…)
    onboarding/ plan/ training/ nutrition/ progress/ charts/ admin/ landing/ app/ brand/
    Mannequin.tsx         rendu SVG paramétrique des physiques (ou image importée par l'admin)
    providers/AppProvider.tsx
  data/                   contenus par défaut (exercices, aliments, recettes, modèles, références)
  lib/
    engine/               moteur algorithmique (voir ALGORITHM_RULES.md)
    store/                dépôts local et Supabase, stockage des photos (IndexedDB)
    services/             Open Food Facts, coach IA, Stripe, rappels
    supabase/             clients navigateur et serveur
    features.ts labels.ts types.ts utils.ts
supabase/
  migrations/             schéma, RLS, stockage
  seed.sql                généré par scripts/generate-seed.ts
tests/                    Vitest (moteur, base de données avec PGlite, services)
```

## Flux principaux

**Création du plan.** Questionnaire → `validateQuestionnaire` → `generatePlan(q, contenus, config)` : âge, composition corporelle,
dépense énergétique, stratégie, cibles nutritionnelles, pas, programme d'entraînement, délai estimé, sécurité. Puis `generateMealPlan`.
Le plan est enregistré non validé ; l'utilisateur l'ajuste dans le bilan (calories dans `calorieBounds`, remplacement d'exercices)
puis le valide. La garde de `/app` renvoie vers le questionnaire ou le bilan tant que ce n'est pas fait.

**Suivi et adaptation.** Les pesées, séances, journaux alimentaires et ressentis alimentent : la moyenne mobile sur 7 jours,
le recalibrage des calories (`recalibrate`), la suggestion de charge (`suggestLoad`), l'ajustement selon la forme du jour
(`applyReadiness`), le mésocycle avec décharge, la détection de baisse de performance, l'adhérence et les bilans périodiques.
Les recommandations sont proposées, jamais appliquées sans action de l'utilisateur.

**Coach.** Le client construit un contexte résumé (`buildCoachContext`) à partir des données et des résultats du moteur, l'envoie à
`/api/coach` qui vérifie l'identité et le forfait (mode Supabase), limite le débit, valide la requête (Zod) puis appelle le modèle.
Sans configuration ou en cas d'erreur, `ruleBasedAnswer` répond à partir des mêmes données.

**Ajustement instantané.** La fenêtre « Ajuster » (`AdjustPanel`) envoie la demande et un résumé de la situation
(`adjustContextSummary`) à `/api/adjust`, qui renvoie des actions structurées (outil strict) ; sans clé, `parseCommand` produit les
mêmes actions localement. `applyAdjustments` les valide, puis `updateQuestionnaire` → `rebuildPlan` régénère le plan en gardant
les ajustements existants. Un instantané (`PlanSnapshot`) permet d'annuler.

**Paiement.** `/api/stripe/checkout` crée une session d'abonnement ; Stripe appelle `/api/stripe/webhook` (signature vérifiée) qui
met à jour `subscriptions` et `profiles.tier` avec la clé service role. Un utilisateur ne peut pas modifier son forfait lui-même
(déclencheur SQL).

## Choix techniques

| Choix | Raison |
|---|---|
| Next.js App Router + TypeScript | Pages et routes API dans un seul projet, typage de bout en bout |
| Moteur en fonctions pures | Testable, explicable, indépendant de tout fournisseur |
| Mode local par défaut | Coût nul, démonstration immédiate, aucune donnée envoyée |
| Supabase | Auth, Postgres, RLS et stockage privé dans une offre gratuite |
| Stripe via API REST | Pas de dépendance supplémentaire ; vérification HMAC maison testée |
| SVG paramétrique pour les physiques | Aucune image sous licence nécessaire ; remplaçable par des rendus importés |
| Recharts | Graphiques accessibles (légende, infobulle), palette validée pour le daltonisme |
| Open Food Facts | Base alimentaire gratuite et ouverte ; aliments importés validés avant usage |

## Accessibilité et interface

Thème sombre, contrastes vérifiés, navigation clavier (questionnaire au clavier, Entrée pour continuer), rôles ARIA sur les onglets,
cartes à choix (radio), interrupteurs et boîtes de dialogue, animations réduites si `prefers-reduced-motion`.
Les couleurs des macros ne sont jamais la seule information : légende et valeurs sont toujours écrites.
