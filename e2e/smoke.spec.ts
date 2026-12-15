/**
 * Smoke tests for the main routes, run against the production build and a live database
 * (Neon in CI). The data changes every day, so these assert structure and invariants, never
 * specific scores or opponents. The Sea Lions are the one fixed anchor.
 */
import { test, expect, type Page } from "@playwright/test";

const FEATURED = "San Jose Sea Lions";
/** Set by CI on main: stale data fails instead of warning. */
const STRICT_FRESHNESS = process.env.E2E_STRICT_FRESHNESS === "1";

const rows = (page: Page, table = "table.data") => page.locator(`${table} tbody tr`);

async function visit(page: Page, path: string, status = 200) {
  const res = await page.goto(path);
  expect(res, `${path} gave no response`).not.toBeNull();
  expect(res!.status(), `${path} status`).toBe(status);
}

test.describe("home", () => {
  test("shows the Sea Lions, their next or live game, the last result and the league slate", async ({ page }) => {
    await visit(page, "/");
    await expect(page.locator("h1")).toContainText(FEATURED);
    await expect(page.getByText(/\d+-\d+-\d+-\d+ · \d+ pts/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /^(Next game|Tonight|Live now)$/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Last result" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Box score and shot map/ }).first()).toHaveAttribute("href", /^\/games\/\d+$/);
    await expect(page.getByRole("heading", { name: "Where we stand" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Playoff odds" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Around the league/ })).toBeVisible();
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });
    test("renders without horizontal overflow and keeps the nav reachable", async ({ page }) => {
      await visit(page, "/");
      await expect(page.locator("h1")).toContainText(FEATURED);
      for (const name of ["Scores", "Schedule"]) await expect(page.locator("nav").first().getByRole("link", { name })).toBeAttached();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, "page wider than the viewport").toBeLessThanOrEqual(0);
    });
  });
});

test.describe("scores and schedule", () => {
  test("scores defaults to today and pages by date", async ({ page }) => {
    await visit(page, "/scores");
    await expect(page.locator("h1")).toHaveText(/^\w+, \w+ \d+, 20\d\d$/);
    await expect(page.getByRole("link", { name: /Prev/ })).toHaveAttribute("href", /\/scores\?date=\d{4}-\d{2}-\d{2}/);
  });
  test("a past date with games lists them with Final status", async ({ page }) => {
    await visit(page, "/scores?date=2026-12-05");
    await expect(page.getByText(/^Final/).first()).toBeVisible();
  });
  test("the schedule lists 30 regular-season games grouped by month", async ({ page }) => {
    await visit(page, "/schedule");
    await expect(page.getByText(/30 regular-season games, 15 at home/)).toBeVisible();
    expect(await rows(page).count()).toBe(30);
    await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "April 2027" })).toBeVisible();
  });
});

test.describe("game page", () => {
  test("is reached from the home page and shows a box score with a shot map", async ({ page }) => {
    await visit(page, "/");
    const href = await page.getByRole("link", { name: /Box score and shot map/ }).first().getAttribute("href");
    await visit(page, href!);
    await expect(page.getByRole("heading", { name: "Linescore" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Shot map" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Shot map" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Goalies" })).toBeVisible();
    expect(await rows(page).count()).toBeGreaterThan(30);
  });
  test("a game without the Sea Lions has a full box score too", async ({ page }) => {
    await visit(page, "/games/368");
    await expect(page.getByRole("heading", { name: "Linescore" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Shot map" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Goalies" })).toBeVisible();
    await expect(page.getByText(/Final \(OT\)/).first()).toBeVisible();
  });
  test("unknown ids are 404s", async ({ page }) => {
    await visit(page, "/games/1", 404);
    await visit(page, "/players/1", 404);
  });
});

test.describe("standings", () => {
  test("conference view has two conferences of six with the Sea Lions highlighted", async ({ page }) => {
    await visit(page, "/standings");
    expect(await rows(page).count()).toBe(12);
    for (const c of ["Western", "Eastern"]) await expect(page.getByRole("heading", { name: `${c} Conference` })).toBeVisible();
    await expect(page.locator("tr.featured")).toHaveCount(1);
    await expect(page.locator("tr.featured")).toContainText(FEATURED);
  });
  test("each conference draws a playoff line under fourth place", async ({ page }) => {
    await visit(page, "/standings");
    await expect(page.locator("tr.cutline")).toHaveCount(2);
  });
  test("the league view lists everyone", async ({ page }) => {
    await visit(page, "/standings?view=league");
    expect(await rows(page).count()).toBe(12);
  });
});

test.describe("roster, players, team, moves", () => {
  test("roster lists skaters, goalies and links to a player page", async ({ page }) => {
    await visit(page, "/roster");
    await expect(page.getByRole("heading", { name: "Skaters", level: 2 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Goalies", level: 2 })).toBeVisible();
    const link = page.locator("table.data tbody tr a").first();
    const href = await link.getAttribute("href");
    expect(href).toMatch(/^\/players\/\d+$/);
    await visit(page, href!);
    await expect(page.getByRole("heading", { name: "This season", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Game log" })).toBeVisible();
  });
  test("roster groups LD and RD players under Defense", async ({ page }) => {
    await visit(page, "/roster");
    const defense = page.getByRole("heading", { name: "Defense", level: 3 }).locator("..").locator("li");
    expect(await defense.count()).toBeGreaterThanOrEqual(6);
    await expect(defense.first()).toContainText(/[LR]D · /);
  });
  test("team page ranks every stat among 12 teams", async ({ page }) => {
    await visit(page, "/team");
    await expect(page.locator("h1")).toContainText(FEATURED);
    await expect(page.getByRole("heading", { name: "Season stats" })).toBeVisible();
    await expect(page.getByText(/^\d+(st|nd|rd|th)$/).first()).toBeVisible();
  });
  test("moves lists roster transactions by month", async ({ page }) => {
    await visit(page, "/moves");
    await expect(page.getByRole("heading", { name: "Roster moves", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
    await visit(page, "/moves?team=mine");
    await expect(page.getByText(/by the Sea Lions/)).toBeVisible();
  });
});

test.describe("stats and rankings", () => {
  test("league leaders show 50 skaters and switch to goalies", async ({ page }) => {
    await visit(page, "/stats");
    expect(await rows(page).count()).toBe(50);
    await visit(page, "/stats?scope=goalies");
    await expect(page.getByText(/Rate leaders need at least/)).toBeVisible();
  });
  test("rankings list all 12 teams with both methods explained", async ({ page }) => {
    await visit(page, "/rankings");
    await expect(page.getByRole("heading", { name: "Power rankings" })).toBeVisible();
    expect(await rows(page, "table.data").count()).toBeGreaterThanOrEqual(24);
    await expect(page.getByText(/Score out of 100/)).toBeVisible();
    await expect(page.getByText(/rest of the season played out/)).toBeVisible();
    // Odds come one table per conference, each with a line under fourth place.
    for (const c of ["Western", "Eastern"]) await expect(page.getByRole("heading", { name: `${c} Conference` })).toBeVisible();
    await expect(page.locator("tr.cutline")).toHaveCount(2);
  });
});

test.describe("freshness", () => {
  test("the data is not stale", async ({ page }) => {
    await visit(page, "/");
    const stamp = await page.locator("footer time").getAttribute("datetime");
    const problems: string[] = [];
    if (!stamp) problems.push("no last-updated stamp in the footer");
    else {
      const age = (Date.now() - Date.parse(stamp)) / 86_400_000;
      if (!(age < 3)) problems.push(`last ingest ${age.toFixed(1)} days ago (${stamp})`);
    }
    if (problems.length) {
      if (STRICT_FRESHNESS) throw new Error(problems.join("; "));
      console.warn(`freshness warning: ${problems.join("; ")}`);
    }
  });
});

test.describe("security", () => {
  test("pages send the security headers and do not advertise Next.js", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors https://ipad-dashboard-khaki.vercel.app");
    expect(h["x-content-type-options"]).toBe("nosniff");
    // frame-ancestors governs framing; X-Frame-Options cannot allow one site, so it is left off.
    expect(h["x-frame-options"]).toBeUndefined();
    expect(h["referrer-policy"]).toBeTruthy();
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("the live endpoint answers only for stored games", async ({ request }) => {
    for (const id of ["99999999", "1234567890123", "abc", "-1"]) {
      const res = await request.get(`/api/live?game=${id}`);
      expect(res.status(), id).toBe(404);
    }
    const ok = await request.get("/api/live?game=368");
    expect(ok.status()).toBe(200);
  });
});
