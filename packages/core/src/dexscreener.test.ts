import { describe, expect, it } from "vitest";
import { pickBestPair } from "./dexscreener";
import type { TokenPair } from "./types";

function pair(partial: Partial<TokenPair> & Pick<TokenPair, "pairAddress" | "liquidityUsd">): TokenPair {
  return {
    chainId: "solana",
    dexId: "raydium",
    url: "https://dexscreener.com",
    labels: [],
    baseToken: { address: "mint", name: "Test", symbol: "TEST" },
    quoteToken: { address: "sol", name: "SOL", symbol: "SOL" },
    priceUsd: 1,
    priceNative: 1,
    marketCap: 1,
    fdv: 1,
    volume: {},
    txns: {},
    priceChange: {},
    pairCreatedAt: 1,
    ...partial,
  };
}

describe("pickBestPair", () => {
  it("prefers the mint as base token, then liquidity", () => {
    const best = pickBestPair(
      [
        pair({
          pairAddress: "quote-side",
          liquidityUsd: 9_000_000,
          baseToken: { address: "sol", name: "SOL", symbol: "SOL" },
          quoteToken: { address: "mint", name: "Test", symbol: "TEST" },
        }),
        pair({ pairAddress: "thin", liquidityUsd: 10 }),
        pair({ pairAddress: "deep", liquidityUsd: 500_000 }),
      ],
      "mint",
    );
    expect(best?.pairAddress).toBe("deep");
  });
});
