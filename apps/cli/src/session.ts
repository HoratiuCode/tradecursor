import {
  loadCandles,
  loadSafetyReport,
  loadTokenSnapshot,
  searchSolanaTokens,
  isSolanaAddress,
  type Candle,
  type SafetyReport,
  type Timeframe,
  type TokenSnapshot,
} from "@tradecursor/core";

export type Session = {
  snapshot: TokenSnapshot;
  candles: Candle[];
  candleSource: string;
  safety: SafetyReport;
  timeframe: Timeframe;
};

export async function resolveMint(query: string): Promise<string> {
  const q = query.trim();
  if (isSolanaAddress(q)) return q;
  const hits = await searchSolanaTokens(q);
  if (!hits[0]) throw new Error(`No Solana token found for "${q}".`);
  return hits[0].mint;
}

export async function loadSession(mint: string, timeframe: Timeframe): Promise<Session> {
  const snapshot = await loadTokenSnapshot(mint);
  if (!snapshot) throw new Error("No Solana pairs found for that mint.");
  const [candleResult, safety] = await Promise.all([
    loadCandles({ mint, pool: snapshot.pair.pairAddress, timeframe }).catch(() => ({
      candles: [],
      source: "none",
    })),
    loadSafetyReport(mint, snapshot),
  ]);
  return {
    snapshot,
    candles: candleResult.candles,
    candleSource: candleResult.source,
    safety,
    timeframe,
  };
}
