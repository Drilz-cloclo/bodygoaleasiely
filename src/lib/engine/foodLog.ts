/**
 * Journal alimentaire en langage naturel : « j'ai mangé 500 g de piémontaise (149 kcal, 11 g de lipides…)
 * et 2 yaourts de 200 g, en tout 268 kcal… » → brouillons d'entrées du journal, à vérifier avant ajout.
 *
 * Règles (déterministes, sans IA) :
 * - quantité : « 500 g de X », « 2 X de 200 g », « 2 X » (portion de la base), « X » (portion de la base) ;
 * - valeurs données par la personne (kcal, protéines, glucides, lipides) : prioritaires sur la base d'aliments ;
 * - base des valeurs : « pour 100 g » → pour 100 g ; « en tout / au total / les 400 g » → pour toute la quantité ;
 *   « par pot / par portion » → par unité ; sinon pour 100 g (cas d'une étiquette), sauf si c'est impossible
 *   (plus de 900 kcal pour 100 g) ou si aucune quantité n'est connue. La carte de vérification permet de corriger ;
 * - sans valeurs : aliment reconnu dans la base (valeurs de la base), sinon valeurs à compléter.
 */
import type { Food, MealType } from "@/lib/types";

export type FoodValueBasis = "per100" | "total" | "unit";

export interface FoodDraftValues {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodDraft {
  key: string;
  name: string;
  grams: number;
  /** Quantité déduite (portion type) plutôt qu'indiquée. */
  gramsEstimated: boolean;
  count?: number;
  /** Valeurs telles que données (dans la base `basis`), ou issues de la base d'aliments (pour 100 g). */
  values: FoodDraftValues | null;
  basis: FoodValueBasis;
  source: "user" | "database" | "missing";
  foodId?: string;
}

export interface FoodLogParse {
  intent: boolean;
  /** « ajoute ça à ma nutrition » : renvoie au repas décrit juste avant. */
  refersToPrevious: boolean;
  items: FoodDraft[];
  meal?: MealType;
  dayOffset: 0 | -1;
}

const COUNT_WORDS: Record<string, number> = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, dix: 10, demi: 0.5, "une demi": 0.5, "un demi": 0.5 };
const COUNT = "(\\d+(?:[.,]\\d+)?|une demi|un demi|un|une|deux|trois|quatre|cinq|six|sept|huit|dix|demi)";
const UNIT = "(g|gr|grs|grammes?|kg|kilos?|ml|cl|l|litres?)";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");

const num = (s: string) => Number(s.replace(",", "."));
const toCount = (s: string) => COUNT_WORDS[s.toLowerCase()] ?? num(s);

function toGrams(value: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u === "kg" || u.startsWith("kilo") || u === "l" || u.startsWith("litre")) return value * 1000;
  if (u === "cl") return value * 10;
  return value; // g, ml (≈ 1 g / ml)
}

/** Verbe de prise alimentaire au passé, ou demande explicite d'ajout au journal. */
const EAT_VERB = /\b(?:j'?\s?ai|j ai|on a|je viens de|j'viens de)\s+(?:aussi\s+|encore\s+|deja\s+|juste\s+)?(?:mange|manger|bu|boire|pris|prendre|avale|grignote|grignoter|englouti|termine)\b/;
const ADD_VERB = /\b(?:ajoute|ajouter|ajoutes|rajoute|rajouter|note|noter|enregistre|enregistrer|mets|met|compte|compter|log)\b/;
const LOG_WORDS = /\b(?:journal|nutrition|repas|mange|manger|kcal|calories?|apports?)\b/;

/** Fragment purement nutritionnel (« 11 g de lipides », « Calories ≈ 268 kcal ») : appartient à l'aliment précédent. */
const MACRO_HEAD = /^(?:≈|~|environ\s+)?\d+(?:[.,]\d+)?\s*(?:k?cal|g\s*(?:de\s+|d')?(?:prot|gluc|lip|graiss|fibr|sucr|sel|acid|glu))|^(?:calories|energie|prot|gluc|lip|graiss|fibres?|sucres?|dont|valeurs?|nutriment|total|kcal)/;

const STOP_NAME =
  /\s(?:avec|pour|en tout|au total|soit|qui|dont|c'etait|ca fait|ca faisait|il y a|y'a|ce midi|ce soir|ce matin|cet apres-midi|hier|aujourd'hui|tout a l'heure|a midi|au dejeuner|au diner|au petit|en collation|au gouter)\b|\s(?:a|dans|sur)\s+(?:mon|ma|mes)\b|[:·(.;!?≈~=]|\s\d/;

function cleanName(raw: string): string {
  let s = raw.replace(/^\s*(?:(?:un peu de|un bol de|une assiette de|une part de|une portion de|une tranche de|un verre de|de la|des|du|de|la|le|les)\s+|de l'|d'|l')/i, " ");
  s = (" " + s).split(STOP_NAME)[0];
  s = s.replace(/\b(?:aussi|encore|ensuite|puis|et)\s*$/i, "").replace(/\s+/g, " ").trim();
  return s;
}

function displayName(s: string): string {
  const t = s.trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

// Deux écritures : « 11 g de lipides » (nombre puis nutriment) ou « Lipides ≈ 2 g » (tableau : nutriment puis nombre).
const NUM = "(\\d+(?:[.,]\\d+)?)";
const SEP = "[\\s:≈~=]{0,8}(?:environ\\s*)?";
const LABELS: Record<keyof FoodDraftValues, string> = {
  kcal: "(?:calories|energie|valeur energetique)",
  protein: "prot[a-z]*",
  carbs: "(?:glucides?|carb[a-z]*)",
  fat: "(?:lipides?|graisses?|matieres? grasses?)",
};
const numFirst = (k: keyof FoodDraftValues) => (k === "kcal" ? new RegExp(`${NUM}\\s*k?cal\\b`) : new RegExp(`${NUM}\\s*g?\\s*(?:de\\s+|d')?${LABELS[k]}`));
const labelFirst = (k: keyof FoodDraftValues) => new RegExp(`${LABELS[k]}${SEP}${NUM}`);
const KEYS: (keyof FoodDraftValues)[] = ["kcal", "protein", "carbs", "fat"];

function readValues(n: string): FoodDraftValues | null {
  const out: Partial<FoodDraftValues> = {};
  const countOf = (f: (k: keyof FoodDraftValues) => RegExp) => KEYS.filter((k) => k !== "kcal" && f(k).test(n)).length;
  const tableStyle = countOf(labelFirst) > countOf(numFirst);
  for (const key of KEYS) {
    const re = key === "kcal" ? [numFirst(key), labelFirst(key)] : tableStyle ? [labelFirst(key), numFirst(key)] : [numFirst(key), labelFirst(key)];
    for (const r of re) {
      const m = n.match(r);
      if (m) {
        out[key] = num(m[1]);
        break;
      }
    }
  }
  const has = Object.keys(out).length > 0;
  if (!has) return null;
  const protein = out.protein ?? 0;
  const carbs = out.carbs ?? 0;
  const fat = out.fat ?? 0;
  const kcal = out.kcal ?? Math.round(protein * 4 + carbs * 4 + fat * 9);
  if (!kcal) return null;
  return { kcal, protein, carbs, fat };
}

function readBasis(n: string): FoodValueBasis | null {
  if (/pour 100 ?(?:g|ml)|\/ ?100 ?(?:g|ml)|aux 100|par 100 ?(?:g|ml)|100 ?(?:g|ml)\s*:/.test(n)) return "per100";
  if (/par (?:pot|portion|unite|piece|part|tranche|yaourt|barre|sachet|boite|canette|bouteille|oeuf)|le pot|la portion|chacun|chacune|l'unite/.test(n)) return "unit";
  if (/en tout|au total|\btotal\b|pour (?:les|l'ensemble|tout)|c'etait|ca fait|ca faisait|les \d+ ?(?:g|ml)|pour \d+ ?(?:g|ml)/.test(n)) return "total";
  return null;
}

function matchFood(name: string, foods: Food[]): Food | undefined {
  const tokens = norm(name)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  if (!tokens.length) return undefined;
  let best: { f: Food; score: number } | undefined;
  for (const f of foods) {
    const fn = norm(f.name);
    const words = fn.split(/[^a-z0-9]+/);
    const score = tokens.reduce((s, t) => s + (words.some((w) => w === t || w === t.replace(/s$/, "") || w.replace(/s$/, "") === t) ? 2 : fn.includes(t) ? 1 : 0), 0);
    if (score >= 2 && (!best || score > best.score || (score === best.score && f.name.length < best.f.name.length))) best = { f, score };
  }
  return best?.f;
}

function parseItem(segment: string, foods: Food[], key: string): FoodDraft | null {
  const s = segment.trim();
  const n = norm(s);
  let name = "";
  let grams: number | null = null;
  let count: number | undefined;
  let m: RegExpMatchArray | null;
  if ((m = n.match(new RegExp(`^${COUNT}\\s+([^\\d:·]+?)\\s+(?:de|d')\\s*(\\d+(?:[.,]\\d+)?)\\s*${UNIT}\\b([\\s\\S]*)$`)))) {
    count = toCount(m[1]);
    grams = count * toGrams(num(m[3]), m[4]);
    name = `${cleanName(m[2])} ${cleanName(m[5])}`;
  } else if ((m = n.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${UNIT}\\b\\s*([\\s\\S]*)$`)))) {
    grams = toGrams(num(m[1]), m[2]);
    name = cleanName(m[3]);
  } else if ((m = n.match(new RegExp(`^${COUNT}\\s+([\\s\\S]*)$`)))) {
    count = toCount(m[1]);
    name = cleanName(m[2]);
  } else {
    name = cleanName(n);
  }
  name = name.replace(/\s+/g, " ").trim();
  if (
    name.length < 2 ||
    name.length > 50 ||
    MACRO_HEAD.test(name) ||
    /^(?:ca|cela|ceci|tout|rien|trop|faim|poids|kilos?|kg|repas|seances?|jours?|fois|collations?|cardio|exercices?|series?|minutes?|min|heures?|calories?|kcal|proteines?|glucides?|lipides?|semaines?|muscle|masse)\b/.test(name)
  )
    return null;

  const values = readValues(n.slice(n.indexOf(name.split(" ")[0]) + 1));
  const food = values ? undefined : matchFood(name, foods);
  if (!values && !food && grams === null && count === undefined) return null;

  // Nom affiché : reprend la casse et les accents du texte d'origine quand c'est possible.
  const origWords = s.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
  const shown = displayName(name.split(" ").map((w) => origWords.find((o) => norm(o) === w) ?? w).join(" "));

  let gramsEstimated = false;
  if (grams === null) {
    const unit = food?.unitGrams ?? 100;
    grams = (count ?? 1) * unit;
    gramsEstimated = true;
  }
  grams = Math.max(1, Math.round(grams));

  let basis: FoodValueBasis = "per100";
  if (values) {
    const b = readBasis(n);
    if (b === "unit" && !count) basis = "total";
    else if (b) basis = b;
    else if (gramsEstimated) basis = "total"; // valeurs d'une portion sans poids connu
    else if (values.kcal > 900) basis = "total"; // impossible pour 100 g
  }
  return {
    key,
    name: food && !values ? food.name : shown,
    grams,
    gramsEstimated,
    count,
    values: values ?? (food ? { kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat } : null),
    basis,
    source: values ? "user" : food ? "database" : "missing",
    foodId: food && !values ? food.id : undefined,
  };
}

function readMeal(n: string): MealType | undefined {
  if (/petit[- ]?dej|ce matin|au reveil|\bmatin\b/.test(n)) return "breakfast";
  if (/ce midi|a midi|dejeuner|\bmidi\b/.test(n)) return "lunch";
  if (/ce soir|diner|\bsoir\b/.test(n)) return "dinner";
  if (/collation|gouter|en-cas|encas|snack|grignot|apres-midi/.test(n)) return "snack";
  return undefined;
}

/** Analyse un message : est-ce un repas à noter, et quels aliments ? */
export function parseFoodLog(input: string, foods: Food[]): FoodLogParse {
  const text = input.normalize("NFC");
  const n = norm(text);
  const eat = n.match(EAT_VERB);
  const add = ADD_VERB.test(n) && LOG_WORDS.test(n);
  const intent = Boolean(eat) || add;
  const meal = readMeal(n);
  const dayOffset: 0 | -1 = /\bhier\b/.test(n) ? -1 : 0;
  const refersToPrevious = add && /\b(?:ca|cela|ceux-ci|ces aliments|tout ca|le repas|mon repas|ce repas|les)\b/.test(n);
  if (!intent) return { intent: false, refersToPrevious: false, items: [], meal, dayOffset };

  // Ce qui suit le verbe (ou la demande d'ajout) décrit les aliments.
  let body = text;
  const verb = norm(text).search(eat ? EAT_VERB : ADD_VERB);
  if (verb >= 0) {
    const after = norm(text).slice(verb).match(eat ? EAT_VERB : ADD_VERB);
    body = text.slice(verb + (after ? after[0].length : 0));
  }
  body = body.replace(/^\s*(?:a|à)\s+(?:ma|mon|mes)\s+(?:nutrition|journal|repas)\s*:?/i, " ");

  const parts = body
    .replace(/\r/g, "")
    .split(/\n\s*[-•*]\s*|;|\s\+\s|,\s+(?=(?:\d|un\b|une\b|deux\b|trois\b|quatre\b|cinq\b|des\b|du\b|de la\b|la\b|le\b|les\b))|\s(?:et|puis|plus|avec aussi)\s+(?=(?:\d|un\b|une\b|deux\b|trois\b|quatre\b|cinq\b|six\b|des\b|du\b|de la\b|de l'|la\b|le\b|les\b|mon\b|ma\b))/i)
    .map((p) => p.trim())
    .filter(Boolean);

  // Les fragments purement nutritionnels complètent l'aliment précédent.
  const segments: string[] = [];
  for (const p of parts) {
    const head = norm(p).replace(/^[\s.,:·-]+/, "");
    if (segments.length && (MACRO_HEAD.test(head) || /^(?:avec|pour|en tout|au total|soit|dont|c'etait|les infos|info)/.test(head))) segments[segments.length - 1] += " · " + p;
    else segments.push(p);
  }
  const items: FoodDraft[] = [];
  segments.forEach((seg, i) => {
    const it = parseItem(seg, foods, `f${i}`);
    // Une simple demande d'ajout (sans verbe « manger ») n'accepte que des aliments chiffrés ou connus.
    if (it && !eat && it.source === "missing" && it.gramsEstimated) return;
    if (it) items.push(it);
    else if (items.length) {
      // Fragment non reconnu (tableau de valeurs…) : rattaché à l'aliment précédent s'il apporte des valeurs.
      const last = items[items.length - 1];
      const v = readValues(norm(seg));
      if (v && last.source !== "user") Object.assign(last, { values: v, source: "user", foodId: undefined, basis: readBasis(norm(seg)) ?? "total" });
    }
  });
  return { intent, refersToPrevious, items, meal, dayOffset };
}

/** Valeurs pour 100 g d'un brouillon (ce que stocke le journal). */
export function draftPer100(d: FoodDraft): FoodDraftValues | null {
  if (!d.values || d.grams <= 0) return null;
  const f = d.basis === "per100" ? 1 : d.basis === "total" ? 100 / d.grams : ((d.count ?? 1) * 100) / d.grams;
  const r = (v: number) => Math.round(v * f * 10) / 10;
  return { kcal: r(d.values.kcal), protein: r(d.values.protein), carbs: r(d.values.carbs), fat: r(d.values.fat) };
}

/** Apport total d'un brouillon pour la quantité indiquée. */
export function draftTotals(d: FoodDraft): FoodDraftValues | null {
  const p = draftPer100(d);
  if (!p) return null;
  const k = d.grams / 100;
  const r = (v: number) => Math.round(v * k * 10) / 10;
  return { kcal: Math.round(p.kcal * k), protein: r(p.protein), carbs: r(p.carbs), fat: r(p.fat) };
}

export const MEAL_FR: Record<MealType, string> = { breakfast: "Petit-déjeuner", lunch: "Déjeuner", snack: "Collation", dinner: "Dîner" };

export function mealForHour(h: number): MealType {
  if (h < 10) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 18) return "snack";
  return "dinner";
}
