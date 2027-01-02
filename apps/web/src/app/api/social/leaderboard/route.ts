import { connection } from "next/server";
import type { LeaderboardSort, LeaderboardWindow } from "@tradecursor/core";
import { socialService } from "@/lib/social-server";

const WINDOWS = new Set(["24h", "7d", "all"]);
const SORTS = new Set(["pnl", "winRate", "trades"]);

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const windowParam = url.searchParams.get("window") ?? "all";
  const sortParam = url.searchParams.get("sort") ?? "pnl";
  const window = WINDOWS.has(windowParam) ? (windowParam as LeaderboardWindow) : "all";
  const sort = SORTS.has(sortParam) ? (sortParam as LeaderboardSort) : "pnl";
  try {
    return Response.json(await socialService().leaderboard(window, sort));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Leaderboard failed" },
      { status: 502 },
    );
  }
}
