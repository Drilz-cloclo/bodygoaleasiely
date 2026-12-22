import { describe, expect, it } from "vitest";
import { entryFromScore, generatePlan, leagueFor, LEAGUES, rankEntries, validPseudonym, weeklyScore, type LeaderboardEntry } from "@/lib/engine";
import { FOOD_BY_ID } from "@/data/foods";
import type { ProgressLog, WorkoutSessionLog } from "@/lib/types";
import { cfg, content, makeQ } from "./fixtures";

const q = makeQ({ daysPerWeek: 3 });
const plan = { ...generatePlan(q, content, cfg, new Date("2026-12-14T12:00:00")), createdAt: "2026-12-01T00:00:00.000Z" };
const WED = new Date("2026-12-16T20:00:00");
const empty = { progress: [] as ProgressLog[], workouts: [] as WorkoutSessionLog[], foodLogs: [] };
const pg = (date: string, extra: Partial<ProgressLog> = {}): ProgressLog => ({ id: date, date, weightKg: 80, steps: 12000, ...extra }) as ProgressLog;
const wk = (date: string, dayId = "FB_A"): WorkoutSessionLog => ({ id: `${date}-${dayId}`, date, dayId, sets: [], durationMin: 45 }) as unknown as WorkoutSessionLog;

describe("classement d'assiduité", () => {
  it("rien de fait : 0 point, mais des objectifs à remplir", () => {
    const s = weeklyScore(empty, plan, q, FOOD_BY_ID, WED);
    expect(s.points).toBe(0);
    expect(s.goalsDone).toBe(0);
    expect(s.goalsTotal).toBeGreaterThan(9);
    expect(s.todayOpen.length).toBeGreaterThan(0);
    expect(s.weekStart).toBe("2026-12-14");
  });

  it("remplir ses objectifs rapporte des points, et plus on en remplit plus on en gagne", () => {
    const some = { ...empty, progress: [pg("2026-12-14"), pg("2026-12-15")] };
    const more = { ...empty, progress: [pg("2026-12-14"), pg("2026-12-15"), pg("2026-12-16")], workouts: [wk("2026-12-14"), wk("2026-12-16", "FB_B")] };
    const a = weeklyScore(some, plan, q, FOOD_BY_ID, WED);
    const b = weeklyScore(more, plan, q, FOOD_BY_ID, WED);
    expect(a.points).toBeGreaterThan(0);
    expect(b.points).toBeGreaterThan(a.points);
    expect(b.goalsDone).toBeGreaterThan(a.goalsDone);
    expect(b.rate).toBeLessThanOrEqual(1);
    expect(b.sessions).toBe(2);
    expect(b.breakdown.reduce((n, l) => n + l.points, 0)).toBe(b.points);
  });

  it("les ligues montent avec les points", () => {
    expect(leagueFor(0).league.id).toBe("bronze");
    expect(leagueFor(130).league.id).toBe("silver");
    expect(leagueFor(130).toNext).toBe(LEAGUES[2].min - 130);
    expect(leagueFor(9999).league.id).toBe("diamond");
    expect(leagueFor(9999).next).toBeUndefined();
  });

  it("classe par points de la semaine ; une ligne d'une autre semaine compte 0", () => {
    const base = { avatar: "💪", goals_done: 0, goals_total: 0, sessions_week: 0, level: 1, badges: 0 };
    const e = (id: string, pts: number, week = "2026-12-14", streak = 0, xp = 0): LeaderboardEntry => ({ ...base, user_id: id, pseudonym: id, week_points: pts, week_start: week, streak, xp });
    const r = rankEntries([e("a", 100), e("b", 300), e("c", 500, "2026-12-07", 40), e("d", 100)], "week", "2026-12-14");
    expect(r.map((x) => x.pseudonym)).toEqual(["b", "a", "d", "c"]);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 2, 4]);
    expect(rankEntries([e("a", 100), e("c", 500, "2026-12-07", 40)], "streak", "2026-12-14")[0].pseudonym).toBe("c");
  });

  it("n'envoie que des métriques bornées et valide les pseudonymes", () => {
    const s = weeklyScore(empty, plan, q, FOOD_BY_ID, WED);
    const entry = entryFromScore({ ...s, points: 99999 }, "  Léa_92 ", "🔥");
    expect(entry.week_points).toBe(2000);
    expect(entry.pseudonym).toBe("Léa_92");
    expect(Object.keys(entry).sort()).toEqual(["avatar", "badges", "goals_done", "goals_total", "level", "pseudonym", "sessions_week", "streak", "week_points", "week_start", "xp"]);
    expect(validPseudonym("Léa 92")).toBeNull();
    expect(validPseudonym("a")).not.toBeNull();
    expect(validPseudonym("moi@mail.com")).not.toBeNull();
    expect(validPseudonym("<script>")).not.toBeNull();
  });
});
