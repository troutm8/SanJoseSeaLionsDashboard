/** The 2026-27 regular season, as HockeyTech identifies it. Playoffs get their own season id. */
export const SEASON = Number(process.env.PWHL_SEASON_ID ?? 11);
/** Shown in the header. */
export const SEASON_LABEL = "2026-27";
/** First regular-season game in the feed; backfills start here. Preseason is season id 10. */
export const SEASON_START = "2026-12-04";
/** Last scheduled regular-season game. */
export const REGULAR_SEASON_END = "2027-04-18";
/** Every PWHL team plays 30 games, 15 at home. */
export const TOTAL_GAMES = 30;

/** San Jose Sea Lions in the HockeyTech feed. */
export const TEAM_ID = Number(process.env.FEATURED_TEAM_ID ?? 13);
export const TEAM_ABBREV = process.env.FEATURED_TEAM_ABBREV ?? "SJ";
export const TEAM_NAME = "Sea Lions";

/** The 2026-27 preseason. Its games are stored and hidden by default. */
export const PRESEASON = Number(process.env.PWHL_PRESEASON_ID ?? 10);

/** Preseason 1, regular season 2, playoffs 3. In the feed this is a property of the season id, not of the game. */
export const GAME_TYPE = { preseason: 1, regular: 2, playoffs: 3 } as const;

/** Any other season id the feed hands us in 2026-27 is the playoffs. */
export function gameTypeOf(seasonId: number): number {
  if (seasonId === SEASON) return GAME_TYPE.regular;
  return seasonId === PRESEASON ? GAME_TYPE.preseason : GAME_TYPE.playoffs;
}

/** Points by result: regulation win, overtime or shootout win, overtime or shootout loss, regulation loss. */
export const POINTS = { W: 3, OTW: 2, OTL: 1, L: 0 } as const;

/**
 * Playoff places by conference. Eight teams qualify, the top four in each conference of six.
 * There are no byes; instead the first seed picks its first-round opponent from the third and
 * fourth seeds, which matters for the bracket, not for qualifying.
 */
export const PLAYOFF_FORMAT: Record<string, { spots: number }> = {
  Western: { spots: 4 },
  Eastern: { spots: 4 },
};

export const MILESTONES: { date: string; label: string }[] = [
  { date: "2027-04-18", label: "Regular season ends" },
];

/** Game states stored on `games`, collapsed from the feed's numeric status at the boundary. */
export type GameStatus = "pre" | "live" | "final";
export function statusOf(gameState: string): GameStatus {
  if (gameState === "LIVE") return "live";
  if (gameState === "FINAL") return "final";
  return "pre";
}

const PT = "America/Los_Angeles";

/** YYYY-MM-DD for an instant in a time zone. */
export function ymdIn(d: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** "Today" for the dashboard is the Pacific calendar date. The feed files each game under its venue's local date. */
export function todayPacific(): string {
  return ymdIn(new Date(), PT);
}

export function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function* dateRange(from: string, to: string): Generator<string> {
  for (let d = from; d <= to; d = addDays(d, 1)) yield d;
}

export function isValidYmd(s: string | undefined | null): s is string {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

export function seasonLabel(): string {
  return SEASON_LABEL;
}
