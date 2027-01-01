import { describe, expect, it } from "vitest";
import { renderCandleChart } from "./chart";

describe("renderCandleChart", () => {
  it("returns a braille block of the requested size", () => {
    const lines = renderCandleChart(
      [
        { time: 1, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 },
        { time: 2, open: 1.5, high: 1.8, low: 1.1, close: 1.2, volume: 8 },
      ],
      { width: 20, height: 6 },
    );
    expect(lines).toHaveLength(6);
    expect(lines[0]).toHaveLength(20);
    expect(lines.join("")).toMatch(/[\u2800-\u28FF]/);
  });

  it("handles an empty series", () => {
    const lines = renderCandleChart([], { width: 12, height: 4 });
    expect(lines.some((line) => line.includes("no candles"))).toBe(true);
  });
});
