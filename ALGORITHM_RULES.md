# Règles du moteur algorithmique

Le moteur (`src/lib/engine`) est déterministe et n'utilise pas d'IA générative. Les paramètres chiffrés sont dans
`src/lib/engine/config.ts` (`DEFAULT_ENGINE_CONFIG`) et peuvent être surchargés depuis `/admin` → Règles du moteur, **dans la limite
de garde-fous non modifiables** (`SAFETY_LIMITS`). Les références citées sont détaillées dans `SCIENTIFIC_REFERENCES.md`.
Toutes les valeurs produites sont des **estimations**, affichées comme telles avec leurs hypothèses.

## 1. Composition corporelle (`body.ts`)

Ordre de priorité :

| Source | Méthode | Incertitude | Confiance | Katch-McArdle utilisable |
|---|---|---|---|---|
| Mesure DEXA déclarée | valeur déclarée | ±2 points | haute | oui |
| Mesure par plis cutanés | valeur déclarée | ±3,5 | haute | oui |
| Impédancemétrie | valeur déclarée | ±5 | moyenne | non |
| Tour de taille + cou (+ hanches chez la femme) | US Navy (Hodgdon & Beckett 1984) | ±3,5 | moyenne | oui |
| Silhouette choisie + IMC | moyenne pondérée : 60 % repère visuel, 40 % Deurenberg (80/20 si profil très musclé, car l'IMC surestime la graisse) | demi-fourchette du modèle + 2, élargie si désaccord | moyenne, faible si écart > 8 points | non |
| IMC seul (« Je ne sais pas ») | Deurenberg 1991 : 1,2 × IMC + 0,23 × âge − 10,8 × sexe − 5,4 | ±5 | faible | non |

La silhouette n'est jamais utilisée seule. Résultat borné entre 4 et 60 %. Masse maigre = poids × (1 − MG).

## 2. Dépense énergétique (`energy.ts`)

- **Métabolisme de base** : Katch-McArdle (370 + 21,6 × masse maigre) si la masse grasse est fiable (DEXA, plis, Navy) ;
  sinon Mifflin-St Jeor (10 × poids + 6,25 × taille − 5 × âge + 5 homme / −161 femme).
- **Activité hors sport (NEAT)** : moyenne du niveau déclaré (1,2 / 1,3 / 1,4 / 1,55) et du niveau de pas (1,2 / 1,3 / 1,4 / 1,5),
  + 0,05 travail debout ou + 0,10 travail physique, plafonnée à 1,7.
- **Sport** : MET nets (3,5 musculation, 5,5 endurance ; Compendium 2011) × 3,5 × poids / 200 kcal/min,
  × 85 % de la durée de séance × séances par semaine / 7.
- **TDEE** = métabolisme × NEAT + sport, affiché avec une fourchette de ±10 %.

## 3. Stratégie (phase nutritionnelle)

Seuils de masse grasse : homme sec 12 %, élevé 25 %, très sec 9 %, limite de prise de masse 20 % ; femme 20 / 33 / 17 / 30 %.

| Objectif déclaré | Phase |
|---|---|
| Perte de graisse | Déficit, sauf profil déjà très sec → maintien (avertissement) |
| Prise de muscle | Léger surplus, sauf MG ≥ limite de prise de masse → recomposition d'abord |
| Recomposition | Léger déficit ou maintien selon la MG |
| Force / endurance | Maintien, recomposition si MG élevée |

L'objectif de l'utilisateur est respecté, sauf s'il est contre-productif ; la décision est alors expliquée dans le bilan.

## 4. Calories et macros

- **Déficit** : 22 % (MG élevée), 20 % (normale), 15 % (sec) du TDEE, plafonné à une perte de 1,0 / 0,75 / 0,5 % du poids par semaine
  (7 700 kcal par kg ; Hall 2011, Garthe 2011, Helms 2014).
- **Surplus** : 10 % débutant, 7 % intermédiaire, 5 % avancé (Iraki 2019).
- **Recomposition** : −12 % (MG élevée), −5 % (normale), 0 % (sec).
- **Plancher** : jamais sous max(1 500 kcal homme / 1 200 kcal femme, métabolisme de base).
- **Protéines** (Morton 2018, Jäger 2017, Helms 2014) : déficit 2,0 g/kg (2,3 si sec), prise de muscle 1,8, recomposition 2,0,
  maintien 1,8, endurance 1,6. Au-delà d'un IMC de 27, calcul sur un poids ajusté = poids idéal (IMC 25) + 25 % de l'excédent.
- **Lipides** : 25 à 28 % des calories selon la phase, minimum 0,6 g/kg (homme) / 0,7 g/kg (femme), maximum 35 %.
- **Glucides** : le reste ; en endurance, au moins 4 g/kg en réduisant les lipides jusqu'à leur minimum.
- **Fibres** : 14 g / 1 000 kcal, minimum 25 g. **Eau** : 35 ml/kg + 500 ml par heure d'entraînement.
- **Pas** : objectif selon le niveau actuel (6 000 à 12 000), + 1 000 en déficit.
- **Variation attendue** affichée en fourchette (ex. perte de 0,6 à 1,0 fois la valeur théorique).

### Ajustement manuel (`calorieBounds`)

Dans le bilan et les paramètres, les calories ne peuvent être réglées qu'entre : minimum = plancher ci-dessus, porté à 90 % du TDEE
en cas d'antécédent de TCA et au TDEE en cas de grossesse ou d'IMC < 18,5 ; maximum = 120 % du TDEE.
Un avertissement apparaît au-delà de 1 % de variation de poids par semaine.

## 5. Garde-fous non administrables (`SAFETY_LIMITS`)

Appliqués à toute configuration, même modifiée par un administrateur (`enforceSafety`) ; l'éditeur de règles refuse les valeurs hors bornes :

| Paramètre | Limite |
|---|---|
| Calories minimales | ≥ 1 500 (homme), ≥ 1 200 (femme) |
| Déficit | ≤ 25 % du TDEE |
| Perte maximale | ≤ 1 % du poids par semaine |
| Surplus | ≤ 15 % |
| Protéines | 1,2 à 2,5 g/kg |
| Lipides | 20 à 40 % des calories, ≥ 0,5 g/kg |

## 6. Sécurité (`assessSafety`)

Grossesse ou post-partum : aucun déficit, avis de la sage-femme ou du médecin. Antécédent cardiaque, diabète, chirurgie récente :
avis médical indispensable. Antécédent de TCA : déficit limité, accompagnement recommandé. Hypertension, autre condition, blessures,
âge ≥ 65 ans, IMC ≥ 35, sommeil < 6 h : précautions affichées. IMC < 18,5 avec objectif de perte : la perte est refusée.
L'application ne pose aucun diagnostic et oriente vers un professionnel de santé.

## 7. Délai estimé (`timeline.ts`)

- **Perte de graisse** : poids cible = masse maigre / (1 − MG cible médiane) ; durée = graisse à perdre / rythme du plan
  (borne haute avec 65 % d'adhérence et 10 % de marge).
- **Muscle** : années d'entraînement généralement nécessaires pour le physique visé, moins un crédit selon l'expérience
  (0 à 6 ans, plafonné par le niveau), × 1,15 après 40 ans, × 1,3 après 55 ans, × 1,1 à 1,3 si peu de séances.
- **Séances en plus** : la fréquence effective = séances du programme + séances en plus récurrentes (full body = 1, rappel = 0,5,
  cardio = 0 pour le muscle) ; elle alimente le facteur de fréquence (≤ 2 : × 1,3 ; < 3 : × 1,2 ; < 4 : × 1,1 ; < 5 : × 1 ; sinon × 0,95).
  Côté perte de graisse, la dépense en plus agit via l'ajustement calorique (« garder mes calories » creuse le déficit, plafonné à 25 %).
- Les deux phases se chevauchent partiellement. Faisabilité : réaliste (≤ 1 an), ambitieuse (≤ 3 ans), long terme (> 3 ans).
- Notes systématiques : pas de promesse, génétique, physique de compétition, niveau très sec, cycle menstruel, âge.

## 8. Entraînement (`training.ts`)

- **Split** selon les jours disponibles : 2-3 jours full body ; 4 jours haut/bas (variante force) ; 5 jours haut/bas + full body
  (débutant) ou haut/bas + push/pull/legs ; 6 jours haut/bas ×3 (débutant), Arnold split (avancé, objectif esthétique) ou PPL ×2 ;
  endurance : hybride force + cardio zone 2 et intervalles.
- **Organisation au choix** (`SPLIT_CATALOG`, carte « Organisation du programme ») : plusieurs découpages mènent au même objectif.
  | Organisation | Séances | Fréquence par muscle | Inspiration |
  |---|---|---|---|
  | Full Body | 2-4 | 2-3×/sem. | programmes full body 3 jours |
  | Haut / Bas | 2-6 | 2×/sem. | haut/bas force + hypertrophie (type PHUL) |
  | Push / Pull / Legs | 3-6 | 1× (3 j) à 2× (6 j) | PPL classique |
  | Haut / Bas + PPL | 5 | ~2×/sem. | hybride 5 jours (type PHAT simplifié) |
  | Arnold split | 3-6 | 1-2×/sem. | pecs & dos / épaules & bras / jambes |
  | Pecs-Biceps / Dos-Triceps / Jambes / Épaules | 4-6 | 1×/sem. + répétition des points faibles | split 4 jours de salle |
  | Un muscle par jour | 5-6 | 1×/sem., gros volume par séance | « bro split » |
  Le choix est respecté s'il est compatible avec le nombre de séances ; sinon la recommandation est utilisée (et expliquée), ou
  l'ajustement modifie le nombre de séances. Au-delà du cycle de base, les séances répétées sont celles des **points faibles**.
  La recommandation automatique reste celle décrite ci-dessus (2×/semaine par muscle privilégié, Schoenfeld 2016).
- **Points faibles** (`priorityMuscles`) : +1 série sur les exercices secondaires et d'isolation du groupe, un exercice
  supplémentaire dans les séances mixtes qui le travaillent (haut du corps, full body…), volume visé en **haut** de fourchette,
  et protection lors de l'ajustement au temps (réduits en dernier).
- **Points forts** (`maintainMuscles`) : mouvements principaux conservés, compléments retirés, −1 série (minimum 2) — volume
  d'entretien (≈ 1/3 du volume habituel suffit à maintenir, Bickel 2011). Si le point fort a **2 séances dédiées ou plus**, la
  dernière est remplacée par une séance « points faibles » (ex. 2e séance jambes → « Dos & Pectoraux »).
- **Abdos à chaque séance** (`absEverySession`) : un exercice de gainage / abdos (2 séries) ajouté en fin de séance s'il n'y en a pas.
- **Choix des exercices** : matériel disponible (salle, maison équipée, poids du corps), blessures (contre-indications exclues),
  difficulté adaptée au niveau, variété dans la semaine, mouvements de repli si aucun exercice ne convient.
- **Séries, répétitions, repos** : hypertrophie / perte de graisse : principal 6-10 (8-12 débutant), 150 s ; secondaire 8-12, 120 s ;
  isolation 10-15, 75 s. Force : 3-5 (5-8 débutant), 210 s. Endurance : 10-20, 45-75 s.
  Séries : 3-4 (2-3 débutant). RIR de départ selon le niveau.
- **Volume hebdomadaire** visé par muscle : 8-12 séries (débutant), 10-16 (intermédiaire), 12-20 (avancé) (Schoenfeld 2017),
  × facteur de récupération : sommeil < 6 h (× 0,85), âge > 55 ans (× 0,9), déficit (× 0,95), travail physique (× 0,95).
- **Durée** : la séance respecte le temps disponible (échauffement + 45 s par série + repos), dans cet ordre : séries d'isolation
  (hors points faibles), séries ajoutées au-delà de la base, exercices d'isolation (minimum 4 exercices), séries secondaires,
  exercices restants (minimum 3), séries principales, puis repos raccourcis (jamais sous 60 s).
- **En salle**, les variantes à l'élastique ou au poids du corps (hors gainage, tractions, dips) ne sont choisies qu'en dépannage.
- **Remplacement** : alternatives de même mouvement compatibles avec le matériel et les blessures.
- **Parc de machines** : la base couvre le matériel courant des grandes salles (tirage vertical machine et poulie, tirage horizontal
  machine et poulie, rowing T-bar, tractions et dips assistés, développé couché et incliné guidés (Smith), presses convergentes,
  pec deck et oiseau machine, élévations latérales machine, leg curl assis et allongé, hip thrust machine, abducteurs, adducteurs,
  mollets assis, extensions lombaires, crunch machine, cardio). Noms génériques, sans marque.
- **Préférence de matériel** (en salle) : « machines » (+4 pour machines et poulies, −2 poids libres, pas de bonus barre sur les
  exercices principaux), « poids libres » (+3 barres, haltères, kettlebells ; −2 machines), « mélange » (neutre).
- **Exercices exclus** à la demande : jamais sélectionnés ; le créneau est rempli par la meilleure alternative compatible.

### Exercices ajoutés à la main (`addedExercises`)

- Stockés dans le questionnaire (`{ day, exerciseId }`) : ils survivent à chaque régénération du plan.
- Ignorés (et signalés) si le matériel manque, si une douleur les contre-indique ou s'ils sont exclus. Si la séance n'existe plus (changement d'organisation), ils sont déplacés vers la séance qui travaille le même mouvement, puis le même groupe musculaire.
- Polyarticulaire → secondaire, placé après les principaux ; isolation → accessoire, placé avant le gainage. Les compléments qui travaillent le même muscle perdent une série.
- Ils ne sont jamais retirés pour tenir dans le temps. Pour faire de la place : d'abord les séries d'accessoires, puis les principaux passent de 4 à 3 séries, puis on retire un secondaire **dont le groupe musculaire reste travaillé dans la séance** (jamais le seul exercice du dos, par exemple). Ils perdent des séries en tout dernier.
- Volume hebdomadaire : si un muscle dépasse la borne haute de la cible de plus de 2 séries, les autres exercices de ce muscle sont allégés.
- Ajout et retrait aussi possibles par l'ajustement instantané (« rajoute du curl pupitre à la séance pecs », « enlève le curl pupitre »).

### Planification (`schedule.ts`)

- **Jours fixes** : les séances sont placées sur les jours choisis (0 = lundi … 6 = dimanche) si leur nombre correspond au nombre de
  séances ; sinon répartition par défaut avec repos intercalés. Les jours se changent à tout moment sans régénérer les séances.
  Changer le nombre de jours recalcule le programme (split, volume) en conservant les remplacements encore compatibles.
- **Flexible** (« mes jours changent chaque semaine ») : aucune séance n'est attachée à un jour. La prochaine séance est la suivante de
  la rotation (recalée si la personne a fait une autre séance). Objectif : N séances par semaine (lundi → dimanche) ; une fois atteint,
  aucune séance n'est imposée.

## 9. Progression et fatigue (`progression.ts`)

- **Double progression** : si toutes les séries atteignent le haut de la fourchette, charge + 5 % (bas du corps, minimum 2,5 kg)
  ou + 2,5 % (haut du corps, minimum 1 kg), arrondie au matériel ; sinon + 1 répétition. Deux séances de suite sous la fourchette :
  − 8 %. Poids du corps : variante plus difficile, tempo ou lest.
- **1RM estimé** : Epley, charge × (1 + répétitions / 30). Records : meilleur 1RM estimé, charge et répétitions.
- **Mésocycle** de 5 semaines : RIR décroissant (ex. intermédiaire 3-2-2-1), 5e semaine de décharge à 60 % des séries.
- **Forme du jour** : (sommeil + (6 − courbatures) + énergie) / 3. ≥ 3,5 : inchangé ; 2,5-3,5 : une série de moins en isolation ;
  < 2,5 : une série de moins partout et + 1 RIR.
- **Baisse de performance** : 1RM estimé de la dernière séance < 95 % de la moyenne des deux précédentes sur au moins deux exercices
  → proposition de décharge.

## 10. Suivi et recalibrage (`adaptation.ts`)

- **Poids** : moyenne mobile sur 7 jours ; tendance par régression linéaire sur 21-28 jours. Les fluctuations quotidiennes ne sont
  jamais pénalisées.
- **Recalibrage** : au moins 14 jours et 8 pesées. Avec au moins 10 jours de journal complets (≥ 50 % de la cible) :
  TDEE observé = apport moyen − pente × 7 700 / 7, mélangé à l'estimation initiale (poids des données réelles 20 à 70 % selon la quantité).
  Sinon, règles de vitesse : déficit trop lent (> −0,25 %/sem.) → −150 kcal, trop rapide (< −1,1 %/sem.) → +150 ;
  prise de masse < 0,1 %/sem. → +150, au-dessus du maximum du niveau → −100 ; maintien hors de [−0,75 ; +0,25] %/sem. → ±100.
  Pas plus de ±200 kcal par ajustement, jamais sous le plancher, aucun changement si |écart| < 50 kcal. En déficit, alternative proposée :
  + 1 500 pas par jour. L'utilisateur applique ou garde ses calories (Premium).
- **Adhérence** : moyenne des séances faites / prévues, jours de journal et jours d'objectif de pas atteints, **à partir de la date de
  début du plan** (un nouvel utilisateur n'est pas jugé sur les jours précédents). Ne pas tenir de journal alimentaire ne pénalise pas.

## 11. Nutrition pratique (`mealPlanner.ts`)

- Aliments filtrés selon le régime (omnivore, végétarien, végétalien, pescétarien, halal, sans porc), les allergies et les rejets.
- Répartition des calories selon le nombre de repas ; recettes compatibles choisies avec variété.
- **Mise à l'échelle** : les ingrédients sont regroupés par rôle (protéines, glucides, lipides) et ajustés par moindres carrés pondérés
  sous bornes (× 0,35 à × 3,2) pour approcher la cible du repas.
- **Remplacement intelligent** : aliment de même rôle et compatible, quantité équivalente sur le macronutriment principal.
- **Courses** : agrégation par aliment, coût estimé à partir de prix indicatifs (€/kg) affichés comme estimation.
- Aliments Open Food Facts : refusés si valeurs incomplètes ou incohérentes (kcal vs macros), conversion kJ → kcal.

### Liste d'aliments du jour (`foodGuide.ts`) — vue par défaut

Plutôt que des repas imposés, un nombre de **portions par groupe** et une grande liste d'aliments avec la quantité d'une portion :

| Groupe | 1 portion | Nombre |
|---|---|---|
| Protéines | ≈ 25 g de protéines | calculé |
| Féculents & glucides | ≈ 40 g de glucides | calculé |
| Légumes | 150 g | 3 (4 au-delà de 2 800 kcal) |
| Fruits | ≈ 15 g de glucides | 1 à 3 selon les glucides |
| Bonnes graisses | ≈ 10 g de lipides | calculé |

- Les légumes et fruits sont fixés d'abord ; protéines, glucides et lipides restants sont répartis en résolvant un système 3 × 3
  (profil moyen d'une portion de chaque groupe, itérations de Gauss-Seidel, portions ≥ 0), arrondi à la demi-portion, puis corrigé
  par pas de ½ portion pour rester à ±5 % des calories.
- **Jour d'entraînement / repos** : +12 % de glucides au plus les jours d'entraînement, compensés les jours de repos (−20 % au plus) ;
  la moyenne hebdomadaire et les protéines ne changent pas ; jamais sous le plancher calorique.
- **Classement** (★ = 4 meilleurs par groupe) : protéines → densité protéique (peu de calories annexes) et fibres ; glucides → fibres et
  protéines ; graisses → insaturées et oméga-3 favorisées, graisses saturées signalées ; légumes et fruits → fibres ; coût au poids
  pondéré selon le budget. Alertes : charcuteries salées, légumineuses (≈ ½ portion de protéines), fruits secs, chocolat.
- Quantités en poids cru ou sec, avec l'équivalent cuit (riz × 3, pâtes × 2,5…) ou en unités (œufs, fruits, doses).
- Chaque « + » ajoute la portion au journal ; le compteur de portions par groupe se met à jour.
- Les menus restent disponibles dans « Idées de repas ».

### Équilibre de la semaine (`weekBalance.ts`)

Bilan du lundi au dimanche tiré du journal, et journée conseillée pour boucler la semaine (le dimanche, ou n'importe quel jour pour les jours restants).

- **Jours comptés** : seuls les jours passés dont le journal atteint 40 % de la cible calorique. Un jour sans journal ou à moins de 40 % est
  affiché « non noté » / « incomplet » et **exclu** : on ne suppose jamais qu'un jour vide = rien mangé. Moins de 2 jours comptés → pas de conseil
  chiffré, seulement l'invitation à remplir le journal.
- **Écart** = cible × jours comptés − consommé ; journée idéale = cible + écart ÷ jours restants (aujourd'hui compris). Statut « dans la cible »
  si l'écart reste sous 4 % de la cible des jours comptés.
- **Bornes de sécurité** (on ne rattrape jamais tout d'un coup) :
  - calories entre max(plancher calorique, 85 % de la cible) et 115 % de la cible ;
  - protéines entre 100 % et 130 % de la cible (jamais réduites pour compenser un excès) ;
  - lipides entre max(80 % de la cible, 0,6 g/kg) et 125 % ; glucides recalculés avec les calories restantes (60 % à 140 %) ;
  - fibres au moins la cible, jusqu'à 150 %.
  Ce qui dépasse ces bornes est simplement laissé de côté, avec un message rassurant (« sans conséquence sur ta progression », « pas à compenser »).
- **Antécédent de trouble du comportement alimentaire** : aucune compensation calorique, la journée conseillée reste la journée habituelle
  (protéines au moins à la cible).
- **Légumes et fruits** : manque cumulé des jours comptés → jusqu'à +2 portions de légumes et +1 fruit.
- La journée conseillée est traduite en portions par groupe (`balanceDayGuide`, mêmes règles que la liste du jour), avec « + » vers le journal
  et barres de ce qui a déjà été mangé aujourd'hui.
- Accueil : carte « C'est dimanche : ta journée d'équilibre est prête » le dimanche quand au moins 2 jours sont comptés ; bannière dans la liste du jour.

## 11 bis. Ajustement instantané (`adjust.ts`)

- La fenêtre « Ajuster » (toutes les pages de l'espace connecté) accepte une demande en français. Avec une clé d'API (forfaits
  Premium et Elite), le modèle de langage la traduit en **actions structurées** (outil `apply_adjustments`, schéma strict). Sans clé,
  un **analyseur à règles** reconnaît les demandes courantes (jours, planning flexible, nombre et durée des séances, machines,
  salle ou maison, exercices et aliments refusés, régime, allergies, repas, calories, faim, pas, douleurs, organisation des séances,
  points faibles / forts, abdos à chaque séance). Les points faibles et forts sont repérés par proximité d'indices (« point fort »,
  « en retard », « remplacer par », « deux séances de… ») ; des noms de splits cités comme simples exemples ne changent rien, seule
  une préférence exprimée (« moi j'aime… », « je préfère… ») est appliquée. Après l'ajustement, la fenêtre affiche la nouvelle
  semaine, les séances en plus, la durée estimée de chaque séance et l'effet sur le volume (« Bras : 9 → 19 séries par semaine »).
- L'analyseur reconnaît aussi : l'objectif (« sécher », « prise de masse », « perdre du gras et prendre du muscle » → recomposition,
  « plus fort »), le niveau (« trop dur », « épuisé », « je reprends » → allégé ; « trop facile » → plus exigeant), « rajoute /
  enlève une séance », les nombres en lettres, « demi-heure », le cardio et les sports pratiqués à côté (« plus de cardio », « je fais
  du foot le mardi », « 20 min de course le dimanche » → séance en plus, une par jour cité, sans toucher aux jours de muscu), le rappel
  ciblé (« une séance de rappel bras cette semaine »), « je ne mange pas de viande » (végétarien), « pas de matériel » (poids du corps),
  « me fait mal ». Un muscle seul n'est jamais pris pour un exercice à retirer (« plus de bras » = point faible). Une phrase sans
  réglage reconnaissable n'est pas appliquée : la fenêtre le dit et propose des exemples, au lieu de faire semblant.
- Points faibles avec des séances courtes : l'exercice ajouté pour le point faible reste dans la limite d'exercices de la séance ;
  pour tenir dans le temps, le moteur réduit d'abord les séries des mouvements principaux (4 → 3, puis 2) et retire un secondaire
  dont le muscle reste travaillé, avant de toucher au point faible (gardé tant que la séance a au moins 4 exercices).
- Les actions sont **validées par le moteur** (identifiants connus, valeurs bornées : 2-6 séances, 30/45/60/90 min, 2-5 repas,
  ±300 kcal par demande) puis le plan est régénéré par `rebuildPlan`, qui conserve la date du cycle, les remplacements d'exercices
  encore compatibles et l'objectif de pas, et applique `calorieBounds`. Le modèle ne calcule jamais lui-même calories ou programme.
- Chaque ajustement est annulable (instantané de l'état précédent).

## 11 ter. Coach en séance (`coachTraining.ts`)

- Lecture d'une série décrite en langage courant : exercice (noms, abréviations « dc », « sdt », « smith »…, priorité aux
  exercices du programme), charge (« 120kg », « 100 x 8 »), répétitions (chiffres ou lettres), numéro de série, échec
  (« max », « à fond ») ou répétitions en réserve (« il m'en restait 2 »).
- 1RM estimé par Epley avec les répétitions en réserve (supposées à 1 si non dites). Fatigue intra-séance : × 0,97 après une
  série à l'échec, × 0,98 à 1 RIR, × 0,99 au-delà.
- Charge suivante comparée à la prescription du programme (fourchette, RIR de la semaine du cycle) : au-dessus de la fourchette
  → +1 cran minimum (2,5 kg barre/machine, 2 kg haltères) ; dans la fourchette → même charge ; en dessous → −1 cran minimum.
  Répétitions visées = répétitions prédites à la marge visée, bornées à la fourchette. Prochaine séance : charge pour le bas de
  la fourchette + 1 répétition, puis double progression.
- Le coach répond d'abord par la consigne (« **prochaine série : X kg × N répétitions** »), puis les explications. Avec le
  modèle de langage, ce calcul lui est transmis (`analysis.engineAnswer`) avec le programme détaillé : il reprend les chiffres.
- Une question qui est en fait une modification (« j'ai tout le temps faim », « plus de séance le mardi ») affiche les
  changements proposés et un bouton « Appliquer à mon programme ».

### Séances en plus (`extraSessions`, `energy.ts`)

- Types : rappel ciblé (`booster`, 1 à 3 groupes, gabarit court), cardio, full body (ponctuel). « Muscu en plus chaque semaine »
  ajoute simplement une séance au programme (`daysPerWeek + 1`, 6 au maximum) pour que le split soit recalculé.
- Dépense : MET net × facteur d'intensité (facile 0,75 ; modérée 1 ; soutenue 1,3) × 3,5 × poids / 200 × minutes × 0,95 pour le cardio
  (MET nets : marche rapide 3,3 ; course 8 ; vélo, natation, rameur, sport 6 ; HIIT 7 ; elliptique 4) ; muscu : MET net musculation × 0,85.
- Récurrentes : ajoutées à la dépense quotidienne moyenne (donc aux calories, surtout en glucides), au volume hebdomadaire
  et à la fréquence du délai estimé. Hors rotation : elles ne décalent pas les séances du programme.
- Ponctuelles (`once` = lundi de la semaine) : présentes uniquement cette semaine ; leur dépense est ajoutée à la cible de leur jour
  dans l'équilibre de la semaine ; retirées automatiquement la semaine suivante.

## 12. Motivation sans culpabilisation (`gamification.ts`)

XP : séance 50, journée de journal 10, objectif de pas 10, pesée 5, point du jour 5 ; niveaux progressifs. Série de jours actifs avec
un joker par semaine. Défis hebdomadaires, badges. Après au moins une semaine de plan, si l'adhérence sur 14 jours est < 50 % ou sans
séance depuis 9 jours, le coach propose d'alléger (moins de séances, séances de 30 min, objectif de pas réduit) au lieu de reprocher.

### Classement d'assiduité (`leaderboard.ts`)

Chacun est jugé sur SES objectifs, jamais sur son physique. Points de la semaine (lundi → aujourd'hui) : objectif du jour rempli +10,
journée parfaite (tous les objectifs du jour) +15, défi de la semaine terminé +50, série active +2 par jour (30 maximum). Ligues :
Bronze 0, Argent 120, Or 250, Platine 400, Diamant 520. Tri par points (puis série, puis XP), ou par série, ou par niveau ; une ligne
d'une semaine passée compte 0 point. Les séances en plus comptent comme des séances distinctes, même le jour d'une séance du programme.

## Repas notés en langage naturel (fenêtre « Ajuster »)

Fichier : `src/lib/engine/foodLog.ts`, interface `src/components/app/FoodLogCard.tsx`.

- Déclenchement : verbe au passé (« j'ai mangé / bu / pris… ») ou demande d'ajout qui cite le journal ou la nutrition. Les réglages
  (« je ne mange pas de viande », « 3 repas par jour », « j'ai pris 2 kg ») ne sont pas pris pour un repas.
- Quantités : « 500 g de X », « 2 X de 200 g » (= 400 g), « 2 X » (portion type de la base), cl / l / kg convertis.
- Valeurs : celles données par la personne priment (« 149 kcal, 11 g de lipides… » ou tableau « Protéines 51,2 g »). Base :
  « pour 100 g » → pour 100 g ; « en tout / au total / les 400 g » → pour la quantité ; « par pot / par barre » → par unité ;
  sinon pour 100 g (étiquette), sauf valeur impossible (> 900 kcal pour 100 g) ou quantité inconnue. Sans valeurs : base d'aliments ;
  aliment inconnu → calories à compléter.
- Rien n'est ajouté sans validation : une carte montre chaque aliment, la base des valeurs (modifiable), le total, le repas et le jour
  (« hier », « ce midi »…). « Ajoute ça à ma nutrition » valide la carte en attente, ou reprend le repas décrit juste avant ; un repas
  déjà ajouté n'est jamais ajouté deux fois. Chaque ajout est annulable.

## Objectifs de macros choisis (« arriver à 277 g de glucides et enlever 20 g de lipides »)

Fichiers : `adjust.ts` (actions `set_macro`, `adjust_macro`, `reset_macros`), `energy.ts`, `macroAdvice.ts`.

- Valeur absolue (« arriver à / viser 277 g de glucides », « glucides à 250 g ») ou relative (« enlever 20 g de lipides »,
  « 20 g de glucides en moins », « augmente les protéines de 15 g »), calculée sur les objectifs actuels du plan.
- Les macros choisies remplacent le calcul ; les autres restent ; les calories en découlent (P×4 + G×4 + L×9).
- Garde-fous : glucides ≥ 130 g/j, lipides ≥ 0,5 g/kg, protéines entre 1,2 et 2,6 g/kg, et jamais sous le plancher calorique
  (glucides remontés si besoin). Chaque correction est expliquée.
- Changer les calories ou l'objectif, ou dire « remets les macros automatiques », revient au calcul automatique.
- Réponse : nouveaux objectifs, portions de la liste du jour avant → après (avec un exemple d'aliment et de quantité), et, si le
  journal contient des repas, les aliments qui pèsent le plus et la portion qui suffirait. Annulable.

## Assistant interactif (fenêtre « Ajuster »)

Fichiers : `assistant.ts` (menus, relances, réponses), `adjust.ts` (action `set_profile`), `AskBlock.tsx`.

- Ordre de traitement d'un message : repas à noter → question sur le plan → réglage (analyseur) → relance si un sujet est cité
  sans valeur (« change mes jours » → cases des jours ; « modifie mon poids » → champ en kg) → sinon menu des thèmes.
- Menus : Programme, Nutrition, Profil, Repas, Questions, puis un sous-menu par réglage. Chaque bouton envoie une phrase que
  l'analyseur comprend : `tests/assistant.test.ts` parcourt tous les menus sur plusieurs profils et vérifie chaque bouton.
- Questions : séance d'un jour (« demain », « jeudi »), semaine et organisation, ce qu'il reste à manger aujourd'hui avec une idée
  de repas, objectifs nutritionnels (eau comprise), résumé du profil, délai estimé (fourchette prudente, jamais une promesse).
- Profil (`set_profile`) : poids (absolu ou « j'ai perdu 2 kg », la pesée va aussi dans le suivi), taille, sommeil, activité au
  quotidien, type de travail, budget, cuisine rapide ou élaborée, variété des menus, ton du coach. Tout est annulable.
