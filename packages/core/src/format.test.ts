import { describe, expect, it } from "vitest";
import { formatAge, formatCompactUsd, formatPct, formatUsd, pricePrecision } from "./format";

describe("formatUsd", () => {
  it("formats large prices as currency", () => {
    expect(formatUsd(12.5)).toBe("$12.50");
  });

  it("keeps extra precision for tiny token prices", () => {
    expect(formatUsd(0.00000193)).toBe("$0.00000193");
  });

  it("returns an em dash for missing values", () => {
    expect(formatUsd(null)).toBe("—");
  });
});

describe("formatCompactUsd", () => {
  it("compacts millions", () => {
    expect(formatCompactUsd(1_250_000)).toBe("$1.25M");
  });
});

describe("formatPct", () => {
  it("adds a plus sign for gains", () => {
    expect(formatPct(2.5)).toBe("+2.50%");
  });
});

describe("formatAge", () => {
  it("renders hours for recent pairs", () => {
    const now = Date.parse("2026-01-02T00:00:00Z");
    expect(formatAge(now - 5 * 60 * 60 * 1000, now)).toBe("5h");
  });
});

describe("pricePrecision", () => {
  it("uses more decimals for micro prices", () => {
    expect(pricePrecision(0.0000019)).toBe(10);
  });
});
