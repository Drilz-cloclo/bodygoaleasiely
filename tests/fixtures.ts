import type { Questionnaire } from "@/lib/types";
import { PHYSICAL_MODELS } from "@/data/physicalModels";
import { EXERCISES } from "@/data/exercises";
import { DEFAULT_ENGINE_CONFIG } from "@/lib/engine/config";

export const TODAY = new Date("2026-12-14T12:00:00");
export const cfg = DEFAULT_ENGINE_CONFIG;
export const content = { models: PHYSICAL_MODELS, exercises: EXERCISES };

export function makeQ(over: Partial<Questionnaire> = {}): Questionnaire {
  return {
    firstName: "Alex",
    birthDate: "1996-06-01", // 30 ans au 14/12/2026
    sex: "male",
    heightCm: 180,
    weightKg: 80,
    currentBody: "average",
    targetBody: "athletic",
    level: "intermediate",
    trainingYears: "1to3",
    daysPerWeek: 4,
    sessionMinutes: 60,
    location: "gym",
    goal: "fat_loss",
    dailyActivity: "moderate",
    steps: "5to8k",
    sleepHours: 7.5,
    jobType: "sedentary",
    schedule: "regular",
    mealsPerDay: 3,
    allergies: [],
    diet: "omnivore",
    dislikes: [],
    budget: "medium",
    cooking: "quick",
    variety: "vary",
    motivations: ["Me sentir mieux"],
    obstacle: "time",
    demotivator: "no_results",
    coachTone: "encouraging",
    reminders: true,
    structure: "structured",
    injuries: [],
    medical: [],
    ...over,
  };
}
