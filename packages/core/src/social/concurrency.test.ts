import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSocialService } from "./service";
import { fileSocialStore } from "./store";
import type { PriceOracle } from "./types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

describe("social trade serialization", () => {
  it("keeps both fills when two paper buys overlap", async () => {
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), "tradecursor-social-")), "social.json");
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    const oracle: PriceOracle = async (mint) => {
      started += 1;
      if (started === 1) await gate;
      return { mint, symbol: "BONK", price: 1, source: "test-oracle", fetchedAt: Date.now() };
    };

    const first = createSocialService(fileSocialStore(file), oracle);
    const second = createSocialService(fileSocialStore(file), oracle);
    await first.ensureProfile("user-a");
    await first.updateProfile("user-a", { displayName: "Alpha", optedIn: true });
    await first.ensureProfile("user-b");
    await first.updateProfile("user-b", { displayName: "Bravo", optedIn: true });

    const tradeA = first.executeTrade("user-a", { mint: BONK, side: "buy", usd: 100 });
    const tradeB = second.executeTrade("user-b", { mint: BONK, side: "buy", usd: 200 });
    await new Promise((resolve) => setTimeout(resolve, 30));
    release?.();
    await Promise.all([tradeA, tradeB]);

    const db = await fileSocialStore(file).read();
    const userFills = db.fills.filter((fill) => fill.traderId === "user-a" || fill.traderId === "user-b");
    expect(userFills).toHaveLength(2);
    expect(db.books["user-a"]?.cashUsd).toBeCloseTo(9900);
    expect(db.books["user-b"]?.cashUsd).toBeCloseTo(9800);
  });
});
