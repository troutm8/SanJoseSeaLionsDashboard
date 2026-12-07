import Link from "next/link";
import type { Metadata } from "next";
import { Card, Empty } from "@/components/Card";
import { TeamLogo } from "@/components/TeamLogo";
import { fmtYmd } from "@/lib/format";
import { getKnownPlayerIds, getTeamMap, getTransactions } from "@/lib/queries";
import { TEAM_ID, TEAM_NAME } from "@/lib/season";
import { teamView } from "@/lib/views";

export const metadata: Metadata = { title: "Moves" };

const MONTH = (ymd: string) => fmtYmd(ymd, { month: "long", year: "numeric" });

export default async function MovesPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const mineOnly = (await searchParams).team === "mine";
  const [moves, teams] = await Promise.all([getTransactions(mineOnly ? { teamId: TEAM_ID } : {}), getTeamMap()]);
  const known = await getKnownPlayerIds(moves.flatMap((m) => (m.playerId ? [m.playerId] : [])));
  const months = new Map<string, typeof moves>();
  for (const m of moves) months.set(MONTH(m.date), [...(months.get(MONTH(m.date)) ?? []), m]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl font-bold">Roster moves</h1>
        <nav className="flex items-center gap-1 text-sm">
          <Link href="/moves" className={`rounded-md px-3 py-1 ${mineOnly ? "border border-line hover:bg-soft" : "bg-brand text-white"}`}>
            All teams
          </Link>
          <Link href="/moves?team=mine" className={`rounded-md px-3 py-1 ${mineOnly ? "bg-brand text-white" : "border border-line hover:bg-soft"}`}>
            {TEAM_NAME}
          </Link>
        </nav>
      </div>
      <p className="text-sm text-muted">
        {moves.length} move{moves.length === 1 ? "" : "s"} this season{mineOnly ? ` by the ${TEAM_NAME}` : " across the league"}, as the PWHL lists them.
      </p>
      {!moves.length && <Empty>{mineOnly ? `No ${TEAM_NAME} moves listed yet.` : "No roster moves loaded yet."}</Empty>}
      {[...months.entries()].map(([month, list]) => (
        <Card key={month} title={month}>
          <ul className="divide-y divide-line text-sm">
            {list.map((m) => (
              <li key={`${m.date}${m.playerName}${m.description}`} className={`flex items-baseline gap-3 py-1.5 ${m.teamId === TEAM_ID ? "font-semibold" : ""}`}>
                <span className="w-14 shrink-0 text-xs text-muted tabular">{fmtYmd(m.date, { month: "short", day: "numeric" })}</span>
                <span className="inline-flex w-16 shrink-0 items-center gap-1 self-center text-xs text-muted">
                  {m.teamId && teams.get(m.teamId) ? (
                    <>
                      <TeamLogo team={teamView(teams.get(m.teamId)!)} size={18} /> {teams.get(m.teamId)!.abbrev}
                    </>
                  ) : (
                    "—"
                  )}
                </span>
                <span className={`w-4 shrink-0 text-center font-semibold ${m.kind === "ADD" ? "text-win" : "text-loss"}`} title={m.kind === "ADD" ? "Joined" : "Left"}>
                  {m.kind === "ADD" ? "+" : "−"}
                </span>
                <span className="min-w-0 flex-1">
                  {m.playerId && known.has(m.playerId) ? (
                    <Link href={`/players/${m.playerId}`} className="font-medium hover:underline">
                      {m.playerName}
                    </Link>
                  ) : (
                    <span className="font-medium">{m.playerName}</span>
                  )}
                  {m.position && <span className="ml-1 text-xs text-muted">{m.position}</span>}
                  <span className="block text-xs text-muted sm:ml-2 sm:inline">{m.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
