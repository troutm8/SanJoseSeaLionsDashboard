import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { careerOf } from "./jobs/roster";
import { decisionOf, eventRow, periodNumber, rinkCoords, summaryOf } from "./jobs/boxscores";
import { shotTotals } from "./jobs/standings";
import { gameTypeOf } from "@/lib/season";
import * as ht from "./sources/hockeytech";

const fixture = (name: string) => ht.parseFeed(readFileSync(path.join(__dirname, "fixtures", name), "utf8"));

describe("feed envelope", () => {
  it("unwraps parentheses and leaves plain JSON alone", () => {
    expect(ht.parseFeed('({"a":1})')).toEqual({ a: 1 });
    expect(ht.parseFeed('{"a":1}')).toEqual({ a: 1 });
    expect(() => ht.parseFeed("<html>")).toThrow(/Non-JSON/);
  });
});

describe("teams", () => {
  it("finds the Sea Lions and all 12 clubs in two conferences", () => {
    const teams = ht.teamsOf(ht.bootstrapSchema.parse(fixture("bootstrap.txt")));
    expect(teams).toHaveLength(12);
    expect(new Set(teams.map((t) => t.conference))).toEqual(new Set(["Western", "Eastern"]));
    expect(teams.filter((t) => t.conference === "Western")).toHaveLength(6);
    expect(teams.find((t) => t.id === 13)).toMatchObject({ abbrev: "SJ", commonName: "Sea Lions", placeName: "San Jose", conference: "Western" });
  });
});

describe("games", () => {
  const schedule = ht.scheduleSchema.parse(fixture("schedule.json")).SiteKit.Schedule.map(ht.fromSchedule);

  it("has 30 games for every club, 15 of the Sea Lions' at home", () => {
    expect(schedule).toHaveLength(180);
    const sj = schedule.filter((g) => g.homeTeamId === 13 || g.awayTeamId === 13);
    expect(sj).toHaveLength(30);
    expect(sj.filter((g) => g.homeTeamId === 13)).toHaveLength(15);
  });
  it("uses the real instant, not the mislabelled local time", () => {
    const g = schedule.find((x) => x.id === 367)!;
    expect(g.startTimeUtc.toISOString()).toBe("2026-12-06T00:00:00.000Z");
  });
  it("reads finals, overtime and upcoming games", () => {
    expect(schedule.find((x) => x.id === 367)).toMatchObject({ gameState: "FINAL", lastPeriodType: "REG", homeScore: 1, awayScore: 3, attendance: 17435, clock: null });
    expect(schedule.find((x) => x.id === 368)).toMatchObject({ gameState: "FINAL", lastPeriodType: "OT", homeScore: 2, awayScore: 3 });
    const next = schedule.find((x) => x.gameState === "FUT")!;
    expect(next).toMatchObject({ homeScore: null, awayScore: null, period: null, lastPeriodType: null });
  });
  it("flattens the broadcasters, and reads an empty list", () => {
    expect(schedule.find((x) => x.id === 367)?.broadcasters).toEqual([
      { name: "Ion", logoUrl: "https://assets.leaguestat.com/pwhl/broadcasters/en-ion-orange-logo-2026-100x50.png", url: null, kind: "home_video" },
    ]);
    expect(schedule.some((x) => x.broadcasters?.length === 0)).toBe(true);
    expect(schedule.some((x) => (x.broadcasters?.length ?? 0) > 1)).toBe(true);
  });
  it("normalizes the scoreboard to the same shape, preseason included", () => {
    const games = ht.scorebarSchema.parse(fixture("scorebar.json")).SiteKit.Scorebar.map(ht.fromScorebar);
    expect(games.find((g) => g.id === 368)).toMatchObject({ gameState: "FINAL", lastPeriodType: "OT", period: 4, periodType: "OT", broadcasters: null });
    expect(games.find((g) => g.id === 367)).toMatchObject({ period: 3, periodType: "REG" });
    expect(games.some((g) => g.season === 10)).toBe(true);
    expect(games.some((g) => g.gameState === "FUT")).toBe(true);
  });
  it("collapses status codes and status text", () => {
    expect(ht.gameStateOf(1)).toBe("FUT");
    expect(ht.gameStateOf(2)).toBe("LIVE");
    expect(ht.gameStateOf(4)).toBe("FINAL");
    expect(ht.lastPeriodTypeOf("Final")).toBe("REG");
    expect(ht.lastPeriodTypeOf("Final OT")).toBe("OT");
    expect(ht.lastPeriodTypeOf("Final 1st OT")).toBe("OT");
    expect(ht.lastPeriodTypeOf("Final SO")).toBe("SO");
    expect(ht.lastPeriodTypeOf("7:00 PM EST")).toBeNull();
    expect(ht.scheduleStateOf("Postponed")).toBe("PPD");
  });
  it("cleans the clock", () => {
    expect(ht.clockOf("00:01:46")).toBe("1:46");
    expect(ht.clockOf("12:05")).toBe("12:05");
    expect(ht.clockOf(null)).toBeNull();
  });
});

describe("tables", () => {
  it("reads standings in the league's W-OTW-OTL-L, worth 3-2-1-0", () => {
    const rows = ht.standingsSchema.parse(fixture("standings.txt"));
    expect(rows).toHaveLength(12);
    for (const { row: r } of rows) {
      expect(r.regulation_wins + r.non_reg_wins + r.non_reg_losses + r.losses).toBe(r.games_played);
      expect(r.points).toBe(3 * r.regulation_wins + 2 * r.non_reg_wins + r.non_reg_losses);
    }
    const tor = rows.find((r) => r.row.team_code === "TOR")!.row;
    expect(tor).toMatchObject({ non_reg_wins: 1, points: 2, percentage: 0.667 });
    expect(rows.find((r) => r.row.team_code === "SJ")!.row).toMatchObject({ losses: 1, rank: 6 });
    expect(ht.standingsSchema.parse(fixture("standings-home.txt"))).toHaveLength(12);
  });
  it("turns the feed's streak around", () => {
    expect(ht.streakOf("2W")).toBe("W2");
    expect(ht.streakOf("1L")).toBe("L1");
    expect(ht.streakOf("")).toBeNull();
  });
  it("reads percentages with a sign", () => {
    expect(ht.pctOf("25.9%")).toBeCloseTo(0.259);
    expect(ht.pctOf("")).toBeNull();
    expect(ht.specialTeamsSchema.parse(fixture("special-teams.txt"))).toHaveLength(12);
  });
  it("reads both skater tables and the goalies", () => {
    const expanded = ht.skatersSchema.parse(fixture("skaters.txt"));
    expect(expanded[0].row.points).toBeGreaterThan(0);
    expect(expanded[0].row.game_winning_goals).not.toBeNull();
    const standard = ht.skatersSchema.parse(fixture("skaters-standard.txt"));
    expect(standard.find((r) => r.row.player_id === 205)?.row).toMatchObject({ hits: 1, ice_time_per_game_avg: "19:42", faceoff_wins: 6 });
    const goalies = ht.goaliesSchema.parse(fixture("goalies.txt"));
    expect(goalies.length).toBeGreaterThan(0);
    expect(goalies[0].row.shootout_losses).not.toBeNull();
  });
  it("reads the roster with hometowns and PWHL heights", () => {
    const rows = ht.rosterSchema.parse(fixture("roster.txt")).roster;
    expect(rows).toHaveLength(25);
    expect(rows.find((r) => r.row.player_id === 442)?.row).toMatchObject({ hometown: "Brampton, ON", h: `5'5"`, shoots: "R" });
    expect(ht.heightInches(`5'5"`)).toBe(65);
    expect(ht.heightInches(`5-7"`)).toBe(67);
    expect(ht.heightInches("6-1")).toBe(73);
    expect(ht.heightInches(null)).toBeNull();
  });
  it("reads a player page", () => {
    const p = ht.playerSchema.parse(fixture("player-skater.txt"));
    expect(p.info).toMatchObject({ firstName: "Laila", lastName: "Edwards", birthPlace: "Cleveland Heights, OH, United States" });
    const career = careerOf(p.careerStats);
    expect(career).toEqual([{ season: "2026-27 Regular Season", team: "San Jose Sea Lions", playoffs: false, gp: 1, g: 0, a: 0, p: 0, pim: 0 }]);
    expect(ht.playerSchema.parse(fixture("player.txt")).draftInfo).toEqual([]);
  });
  it("reads league-wide transactions with their team, and skips the count row", () => {
    const rows = ht.transactionsSchema.parse(fixture("transactions.txt"));
    expect(rows).toHaveLength(3);
    expect(rows[0].row.team_name).toBe("Hamilton Havoc");
    expect(ht.splitPlayerName("Meredith Jensen (RD)")).toEqual({ name: "Meredith Jensen", position: "RD" });
  });
});

describe("one game", () => {
  const feed = ht.gameSummarySchema.parse(fixture("game-summary.txt"));
  const s = summaryOf(feed);

  it("rebuilds the running score from the goals", () => {
    const last = s.goals[s.goals.length - 1];
    expect([last.homeScore, last.awayScore]).toEqual([1, 3]);
    expect(s.goals.filter((g) => g.teamAbbrev === "MIN")).toHaveLength(3);
  });
  it("carries the linescore, three stars and officials", () => {
    expect(s.periods.map((p) => p.type)).toEqual(["REG", "REG", "REG"]);
    expect(s.periods.reduce((a, p) => a + p.homeShots, 0)).toBe(s.home?.shots);
    expect(s.threeStars.map((t) => t.star)).toEqual([1, 2, 3]);
    expect(s.officials).toHaveLength(4);
  });
  it("carries hits, blocks and faceoffs, which the PWHL fills in", () => {
    expect(s.home).toMatchObject({ shots: 32, hits: 22, faceoffWins: 30, faceoffAttempts: 55, blocks: 5 });
    expect(s.away).toMatchObject({ shots: 23, hits: 11, faceoffWins: 25, blocks: 10 });
  });
  it("marks overtime, and a full shootout", () => {
    const ot = summaryOf(ht.gameSummarySchema.parse(fixture("game-summary-ot.txt")));
    expect(ot.periods.map((p) => p.type)).toEqual(["REG", "REG", "REG", "OT"]);
    expect(ot.goals[ot.goals.length - 1]).toMatchObject({ periodType: "OT", teamAbbrev: "TOR" });
    expect(ot.shootout).toEqual([]);
    const so = summaryOf(ht.gameSummarySchema.parse(fixture("game-summary-shootout.txt")));
    expect(so.shootout).toHaveLength(10);
    expect(so.shootout.filter((x) => x.winner)).toEqual([expect.objectContaining({ teamAbbrev: "MTL", scored: true })]);
  });
  it("finds a goalie's decision among several log rows", () => {
    const log = [{ info: { id: 1 }, result: null }, { info: { id: 1 }, result: "SOL" }, { info: { id: 2 }, result: "W" }];
    expect(decisionOf(log, 1)).toBe("SOL");
    expect(decisionOf(log, 3)).toBeNull();
    expect(decisionOf(feed.homeTeam.goalieLog, 353)).toBe("L");
  });
});

describe("shots", () => {
  const events = ht.playByPlaySchema.parse(fixture("play-by-play.txt"));
  const s = summaryOf(ht.gameSummarySchema.parse(fixture("game-summary.txt")));
  const rows = events.map((e, i) => eventRow(367, i + 1, e));

  it("keeps each goal once, as a shot, and matches the box score", () => {
    const onGoal = rows.filter((r) => r.typeDescKey !== "blocked-shot");
    expect(onGoal).toHaveLength((s.home?.shots ?? 0) + (s.away?.shots ?? 0));
    expect(rows.filter((r) => r.typeDescKey === "goal")).toHaveLength(s.goals.length);
  });
  it("keeps blocked shots, with the blocker, matching the box score's blocks", () => {
    const blocked = rows.filter((r) => r.typeDescKey === "blocked-shot");
    expect(blocked).toHaveLength((s.home?.blocks ?? 0) + (s.away?.blocks ?? 0));
    expect(blocked.every((r) => r.player2Id != null)).toBe(true);
  });
  it("tolerates a block recorded without the blocker", () => {
    const block = events.find((e) => e.event === "blocked_shot")!;
    const anon = ht.playByPlaySchema.parse([{ event: "blocked_shot", details: { ...block.details, blocker: { id: 0, firstName: null, lastName: null } } }]);
    expect(eventRow(1, 1, anon[0])).toMatchObject({ typeDescKey: "blocked-shot", player2Id: null });
  });
  it("maps the feed's grid to rink feet", () => {
    expect(rinkCoords(300, 150)).toEqual({ x: 0, y: 0 });
    expect(rinkCoords(0, 0)).toEqual({ x: -100, y: 43 });
    expect(rinkCoords(null, 10)).toEqual({ x: null, y: null });
  });
  it("reads quality and shot type, and tolerates an empty net", () => {
    expect(rows[0]).toMatchObject({ typeDescKey: "shot-on-goal", quality: false, shotType: "Slap" });
    expect(rows.some((r) => r.typeDescKey !== "blocked-shot" && r.shotType === null)).toBe(true);
    const shot = events.find((e) => e.event === "shot")!;
    const emptyNet = ht.playByPlaySchema.parse([{ event: "shot", details: { ...shot.details, goalie: { id: 0, firstName: null, lastName: null } } }]);
    expect(eventRow(1, 1, emptyNet[0]).goalieId).toBeNull();
  });
});

describe("seasons and team shots", () => {
  it("tells preseason, regular season and playoffs apart by season id", () => {
    expect(gameTypeOf(10)).toBe(1);
    expect(gameTypeOf(11)).toBe(2);
    expect(gameTypeOf(12)).toBe(3);
  });
  it("sums shots for and against from finished regular-season box scores only", () => {
    const g = (over: object) => ({ gameType: 2, gameState: "FINAL", homeTeamId: 13, awayTeamId: 2, homeSog: 32, awaySog: 23, ...over });
    const t = shotTotals([g({}), g({ homeTeamId: 2, awayTeamId: 13, homeSog: 30, awaySog: 20 }), g({ gameType: 1 }), g({ gameState: "FUT" }), g({ homeSog: null })]);
    expect(t.get(13)).toEqual({ for: 52, against: 53 });
    expect(t.get(2)).toEqual({ for: 53, against: 52 });
  });
});

describe("periodNumber", () => {
  it("reads regulation, overtime in both spellings, and the shootout", () => {
    expect(["1", "3", "4", "OT1", "OT2", "SO"].map(periodNumber)).toEqual([1, 3, 4, 4, 5, 5]);
    expect(() => periodNumber("X")).toThrow(/unknown period/);
  });
});
