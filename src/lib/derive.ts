/**
 * Pure derivations over stored rows: records, streaks, splits, season series, pace, the
 * conference playoff picture. No database access here; everything is unit-tested on plain objects.
 */
import type { Game, StandingsRow, Team } from "@/db/schema";
import { PLAYOFF_FORMAT, POINTS, TOTAL_GAMES } from "./season";

/**
 * The PWHL's 3-2-1-0 results: W is a regulation win, OTW an overtime or shootout win, OTL an
 * overtime or shootout loss, L a regulation loss. Records read W-OTW-OTL-L, as the league prints them.
 */
export type Outcome = "W" | "OTW" | "OTL" | "L";

/** Form is judged over this many games; ten would be a third of a 30-game season. */
export const RECENT_GAMES = 5;

/** Only games that count: finished regular-season games (or a given type). */
export function finishedGames(games: Game[], gameType = 2): Game[] {
  return games.filter((g) => g.gameType === gameType && g.gameState === "FINAL" && g.homeScore != null && g.awayScore != null);
}

export function outcomeFor(teamId: number, g: Game): Outcome | null {
  if (g.homeScore == null || g.awayScore == null) return null;
  const isHome = g.homeTeamId === teamId;
  const mine = isHome ? g.homeScore : g.awayScore;
  const theirs = isHome ? g.awayScore : g.homeScore;
  const extra = g.lastPeriodType === "OT" || g.lastPeriodType === "SO";
  if (mine > theirs) return extra ? "OTW" : "W";
  return extra ? "OTL" : "L";
}

export const isWin = (o: Outcome) => o === "W" || o === "OTW";

export type Split = { w: number; otw: number; otl: number; l: number };
const split = (): Split => ({ w: 0, otw: 0, otl: 0, l: 0 });
function tally(s: Split, o: Outcome) {
  if (o === "W") s.w++;
  else if (o === "OTW") s.otw++;
  else if (o === "OTL") s.otl++;
  else s.l++;
}
export function splitText(s: Split): string {
  return `${s.w}-${s.otw}-${s.otl}-${s.l}`;
}
export function splitGames(s: Split): number {
  return s.w + s.otw + s.otl + s.l;
}
export function splitPoints(s: Split): number {
  return s.w * POINTS.W + s.otw * POINTS.OTW + s.otl * POINTS.OTL + s.l * POINTS.L;
}
/** Points over the points available: three a game. */
export function pointPct(points: number, gp: number): number {
  return gp ? points / (gp * POINTS.W) : 0;
}
export function splitOf(outcomes: Outcome[]): Split {
  const s = split();
  for (const o of outcomes) tally(s, o);
  return s;
}

export type TeamRecord = Split & {
  gp: number;
  points: number;
  pointPct: number;
  gf: number;
  ga: number;
  diff: number;
  home: Split;
  road: Split;
  oneGoal: Split;
  overtime: Split;
  vsConference: Split;
  byMonth: { month: string; split: Split }[];
  /** The last RECENT_GAMES results, oldest first. */
  recent: Outcome[];
  streak: string;
  results: Outcome[];
};

/** A team's record from its finished games in chronological order. `teams` supplies conferences for the splits. */
export function computeRecord(teamId: number, games: Game[], teams: Map<number, Pick<Team, "conference">> = new Map()): TeamRecord {
  const r: TeamRecord = {
    ...split(),
    gp: 0,
    points: 0,
    pointPct: 0,
    gf: 0,
    ga: 0,
    diff: 0,
    home: split(),
    road: split(),
    oneGoal: split(),
    overtime: split(),
    vsConference: split(),
    byMonth: [],
    recent: [],
    streak: "—",
    results: [],
  };
  const me = teams.get(teamId);
  const months = new Map<string, Split>();
  for (const g of finishedGames(games)) {
    if (g.homeTeamId !== teamId && g.awayTeamId !== teamId) continue;
    const o = outcomeFor(teamId, g);
    if (!o) continue;
    const isHome = g.homeTeamId === teamId;
    const mine = isHome ? g.homeScore! : g.awayScore!;
    const theirs = isHome ? g.awayScore! : g.homeScore!;
    r.gp++;
    r.gf += mine;
    r.ga += theirs;
    r.results.push(o);
    tally(r, o);
    tally(isHome ? r.home : r.road, o);
    if (Math.abs(mine - theirs) === 1) tally(r.oneGoal, o);
    if (g.lastPeriodType === "OT" || g.lastPeriodType === "SO") tally(r.overtime, o);
    const opp = teams.get(isHome ? g.awayTeamId : g.homeTeamId);
    if (me?.conference && me.conference === opp?.conference) tally(r.vsConference, o);
    const month = g.gameDate.slice(0, 7);
    if (!months.has(month)) months.set(month, split());
    tally(months.get(month)!, o);
  }
  r.points = splitPoints(r);
  r.pointPct = pointPct(r.points, r.gp);
  r.diff = r.gf - r.ga;
  r.recent = r.results.slice(-RECENT_GAMES);
  r.byMonth = [...months.entries()].map(([month, s]) => ({ month, split: s }));
  if (r.results.length) {
    // Wins and losses, as the league counts streaks: an overtime loss ends a winning streak.
    const last = isWin(r.results[r.results.length - 1]);
    let n = 0;
    for (let i = r.results.length - 1; i >= 0 && isWin(r.results[i]) === last; i--) n++;
    r.streak = `${last ? "W" : "L"}${n}`;
  }
  return r;
}

/** Streaks from stored games, in the same W/L terms as the feed's `streak_wl`. */
export function streaksByTeam(teamIds: number[], games: Game[]): Map<number, string> {
  return new Map(teamIds.map((id) => [id, computeRecord(id, games).streak]));
}

/** Head-to-head this season, from the featured team's point of view. */
export function seasonSeries(teamId: number, oppId: number, games: Game[]): { split: Split; games: Game[] } {
  const gs = finishedGames(games).filter((g) => (g.homeTeamId === teamId && g.awayTeamId === oppId) || (g.homeTeamId === oppId && g.awayTeamId === teamId));
  const s = split();
  for (const g of gs) {
    const o = outcomeFor(teamId, g);
    if (o) tally(s, o);
  }
  return { split: s, games: gs };
}

/** Points pace over a full season. */
export function pointsPace(points: number, gp: number, totalGames = TOTAL_GAMES): number {
  return gp ? Math.round((points / gp) * totalGames) : 0;
}

export type PlayoffPicture = {
  conference: string;
  inside: StandingsRow[];
  outside: StandingsRow[];
  /** The last team in: the line to beat. */
  cutLine: StandingsRow | null;
  spots: number;
  /** Points relative to the line (positive is above) and games in hand (positive means fewer played). */
  featured: { row: StandingsRow; pointsVsLine: number; gamesInHand: number; inPlayoffs: boolean; firstSeed: boolean } | null;
};

/**
 * One conference's playoff picture: the top four of six qualify. A cut through the feed's own
 * conference order, which already applies the league's tiebreakers.
 */
export function playoffPicture(rows: StandingsRow[], teams: Map<number, Team>, conference: string, featuredId: number): PlayoffPicture {
  const { spots } = PLAYOFF_FORMAT[conference] ?? { spots: 0 };
  const members = rows.filter((r) => teams.get(r.teamId)?.conference === conference).sort((a, b) => (a.conferenceRank ?? 99) - (b.conferenceRank ?? 99));
  const inside = members.slice(0, spots);
  const outside = members.slice(spots);
  const cutLine = inside[inside.length - 1] ?? null;
  const index = members.findIndex((r) => r.teamId === featuredId);
  let featured: PlayoffPicture["featured"] = null;
  if (index >= 0) {
    const row = members[index];
    const inPlayoffs = index < spots;
    const ref = inPlayoffs ? outside[0] ?? null : cutLine;
    featured = {
      row,
      pointsVsLine: ref ? row.points - ref.points : 0,
      gamesInHand: ref ? ref.gamesPlayed - row.gamesPlayed : 0,
      inPlayoffs,
      firstSeed: index === 0,
    };
  }
  return { conference, inside, outside, cutLine, spots, featured };
}

/** Group a league standings snapshot by conference, in the feed's own order. */
export function groupStandings(rows: StandingsRow[], teams: Map<number, Team>): { name: string; rows: StandingsRow[] }[] {
  const groups = new Map<string, StandingsRow[]>();
  for (const r of rows) {
    const key = teams.get(r.teamId)?.conference ?? "?";
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([name, rs]) => ({ name, rows: rs.sort((a, b) => (a.conferenceRank ?? 99) - (b.conferenceRank ?? 99)) }))
    .sort((a, b) => b.name.localeCompare(a.name));
}

/**
 * Power rating out of 100, from four published components. Deliberately simple so it can be
 * argued with on the /rankings page; nothing here is a PWHL product. Shot share stands in for
 * the expected-goals share the Sharks site uses, since nobody models xG for the PWHL.
 */
export const POWER_WEIGHTS = { points: 40, goalDiff: 25, shots: 20, form: 15 } as const;

export type PowerInput = {
  teamId: number;
  gamesPlayed: number;
  pointPct: number;
  goalDifferential: number;
  /** Shots for over shots for and against, 0..1, or null when unavailable. */
  shotShare: number | null;
  /** Points from the last RECENT_GAMES games, and how many that was. */
  recentPoints: number;
  recentGames: number;
};

export type PowerRating = {
  teamId: number;
  score: number;
  components: { points: number; goalDiff: number; shots: number; form: number };
  rank: number;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function powerRating(t: PowerInput): Omit<PowerRating, "rank"> {
  const gdPerGame = t.gamesPlayed ? t.goalDifferential / t.gamesPlayed : 0;
  const components = {
    // A team that has not played is average, not winless.
    points: POWER_WEIGHTS.points * (t.gamesPlayed ? clamp01(t.pointPct) : 0.5),
    // A goal differential of +1.5 per game is elite, -1.5 is dreadful.
    goalDiff: POWER_WEIGHTS.goalDiff * clamp01((gdPerGame + 1.5) / 3),
    // Shot share between 40% and 60% covers nearly the whole league. Unknown is neutral, not zero.
    shots: t.shotShare == null ? POWER_WEIGHTS.shots / 2 : POWER_WEIGHTS.shots * clamp01((t.shotShare - 0.4) / 0.2),
    form: POWER_WEIGHTS.form * (t.recentGames ? clamp01(pointPct(t.recentPoints, t.recentGames)) : 0.5),
  };
  return { teamId: t.teamId, score: components.points + components.goalDiff + components.shots + components.form, components };
}

export function powerRankings(inputs: PowerInput[]): PowerRating[] {
  return inputs
    .map(powerRating)
    .sort((a, b) => b.score - a.score || a.teamId - b.teamId)
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/** A W-OTW-OTL-L record string, "4-1-0-2", as points and games. */
export function recordPoints(text: string | null): { points: number; games: number } {
  const [w = 0, otw = 0, otl = 0, l = 0] = (text ?? "").split("-").map(Number);
  const s = { w, otw, otl, l };
  return { points: splitPoints(s), games: splitGames(s) };
}

/** Rank of a value among all values (1 = best). `higherIsBetter` false for goals against and the like. */
export function rankOf(value: number | null, all: (number | null)[], higherIsBetter = true): number | null {
  if (value == null) return null;
  const vals = all.filter((v): v is number => v != null);
  const better = vals.filter((v) => (higherIsBetter ? v > value : v < value)).length;
  return better + 1;
}

/** Per-team totals summed from stored box-score summaries, for stats the standings lack. */
export type BoxTotals = { gp: number; pim: number; hits: number; blocks: number; faceoffWins: number; faceoffAttempts: number };

export function boxTotals(games: Pick<Game, "homeTeamId" | "awayTeamId" | "summary">[]): Map<number, BoxTotals> {
  const out = new Map<number, BoxTotals>();
  for (const g of games) {
    for (const [teamId, t] of [
      [g.homeTeamId, g.summary?.home],
      [g.awayTeamId, g.summary?.away],
    ] as const) {
      if (!t) continue;
      const cur = out.get(teamId) ?? { gp: 0, pim: 0, hits: 0, blocks: 0, faceoffWins: 0, faceoffAttempts: 0 };
      cur.gp += 1;
      cur.pim += t.pim ?? 0;
      cur.hits += t.hits ?? 0;
      cur.blocks += t.blocks ?? 0;
      cur.faceoffWins += t.faceoffWins ?? 0;
      cur.faceoffAttempts += t.faceoffAttempts ?? 0;
      out.set(teamId, cur);
    }
  }
  return out;
}
