import { describe, expect, it } from "vitest";
import { buyPaper, emptyBook, markToMarket, sellPaper } from "./paper";

describe("paper trading", () => {
  it("opens a position and reduces cash", () => {
    const next = buyPaper(emptyBook(), {
      mint: "mint",
      symbol: "TEST",
      usd: 1000,
      price: 2,
      ts: 1,
    });
    expect(next.cashUsd).toBe(9000);
    expect(next.positions[0]?.qty).toBe(500);
    expect(next.positions[0]?.avgPrice).toBe(2);
  });

  it("averages into an existing position", () => {
    const first = buyPaper(emptyBook(), {
      mint: "mint",
      symbol: "TEST",
      usd: 100,
      price: 2,
      ts: 1,
    });
    const second = buyPaper(first, {
      mint: "mint",
      symbol: "TEST",
      usd: 100,
      price: 4,
      ts: 2,
    });
    expect(second.positions[0]?.qty).toBe(75);
    expect(second.positions[0]?.avgPrice).toBeCloseTo(8 / 3);
  });

  it("realizes a sale back into cash", () => {
    const opened = buyPaper(emptyBook(), {
      mint: "mint",
      symbol: "TEST",
      usd: 100,
      price: 2,
      ts: 1,
    });
    const closed = sellPaper(opened, { mint: "mint", qty: 50, price: 3, ts: 2 });
    expect(closed.positions).toHaveLength(0);
    expect(closed.cashUsd).toBe(10050);
  });

  it("marks unrealized pnl from the live price", () => {
    const opened = buyPaper(emptyBook(), {
      mint: "mint",
      symbol: "TEST",
      usd: 100,
      price: 2,
      ts: 1,
    });
    const marks = markToMarket(opened, { mint: 3 });
    expect(marks.unrealized).toBe(50);
    expect(marks.equity).toBe(10050);
  });
});
