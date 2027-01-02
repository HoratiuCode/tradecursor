import { describe, expect, it } from "vitest";
import { memorySocialStore } from "./store";
import { createSocialService } from "./service";
import type { PriceOracle } from "./types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

const oracle: PriceOracle = async (mint) => ({
  mint,
  symbol: "BONK",
  price: 0.5,
  source: "test-oracle",
  fetchedAt: 123,
});

describe("social service", () => {
  it("records the oracle price and ignores a client price", async () => {
    const service = createSocialService(memorySocialStore(), oracle);
    await service.ensureProfile("user-1");
    await service.updateProfile("user-1", { displayName: "Paper Fox", optedIn: true });
    const result = await service.executeTrade("user-1", {
      mint: BONK,
      side: "buy",
      usd: 100,
      price: 0.0000001,
    });
    expect(result.fill.price).toBe(0.5);
    expect(result.fill.priceSource).toBe("test-oracle");
    expect(result.fill.verified).toBe(true);
    expect(result.book.positions[0]?.avgPrice).toBe(0.5);
  });

  it("keeps traders off the leaderboard until they opt in", async () => {
    const service = createSocialService(memorySocialStore(), oracle);
    await service.ensureProfile("user-2");
    await service.updateProfile("user-2", { displayName: "Hidden", optedIn: false });
    const board = await service.leaderboard("all", "pnl");
    expect(board.rows.some((row) => row.traderId === "user-2")).toBe(false);
    expect(board.rows.every((row) => row.isDemo)).toBe(true);
    expect(board.rows.every((row) => row.displayName.startsWith("Demo · "))).toBe(true);
  });

  it("copies a radar buy at the current oracle price", async () => {
    const service = createSocialService(memorySocialStore(), oracle);
    const radar = await service.radar();
    const buy = radar.trades.find((trade) => trade.side === "buy");
    expect(buy).toBeTruthy();
    await service.ensureProfile("user-3");
    await service.updateProfile("user-3", { displayName: "Copier", optedIn: true });
    const copied = await service.copyTrade("user-3", buy!.id);
    expect(copied.fill.price).toBe(0.5);
    expect(copied.fill.mint).toBe(buy!.mint);
  });
});
