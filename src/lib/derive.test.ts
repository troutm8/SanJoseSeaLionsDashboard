import { describe, expect, it } from "vitest";
import type { Game, StandingsRow, Team } from "@/db/schema";
import { boxTotals, computeRecord, groupStandings, outcomeFor, playoffPicture, pointPct, pointsPace, powerRankings, powerRating, rankOf, recordPoints, seasonSeries, splitPoints, splitText, streaksByTeam } from "./derive";

const SJ = 13;

function game(over: Partial<Game> & { homeTeamId: number; awayTeamId: number; homeScore: number; awayScore: number }): Game {
  return { id: Math.floor(Math.random() * 1e9), season: 11, gameType: 2, gameDate: "2026-12-10", gameState: "FINAL", lastPeriodType: "REG", ...over } as Game;
}

const team = (id: number, conference: string) => ({ id, conference }) as Team;
const standing = (teamId: number, conferenceRank: number, points: number, gamesPlayed = 10) => ({ teamId, conferenceRank, points, gamesPlayed }) as StandingsRow;

describe("outcomes", () => {
  it("splits wins and losses by regulation, with overtime and shootouts together", () => {
    expect(outcomeFor(SJ, game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 3, awayScore: 1 }))).toBe("W");
    expect(outcomeFor(SJ, game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 1, awayScore: 3 }))).toBe("L");
    expect(outcomeFor(SJ, game({ homeTeamId: 1, awayTeamId: SJ, homeScore: 3, awayScore: 2, lastPeriodType: "OT" }))).toBe("OTL");
    expect(outcomeFor(SJ, game({ homeTeamId: 1, awayTeamId: SJ, homeScore: 3, awayScore: 2, lastPeriodType: "SO" }))).toBe("OTL");
    expect(outcomeFor(SJ, game({ homeTeamId: 1, awayTeamId: SJ, homeScore: 2, awayScore: 3, lastPeriodType: "SO" }))).toBe("OTW");
  });
});

describe("computeRecord", () => {
  const games = [
    game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 4, awayScore: 1, gameDate: "2026-12-05" }),
    game({ homeTeamId: 1, awayTeamId: SJ, homeScore: 2, awayScore: 1, lastPeriodType: "OT", gameDate: "2026-12-09" }),
    game({ homeTeamId: SJ, awayTeamId: 2, homeScore: 3, awayScore: 2, lastPeriodType: "SO", gameDate: "2027-01-02" }),
    game({ homeTeamId: 2, awayTeamId: SJ, homeScore: 5, awayScore: 1, gameDate: "2027-01-04" }),
    game({ homeTeamId: 3, awayTeamId: 4, homeScore: 5, awayScore: 1, gameDate: "2027-01-04" }),
  ];
  const r = computeRecord(SJ, games, new Map([[SJ, team(SJ, "Western")], [1, team(1, "Western")], [2, team(2, "Eastern")]]));

  it("counts W-OTW-OTL-L, scores 3-2-1-0, and ignores other teams' games", () => {
    expect(splitText(r)).toBe("1-1-1-1");
    expect(r.gp).toBe(4);
    expect(r.points).toBe(6);
    expect(r.pointPct).toBeCloseTo(0.5);
    expect(r.gf).toBe(9);
    expect(r.ga).toBe(10);
  });
  it("splits home, road, one-goal, conference and month", () => {
    expect(splitText(r.home)).toBe("1-1-0-0");
    expect(splitText(r.road)).toBe("0-0-1-1");
    expect(splitText(r.oneGoal)).toBe("0-1-1-0");
    expect(splitText(r.overtime)).toBe("0-1-1-0");
    expect(splitText(r.vsConference)).toBe("1-0-1-0");
    expect(r.byMonth.map((m) => m.month)).toEqual(["2026-12", "2027-01"]);
  });
  it("skips unfinished games", () => {
    const pending = game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 0, awayScore: 0, gameState: "LIVE" });
    expect(computeRecord(SJ, [pending]).gp).toBe(0);
  });
  it("derives streaks in wins and losses, as the league does", () => {
    expect(r.streak).toBe("L1");
    const mixed = [
      game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 2, awayScore: 1 }),
      game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 2, awayScore: 1, lastPeriodType: "OT" }),
    ];
    expect(computeRecord(SJ, mixed).streak).toBe("W2");
    expect(computeRecord(1, mixed).streak).toBe("L2");
    const wins = [1, 2, 3].map(() => game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 2, awayScore: 1 }));
    expect(streaksByTeam([SJ, 1], wins)).toEqual(new Map([[SJ, "W3"], [1, "L3"]]));
  });
});

describe("small derivations", () => {
  it("scores a split 3-2-1-0", () => expect(splitPoints({ w: 2, otw: 1, otl: 1, l: 1 })).toBe(9));
  it("divides points by three a game", () => {
    expect(pointPct(2, 1)).toBeCloseTo(0.667, 3);
    expect(pointPct(0, 0)).toBe(0);
  });
  it("paces over 30 games", () => expect(pointsPace(8, 10)).toBe(24));
  it("reads a record string", () => expect(recordPoints("4-1-0-2")).toEqual({ points: 14, games: 7 }));
  it("keeps the most recent five games", () => {
    const six = [1, 2, 3, 4, 5, 6].map((d) => game({ homeTeamId: SJ, awayTeamId: 1, homeScore: d === 1 ? 0 : 2, awayScore: 1, gameDate: `2026-12-1${d}` }));
    expect(computeRecord(SJ, six).recent).toEqual(["W", "W", "W", "W", "W"]);
  });
  it("ranks with ties and direction", () => {
    expect(rankOf(3, [1, 2, 3, 3])).toBe(1);
    expect(rankOf(3, [1, 2, 3, 3], false)).toBe(3);
    expect(rankOf(null, [1])).toBeNull();
  });
  it("sums a series", () => {
    const s = seasonSeries(SJ, 1, [game({ homeTeamId: SJ, awayTeamId: 1, homeScore: 1, awayScore: 0 }), game({ homeTeamId: SJ, awayTeamId: 2, homeScore: 1, awayScore: 0 })]);
    expect(s.games).toHaveLength(1);
    expect(s.split.w).toBe(1);
  });
});

describe("playoffPicture", () => {
  const ids = [1, 2, 3, 4, 5, 6];
  const teams = new Map(ids.map((id) => [id, team(id, "Western")]));
  const rows = ids.map((id) => standing(id, id, 24 - id * 3, id === 5 ? 8 : 10));

  it("cuts a conference after four", () => {
    const p = playoffPicture(rows, teams, "Western", 5);
    expect(p.inside).toHaveLength(4);
    expect(p.outside).toHaveLength(2);
    expect(p.cutLine?.teamId).toBe(4);
  });
  it("measures a team outside against the last team in", () => {
    const f = playoffPicture(rows, teams, "Western", 5).featured!;
    expect(f).toMatchObject({ inPlayoffs: false, pointsVsLine: -3, gamesInHand: 2, firstSeed: false });
  });
  it("measures a team inside against the first team out, and spots the first seed", () => {
    expect(playoffPicture(rows, teams, "Western", 1).featured).toMatchObject({ inPlayoffs: true, pointsVsLine: 12, firstSeed: true });
    expect(playoffPicture(rows, teams, "Western", 2).featured?.firstSeed).toBe(false);
  });
  it("groups in the feed's order, West first", () => {
    const all = new Map([...teams, [7, team(7, "Eastern")]]);
    const groups = groupStandings([...rows, standing(7, 1, 3)].reverse(), all);
    expect(groups.map((g) => g.name)).toEqual(["Western", "Eastern"]);
    expect(groups[0].rows[0].teamId).toBe(1);
  });
});

describe("power rating", () => {
  const input = { teamId: 1, gamesPlayed: 10, pointPct: 0.5, goalDifferential: 0, shotShare: 0.5, recentPoints: 7.5, recentGames: 5 };
  it("sits at fifty for an average team", () => expect(powerRating(input).score).toBeCloseTo(50));
  it("is neutral when shots are unknown", () => {
    expect(powerRating({ ...input, shotShare: null }).components.shots).toBe(10);
  });
  it("ranks better teams first", () => {
    const r = powerRankings([input, { ...input, teamId: 2, pointPct: 0.7 }]);
    expect(r.map((x) => [x.teamId, x.rank])).toEqual([[2, 1], [1, 2]]);
  });
});

describe("boxTotals", () => {
  const side = (o: Partial<Record<"pim" | "hits" | "blocks" | "faceoffWins" | "faceoffAttempts", number>>) => ({ shots: 0, goals: 0, ppGoals: 0, ppOpps: 0, pim: 0, hits: 0, blocks: 0, faceoffWins: 0, faceoffAttempts: 0, ...o });
  const summary = (home: ReturnType<typeof side>, away: ReturnType<typeof side>) => ({ home, away }) as never;
  it("sums each team's side of every box score and skips games without one", () => {
    const t = boxTotals([
      { homeTeamId: 1, awayTeamId: 2, summary: summary(side({ pim: 4, hits: 10, faceoffWins: 30, faceoffAttempts: 55 }), side({ pim: 6, blocks: 3, faceoffWins: 25, faceoffAttempts: 55 })) },
      { homeTeamId: 2, awayTeamId: 1, summary: summary(side({ hits: 5 }), side({ pim: 2, hits: 1 })) },
      { homeTeamId: 1, awayTeamId: 3, summary: null },
    ]);
    expect(t.get(1)).toEqual({ gp: 2, pim: 6, hits: 11, blocks: 0, faceoffWins: 30, faceoffAttempts: 55 });
    expect(t.get(2)).toMatchObject({ gp: 2, pim: 6, hits: 5, blocks: 3 });
    expect(t.has(3)).toBe(false);
  });
});

describe("powerRating before a team has played", () => {
  it("scores it as average on every component", () => {
    const r = powerRating({ teamId: 1, gamesPlayed: 0, pointPct: 0, goalDifferential: 0, shotShare: null, recentPoints: 0, recentGames: 0 });
    expect(r.score).toBeCloseTo(50, 5);
  });
});
