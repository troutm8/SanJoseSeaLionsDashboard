# Sea Lions 2026-27 — working notes

A personal dashboard for the San Jose Sea Lions' 2026-27 PWHL season, their first. Next.js 15
App Router, Postgres via Drizzle, server-rendered from the database, live overlay from a proxy
route. Copied from `~/code/BarracudaDashboard` (AHL, same HockeyTech feed), which was built
from `~/code/SharksDashboard`; the conventions below are the same.

**Being built in phases** (docs/PLAN.md section 9). Until Phase 1 is done, the ingest
adapter, its fixtures and tests, the records logic and `PLAYOFF_FORMAT` are still the
Barracuda's AHL versions. Everything below describes the target, with PWHL facts already
verified against the feed.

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
pnpm dev                       # http://localhost:3000
```

Things that will otherwise cost an hour:

- **pnpm must be 10.** CI pins it and the lockfile is v9.
- **`package.json` allows esbuild's build script** via `pnpm.onlyBuiltDependencies`; tsx and
  vitest need it.
- **PGlite is single-process.** With no `DATABASE_URL`, the database is `.data/pglite` and one
  process may open it. Stop `pnpm dev` before running an ingest.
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
pnpm test:e2e                  # Playwright smoke tests against a server on :3000
pnpm db:migrate | db:generate

pnpm ingest today              # recent scores, then new box scores
pnpm ingest nightly            # everything that changes daily
pnpm ingest backfill           # whole season so far, odds history included
pnpm ingest <teams|schedule|scores|standings|boxscores|roster|transactions|stats|odds> [flags]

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
| `src/components` | `GameRow`, `LiveScoreboard`, `LiveGameCard` (client, poll `/api/live`), `ListenLinks`, `ShotMap`, `Sparkline`, `TeamLogo`, `Headshot`, `Card` |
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
- Colors come from the logo: navy `#0a233e` (`brand-deep`, the header), blue `#2a72b9`
  (`brand`, links and the featured team), orange `#f78f25` (`accent`, cut lines and stars).

## The feed, and how it misbehaves

`lscluster.hockeytech.com/feed/index.php` with `client_code=pwhl`, `league_id=1`, `site_id=0`.
The key is the one the PWHL's public stats pages serve to every visitor
(`statview-1.4.1/js/client/pwhl/base.r1.js`, `appKey`); if it rotates, get the new one there
and set `HOCKEYTECH_KEY`.

Carried over from the AHL and expected to hold; Phase 1 re-checks each against PWHL payloads:

- `statviewfeed` wraps JSON in parentheses, `modulekit` does not. `parseFeed` handles both.
- Numbers arrive as strings. Tables nest rows at `[0].sections[].data[].row`; section titles are
  often blank, and transactions has an extra `num_results` section.
- `date_time_played` is local time labelled UTC. Only `GameDateISO8601` is a true instant.
- The PWHL standings carry a real streak in `streak_wl` ("1W"); the AHL's `streak` held a record.
- Unlike the AHL, the PWHL fills in hits, faceoffs, skater TOI and blocks. Show them.
- Every goal appears twice in play-by-play: a `shot` with `isGoal`, and a `goal` event. Only
  shots are stored. An empty-net shot has a goalie object with null names.
- Shot coordinates are a 600 by 300 grid. In the AHL the home team always shoots at low x; in
  the one PWHL game checked so far that did not clearly hold. Calibrate before trusting it.
  Player-page coordinates are a different system; ignore them.
- Transactions filter on `team_id`. `team` is accepted and silently ignored.
- Scorebar with 0 days ahead and 0 back returns nothing. Ask for a window.
- The standings `date` parameter is ignored: there are no past standings.
- Goalies listed in `gameSummary` include the dressed backup, with null time on ice.
- The feed's `rank` follows points, not points percentage. Use it as given.
- Playoffs are a separate season id, not a game type. Set it in April.

## Season calendar

Preseason game 2026-11-29; first regular-season game 2026-12-04; Sea Lions' first game and home
opener 2026-12-05 (SAP Center); last scheduled game 2027-04-18; Walter Cup Playoffs, 8 teams
in 3 rounds, from late April. Constants in `src/lib/season.ts`. Still unknown: midseason
breaks and the trade deadline; add them to `MILESTONES` once confirmed.
