import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { games, goalieSeasonStats, skaterSeasonStats, standingsSnapshots, teamSeasonStats } from "@/db/schema";
import { GAME_TYPE, SEASON, todayPacific } from "@/lib/season";
import * as ht from "../sources/hockeytech";
import { log, numStr, teamIdByAbbrev, toiSeconds } from "./common";

const record = (r: ht.StandingsFeedRow | undefined) => (r ? `${r.regulation_wins}-${r.non_reg_wins}-${r.non_reg_losses}-${r.losses}` : null);

/** Today's standings. The feed has no history, so each day's snapshot is the only record of it. */
export async function ingestStandings(db: Db, date = todayPacific()): Promise<number> {
  const ids = await teamIdByAbbrev(db);
  const overall = await ht.fetchStandings("overall");
  const home = new Map((await ht.fetchStandings("home")).map((r) => [r.row.team_code, r.row]));
  const road = new Map((await ht.fetchStandings("visiting")).map((r) => [r.row.team_code, r.row]));
  const rows = [];
  for (const { row: r } of overall) {
    const teamId = ids.get(r.team_code);
    if (!teamId) {
      log(`standings: unknown team ${r.team_code}`);
      continue;
    }
    rows.push({
      date,
      teamId,
      season: SEASON,
      gamesPlayed: r.games_played,
      gamesRemaining: r.games_remaining,
      regulationWins: r.regulation_wins,
      otWins: r.non_reg_wins,
      otLosses: r.non_reg_losses,
      losses: r.losses,
      points: r.points,
      pointPctg: numStr(r.percentage),
      goalsFor: r.goals_for,
      goalsAgainst: r.goals_against,
      goalDifferential: r.goals_for != null && r.goals_against != null ? r.goals_for - r.goals_against : null,
      home: record(home.get(r.team_code)),
      road: record(road.get(r.team_code)),
      streak: ht.streakOf(r.streak_wl),
      conferenceRank: r.rank,
      leagueRank: r.overall_rank,
    });
  }
  await db.delete(standingsSnapshots).where(eq(standingsSnapshots.date, date));
  if (rows.length) await db.insert(standingsSnapshots).values(rows);
  log(`standings ${date}: ${rows.length} teams`);
  return rows.length;
}

/** Each team's shots for and against, summed from the stored box scores of finished regular-season games. */
export function shotTotals(rows: { gameType: number; gameState: string; homeTeamId: number; awayTeamId: number; homeSog: number | null; awaySog: number | null }[]) {
  const out = new Map<number, { for: number; against: number }>();
  const add = (id: number, f: number, a: number) => {
    const t = out.get(id) ?? { for: 0, against: 0 };
    out.set(id, { for: t.for + f, against: t.against + a });
  };
  for (const g of rows) {
    if (g.gameType !== GAME_TYPE.regular || g.gameState !== "FINAL" || g.homeSog == null || g.awaySog == null) continue;
    add(g.homeTeamId, g.homeSog, g.awaySog);
    add(g.awayTeamId, g.awaySog, g.homeSog);
  }
  return out;
}

/** League skater and goalie lines, then team numbers from the special-teams table and the box scores. */
export async function ingestStats(db: Db, season = SEASON): Promise<number> {
  const date = todayPacific();
  const [skaters, standard, goalies, special] = [
    await ht.fetchSkaters(season, "expanded"),
    await ht.fetchSkaters(season, "standard"),
    await ht.fetchGoalies(season),
    await ht.fetchSpecialTeams(season),
  ];
  const physical = new Map(standard.map(({ row }) => [row.player_id, row]));

  const skaterRows = skaters.map(({ row: r }) => ({
    season,
    playerId: r.player_id,
    snapshotDate: date,
    fullName: r.name,
    teamAbbrev: r.team_code,
    position: r.position,
    rookie: r.rookie,
    gamesPlayed: r.games_played,
    goals: r.goals,
    assists: r.assists,
    points: r.points,
    plusMinus: r.plus_minus,
    pim: r.penalty_minutes,
    ppGoals: r.power_play_goals,
    ppAssists: r.power_play_assists,
    shGoals: r.short_handed_goals,
    gwGoals: r.game_winning_goals,
    otGoals: r.overtime_goals,
    shots: r.shots,
    shootingPct: numStr(r.shooting_percentage),
    shootoutGoals: r.shootout_goals,
    shootoutAttempts: r.shootout_attempts,
    hits: physical.get(r.player_id)?.hits ?? null,
    blocks: physical.get(r.player_id)?.shots_blocked_by_player ?? null,
    faceoffWins: physical.get(r.player_id)?.faceoff_wins ?? null,
    faceoffAttempts: physical.get(r.player_id)?.faceoff_attempts ?? null,
    toiPerGameSeconds: toiSeconds(physical.get(r.player_id)?.ice_time_per_game_avg),
  }));
  await db.delete(skaterSeasonStats).where(and(eq(skaterSeasonStats.season, season), eq(skaterSeasonStats.snapshotDate, date)));
  for (let i = 0; i < skaterRows.length; i += 200) await db.insert(skaterSeasonStats).values(skaterRows.slice(i, i + 200));

  const goalieRows = goalies.map(({ row: r }) => ({
    season,
    playerId: r.player_id,
    snapshotDate: date,
    fullName: r.name,
    teamAbbrev: r.team_code,
    rookie: r.rookie,
    gamesPlayed: r.games_played,
    wins: r.wins,
    losses: r.losses,
    otLosses: r.ot_losses,
    soLosses: r.shootout_losses,
    shotsAgainst: r.shots,
    saves: r.saves,
    goalsAgainst: r.goals_against,
    gaa: numStr(r.goals_against_average),
    savePct: numStr(r.save_percentage),
    shutouts: r.shutouts,
    minutes: r.minutes_played == null ? null : Math.round(Number(String(r.minutes_played).split(":")[0])),
  }));
  await db.delete(goalieSeasonStats).where(and(eq(goalieSeasonStats.season, season), eq(goalieSeasonStats.snapshotDate, date)));
  if (goalieRows.length) await db.insert(goalieSeasonStats).values(goalieRows);

  const shots = shotTotals(await db.select().from(games).where(eq(games.season, season)));

  const ids = await teamIdByAbbrev(db);
  const teamRows = special.flatMap(({ row: r }) => {
    const teamId = ids.get(r.team_code);
    if (!teamId) return [];
    return [
      {
        season,
        teamId,
        snapshotDate: date,
        gamesPlayed: r.games_played,
        ppPct: numStr(ht.pctOf(r.power_play_pct)),
        pkPct: numStr(ht.pctOf(r.penalty_kill_pct)),
        ppGoals: r.power_play_goals,
        ppOpps: r.power_plays,
        ppGoalsAgainst: r.power_play_goals_against,
        timesShorthanded: r.times_short_handed,
        shGoalsFor: r.short_handed_goals_for,
        shGoalsAgainst: r.short_handed_goals_against,
        shotsFor: shots.get(teamId)?.for ?? null,
        shotsAgainst: shots.get(teamId)?.against ?? null,
      },
    ];
  });
  await db.delete(teamSeasonStats).where(and(eq(teamSeasonStats.season, season), eq(teamSeasonStats.snapshotDate, date)));
  if (teamRows.length) await db.insert(teamSeasonStats).values(teamRows);

  log(`stats: ${skaterRows.length} skaters, ${goalieRows.length} goalies, ${teamRows.length} teams (${date})`);
  return skaterRows.length + goalieRows.length + teamRows.length;
}
