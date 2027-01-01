import { loadCandles } from "@tradecursor/core/ohlcv";
import { isSolanaAddress } from "@tradecursor/core/solana";
import type { Timeframe } from "@tradecursor/core/types";

const TIMEFRAMES = new Set<Timeframe>(["5m", "15m", "1h", "4h", "1d"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mint = url.searchParams.get("mint")?.trim() ?? "";
  const pool = url.searchParams.get("pool")?.trim() ?? "";
  const timeframe = (url.searchParams.get("tf")?.trim() ?? "15m") as Timeframe;

  if (!isSolanaAddress(mint) || !isSolanaAddress(pool)) {
    return Response.json({ error: "Provide a valid mint and pool address." }, { status: 400 });
  }
  if (!TIMEFRAMES.has(timeframe)) {
    return Response.json({ error: "Unsupported timeframe." }, { status: 400 });
  }

  try {
    const result = await loadCandles({ mint, pool, timeframe });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "OHLCV lookup failed" },
      { status: 502 },
    );
  }
}
