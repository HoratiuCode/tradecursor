import { describe, expect, it } from "vitest";
import { selectAgents } from "./router";

describe("selectAgents", () => {
  it("routes safety questions to the safety agent", () => {
    expect(selectAgents("Is this token safe?")).toEqual(["safety"]);
  });

  it("routes tape questions to the market agent", () => {
    expect(selectAgents("Summarize price and volume")).toEqual(["market"]);
  });

  it("routes trade plans to the strategy agent", () => {
    expect(selectAgents("Give me a paper-trade plan")).toEqual(["strategy"]);
  });

  it("runs every agent for an open-ended analysis", () => {
    expect(selectAgents("What do you think?")).toEqual(["safety", "market", "strategy"]);
  });
});
