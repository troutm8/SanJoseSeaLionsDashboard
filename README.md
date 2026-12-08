# Sea Lions 2026-27

A personal dashboard for the San Jose Sea Lions' first PWHL season: the game of the day with
live score, the schedule and results, league scores, conference standings with the playoff
line, roster and player pages with game logs and shot maps, roster moves, team stats with
league ranks, league leaders, computed power rankings and simulated playoff odds.

**Live at https://sealions-dashboard.vercel.app** since 2026-12-07. Plan, data-source notes
and the build log:
[docs/PLAN.md](docs/PLAN.md). Working notes for the next session: [CLAUDE.md](CLAUDE.md).

## How it works

- **Data source** (unofficial, personal use): the HockeyTech feed behind thepwhl.com, for
  schedule, scores, standings, rosters, box scores, play-by-play and transactions.
- **Database**: Postgres. Locally an embedded [PGlite](https://pglite.dev) file in
  `.data/pglite` when `DATABASE_URL` is unset; in production a Neon database.
- **Ingestion**: `pnpm ingest <job>` (see `src/ingest/cli.ts`). GitHub Actions runs it on a
  schedule (`.github/workflows/ingest.yml`): a nightly full refresh and score refreshes every
  15 minutes through the game window.
- **Web app**: Next.js 15 App Router, server-rendered from the database. The home page,
  scores page and game pages overlay live state from `/api/live`, which proxies the feed.
- **Playoff odds** come from simulating the rest of the season 10,000 times, and **power
  rankings** from points percentage, goal differential, shot share and recent form. Both
  methods are published on the rankings page.

## Local development

```bash
pnpm install                  # pnpm 10
cp .env.example .env          # optional; defaults work with PGlite
pnpm db:migrate
pnpm ingest backfill          # the season so far
pnpm dev                      # http://localhost:3000
```

Checks: `pnpm typecheck`, `pnpm test`, `pnpm build`, then `pnpm test:e2e` against a running
server.

**One process at a time with PGlite.** Stop `pnpm dev` before running an ingest job, and vice
versa. With a real `DATABASE_URL` this restriction goes away.

## Deploying

1. Create a Postgres database on [Neon](https://neon.tech) and copy its connection string.
2. Add it as the `DATABASE_URL` secret in the GitHub repository, then run the **Ingest data**
   workflow manually with job `backfill`.
3. Import the repository in [Vercel](https://vercel.com), set `DATABASE_URL`, deploy. The
   functions are pinned to `cle1` in `vercel.json` to sit beside Neon's us-east-2.
