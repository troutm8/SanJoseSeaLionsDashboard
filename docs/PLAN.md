# San Jose Sea Lions Dashboard — 2026-27 Season Plan

Written 2026-12-06. Status: **plan agreed 2026-12-06 (decisions in section 11). Nothing built yet.**

This plan follows the Barracuda dashboard (`~/code/BarracudaDashboard`, docs/PLAN.md there),
which itself follows the Sharks dashboard (`~/code/SharksDashboard`). Same stack, same
conventions, same "derive, validate at the boundary" discipline.

The PWHL runs on **the same HockeyTech LeagueStat feed as the AHL**, so the Barracuda code is
the template, not the Sharks code. Most of the work is changing settings, the points system and
the playoff picture, and adding back the stats the AHL feed lacked but the PWHL feed has.

## 1. What we are building

A personal dashboard for the Sea Lions' first PWHL season, with the rest of the league as
context. At a glance it should answer: are they playing now and what's the score, when is the
next game and where can I watch it, how did the last game go, and where they stand against the
Western Conference playoff line.

Assumptions (same as the other two sites):

- Personal, non-commercial, no login. Free tiers on Neon, Vercel and GitHub Actions.
- Scope: the 30-game regular season (15 at home) and the Walter Cup Playoffs if they get there.
- Same pages and navigation as the Barracuda site unless section 3 says otherwise.

Where things stand on 2026-12-06: the Sea Lions are 0-0-0-1, with 0 points and 29 games left.
They lost their opener 3-1 to Minnesota at SAP Center on 2026-12-05 in front of 17,435 fans
(Chan 20 saves on 22 shots; San Jose outshot Minnesota 32-23). Next game: Seattle at SAP
Center, Wednesday 2026-12-09, 7 p.m. Pacific.

## 2. The 2026-27 calendar

| Date | Event | What it means for the dashboard | Verified |
|---|---|---|---|
| 2026-11-29 | Preseason vs Seattle at Tech CU Arena (won 3-1) | Preseason is season id 10; stored but hidden | Feed |
| 2026-12-04 | First PWHL regular-season game | Backfill start | Feed |
| 2026-12-05 | Sea Lions' first game and home opener | — | Feed, press |
| 2027-04-18 | Last scheduled regular-season game | Standings freeze | Feed |
| Late April 2027 | Walter Cup Playoffs, 8 teams, 3 rounds | New season id in the feed; bracket page | Press |

**Still to find** before they go in `MILESTONES`: any midseason breaks (international windows,
All-Star) and the trade deadline. As with the AHL deadline, the site won't show a date it's
guessing.

## 3. What carries over from the Barracuda site, page by page

| Page | Verdict | What changes |
|---|---|---|
| Home | Keep | Records use the PWHL's 3-2-1-0 columns (section 4). Watch links come from the feed's `broadcasters` field (e.g. Ion). |
| Scores | Keep | League scoreboard from the scorebar feed. With 12 teams, most days have 0 to 3 games. |
| Schedule | Keep | 30 games. Broadcaster, attendance, venue. |
| Game | Keep, **richer than Barracuda** | Restores hits, faceoffs, blocks and skater ice time, which the AHL feed lacked. Team-stat panel: shots, hits, faceoff %, power play, PIM. Play-by-play includes blocked shots, hits and faceoffs. |
| Standings | Rebuild views | **Conference view with a top-4 playoff line** (replaces Barracuda's division view). League view stays. Columns: GP, PTS, W, OTW, OTL, L, PCT, GF, GA, STK, GR. |
| Roster | Keep | Adds shoots, hometown and the rookie flag. TOI, hits and faceoffs come back. |
| Player | Keep | Game log, career by season (most players have 2023-24 onward, plus earlier leagues where the feed has them), headshot. |
| Team | Keep | League ranks on goals, power play, penalty kill, shots, faceoff %, hits. |
| Stats | Keep | League leaders with TOI, S%, faceoffs, hits, blocks. Rookies filter. |
| Rankings | Keep | Power rating and simulated playoff odds, adapted to 12 teams and the 3-2-1-0 system. |
| Moves | Keep | Signings, LTIR, releases and trades. Very busy at a franchise's launch. |
| Playoff bracket | **New, by April** | The feed serves brackets (checked against the 2026 playoffs, season 9). |

### Dropped

- **No expected goals.** MoneyPuck and similar sites don't cover the PWHL. Like the
  Barracuda site, the power rating uses shot share instead (section 7).
- **No past standings.** The feed has no history, so we keep our own daily snapshots (Barracuda
  approach: the points chart reads from games; daily snapshots from day one).
- **No audio links yet.** The feed's `audioUrl`/`videoUrl` fields were empty for game 367;
  watching info comes from `broadcasters` instead.

### Gained compared to the Barracuda site

Hits, faceoffs (with who took them), blocked shots, skater ice time, shot type (wrist, slap,
snap, backhand, tip), and both shot locations *and* blocked-shot locations in play-by-play.
Shot quality ("Quality on net", "Non quality goal" and so on) is still there, as in the AHL.

## 4. Hockey rules that differ

- **3-2-1-0 points.** Regulation win 3, overtime or shootout win 2, overtime or shootout loss 1,
  regulation loss 0. Records are **W-OTW-OTL-L** (the feed's order: `regulation_wins`,
  `non_reg_wins`, `non_reg_losses`, `losses`). OTL covers both overtime and shootout losses;
  the game's `overtime` and `shootout` flags tell them apart where we want to show it.
  `outcomeFor`, `Split`, the record formatter and the simulation all change. This is the single
  biggest logic change from the Barracuda site.
- **Points percentage = points ÷ (3 × GP).** Confirmed: Toronto at 1 GP with an OT win shows
  .667.
- **Two conferences of six, no divisions.** West: Detroit Clutch, Minnesota Frost, San Jose Sea
  Lions, Seattle Torrent, Vancouver Goldeneyes, Vegas Vanguards. East: Boston, Hamilton,
  Montréal, New York, Ottawa, Toronto. 18 games in-conference, 12 out.
- **Playoffs: top 4 per conference, 8 teams, 3 rounds.** First round is best-of-three, then
  best-of-five conference finals and Walter Cup final. New wrinkle: each conference's first
  seed **picks** its first-round opponent (3rd or 4th seed). The bracket page and the
  simulation must handle that choice; the simulation only needs to model making the top 4,
  plus "first in conference" as a second column.
- **Tiebreakers.** The feed's `rank` is used as given (Barracuda lesson). The PWHL's published
  tiebreak order still needs checking before the playoff line is trusted late in the season.

## 5. Data source (probed 2026-12-06)

HockeyTech's LeagueStat feed, which thepwhl.com renders from. Base
`https://lscluster.hockeytech.com/feed/index.php` with `client_code=pwhl`, `league_id=1`,
`site_id=0`, `lang=en` and a public `key` (two community-known keys both answered; Phase 0
confirms which one thepwhl.com itself serves, as was done for the AHL).

| Need | Query | Result on 2026-12-06 |
|---|---|---|
| Seasons, conferences, teams | `statviewfeed&view=bootstrap&season=latest` | Current season **11** (regular), preseason 10, 2026 playoffs 9; 12 teams; 2 conferences |
| League schedule and results | `modulekit&view=schedule&season_id=11` | **180 games**, 2026-12-05 to 2027-04-18, 30 per team |
| Sea Lions | team id **13**, code **SJ** | 30 games, 15 home at SAP Center |
| Live scoreboard | `modulekit&view=scorebar&numberofdaysahead=N&numberofdaysback=N` | Status, period, clock, score, records. Includes preseason games. |
| Standings | `statviewfeed&view=teams&groupTeamsBy=conference&context=overall&season=11` | W, OTW, OTL, L, PTS, PCT, GF, GA, streak, games remaining |
| Roster | `statviewfeed&view=roster&team_id=13&season_id=11` | 25 players (13 F, 8 D, 4 G), with shoots, height, hometown, birthdate |
| League skaters / goalies | `statviewfeed&view=players&season=11&position=skaters` (or `goalies`) | 190 skaters, with TOI, hits, blocks, faceoffs, S% |
| Box score | `statviewfeed&view=gameSummary&game_id=ID` | Skaters with TOI, hits, blocks, faceoffs; goalies; three stars; shots by period; attendance; duration; officials |
| Play-by-play | `statviewfeed&view=gameCenterPlayByPlay&game_id=ID` | 177 events in game 367: shots (55, = 32 + 23 SOG), goals, blocked shots, hits, faceoffs, penalties, goalie changes, with x/y |
| Transactions | `statviewfeed&view=transactions&season=11` | League-wide; filter in code |
| Bracket | `modulekit&view=brackets&season_id=9` | 2026 playoffs |
| Logos, headshots | `assets.leaguestat.com/pwhl/logos/50x50/13.png`, `…/pwhl/120x160/{playerId}.jpg` | Served |

Traps carried over from the Barracuda notes, all of which apply here too: parenthesis-wrapped
JSON on `statviewfeed`; numbers as strings; rows nested at `[0].sections[].data[].row`;
`date_time_played` is local time mislabelled UTC (use `GameDateISO8601`); playoffs are a
separate season id; the standings `date` parameter is ignored.

New ones seen in PWHL payloads:

- **The scratched backup goalie appears in the box score** with null ice time and zeros (both
  teams in game 367). Filter on ice time, same as the AHL.
- **Goals appear twice** in play-by-play (a `shot` with `isGoal`, and a `goal`). Store shots;
  take goal details (assists, strength) from the `goal` events / box score.
- **Shot coordinates are not obviously normalized by end.** In the one game we have, the Sea
  Lions' (home) shots averaged x≈106 and 112 in periods 1-2 but 237 in period 3. One game is
  too few to say; calibrate in Phase 3 over several games before trusting the AHL assumption
  that "home always shoots at low x."
- **Preseason is in the scorebar** (season 10). Hide it by default, as on the Sharks site.
- **Team names in the feed don't always match the press.** The feed says "Vegas Vanguards"; some
  coverage still says "PWHL Las Vegas". Use the feed.

### Unverified until a game is live

How fresh live scores are. The AHL measurement (clock updates every 30 to 160 seconds) probably
holds, since it's the same system, but it should be re-measured on Wednesday's game (Seattle at
San Jose, 7 p.m. Pacific). The 20-second poll stays unless that measurement says otherwise.

## 6. Data model

Start from the Barracuda schema (13 tables). Changes:

- `games`: keep. Add `broadcasters` (JSON list of name and logo); keep `attendance`, `overtime`,
  `shootout`. `homeSog`/`awaySog` from box scores.
- `players`: keep; add `shoots`, `hometown`. Positions arrive as C, LW, RW, LD, RD, G; store as
  given, plus a derived F/D/G group.
- Box scores, goalie lines and play-by-play load for **every league game**, not just the Sea
  Lions' (decision 3). About 180 games a season, so the cost is small.
- `game_skater_stats`: **put back** hits, blocks, faceoff attempts and wins, and TOI (all
  populated for all 38 skaters in game 367).
- `game_goalie_stats`: unchanged from Barracuda.
- `game_events`: shots and blocked shots with coordinates, shot type and quality. Hits and
  faceoffs are counted in box scores already; storing them as events is optional and only useful
  for a hit map (not planned).
- `standings_snapshots`: columns become `regulationWins`, `otWins`, `otLosses`, `losses`,
  `points`, `pct`, `gamesRemaining`, keyed by conference.
- `skater_season_stats`, `goalie_season_stats`, `team_season_stats`: keep; add the restored
  columns.
- `transactions`, `odds_snapshots`, `ingest_runs`: unchanged.

## 7. Power rating and playoff odds

**Power rating.** Same published-weights approach as the Barracuda site: points percentage 40,
goal differential 25, shot share 20, last five 15. Shot share comes straight from the stored
box scores, which cover every game, so it is exact (Barracuda had to sum player tables). "Last ten" becomes "last five" for a 30-game
season. With only one game played, early rankings are close to noise; the page says so until
each team has played about five games.

**Playoff odds.** Reuse `simulate.ts` (10,000 seeded runs of the remaining schedule), changed
for:

- 3-2-1-0 outcomes: each simulated game is decided in regulation, overtime or a shootout, with
  the overtime/shootout rate taken from the league so far (a fixed prior early on).
- Top 4 of 6 per conference qualify; also report odds of finishing first (the seed that picks
  its opponent).
- Re-tune the "phantom games" prior for a 30-game season and expansion teams with no history.
  Nothing is fitted to past seasons; the page says so.

## 8. Technology and reuse

Same stack: Next.js 15, Tailwind 4, Drizzle, PGlite locally, Neon in production, Zod, Vitest,
Playwright, GitHub Actions, Vercel pinned to `cle1` beside Neon's us-east-2. Copy the files
rather than share a package, as the previous two plans decided.

- **Copy nearly as is from Barracuda:** `db/client.ts`, `db/migrate.ts`, `ingest/http.ts`,
  `cli.ts`, `format.ts`, `season.ts` helpers, `Card`, `Sparkline`, `Headshot`, `TeamName`,
  `TeamLogo`, `LiveScoreboard`, `LiveGameCard`, `/api/live`, configs, both workflows,
  `scripts/screenshots.mjs`.
- **Adapt:** `sources/hockeytech.ts` (client code, league and site ids, key, the restored
  fields, the new standings columns), `schema.ts`, `derive.ts` (3-2-1-0 records, conference
  playoff line), `simulate.ts`, `views.ts`, `queries.ts`, every page, `ShotMap` (calibration),
  smoke tests. New fixtures captured from real PWHL payloads.
- **Bring back from the Sharks site:** box-score columns and the team-stat panel for hits,
  faceoffs, blocks and TOI, which the Barracuda port removed.
- **Write new:** the conference standings view and the bracket page (by April).
- **Branding:** replace "Barracuda" text and colors throughout with the Sea Lions'. Colors to be
  taken from the team's logo; see decision 7.

Ingest schedule: the nightly refresh as on Barracuda; score refreshes every 15 minutes during the
PWHL game window. PWHL games start as early as 11 a.m. Pacific on weekends (2 p.m. Eastern) and
as late as 7 p.m. Pacific, so the window is roughly 17:00-07:59 UTC.

## 9. Build steps

Each phase ends with something that runs and is checked before the next starts.

**Phase 0: Scaffold.**
- Copy the Barracuda shell into this repo; rename to Sea Lions throughout.
- Pick the color palette from the Sea Lions logo; replace the Barracuda colors.
- Confirm which public key thepwhl.com's stats pages serve, and that the feed answers our own
  `sealions-dashboard/0.1` user agent.
- Done when `pnpm dev` shows an empty Sea Lions site and typecheck, test and build pass.

**Phase 1: Data in.**
- Adapter (`sources/hockeytech.ts`) for the PWHL: client code, league, season, the 3-2-1-0
  standings columns, and the restored hits, faceoffs, blocks and TOI fields.
- Fixtures from real PWHL payloads, with parser tests.
- Schema and migration (section 6).
- Ingest jobs for teams, schedule, scores, standings, box scores, play-by-play, roster,
  transactions and stats, plus the `today`, `nightly` and `backfill` bundles. Box scores load
  for every league game; preseason is stored but hidden.
- Done when a backfill runs cleanly and records derived from stored games match the official
  standings for all 12 teams.

**Phase 2: Core pages.**
- Home, `/api/live` and the live overlay, scores, schedule, game page and conference standings
  with the top-4 line.
- Measure live score latency during Sea Lions vs Seattle, Wednesday 2026-12-09.
- Done when every page renders from real data and the smoke tests pass for these routes.

**Phase 3: Players and team.**
- Roster, player, team and stats (league leaders) pages.
- Shot maps, calibrated over every game played by then. Hidden if orientation can't be
  settled.
- Done when shot counts on the map match box-score shots for every Sea Lions game.

**Phase 4: Rankings, odds and moves.**
- Power rating (section 7).
- Playoff-odds simulation for 3-2-1-0 and top 4 per conference, including odds of finishing
  first. Odds history replayed from the start of the season.
- Moves page (transactions).
- Done when every simulated run fills exactly four playoff places per conference, and the
  simulation tests pass.

**Phase 5: Deploy.**
- New Neon project; `DATABASE_URL` in `.env`, as a GitHub secret and in Vercel.
- Run the backfill from GitHub Actions; enable the nightly and game-window crons.
- Vercel project `sealions-dashboard`, functions pinned to `cle1`.
- CI with the Playwright smoke tests against Neon.
- Done when every route works on production, on desktop and phone, and the build log and
  README are updated.

**Phase 6, by late April: Playoffs.**
- Playoff season id and bracket page, including the first seed's choice of opponent.

## 10. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Key rotated or access blocked | Medium | Key in an env var; gentle request rate; site keeps serving stored data; refetch the key from thepwhl.com's widget |
| Terms of use | Low for personal use | Non-commercial, attributed, server-side, cached, no public API |
| Tiny sample early | Certain | Rankings and odds labelled as early-season; shrinkage in the simulation |
| Shot-map orientation wrong | Medium | Calibrate across games before shipping the map; hide it if unresolved |
| Payload changes | Medium | Zod, fixtures, one adapter, loud failure |
| Expansion-team roster churn | High | Nightly roster and transactions; game stats keep the team at game time |
| PGlite two-process corruption | Medium | Same rule: one process at a time |

## 11. Decisions (made 2026-12-06)

1. Playoff odds: **included**, from our own simulation (section 7).
2. Repository: already public on GitHub; stays public, like the other two.
3. Box scores and play-by-play: **every league game**, not just the Sea Lions'.
4. Feed key: **the public key thepwhl.com's own stats pages serve**. Phase 0 confirms which one
   that is.
5. Hosting: **a new Neon project**; Vercel for the site, as on the other two (project name
   `sealions-dashboard`).
6. No "Firsts" page.
7. Colors: **taken from the Sea Lions logo**.
8. No links to the Sharks or Barracuda dashboards.

## 12. Sources

- Live probes on 2026-12-06 of every query in section 5 (fixtures saved for Phase 1).
- [PWHL announces 2026-27 regular-season schedule (PWHL)](https://www.thepwhl.com/en/news/2026/october/02/pwhl-announces-2026-27-regular-season-schedule)
- [PWHL 2026-27 schedule, conference alignments and playoff format (The Ice Garden)](https://www.theixsports.com/the-ice-garden/pwhl-2026-27-schedule-conference-alignments-playoff-format/)
- [2026-27 PWHL season preview (Yahoo Sports)](https://sports.yahoo.com/articles/2026-27-pwhl-season-preview-203607556.html)
- [San Jose Sea Lions announce inaugural roster (PWHL)](https://www.thepwhl.com/en/news/2026/december/04/san-jose-sea-lions-announce-inaugural-2026-27-roster)
- [2026–27 PWHL season (Wikipedia)](https://en.wikipedia.org/wiki/2026%E2%80%9327_PWHL_season)
- Barracuda dashboard plan and build log: `~/code/BarracudaDashboard/docs/PLAN.md`.
- Sharks dashboard plan and build log: `~/code/SharksDashboard/docs/PLAN.md`.

## 13. Build log and deviations from the plan

Append here when a piece of work is finished. This is the handoff between sessions and machines.

**2026-12-06.** Plan written, then decisions made (section 11). Sharks and Barracuda code and plans read; PWHL feed probed. Nothing
built, nothing committed.

**2026-12-06, later. Phase 0 done.** The Barracuda code (commit 3814332) copied in and renamed.

- **Feed key confirmed:** thepwhl.com's stats pages load
  `lscluster.hockeytech.com/statview-1.4.1/js/client/pwhl/base.r1.js`, whose `appKey` is
  `694cfeed58c932ee`. That is now the default; `client_code=pwhl`, `league_id=1`, `site_id=0`.
  `pnpm ingest teams` through our own `http.ts`, with the `sealions-dashboard/0.1` user agent,
  loaded all 12 clubs.
- **Colors from the logo**, read from the pixels of `assets.leaguestat.com/pwhl/logos/13.png`:
  navy `#0a233e`, blue `#2a72b9`, orange `#f78f25`. The header is navy, links and the featured
  team blue, cut lines and stars orange; dark mode uses lighter tints. The CSS tokens were
  renamed from `teal`/`orange` to `brand`/`brand-deep`/`accent`.
- **Settings:** season 11 (`PWHL_SEASON_ID`), team 13, 30 games, 2026-12-04 to 2027-04-18.
  AHL milestones removed.
- **Visible text** changed to Sea Lions and PWHL; the moves page lost its "with the Sharks"
  count, which only made sense for an AHL affiliate.
- **Checked:** typecheck, 51 unit tests (one pace test changed from 72 to 30 games) and the
  build pass. Every list page returns 200 and renders on desktop and phone against an empty
  database.

Left on purpose for Phase 1: the adapter's PWHL fields, fixtures and their tests, records logic,
`PLAYOFF_FORMAT`, and code comments that describe AHL behavior. Until then the home page shows
AHL-shaped labels ("Western Conference Division", W-L-OTL-SOL, "Last 10", "Division race").

**2026-12-06, evening. Phase 1 done: the data layer is PWHL throughout.**

- **Fixtures:** the AHL samples were replaced with 17 real PWHL payloads, among them the Sea
  Lions' opener (game 367), today's Toronto at Ottawa overtime game (368) and a 2025-26
  shootout (227, since 2026-27 has had none yet). 61 unit tests, all rewritten for the PWHL.
- **Records are 3-2-1-0,** W-OTW-OTL-L, in `derive.ts`, the simulation, the points charts and
  every record string. Streaks count wins and losses only, as the league does. "Last 10"
  became "last 5" (`RECENT_GAMES`), computed from games, since the PWHL standings have no such
  column.
- **Conferences replace divisions** in the schema, the playoff picture (top 4 of 6), the
  standings page and the simulation, which now reports the odds of finishing first instead of
  byes and division titles. Overtime rate 0.25, from 2025-26 (30 of 120 games).
- **Every game's box score and play-by-play** load, preseason included (season 10, stored as
  game type 1 and hidden). Restored: hits, blocks, faceoffs and ice time per skater and team;
  blocked shots and shot types as events; broadcasters on games; hometown on players;
  shootout losses for goalies. Team shots now come from box scores, so they are exact.
- **Transactions** load league-wide with a team id; the home page shows the Sea Lions' only.
- **Schema:** one fresh migration replaced the copied AHL one, since nothing had been deployed.
- **New `pnpm check:data`:** records derived from stored games against the official
  standings, each final game's shots, goals and blocks against its box score, and the odds
  summing to four places and one first seed per conference.

Checked: a full backfill takes about 35 seconds (12 teams, 192 games, 17 final, 1,216 events,
329 players, 25 on the Sea Lions' roster). `check:data` passes: all 12 teams match the
official standings exactly on every column, points, goals and streak, and all five regular-season
games are consistent. Six preseason games warn, because the feed's own play-by-play and box
score differ by a shot or block. Every route renders from real data.

Deviations and findings:

- **Odds history starts on opening night**, not a week in, matching what nightly runs write.
  On 2026-12-04 every team shows 4 in 6, as it should.
- **Shot maps show shots on goal only** for now; blocked shots are stored for Phase 3.
- **The team page lost its penalty-minutes rank,** since the PWHL standings have no PIM column.
  Phase 3 can rebuild it from box scores, along with hits and faceoffs.
- **Earliest and latest starts** in the schedule are noon Eastern and 10 p.m. Eastern, so the
  Phase 5 score-refresh window is 17:00 to 07:59 UTC.

**2026-12-06, late afternoon. Phase 2: core pages adapted to the PWHL.**

- **TV listings replace the AHL's Watch and Listen links.** The schedule's broadcaster lists are
  shown as names ("TV: Ion, RDS (French), TSN") on the game card and in a TV column on the
  schedule. The feed gives no links for any of them, and the FloHockey and radio links the
  AHL had are always empty in the PWHL, so `ListenLinks` is gone.
- **Game page:** skater tables gain hits, blocks, faceoffs and ice time; team stats gain hits,
  blocked shots and faceoff percentage. Preseason games say so. The shot-map legend named the
  wrong teams for games without the Sea Lions; fixed.
- **Live overlay:** the PWHL names the first overtime "OT1"; period types now accept that (and
  "SO1"). `/api/live` checked against today's slate: finals, overtime and an upcoming game all
  come through correctly.
- **Smoke tests** rewritten for 12 teams, two conferences of six with a line under fourth,
  30 games (15 at home), and a full box score for a game without the Sea Lions. All 17 pass
  locally against the production build; 62 unit tests pass.

Still to do for Phase 2: the live latency measurement. A recorder is logging Detroit at Vegas
tonight as a rehearsal; the real measurement is Sea Lions vs Seattle on Wednesday.

**2026-12-06, evening. Phase 3: players, team and shot maps.**

- **Shot maps calibrated** over all 17 games played (941 shots on goal). The feed fixes
  direction for the whole game: the away team attacks +x and the home team -x, in every
  period, in 16 of 17 games. The other 4% of shots come in short runs at the wrong end, where
  the scorer evidently tagged the wrong net (the Sea Lions' opener has one early in the
  third). The rule in `lib/rink.ts`: past a blue line, a shot was at the net it is nearest
  (no one shoots on goal from her own zone); in the neutral zone, it follows the team's
  direction. The old rule mirrored by sign alone, which put neutral-zone shots at the wrong
  net. The game page also drew blocked shots as shots on goal and counted them as quality
  chances; it now draws shots on goal and goals only, like the team and player maps.
- **Done criterion met:** `check:data` now also checks that every shot on goal in a Sea Lions
  game has a location, so the map count equals the box score. It passes for all games.
- **Roster:** the PWHL's LD/RD positions put every defender under Forwards; fixed here and in
  the league-leader position filter. Weight and draft, which the PWHL does not publish, gave
  way to hometown. Hits, blocks, faceoff percentage and ice time per game added; goalies gain
  shootout losses (SOL), and shutouts became SHO beside it. Missing headshots (four Sea
  Lions) fall back to initials instead of a broken image.
- **Player page:** right and left defense named; hits, blocks, faceoffs, ice time and
  shootout line; game log adds hits, blocks and ice time and marks overtime losses; the
  rolling points chart covers 5 games, not 10.
- **Team page:** ranks colored for the top and bottom quarter of 12 teams, not of 32. Faceoff
  percentage, hits, blocked shots and penalty minutes per game are summed from every box
  score (`boxTotals`), which restores the penalty-minutes rank Phase 1 lost. Teams that have
  not played are left out of a rank instead of ranking at .000.
- **League leaders:** sorts for hits, blocks, faceoff percentage and ice time; rate leaders
  need a quarter of the most games played (and of the most faceoffs, for FO%).

Checked: 67 unit tests, 18 smoke tests (the new one: defenders under Defense), `check:data` clean, every page looked at on desktop.

**2026-12-06, evening. Phase 4: rankings, odds and moves.**

Most of the simulation was converted in Phase 1 (3-2-1-0 outcomes, conferences, first seed,
odds history from opening night). This phase tuned and checked it:

- **Simulation settings from the PWHL's own history.** The league has three full regular
  seasons, ids 1 (2024), 5 (2024-25) and 8 (2025-26): 282 games. Pooled, the true spread of
  team strength is about 0.43 goals a game against per-game noise of about 2.2 goals, which
  puts the shrinkage prior at about 25 phantom average games (was 20, carried from the AHL).
  The seasons differ a lot: 2025-26 alone gives 9, 2024-25 shows no spread beyond noise.
  77 of 282 games went past regulation (overtime rate 0.27, was 0.25 from one season) and home
  teams won 54.6% (home edge 0.18 on the logit scale, was 0.16). The rankings page now says
  the settings come from those seasons. Odds history replayed for every date.
- **Done criterion met:** a new test simulates a 12-team, two-conference season with four
  places each and checks that places sum to exactly four and first seeds to one per
  conference; `check:data` checks the same of the stored odds on every date. 69 unit tests.
- **Power rating:** a team that has not played scores as average (50) instead of ranking as
  winless; Detroit and Vegas had not played on 2026-12-06. An early-season notice shows until
  every team has 5 games.
- **Odds table** split into one table per conference, sorted by playoff odds, with the
  dashed line under fourth.
- **Moves page:** each move shows its team (moves are league-wide since Phase 1), with an
  All teams / Sea Lions switch. The PWHL listed no Sea Lions moves yet.
- 18 smoke tests, now also covering the odds tables and the moves filter.

Process note: running Prettier on a page reformatted it to 80 columns, since the repo has no
Prettier config and its code runs long lines. Reverted; do not run a formatter here.

**2026-12-06, night. Live latency rehearsal: Detroit at Vegas (game 370).**

A recorder polled the scorebar and the game summary every 15 seconds from before puck drop to
the end of its window, early in overtime (4-4; it stopped before the result). 123 changes to
the summary, 91 to the scorebar.

- **Goals reach both feeds together.** All 8 goals showed up in the scorebar and the summary
  in the same 15-second poll, except one, where the summary led by one poll (16 s). The live
  overlay (`/api/live`, 20 s server cache, 15 s browser cache) therefore lags the feed by
  under a minute at worst, and the feed itself is as fast as anything we can read.
- **The scorebar clock is coarse.** Its game clock changed every 64 s at the median and once
  sat still for 19 minutes, while the summary's shot counts moved every few seconds. Its
  `cache-control: max-age=240` header is not honored upstream (changes arrive far faster), but
  the clock should be read as approximate.
- Overtime reads "1st OT" with period 4, as `periodTypeOf` expects.

Still to do: the real measurement, Sea Lions vs Seattle, Wednesday 2026-12-09, against the
deployed site.

**2026-12-07, evening. Phase 5: deployed.**

- **Neon** project `sealions-dashboard` in us-east-2, pooled connection string in `.env`
  (gitignored), the GitHub secret and Vercel (production and preview). Migrated from here.
- **Backfill** run from GitHub Actions (workflow_dispatch, job `backfill`): 192 games, 586
  rows in 1m36s. The feed answers from GitHub's runners as it does from here.
- **Bug found by the first check against Neon:** game 370 (Detroit at Vegas, the season's first
  overtime with a blocked shot in it) had no box score. Blocked shots carry period id "OT1"
  where shots carry "4"; `Number("OT1")` gave NaN and the insert failed. `periodNumber` reads
  both, plus "OT2" and "SO", and throws on anything else. Reloaded; `check:data` is clean
  (0 standings mismatches, 0 game problems, 0 odds problems). 70 unit tests.
- **Vercel** project `sealions-dashboard`, connected to the repository, so a push to `main`
  deploys. `x-vercel-id` reads `sfo1::cle1`: functions run in cle1 beside Neon. Pages render
  in about 0.2 s.
- **Ingest schedule** back on: nightly at 11:17 UTC and every 15 minutes from 17:00 to 07:45
  UTC (9 AM to midnight Pacific).
- **Verified:** every route returns 200 on production; desktop and phone screenshots of every
  page checked; CI's smoke tests pass against Neon. The first CI run failed only because it
  ran while the backfill was still loading.

Still to do: the live latency measurement, Sea Lions vs Seattle, Wednesday 2026-12-09.

**2026-12-11. Security review and hardening.**

The site has no accounts, takes no input but URL options and holds nothing private, so the
review found nothing serious. Checked and fine: every query is parameterized by Drizzle and
URL options are validated or chosen from fixed lists; React escapes all output, no raw HTML is
inserted and no link takes its address from feed data; no secret is in git history (secret
scanning and push protection are on); HSTS is on. Changes:

- **Next.js 15.5.28 → 15.5.29** for three moderate advisories (none reachable here: no
  `next/image`, no Edge routes, no cookies, not self-hosted). PostCSS is overridden to `^8.5.23`
  in `package.json` (`pnpm.overrides`): Next.js bundles 8.4.31, flagged high for source-map
  file reads, though it only ever processes our own stylesheet at build time. One moderate
  remains in `drizzle-kit`'s old esbuild, a local development tool that is never deployed.
- **`/api/live?game=`** answers only for game ids in the database (`isKnownGame`), so it can
  no longer be used to make the feed answer for arbitrary ids, which could have got Vercel's
  servers throttled. Errors return "feed unavailable" and are logged on the server.
- **Security headers** on every response: a content security policy (own origin, plus images
  from `assets.leaguestat.com`; `frame-ancestors` limited to the iPad wall dashboard at
  `ipad-dashboard-khaki.vercel.app`, so no other site can frame it), `X-Content-Type-Options`,
  `Referrer-Policy`, `Permissions-Policy`; `X-Frame-Options` and `X-Powered-By` removed. Every
  main page loaded in Chromium with no policy violations or broken images.
- **Ingest workflow:** form inputs reach the shell only through environment variables; the job
  must be a known name and the extra flags may use only letters, digits, spaces and `=:._-`.
  Both workflows declare `permissions: contents: read`. The first version checked the flags
  with `grep`, which refused an empty value (no input line, so no match) and broke every manual
  run; it now uses bash's `[[ =~ ]]`. Verified on GitHub: `today` and `boxscores --game 370`
  run; a job named `today;id` and flags `$(id)` are refused before anything runs.
- **Dependabot** alerts and security updates switched on for the repository;
  `.github/dependabot.yml` checks the workflows' actions weekly.
- **Image optimizer off** (`images.unoptimized`), and the unused `remotePatterns` removed.
- Two new smoke tests (headers; the live endpoint refusing unknown ids): 20 pass.

Not done, by choice: the web app still connects to Neon as `neondb_owner`. A read-only role
for Vercel would keep a future bug or a leaked Vercel setting from changing data; it needs a
new connection string from the Neon console.

**2026-12-12. Secret scanning alert on the bootstrap fixture.**

GitHub's secret scanning flagged a Google API key on line 1 of
`src/ingest/fixtures/bootstrap.txt` (added in Phase 1). It is not ours: it is the
`firebaseApiKey` that HockeyTech's public bootstrap feed returns to every caller, saved with
the rest of the reply. Nothing here reads it (`bootstrapSchema` takes only the season,
divisions and teams), so there is nothing to rotate. The field is now removed from the
fixture; the rest of the file is unchanged. The alert is to be dismissed on GitHub as used in
tests. When re-saving a fixture, strip any field that looks like a key.

**2026-12-31. Dependabot lockfiles failed `pnpm install` on Vercel.**

Preview deployments for both open Dependabot pull requests (semver, vite) failed with
`ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`. Dependabot runs a pnpm newer than 10, and pnpm 11 and
later no longer read the `pnpm` field in `package.json`, so its lockfiles came out without the
postcss override; pnpm 10 on Vercel and in CI then refused the frozen install. Merging one
with the check skipped would also have put Next.js back on postcss 8.4.31. The override and
the esbuild build permission now live in `pnpm-workspace.yaml`, which pnpm 10, 11 and 12 all
read (checked: each leaves the lockfile unchanged). The esbuild permission is written twice,
as `onlyBuiltDependencies` for 10 and `allowBuilds` for 11 and later. After this is merged,
comment `@dependabot recreate` on the open pull requests to have their lockfiles rebuilt.
