import { POINTS } from "./season";

/**
 * Playoff odds. Nobody publishes these for the PWHL, so we play out the rest of the season many
 * times. Pure and seeded: the same games and seed give the same odds.
 *
 * Results score 3-2-1-0. Each team's strength is its goal differential per game, shrunk toward
 * zero with phantom average games so an early hot streak does not count for too much. Every simulated season
 * also jitters each team's strength, because we do not really know how good anyone is.
 */
/**
 * Settings, from the PWHL's three full regular seasons (2024, 2024-25, 2025-26; 282 games), checked
 * 2026-12-06. Nothing is fitted to individual results.
 */
export const SIM = {
  iterations: 10_000,
  /**
   * Phantom games of goal differential zero. Per-game goal differential varies with a standard
   * deviation of about 2.2 goals; the true spread between teams, pooled over the three seasons,
   * about 0.43 goals a game (2025-26 alone: 0.73; 2024-25: indistinguishable from none).
   * Noise variance over true variance is about 25 games.
   */
  priorGames: 25,
  /** Logit points per goal of strength gap: a one-goal edge wins about 66% of the time. */
  goalWeight: 0.65,
  /** Home teams won 54.6% of games (154 of 282). */
  homeEdge: 0.18,
  /** Share of games that went past regulation: 77 of 282 (27%). */
  overtimeRate: 0.27,
  /** Standard deviation, in goals per game, of the season-long jitter. */
  strengthNoise: 0.3,
} as const;

export type SimTeam = { id: number; conference: string | null };
export type SimGame = { homeTeamId: number; awayTeamId: number; homeScore: number | null; awayScore: number | null; lastPeriodType: string | null; final: boolean };
export type SimFormat = Record<string, { spots: number }>;
/** `firstSeed`: finished first in the conference, and so picks its first-round opponent. */
export type SimResult = { teamId: number; madePlayoffs: number; firstSeed: number; projectedPoints: number };

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Win probability for the home side given the two strengths. */
export function homeWinProbability(home: number, away: number): number {
  return 1 / (1 + Math.exp(-(SIM.homeEdge + SIM.goalWeight * (home - away))));
}

export function simulateSeason(teams: SimTeam[], games: SimGame[], format: SimFormat, opts: { iterations?: number; seed?: number } = {}): SimResult[] {
  const iterations = opts.iterations ?? SIM.iterations;
  const rand = mulberry32(opts.seed ?? 1);
  const index = new Map(teams.map((t, i) => [t.id, i]));
  const n = teams.length;

  // What has already happened.
  const points = new Float64Array(n);
  const regWins = new Float64Array(n);
  const played = new Float64Array(n);
  const diff = new Float64Array(n);
  const remaining: [number, number][] = [];
  for (const g of games) {
    const h = index.get(g.homeTeamId);
    const a = index.get(g.awayTeamId);
    if (h == null || a == null) continue;
    if (!g.final || g.homeScore == null || g.awayScore == null) {
      remaining.push([h, a]);
      continue;
    }
    played[h]++;
    played[a]++;
    diff[h] += g.homeScore - g.awayScore;
    diff[a] += g.awayScore - g.homeScore;
    const winner = g.homeScore > g.awayScore ? h : a;
    const loser = winner === h ? a : h;
    const extra = g.lastPeriodType === "OT" || g.lastPeriodType === "SO";
    if (extra) {
      points[winner] += POINTS.OTW;
      points[loser] += POINTS.OTL;
    } else {
      points[winner] += POINTS.W;
      regWins[winner]++;
    }
  }
  const strength = Array.from({ length: n }, (_, i) => diff[i] / (played[i] + SIM.priorGames));

  const conferences = new Map<string, number[]>();
  teams.forEach((t, i) => {
    const c = t.conference ?? "?";
    conferences.set(c, [...(conferences.get(c) ?? []), i]);
  });

  const made = new Float64Array(n);
  const first = new Float64Array(n);
  const totalPoints = new Float64Array(n);
  const pts = new Float64Array(n);
  const reg = new Float64Array(n);
  const s = new Float64Array(n);
  const tiebreak = new Float64Array(n);

  for (let it = 0; it < iterations; it++) {
    pts.set(points);
    reg.set(regWins);
    for (let i = 0; i < n; i++) {
      s[i] = strength[i] + SIM.strengthNoise * gaussian(rand);
      tiebreak[i] = rand();
    }
    for (const [h, a] of remaining) {
      const homeWon = rand() < homeWinProbability(s[h], s[a]);
      const winner = homeWon ? h : a;
      const loser = homeWon ? a : h;
      if (rand() < SIM.overtimeRate) {
        pts[winner] += POINTS.OTW;
        pts[loser] += POINTS.OTL;
      } else {
        pts[winner] += POINTS.W;
        reg[winner]++;
      }
    }
    for (const [name, members] of conferences) {
      const f = format[name] ?? { spots: 0 };
      // Every team finishes on 30 games, so points order is points-percentage order.
      const order = [...members].sort((x, y) => pts[y] - pts[x] || reg[y] - reg[x] || tiebreak[y] - tiebreak[x]);
      order.forEach((team, place) => {
        if (place === 0) first[team]++;
        if (place < f.spots) made[team]++;
      });
    }
    for (let i = 0; i < n; i++) totalPoints[i] += pts[i];
  }

  return teams.map((t, i) => ({
    teamId: t.id,
    madePlayoffs: made[i] / iterations,
    firstSeed: first[i] / iterations,
    projectedPoints: totalPoints[i] / iterations,
  }));
}
