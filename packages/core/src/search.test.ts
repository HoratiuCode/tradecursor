import { describe, expect, it } from "vitest";
import { rankSearchHits } from "./search";
import type { SearchHit } from "./types";

function hit(partial: Partial<SearchHit> & Pick<SearchHit, "mint" | "symbol" | "name">): SearchHit {
  return {
    pairAddress: "",
    dexId: "raydium",
    priceUsd: 1,
    liquidityUsd: 0,
    volume24h: 0,
    ...partial,
  };
}

describe("rankSearchHits", () => {
  it("prefers the liquid verified WIF over a high-volume copycat", () => {
    const ranked = rankSearchHits("WIF", [
      hit({
        mint: "copy",
        symbol: "WIF",
        name: "Wallet Infection Formula",
        liquidityUsd: null,
        volume24h: 24_000,
      }),
      hit({
        mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
        symbol: "$WIF",
        name: "dogwifhat",
        liquidityUsd: 3_600_000,
        volume24h: 26_000,
        verified: true,
      }),
    ]);
    expect(ranked[0]?.mint).toBe("EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm");
  });
});
