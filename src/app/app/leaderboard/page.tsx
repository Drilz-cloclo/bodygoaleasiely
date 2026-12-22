"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Crown, Flame, Loader2, Lock, LogOut, Medal, Pencil, Sparkles, Star, Trophy, Users } from "lucide-react";
import { Button, buttonVariants, Card, CardDescription, CardTitle, Dialog, Input, Label, Progress, Tabs, useToast } from "@/components/ui";
import { PageHeader } from "@/components/app/AppShell";
import { Confetti } from "@/components/leaderboard/Confetti";
import { readLbProfile, useWeeklyScore, writeLbProfile } from "@/components/leaderboard/sync";
import { useApp } from "@/components/providers/AppProvider";
import { entryFromScore, leagueFor, POINTS, rankEntries, validPseudonym, type LeaderboardEntry, type LeaderboardSort, type WeeklyScore } from "@/lib/engine";
import { fetchLeaderboard, leaderboardAvailable, leaveLeaderboard, upsertMyEntry } from "@/lib/services/leaderboard";
import { cn, fmt } from "@/lib/utils";

const AVATARS = ["💪", "🔥", "⚡", "🦁", "🐺", "🦅", "🚀", "🏆", "🥊", "🏃", "🧘", "🌱"];
const LAST_KEY = "bge.lb.last";
type Ranked = ReturnType<typeof rankEntries>[number];

function goalHref(label: string): string {
  if (/^Séance/.test(label)) return "/app/training";
  if (/protéines/.test(label)) return "/app/nutrition?tab=journal";
  return "/app";
}

/** Temps restant avant la fin de la semaine (dimanche minuit). */
function timeLeft(now: Date) {
  const end = new Date(now);
  end.setDate(now.getDate() + (7 - ((now.getDay() + 6) % 7)));
  end.setHours(0, 0, 0, 0);
  const h = Math.max(0, Math.floor((end.getTime() - now.getTime()) / 3_600_000));
  return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : `${h} h`;
}

export default function LeaderboardPage() {
  const { mode, user } = useApp();
  const score = useWeeklyScore();
  if (!score) return null;
  return (
    <div className="space-y-5">
      <PageHeader title="Classement" subtitle="Qui remplit le plus ses objectifs cette semaine ? Chacun avec SES objectifs : c'est la régularité qui compte, pas le physique." />
      {mode !== "supabase" || !leaderboardAvailable() || !user ? <LocalOnly score={score} /> : <Board score={score} />}
    </div>
  );
}

function LeagueBadge({ points, className }: { points: number; className?: string }) {
  const { league } = leagueFor(points);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold", league.tone, className)}>
      <span aria-hidden="true">{league.emoji}</span> Ligue {league.name}
    </span>
  );
}

function ScoreHero({ score, rank, total, ahead, tied }: { score: WeeklyScore; rank?: number; total?: number; ahead?: { pseudonym: string; gap: number } | null; tied?: boolean }) {
  const lg = leagueFor(score.points);
  const now = useMemo(() => new Date(), []);
  return (
    <Card data-tour="lb-hero" className="relative overflow-hidden border-accent/25">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/10 blur-3xl" aria-hidden="true" />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <LeagueBadge points={score.points} />
          <p className="mt-3 flex items-baseline gap-2">
            <span className="pop-in text-5xl font-semibold tabular-nums tracking-tight">{fmt.int(score.points)}</span>
            <span className="text-sm text-muted">points cette semaine</span>
          </p>
          <p className="mt-1 text-xs text-muted">
            {score.goalsDone} objectif{score.goalsDone > 1 ? "s" : ""} rempli{score.goalsDone > 1 ? "s" : ""} sur {score.goalsTotal} ({Math.round(score.rate * 100)} %) · {score.sessions} séance{score.sessions > 1 ? "s" : ""} · série de {score.streak} j
          </p>
        </div>
        {rank !== undefined && total !== undefined && (
          <div className="text-right">
            <p className="text-xs text-muted">Ta place</p>
            <p className="text-4xl font-semibold tabular-nums">
              {rank === 1 && !tied && <Crown className="mr-1 inline h-7 w-7 -translate-y-1 text-[#f5c542]" />}#{rank}
            </p>
            <p className="text-[11px] text-muted">sur {total} participant{total > 1 ? "s" : ""}</p>
          </div>
        )}
      </div>
      {lg.next ? (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[11px] text-muted">
            <span>Ligue {lg.league.name}</span>
            <span>
              Encore <span className="font-semibold text-fg">{lg.toNext} pts</span> pour la ligue {lg.next.name} {lg.next.emoji}
            </span>
          </div>
          <Progress value={lg.progress * 100} className="h-2" />
        </div>
      ) : (
        <p className="mt-4 text-xs font-medium text-violet">Ligue Diamant atteinte : le sommet. Garde le rythme jusqu&apos;à dimanche !</p>
      )}
      <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
        {ahead ? (
          <span className="rounded-full bg-accent/15 px-3 py-1 font-medium text-accent">
            Encore {ahead.gap} pt{ahead.gap > 1 ? "s" : ""} pour dépasser {ahead.pseudonym}
          </span>
        ) : rank === 1 && (total ?? 0) > 1 && !tied ? (
          <span className="rounded-full bg-[#f5c542]/15 px-3 py-1 font-medium text-[#f5c542]">Tu es en tête du classement 👑</span>
        ) : null}
        <span className="rounded-full bg-surface-2 px-3 py-1 text-muted">Fin de la semaine dans {timeLeft(now)}</span>
      </div>
    </Card>
  );
}

function EarnCard({ score }: { score: WeeklyScore }) {
  const open = score.todayOpen;
  return (
    <Card data-tour="lb-earn">
      <CardTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent" /> Points à gagner aujourd&apos;hui</CardTitle>
      <CardDescription>Chaque objectif rempli rapporte des points. Tous les objectifs du jour : bonus « journée parfaite ».</CardDescription>
      {open.length ? (
        <ul className="mt-3 space-y-2">
          {open.map((g) => (
            <li key={g.label}>
              <Link href={goalHref(g.label)} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm transition hover:border-accent/40">
                <span className="min-w-0 truncate">{g.label}</span>
                <span className="flex shrink-0 items-center gap-1.5 font-semibold text-accent">+{g.points} pts <ArrowRight className="h-3.5 w-3.5" /></span>
              </Link>
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-accent/30 px-3 py-2.5 text-sm">
            <span className="text-muted">Bonus journée parfaite (tout rempli)</span>
            <span className="font-semibold text-accent">+{POINTS.perfectDay} pts</span>
          </li>
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-accent/10 px-3 py-3 text-sm font-medium text-accent">Journée parfaite : tous tes objectifs du jour sont remplis. Bravo ! 🎉</p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
        {score.breakdown.map((l) => (
          <div key={l.label} className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="truncate text-muted">{l.label}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums">{fmt.int(l.points)} pts</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-subtle">
        Barème : objectif du jour +{POINTS.dailyGoal} · journée parfaite +{POINTS.perfectDay} · défi de la semaine +{POINTS.challenge} (voir Objectifs) · série +{POINTS.streakDay}/jour (max {POINTS.streakMax}). Remise à zéro chaque lundi.
      </p>
    </Card>
  );
}

function LocalOnly({ score }: { score: WeeklyScore }) {
  return (
    <>
      <ScoreHero score={score} />
      <Card className="border-violet/30">
        <CardTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-violet" /> Le classement demande un compte</CardTitle>
        <CardDescription>
          Tes données restent pour l&apos;instant sur cet appareil. Avec un compte, tu peux rejoindre le classement sous un pseudonyme et te comparer aux autres. Tes points se calculent déjà ici.
        </CardDescription>
        <Link href="/auth" className={cn(buttonVariants({ size: "sm" }), "mt-4")}>Créer un compte</Link>
      </Card>
      <EarnCard score={score} />
    </>
  );
}

function JoinDialog({ open, onClose, initial, onSaved, score }: { open: boolean; onClose: () => void; initial?: { pseudonym: string; avatar: string }; onSaved: () => void; score: WeeklyScore }) {
  const { data } = useApp();
  const toast = useToast();
  const [pseudonym, setPseudonym] = useState(initial?.pseudonym ?? "");
  const [avatar, setAvatar] = useState(initial?.avatar ?? AVATARS[0]);
  const [consent, setConsent] = useState(!!initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = data.questionnaire?.firstName?.trim().toLowerCase();

  async function save() {
    const err = validPseudonym(pseudonym);
    if (err) return setError(err);
    setBusy(true);
    setError(null);
    try {
      const entry = entryFromScore(score, pseudonym, avatar);
      await upsertMyEntry(entry);
      writeLbProfile({ pseudonym: entry.pseudonym, avatar });
      toast(initial ? "Profil du classement mis à jour." : "Bienvenue dans le classement !");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de rejoindre le classement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={initial ? "Modifier mon profil public" : "Rejoindre le classement"}>
      <div className="space-y-4">
        <div>
          <Label htmlFor="lb-pseudo">Pseudonyme</Label>
          <Input id="lb-pseudo" value={pseudonym} maxLength={20} onChange={(e) => setPseudonym(e.target.value)} placeholder="ex. Loup_du_matin" className="mt-1.5" autoComplete="off" />
          {first && pseudonym.trim().toLowerCase().includes(first) && <p className="mt-1 text-[11px] text-amber">Astuce : évite ton vrai prénom pour rester discret.</p>}
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Avatar</p>
          <div className="flex flex-wrap gap-1.5">
            {AVATARS.map((a) => (
              <button key={a} type="button" aria-pressed={avatar === a} aria-label={`Avatar ${a}`} onClick={() => setAvatar(a)} className={cn("flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition", avatar === a ? "border-accent bg-accent/15" : "border-border bg-surface-2 hover:border-border-strong")}>
                {a}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-surface-2 p-3 text-xs text-muted">
          <p className="font-medium text-fg">Ce que les autres participants verront</p>
          <p className="mt-1">Ton pseudonyme, ton avatar, tes points et ta ligue de la semaine, le nombre d&apos;objectifs remplis, de séances, ta série, ton niveau et tes badges.</p>
          <p className="mt-1">Jamais ton nom, ton e-mail, ton poids, tes mensurations, tes photos ni tes informations de santé.</p>
        </div>
        {!initial && (
          <label className="flex items-start gap-2.5 text-xs">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-accent)]" />
            <span>J&apos;accepte que ces informations soient visibles par les autres utilisateurs connectés. Je peux quitter le classement à tout moment, ce qui les supprime.</span>
          </label>
        )}
        {error && <p className="text-xs text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button onClick={save} disabled={busy || !consent || pseudonym.trim().length < 2}>
            {busy ? <Loader2 className="animate-spin" /> : <Trophy />} {initial ? "Enregistrer" : "Rejoindre"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

const PODIUM = [
  { place: 2, h: "h-20", ring: "ring-[#c9d1db]/60", medal: "🥈" },
  { place: 1, h: "h-28", ring: "ring-[#f5c542]/70", medal: "🥇" },
  { place: 3, h: "h-14", ring: "ring-[#d08a52]/60", medal: "🥉" },
];

function metric(e: Ranked, sort: LeaderboardSort) {
  if (sort === "streak") return { value: `${e.streak} j`, label: "série" };
  if (sort === "level") return { value: `Niv. ${e.level}`, label: `${fmt.int(e.xp)} XP` };
  return { value: `${fmt.int(e.points)} pts`, label: e.goals_total && e.week_points ? `${Math.round((e.goals_done / e.goals_total) * 100)} % d'objectifs` : "cette semaine" };
}

function Podium({ rows, me, sort }: { rows: Ranked[]; me: string; sort: LeaderboardSort }) {
  if (rows.length < 2) return null;
  return (
    <div data-tour="lb-podium" className="grid grid-cols-3 items-end gap-2 sm:gap-4">
      {PODIUM.map(({ place, h, ring, medal }) => {
        const e = rows[place - 1];
        if (!e) return <div key={place} />;
        const m = metric(e, sort);
        return (
          <div key={place} className="flex min-w-0 flex-col items-center text-center">
            <span className={cn("pop-in flex h-14 w-14 items-center justify-center rounded-full bg-surface-2 text-2xl ring-2 sm:h-16 sm:w-16 sm:text-3xl", ring, e.user_id === me && "bg-accent/20")} style={{ animationDelay: `${place * 0.12}s` }}>
              {e.avatar}
            </span>
            <p className={cn("mt-2 w-full truncate text-xs font-semibold sm:text-sm", e.user_id === me && "text-accent")}>{e.pseudonym}{e.user_id === me ? " (toi)" : ""}</p>
            <p className="text-[11px] tabular-nums text-muted">{m.value}</p>
            <div className={cn("mt-2 flex w-full items-start justify-center rounded-t-xl border border-b-0 border-border bg-gradient-to-b from-surface-2 to-transparent pt-2 text-xl", h)}>
              <span aria-label={`${e.rank}e place`}>{["🥇", "🥈", "🥉"][e.rank - 1] ?? medal}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Board({ score }: { score: WeeklyScore }) {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [me, setMe] = useState<string>("");
  const [sort, setSort] = useState<LeaderboardSort>("week");
  const [dialog, setDialog] = useState<"join" | "edit" | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [fire, setFire] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetchLeaderboard();
      setMe(res.me ?? "");
      setEntries(res.entries);
      const mine = res.entries.find((e) => e.user_id === res.me);
      if (mine) {
        writeLbProfile({ pseudonym: mine.pseudonym, avatar: mine.avatar });
        // Met à jour sa ligne avec le score du moment.
        const entry = entryFromScore(score, mine.pseudonym, mine.avatar);
        if (entry.week_points !== mine.week_points || entry.week_start !== mine.week_start || entry.streak !== mine.streak || entry.goals_done !== mine.goals_done) {
          await upsertMyEntry(entry);
          setEntries((list) => list.map((e) => (e.user_id === res.me ? { ...e, ...entry } : e)));
        }
      } else writeLbProfile(null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Classement indisponible.");
    } finally {
      setLoading(false);
    }
  }, [score]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ranked = useMemo(() => rankEntries(entries, sort, score.weekStart), [entries, sort, score.weekStart]);
  const weekRanked = useMemo(() => rankEntries(entries, "week", score.weekStart), [entries, score.weekStart]);
  const mine = weekRanked.find((e) => e.user_id === me);
  const joined = !!mine;
  const myIdx = weekRanked.findIndex((e) => e.user_id === me);
  const above = myIdx > 0 ? weekRanked.slice(0, myIdx).reverse().find((e) => e.points > (mine?.points ?? 0)) : undefined;
  const ahead = above && mine ? { pseudonym: above.pseudonym, gap: above.points - mine.points + 1 } : null;

  // Célébration : nouvelle ligue ou places gagnées depuis la dernière visite de la semaine.
  useEffect(() => {
    if (!mine) return;
    const league = leagueFor(mine.points).league.id;
    let prev: { week: string; rank: number; league: string } | null = null;
    try {
      prev = JSON.parse(localStorage.getItem(LAST_KEY) ?? "null");
    } catch {
      prev = null;
    }
    localStorage.setItem(LAST_KEY, JSON.stringify({ week: score.weekStart, rank: mine.rank, league }));
    if (!prev || prev.week !== score.weekStart) return;
    if (prev.league !== league && mine.points > 0) {
      setFire(Date.now());
      toast(`Nouvelle ligue : ${leagueFor(mine.points).league.name} ${leagueFor(mine.points).league.emoji}`);
    } else if (mine.rank < prev.rank) {
      setFire(Date.now());
      toast(`+${prev.rank - mine.rank} place${prev.rank - mine.rank > 1 ? "s" : ""} au classement !`);
    }
  }, [mine, score.weekStart, toast]);

  async function leave() {
    setLeaving(true);
    try {
      await leaveLeaderboard();
      writeLbProfile(null);
      localStorage.removeItem(LAST_KEY);
      setEntries((l) => l.filter((e) => e.user_id !== me));
      setConfirmLeave(false);
      toast("Tu as quitté le classement : tes informations publiques ont été supprimées.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Impossible de quitter le classement.");
    } finally {
      setLeaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted" />
      </div>
    );
  }

  const others = weekRanked.filter((e) => e.user_id !== me).length;
  return (
    <>
      <Confetti fire={fire} />
      {error && <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs" role="alert">{error}</p>}
      <ScoreHero score={score} rank={mine?.rank} total={joined ? weekRanked.length : undefined} ahead={ahead} tied={weekRanked.filter((e) => e.rank === mine?.rank).length > 1} />

      {!joined && (
        <Card data-tour="lb-join" className="border-accent/30 bg-accent/[0.04]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl">
              <CardTitle className="flex items-center gap-2"><Users className="h-4 w-4 text-accent" /> Rejoins le classement</CardTitle>
              <CardDescription>
                {others ? `${others} personne${others > 1 ? "s" : ""} y participe${others > 1 ? "nt" : ""} déjà. ` : "Sois la première personne à y participer ! "}
                Sous pseudonyme, uniquement tes points d&apos;objectifs : jamais ton poids, tes mesures ni tes photos.
              </CardDescription>
            </div>
            <Button onClick={() => setDialog("join")}><Trophy /> Rejoindre</Button>
          </div>
        </Card>
      )}

      <EarnCard score={score} />

      <Card data-tour="lb-board">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2"><Trophy className="h-4 w-4 text-[#f5c542]" /> Participants</CardTitle>
          <Tabs
            value={sort}
            onChange={setSort}
            items={[
              { value: "week", label: "Semaine" },
              { value: "streak", label: "Séries" },
              { value: "level", label: "Niveau" },
            ]}
          />
        </div>
        {ranked.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-3 py-6 text-center text-sm text-muted">Personne pour l&apos;instant. Rejoins le classement pour l&apos;ouvrir !</p>
        ) : (
          <>
            <Podium rows={ranked} me={me} sort={sort} />
            <ol className={cn("space-y-1.5", ranked.length >= 2 && "mt-5")}>
              {ranked.slice(ranked.length >= 2 ? 3 : 0).map((e) => {
                const m = metric(e, sort);
                const isMe = e.user_id === me;
                return (
                  <li key={e.user_id} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5", isMe ? "border-accent/50 bg-accent/10" : "border-border bg-surface-2")}>
                    <span className="w-7 text-center text-sm font-semibold tabular-nums text-muted">{e.rank}</span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-3 text-lg">{e.avatar}</span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("truncate text-sm font-semibold", isMe && "text-accent")}>{e.pseudonym}{isMe ? " (toi)" : ""}</p>
                      <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                        <span>Niv. {e.level}</span>
                        <span className="inline-flex items-center gap-0.5"><Flame className="h-3 w-3 text-amber" />{e.streak} j</span>
                        <span>{e.sessions_week} séance{e.sessions_week > 1 ? "s" : ""}</span>
                        {e.badges > 0 && <span className="inline-flex items-center gap-0.5"><Medal className="h-3 w-3" />{e.badges}</span>}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums">{m.value}</p>
                      <p className="text-[10px] text-subtle">{m.label}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
            {sort === "week" && (
              <p className="mt-4 text-[11px] text-subtle">
                <Star className="mr-1 inline h-3 w-3" />
                Classement remis à zéro chaque lundi : tout le monde repart avec ses chances.
              </p>
            )}
          </>
        )}
      </Card>

      {joined && mine && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-xl">{mine.avatar}</span>
            <div>
              <p className="text-sm font-semibold">{mine.pseudonym}</p>
              <p className="text-[11px] text-muted">Ton profil public · <LeagueBadge points={mine.points} className="ml-1 align-middle" /></p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDialog("edit")}><Pencil /> Modifier</Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmLeave(true)}><LogOut /> Quitter le classement</Button>
          </div>
        </Card>
      )}

      {dialog && (
        <JoinDialog
          open
          score={score}
          initial={dialog === "edit" && mine ? { pseudonym: mine.pseudonym, avatar: mine.avatar } : readLbProfile() ?? undefined}
          onClose={() => setDialog(null)}
          onSaved={() => {
            if (dialog === "join") setFire(Date.now());
            void load();
          }}
        />
      )}
      <Dialog open={confirmLeave} onClose={() => setConfirmLeave(false)} title="Quitter le classement ?">
        <p className="text-sm text-muted">Ta ligne publique (pseudonyme, avatar et points) est supprimée du serveur. Tes données personnelles et ta progression ne changent pas, et tu pourras revenir quand tu veux.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmLeave(false)}>Annuler</Button>
          <Button variant="danger" onClick={leave} disabled={leaving}>{leaving ? <Loader2 className="animate-spin" /> : <LogOut />} Quitter</Button>
        </div>
      </Dialog>
      <p className="text-center text-[11px] text-subtle">
        Chaque point vient de tes propres objectifs : avance à ton rythme. Les scores sont calculés par l&apos;application de chaque participant ; un administrateur peut retirer une ligne anormale.
      </p>
    </>
  );
}
