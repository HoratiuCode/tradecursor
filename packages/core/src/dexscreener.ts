import { fetchJson, toNumber } from "./http";
import { withCache } from "./cache";
import type { SearchHit, TokenPair, TokenSnapshot, TokenRef, TxnWindow } from "./types";

type DexToken = { address?: string; name?: string; symbol?: string };

type DexPair = {
  chainId?: string;
  dexId?: string;
  url?: string;
  pairAddress?: string;
  labels?: string[];
  baseToken?: DexToken;
  quoteToken?: DexToken;
  priceNative?: string;
  priceUsd?: string;
  txns?: Record<string, { buys?: number; sells?: number }>;
  volume?: Record<string, number>;
  priceChange?: Record<string, number>;
  liquidity?: { usd?: number };
  fdv?: number;
  marketCap?: number;
  pairCreatedAt?: number;
  info?: { imageUrl?: string };
};

type DexSearchResponse = { pairs?: DexPair[] | null };
type DexTokenResponse = { pairs?: DexPair[] | null };

function asToken(token: DexToken | undefined): TokenRef | null {
  if (!token?.address || !token.symbol) return null;
  return {
    address: token.address,
    name: token.name || token.symbol,
    symbol: token.symbol,
  };
}

function asTxns(raw: DexPair["txns"]): TokenPair["txns"] {
  const out: TokenPair["txns"] = {};
  if (!raw) return out;
  for (const key of ["m5", "h1", "h6", "h24"] as const) {
    const window = raw[key];
    if (!window) continue;
    const buys = toNumber(window.buys) ?? 0;
    const sells = toNumber(window.sells) ?? 0;
    out[key] = { buys, sells } satisfies TxnWindow;
  }
  return out;
}

function asWindowNumbers(raw: Record<string, number> | undefined): TokenPair["volume"] {
  const out: TokenPair["volume"] = {};
  if (!raw) return out;
  for (const key of ["m5", "h1", "h6", "h24"] as const) {
    const value = toNumber(raw[key]);
    if (value != null) out[key] = value;
  }
  return out;
}

export function normalizePair(raw: DexPair): TokenPair | null {
  if (raw.chainId !== "solana" || !raw.pairAddress || !raw.dexId) return null;
  const baseToken = asToken(raw.baseToken);
  const quoteToken = asToken(raw.quoteToken);
  if (!baseToken || !quoteToken) return null;
  return {
    chainId: "solana",
    dexId: raw.dexId,
    pairAddress: raw.pairAddress,
    url: raw.url || `https://dexscreener.com/solana/${raw.pairAddress}`,
    labels: raw.labels ?? [],
    baseToken,
    quoteToken,
    priceUsd: toNumber(raw.priceUsd),
    priceNative: toNumber(raw.priceNative),
    marketCap: toNumber(raw.marketCap),
    fdv: toNumber(raw.fdv),
    liquidityUsd: toNumber(raw.liquidity?.usd),
    volume: asWindowNumbers(raw.volume),
    txns: asTxns(raw.txns),
    priceChange: asWindowNumbers(raw.priceChange),
    pairCreatedAt: toNumber(raw.pairCreatedAt),
    imageUrl: raw.info?.imageUrl,
  };
}

export function pickBestPair(pairs: TokenPair[], mint?: string): TokenPair | null {
  const scoped = mint
    ? pairs.filter(
        (pair) => pair.baseToken.address === mint || pair.quoteToken.address === mint,
      )
    : pairs;
  const ranked = [...scoped].sort((a, b) => {
    const aBase = mint && a.baseToken.address === mint ? 1 : 0;
    const bBase = mint && b.baseToken.address === mint ? 1 : 0;
    if (aBase !== bBase) return bBase - aBase;
    return (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0);
  });
  return ranked[0] ?? null;
}

function snapshotFromPairs(mint: string, pairs: TokenPair[]): TokenSnapshot | null {
  const pair = pickBestPair(pairs, mint);
  if (!pair) return null;
  const token = pair.baseToken.address === mint ? pair.baseToken : pair.quoteToken;
  return {
    mint,
    name: token.name,
    symbol: token.symbol,
    imageUrl: pair.imageUrl,
    pair,
    pairs: pairs
      .filter((item) => item.baseToken.address === mint || item.quoteToken.address === mint)
      .sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
      .slice(0, 8),
  };
}

export async function searchSolanaTokens(query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  return withCache(`search:${q.toLowerCase()}`, 20_000, async () => {
    const data = await fetchJson<DexSearchResponse>(
      `https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(q)}`,
    );
    const pairs = (data.pairs ?? [])
      .map(normalizePair)
      .filter((pair): pair is TokenPair => pair != null);

    const byMint = new Map<string, TokenPair>();
    for (const pair of pairs) {
      const mint = pair.baseToken.address;
      const current = byMint.get(mint);
      if (!current || (pair.liquidityUsd ?? 0) > (current.liquidityUsd ?? 0)) {
        byMint.set(mint, pair);
      }
    }

    const needle = q.toLowerCase();
    return [...byMint.values()]
      .sort((a, b) => {
        const aExact = a.baseToken.symbol.toLowerCase() === needle ? 1 : 0;
        const bExact = b.baseToken.symbol.toLowerCase() === needle ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        const volumeDelta = (b.volume.h24 ?? 0) - (a.volume.h24 ?? 0);
        if (volumeDelta !== 0) return volumeDelta;
        return (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0);
      })
      .slice(0, 8)
      .map((pair) => ({
        mint: pair.baseToken.address,
        name: pair.baseToken.name,
        symbol: pair.baseToken.symbol,
        pairAddress: pair.pairAddress,
        dexId: pair.dexId,
        priceUsd: pair.priceUsd,
        liquidityUsd: pair.liquidityUsd,
        volume24h: pair.volume.h24 ?? null,
        imageUrl: pair.imageUrl,
      }));
  });
}

export async function loadTokenSnapshot(mint: string): Promise<TokenSnapshot | null> {
  return withCache(`token:${mint}`, 15_000, async () => {
    const data = await fetchJson<DexTokenResponse>(
      `https://api.dexscreener.com/latest/dex/tokens/${encodeURIComponent(mint)}`,
    );
    const pairs = (data.pairs ?? [])
      .map(normalizePair)
      .filter((pair): pair is TokenPair => pair != null);
    return snapshotFromPairs(mint, pairs);
  });
}
