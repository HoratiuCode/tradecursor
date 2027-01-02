import { describe, expect, it } from "vitest";
import { rankTraders, scoreTrader } from "./stats";
import type { SocialFill, SocialProfile } from "./types";

const profile: SocialProfile = {
  id: "t1",
  displayName: "Local",
  optedIn: true,
  isDemo: false,
  createdAt: 0,
  avatarId: "avatar-01",
  avatarKind: "preset",
  avatarUpdatedAt: 0,
};

function fill(partial: Partial<SocialFill> & Pick<SocialFill, "side" | "price" | "usd" | "ts">): SocialFill {
  const qty = partial.usd / partial.price;
  return {
    id: partial.id ?? `${partial.ts}`,
    traderId: "t1",
    mint: partial.mint ?? "mint",
    symbol: partial.symbol ?? "TOK",
    side: partial.side,
    qty,
    price: partial.price,
    usd: partial.usd,
    ts: partial.ts,
    priceSource: "test",
    priceFetchedAt: partial.ts,
    verified: true,
  };
}

describe("scoreTrader", () => {
  it("computes all-time pnl from verified fills and the live mark", () => {
    const now = 1_000_000;
    const stats = scoreTrader({
      profile,
      fills: [fill({ side: "buy", price: 2, usd: 1000, ts: 10 })],
      liveMarks: { mint: 3 },
      window: "all",
      now,
    });
    // Bought 500 tokens for $1000. Marked at $3, equity is 9000 cash + 1500 = 10500.
    expect(stats.equity).toBeCloseTo(10500);
    expect(stats.pnlPct).toBeCloseTo(5);
    expect(stats.trades).toBe(1);
  });

  it("counts a winning close in win rate", () => {
    const stats = scoreTrader({
      profile,
      fills: [
        fill({ id: "b", side: "buy", price: 2, usd: 1000, ts: 10 }),
        fill({ id: "s", side: "sell", price: 3, usd: 1500, ts: 20 }),
      ],
      liveMarks: {},
      window: "all",
      now: 30,
    });
    expect(stats.winRate).toBeCloseTo(100);
    expect(stats.closedTrades).toBe(1);
    expect(stats.bestTrade?.pnlUsd).toBeCloseTo(500);
  });

  it("limits trade counts to the selected window", () => {
    const now = 10 * 24 * 60 * 60 * 1000;
    const stats = scoreTrader({
      profile,
      fills: [
        fill({ id: "old", side: "buy", price: 1, usd: 100, ts: now - 8 * 24 * 60 * 60 * 1000 }),
        fill({ id: "new", side: "buy", price: 1, usd: 100, ts: now - 60 * 60 * 1000 }),
      ],
      liveMarks: { mint: 1 },
      window: "24h",
      now,
    });
    expect(stats.trades).toBe(1);
  });
});

describe("rankTraders", () => {
  it("ranks by pnl percent", () => {
    const ranked = rankTraders(
      [
        { traderId: "a", displayName: "A", isDemo: true, avatarId: "avatar-01", avatarKind: "preset", avatarUpdatedAt: 0, pnlPct: 1, winRate: 10, trades: 9, closedTrades: 1, equity: 1, bestTrade: null },
        { traderId: "b", displayName: "B", isDemo: false, avatarId: "avatar-02", avatarKind: "preset", avatarUpdatedAt: 0, pnlPct: 4, winRate: 10, trades: 1, closedTrades: 1, equity: 1, bestTrade: null },
      ],
      "pnl",
    );
    expect(ranked[0]?.traderId).toBe("b");
    expect(ranked[0]?.rank).toBe(1);
  });
});
