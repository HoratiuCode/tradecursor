import { describe, expect, it } from "vitest";
import { parseGeckoCandles, parseJupiterCandles, parsePaprikaCandles, summarizeCandles } from "./ohlcv";

describe("parseGeckoCandles", () => {
  it("sorts newest-first payloads into ascending time", () => {
    const candles = parseGeckoCandles([
      [200, 2, 3, 1, 2.5, 10],
      [100, 1, 2, 0.5, 1.5, 8],
    ]);
    expect(candles.map((candle) => candle.time)).toEqual([100, 200]);
    expect(candles[1]?.close).toBe(2.5);
  });
});

describe("parseJupiterCandles", () => {
  it("sorts candles by time", () => {
    const candles = parseJupiterCandles({
      candles: [
        { time: 20, open: 2, high: 3, low: 1, close: 2.5, volume: 4 },
        { time: 10, open: 1, high: 2, low: 0.5, close: 1.5, volume: 3 },
      ],
    });
    expect(candles.map((candle) => candle.time)).toEqual([10, 20]);
  });
});

describe("parsePaprikaCandles", () => {
  it("converts ISO timestamps to unix seconds", () => {
    const candles = parsePaprikaCandles([
      {
        time_open: "2026-01-01T00:00:00Z",
        open: 1,
        high: 2,
        low: 0.5,
        close: 1.5,
        volume: 9,
      },
    ]);
    expect(candles[0]?.time).toBe(Date.parse("2026-01-01T00:00:00Z") / 1000);
  });
});

describe("summarizeCandles", () => {
  it("computes range and change", () => {
    const summary = summarizeCandles([
      { time: 1, open: 1, high: 1.2, low: 0.9, close: 1, volume: 5 },
      { time: 2, open: 1, high: 1.5, low: 1, close: 1.2, volume: 7 },
    ]);
    expect(summary.high).toBe(1.5);
    expect(summary.low).toBe(0.9);
    expect(summary.changePct).toBeCloseTo(20);
    expect(summary.volume).toBe(12);
  });
});
