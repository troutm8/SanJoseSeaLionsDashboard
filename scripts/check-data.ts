/**
 * Consistency check over the stored data: records derived from games against the official
 * standings, and every final game's shots, goals and blocks against its own box score.
 * Preseason games only warn: the feed's own play-by-play and box score disagree by a shot or a
 * block in several of them (2026-11 preseason), which is upstream scoring, not our parsing.
 *
 *   pnpm check:data            # exits 1 on any mismatch
 */
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { gameEvents, gameSkaterStats, games, oddsSnapshots, players, standingsSnapshots, teams, transactions } from "@/db/schema";
import { computeRecord, splitText } from "@/lib/derive";
import { PLAYOFF_FORMAT } from "@/lib/season";

async function main() {
  const { db, close } = await getDb();
  const allTeams = await db.select().from(teams);
  const allGames = await db.select().from(games);
  const [{ d }] = await db.select({ d: sql<string>`max(${standingsSnapshots.date})` }).from(standingsSnapshots);
  const official = await db.select().from(standingsSnapshots).where(eq(standingsSnapshots.date, d));
  const teamMap = new Map(allTeams.map((t) => [t.id, t]));

  if (!official.length) console.log("no standings stored");
  let mismatches = 0;
  console.log(`standings ${d}: team, derived vs official (W-OTW-OTL-L pts GF-GA streak)`);
  for (const o of official) {
    const r = computeRecord(o.teamId, allGames, teamMap);
    const mine = `${splitText(r)} ${r.points} ${r.gf}-${r.ga} ${r.gp ? r.streak : "—"}`;
    const theirs = `${o.regulationWins}-${o.otWins}-${o.otLosses}-${o.losses} ${o.points} ${o.goalsFor}-${o.goalsAgainst} ${o.streak ?? "—"}`;
    const ok = mine === theirs && r.gp === o.gamesPlayed;
    if (!ok) mismatches++;
    console.log(`${ok ? "ok " : "BAD"} ${teamMap.get(o.teamId)?.abbrev.padEnd(4)} ${mine.padEnd(22)} ${theirs}`);
  }

  const finals = allGames.filter((g) => g.gameState === "FINAL");
  const events = await db.select().from(gameEvents);
  const skaters = await db.select().from(gameSkaterStats);
  let gameProblems = 0;
  for (const g of finals) {
    const ev = events.filter((e) => e.gameId === g.id);
    const sk = skaters.filter((s) => s.gameId === g.id);
    const problems: string[] = [];
    if (!g.boxscoreLoaded) problems.push("no box score");
    for (const [side, teamId, sog, score, blocks] of [
      ["home", g.homeTeamId, g.homeSog, g.homeScore, g.summary?.home?.blocks],
      ["away", g.awayTeamId, g.awaySog, g.awayScore, g.summary?.away?.blocks],
    ] as const) {
      const onGoal = ev.filter((e) => e.teamId === teamId && e.typeDescKey !== "blocked-shot").length;
      const goals = ev.filter((e) => e.teamId === teamId && e.typeDescKey === "goal").length;
      const skaterSog = sk.filter((s) => s.teamId === teamId).reduce((a, s) => a + (s.sog ?? 0), 0);
      // Blocks made by this side are blocked-shot events by the other side.
      const blocked = ev.filter((e) => e.teamId !== teamId && e.typeDescKey === "blocked-shot").length;
      if (onGoal !== sog) problems.push(`${side} shots pbp ${onGoal} vs box ${sog}`);
      // Shot maps draw only shots with a location: every one must have one.
      const placed = ev.filter((e) => e.teamId === teamId && e.typeDescKey !== "blocked-shot" && e.x != null && e.y != null).length;
      if (placed !== onGoal) problems.push(`${side} shots on the map ${placed} vs pbp ${onGoal}`);
      if (skaterSog !== sog) problems.push(`${side} shots skaters ${skaterSog} vs box ${sog}`);
      if (g.lastPeriodType !== "SO" && goals !== score) problems.push(`${side} goals pbp ${goals} vs score ${score}`);
      if (blocked !== blocks) problems.push(`${side} blocks pbp ${blocked} vs box ${blocks}`);
    }
    const preseason = g.gameType === 1;
    if (problems.length && !preseason) gameProblems++;
    console.log(`${!problems.length ? "ok " : preseason ? "warn" : "BAD"} game ${g.id} ${g.gameDate} type ${g.gameType} ${g.lastPeriodType} ${problems.join("; ")}`);
  }

  // Every simulated season fills each conference's places exactly, so the odds must add up.
  let oddsProblems = 0;
  const odds = await db.select().from(oddsSnapshots);
  for (const date of [...new Set(odds.map((o) => o.date))].sort()) {
    for (const [conf, { spots }] of Object.entries(PLAYOFF_FORMAT)) {
      const rows = odds.filter((o) => o.date === date && teamMap.get(o.teamId)?.conference === conf);
      const made = rows.reduce((a, o) => a + Number(o.madePlayoffs), 0);
      const first = rows.reduce((a, o) => a + Number(o.firstSeed), 0);
      const ok = Math.abs(made - spots) < 0.01 && Math.abs(first - 1) < 0.01;
      if (!ok) oddsProblems++;
      console.log(`${ok ? "ok " : "BAD"} odds ${date} ${conf}: playoff places ${made.toFixed(3)} of ${spots}, first seeds ${first.toFixed(3)}`);
    }
  }

  const [{ n: playerCount }] = await db.select({ n: sql<number>`count(*)` }).from(players);
  const [{ n: moveCount }] = await db.select({ n: sql<number>`count(*)` }).from(transactions);
  console.log(
    `\nteams ${allTeams.length}; games ${allGames.length} (${allGames.filter((g) => g.gameType === 1).length} preseason, ${allGames.filter((g) => g.gameType === 2).length} regular), ${finals.length} final; events ${events.length}; skater lines ${skaters.length}; players ${playerCount}; transactions ${moveCount}`,
  );
  console.log(`standings mismatches: ${mismatches}; regular-season games with problems: ${gameProblems}; odds problems: ${oddsProblems}`);
  await close();
  if (mismatches || gameProblems || oddsProblems) process.exitCode = 1;
}

main();
