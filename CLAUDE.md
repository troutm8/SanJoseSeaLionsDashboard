# Sea Lions 2026-27 — working notes

A personal dashboard for the San Jose Sea Lions' 2026-27 PWHL season, their first. Next.js 15
App Router, Postgres via Drizzle, server-rendered from the database, live overlay from a proxy
route. Copied from `~/code/BarracudaDashboard` (AHL, same HockeyTech feed), which was built
from `~/code/SharksDashboard`; the conventions below are the same.

**Live at https://sealions-dashboard.vercel.app** (Vercel project `sealions-dashboard`, functions
in cle1; Neon project `sealions-dashboard` in us-east-2). Built in phases (docs/PLAN.md section 9);
Phases 0 to 5 are done. Next: the playoff bracket (Phase 6) by late April. GitHub Actions runs
the scheduled ingest against Neon; with `DATABASE_URL` in `.env`, local commands use Neon too.

- What it does and how to deploy it: [README.md](README.md).
- Why it is built this way and what has been done so far: the build log at the end of
  [docs/PLAN.md](docs/PLAN.md). **Append to that log when you finish a piece of work.** It is
  the handoff between sessions and machines.

## Setting up a machine

```bash
npm install -g pnpm@10 --registry=https://registry.npmjs.org
pnpm install
pnpm db:migrate                # "(pglite)" locally, "(postgres)" with DATABASE_URL
pnpm ingest backfill           # under a minute
pnpm check:data                # records vs official standings, box scores vs play-by-play
pnpm dev                       # http://localhost:3000
```

Things that will otherwise cost an hour:

- **pnpm must be 10.** CI pins it and the lockfile is v9.
- **pnpm settings are in `pnpm-workspace.yaml`**, not `package.json`: the postcss override and
  the permission for esbuild's build script, which tsx and vitest need. pnpm 11 and later
  ignore the `pnpm` field in `package.json`, and Dependabot runs a newer pnpm than 10.
- **PGlite is single-process.** With no `DATABASE_URL`, the database is `.data/pglite` and one
  process may open it. Stop `pnpm dev` before running an ingest. A server started with
  `pnpm start` shows up as `next-server`, not `next start`; find it with
  `lsof -iTCP:3001 -sTCP:LISTEN` before assuming a port is free.
- **`db:migrate` and `ingest` load `.env` themselves** (`--env-file-if-exists=.env`); an ad-hoc
  `pnpm tsx script.ts` does not, and will quietly use PGlite.

Environment: `DATABASE_URL` (unset → PGlite), `NEXT_PUBLIC_DISPLAY_TZ` (default
`America/Los_Angeles`), `FEATURED_TEAM_ID` (13) and `FEATURED_TEAM_ABBREV` (SJ),
`PWHL_SEASON_ID` (11), `HOCKEYTECH_KEY`, `HOCKEYTECH_BASE`.

## Commands

```bash
pnpm dev | build | start
pnpm typecheck                 # tsc --noEmit
pnpm test                      # vitest: parsers, derivations, the simulation; no database
pnpm check:data                # consistency of the stored data; exits 1 on a mismatch
pnpm test:e2e                  # Playwright smoke tests against a server on :3000
pnpm db:migrate | db:generate

pnpm ingest today              # recent scores, then new box scores
pnpm ingest nightly            # everything that changes daily
pnpm ingest backfill           # whole season so far, odds history included
pnpm ingest <teams|schedule|scores|standings|boxscores|roster|transactions|stats|odds> [flags]
pnpm check:data

node scripts/screenshots.mjs http://localhost:3000 screenshots
```

Run `pnpm typecheck && pnpm test && pnpm build` before committing; CI runs those, then the
Playwright smoke tests against the Neon database when the secret is present.

`pnpm test:e2e` reuses whatever is listening on port 3000. On this Mac that is often another
dashboard's dev server. Use `PORT=3001 pnpm test:e2e` (Playwright starts `next start -p 3001`
from the last `pnpm build`).

## Layout

| Path | What lives there |
| --- | --- |
| `src/app` | Pages (server components, `force-dynamic`) and `/api/live` |
| `src/components` | `GameRow`, `LiveScoreboard`, `LiveGameCard` (client, poll `/api/live`), `Broadcasts`, `ShotMap`, `Sparkline`, `TeamLogo`, `Headshot`, `Card` |
| `src/db` | Drizzle `schema.ts`, lazy `client.ts`, `migrate.ts` |
| `src/ingest` | `cli.ts`, `jobs/*`, `sources/hockeytech.ts` (Zod), `fixtures/*` |
| `src/lib` | `queries.ts` (reads), `derive.ts` (pure: records, playoff line, power rating), `simulate.ts` (pure: playoff odds), `live.ts`, `views.ts`, `season.ts`, `format.ts` |
| `e2e` | Playwright smoke tests |

## Conventions

- **Pure logic out of the database layer.** Records, splits, the playoff line, the power
  rating, the simulation and the live merge are plain functions in `src/lib`, unit-tested
  without a database.
- **Validate at the boundary.** Every upstream payload goes through a Zod schema in
  `src/ingest/sources/hockeytech.ts` with a saved fixture; schemas are permissive about extra
  fields and strict about the ones we render.
- **Derive what can be derived; snapshot what the feed computes.** Records and series come from
  stored games and match the official standings exactly. Standings and season lines arrive
  computed and are stored as dated snapshots, since the feed keeps no history.
- **Box scores and play-by-play for every league game** (decision 3 in the plan). The PWHL
  plays 180 games a season, so this is cheap, and it makes team shot totals exact.
- **Ids are HockeyTech's.** Teams by id (Sea Lions 13), players and games likewise. Season 11
  is the 2026-27 regular season, 10 its preseason, 9 the 2026 playoffs.
- **Records are 3-2-1-0: W-OTW-OTL-L.** Regulation win 3 points, overtime or shootout win 2,
  overtime or shootout loss 1. Points percentage is points over 3 × GP.
- **Two conferences of six, no divisions.** Top four in each make the playoffs; the first seed
  picks its first-round opponent.
- **Dates.** `games.gameDate` is the feed's date, local to the venue; times are UTC and rendered
  in `DISPLAY_TZ`. "Today" is the Pacific date (`todayPacific`).
- Plain Tailwind. Tables use `class="data"`; the Sea Lions row gets `class="featured"`.
- **No formatter is configured.** Lines run long (up to about 200 columns). Do not run Prettier;
  it rewraps whole files to 80 columns.
- **Security** (review of 2026-12-11, build log): security headers and the content security
  policy live in `next.config.ts`. A new image or script host must be added to the policy, or
  the browser blocks it. `/api/live?game=` answers only for game ids in the database. The
  ingest workflow passes form inputs through environment variables, never `${{ }}` inside a
  script. No `next/image`: the optimizer is off.
- Colors come from the logo: navy `#0a233e` (`brand-deep`, the header), blue `#2a72b9`
  (`brand`, links and the featured team), orange `#f78f25` (`accent`, cut lines and stars).

## The feed, and how it misbehaves

`lscluster.hockeytech.com/feed/index.php` with `client_code=pwhl`, `league_id=1`, `site_id=0`.
The key is the one the PWHL's public stats pages serve to every visitor
(`statview-1.4.1/js/client/pwhl/base.r1.js`, `appKey`); if it rotates, get the new one there
and set `HOCKEYTECH_KEY`.

Checked against PWHL payloads in Phase 1:

- `statviewfeed` wraps JSON in parentheses, `modulekit` does not. `parseFeed` handles both.
- Numbers arrive as strings. Tables nest rows at `[0].sections[].data[].row`; section titles are
  often blank, and transactions has an extra `num_results` section.
- `date_time_played` is local time labelled UTC. Only `GameDateISO8601` is a true instant.
- The PWHL standings carry a real streak in `streak_wl` ("1W"); the AHL's `streak` held a record.
- Unlike the AHL, the PWHL fills in hits, faceoffs, skater TOI and blocks. Show them.
- Every goal appears twice in play-by-play: a `shot` with `isGoal`, and a `goal` event. Only
  shots are stored, plus `blocked_shot` events. An empty-net shot has a goalie with id 0 and
  null names; a block can likewise have a blocker with id 0 and null names (preseason games).
- Skater season stats come in two tables: `statsType=expanded` (goal types, shootouts) and
  `standard` (hits, blocks, faceoffs, ice time). Ingest fetches both and merges by player.
- Rosters give height as `5'5"` and a hometown; there is no weight. Player pages give the
  birthplace. `draftInfo` is empty even for drafted players.
- Play-by-play period ids are "1" to "4" on shots but "OT1" on blocked shots in overtime;
  `periodNumber` in `jobs/boxscores.ts` reads both.
- Status text for overtime reads "Final OT" (schedule) and "Final 1st OT" (scorebar).
- The schedule's `broadcasters` is an object of lists (`home_video`, `home_video_fr`,
  `home_webcast`), or an empty array when nobody carries the game.
- Preseason box scores sometimes disagree with their own play-by-play by a shot or a block.
  `check:data` warns on those and fails only on regular-season games.
- Shot coordinates are a 600 by 300 grid, normalized for the whole game: the away team attacks
  +x and the home team -x in every period, with no change of ends. About 4% of shots sit in
  the wrong zone, in runs where the scorer tagged the wrong end; `lib/rink.ts` takes a shot
  beyond a blue line at its location and a neutral-zone shot by its team's direction.
  Player-page coordinates are a different system; ignore them.
- Positions are LD, RD, C, LW and RW. Test for defense with `/D$/`, never `=== "D"`.
- Some player headshot URLs 404; `Headshot` falls back to initials.
- Transactions filter on `team_id`; `team` is silently ignored. We load the whole league's
  and map `team_name` to an id.
- Scorebar with 0 days ahead and 0 back returns nothing. Ask for a window.
- The standings `date` parameter is ignored: there are no past standings.
- Goalies listed in `gameSummary` include the dressed backup, with null time on ice.
- The standings `rank` is the place within the conference. Use it as given; it applies the
  league's tiebreakers.
- Playoffs are a separate season id, not a game type. Set it in April.

## Season calendar

Preseason game 2026-11-29; first regular-season game 2026-12-04; Sea Lions' first game and home
opener 2026-12-05 (SAP Center); last scheduled game 2027-04-18; Walter Cup Playoffs, 8 teams
in 3 rounds, from late April. Constants in `src/lib/season.ts`. Still unknown: midseason
breaks and the trade deadline; add them to `MILESTONES` once confirmed.
