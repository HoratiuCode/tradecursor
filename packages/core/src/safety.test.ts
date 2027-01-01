import { describe, expect, it } from "vitest";
import { buildSafetyFlags } from "./safety";

describe("buildSafetyFlags", () => {
  it("flags active mint and freeze authorities as danger", () => {
    const flags = buildSafetyFlags({
      mint: "mint",
      mintAuthority: "Auth111",
      freezeAuthority: "Auth222",
      mintAuthorityRenounced: false,
      freezeAuthorityRenounced: false,
      supply: "1000",
      decimals: 6,
      topHolders: [],
      top10Pct: 62,
      holderSource: "rpc",
      lp: { dexId: "raydium", pairAddress: "pool", liquidityUsd: 4000, labels: [] },
      notes: [],
    });
    expect(flags.some((flag) => flag.title.includes("Mint authority") && flag.level === "danger")).toBe(
      true,
    );
    expect(flags.some((flag) => flag.title.includes("Freeze authority") && flag.level === "danger")).toBe(
      true,
    );
    expect(flags.some((flag) => flag.level === "danger" && flag.title.includes("majority"))).toBe(true);
    expect(flags.some((flag) => flag.title.includes("thin liquidity"))).toBe(true);
  });
});
