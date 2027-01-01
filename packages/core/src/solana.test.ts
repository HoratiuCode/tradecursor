import { describe, expect, it } from "vitest";
import { isSolanaAddress } from "./solana";

describe("isSolanaAddress", () => {
  it("accepts a known mint", () => {
    expect(isSolanaAddress("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263")).toBe(true);
  });

  it("rejects tickers and short strings", () => {
    expect(isSolanaAddress("BONK")).toBe(false);
    expect(isSolanaAddress("not a mint")).toBe(false);
  });
});
