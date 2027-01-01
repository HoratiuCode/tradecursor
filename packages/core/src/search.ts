import { withCache } from "./cache";
import { searchDexScreener } from "./dexscreener";
import { fetchJson, toNumber } from "./http";
import type { SearchHit } from "./types";

type JupiterSearchAsset = {
  id?: string;
  name?: string;
  symbol?: string;
  icon?: string;
  usdPrice?: number;
  liquidity?: number;
  mcap?: number;
  isVerified?: boolean;
  organicScore?: number;
  stats24h?: { buyVolume?: number; sellVolume?: number };
};

export function normalizeSymbol(symbol: string): string {
  return symbol.replace(/^\$/, "").trim().toLowerCase();
}

export function rankSearchHits(query: string, hits: SearchHit[]): SearchHit[] {
  const needle = query.trim().toLowerCase();
  return [...hits].sort((a, b) => {
    const aExact =
      normalizeSymbol(a.symbol) === needle || a.name.toLowerCase() === needle ? 1 : 0;
    const bExact =
      normalizeSymbol(b.symbol) === needle || b.name.toLowerCase() === needle ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aVerified = a.verified ? 1 : 0;
    const bVerified = b.verified ? 1 : 0;
    if (aVerified !== bVerified) return bVerified - aVerified;

    const liquidityDelta = (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0);
    if (liquidityDelta !== 0) return liquidityDelta;

    return (b.volume24h ?? 0) - (a.volume24h ?? 0);
  });
}

async function searchJupiter(query: string): Promise<SearchHit[]> {
  const data = await fetchJson<JupiterSearchAsset[]>(
    `https://datapi.jup.ag/v1/assets/search?query=${encodeURIComponent(query)}`,
  );
  return data
    .filter((asset) => asset.id && asset.symbol)
    .map((asset) => {
      const buy = toNumber(asset.stats24h?.buyVolume) ?? 0;
      const sell = toNumber(asset.stats24h?.sellVolume) ?? 0;
      return {
        mint: asset.id!,
        name: asset.name || asset.symbol!,
        symbol: asset.symbol!,
        pairAddress: "",
        dexId: "jupiter",
        priceUsd: toNumber(asset.usdPrice),
        liquidityUsd: toNumber(asset.liquidity),
        volume24h: buy + sell || null,
        imageUrl: asset.icon,
        verified: Boolean(asset.isVerified),
      } satisfies SearchHit;
    });
}

function mergeHits(primary: SearchHit[], secondary: SearchHit[]): SearchHit[] {
  const byMint = new Map<string, SearchHit>();
  for (const hit of [...primary, ...secondary]) {
    const current = byMint.get(hit.mint);
    if (!current) {
      byMint.set(hit.mint, hit);
      continue;
    }
    byMint.set(hit.mint, {
      ...current,
      ...hit,
      pairAddress: current.pairAddress || hit.pairAddress,
      dexId: current.dexId && current.dexId !== "jupiter" ? current.dexId : hit.dexId,
      priceUsd: current.priceUsd ?? hit.priceUsd,
      liquidityUsd: Math.max(current.liquidityUsd ?? 0, hit.liquidityUsd ?? 0) || null,
      volume24h: Math.max(current.volume24h ?? 0, hit.volume24h ?? 0) || null,
      imageUrl: current.imageUrl || hit.imageUrl,
      verified: Boolean(current.verified || hit.verified),
    });
  }
  return [...byMint.values()];
}

export async function searchSolanaTokens(query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  return withCache(`search:${q.toLowerCase()}`, 20_000, async () => {
    const [dexResult, jupResult] = await Promise.allSettled([
      searchDexScreener(q),
      searchJupiter(q),
    ]);
    const dexHits = dexResult.status === "fulfilled" ? dexResult.value : [];
    const jupHits = jupResult.status === "fulfilled" ? jupResult.value : [];
    if (dexHits.length === 0 && jupHits.length === 0) {
      const reason =
        dexResult.status === "rejected"
          ? dexResult.reason
          : jupResult.status === "rejected"
            ? jupResult.reason
            : null;
      if (reason) throw reason instanceof Error ? reason : new Error("Search failed");
    }
    return rankSearchHits(q, mergeHits(jupHits, dexHits)).slice(0, 8);
  });
}
