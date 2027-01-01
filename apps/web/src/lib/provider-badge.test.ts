import { describe, expect, it } from "vitest";
import { providerBadge } from "./provider-badge";

describe("providerBadge", () => {
  it("marks the active provider as connected", () => {
    expect(providerBadge({ id: "openai", available: true, active: "openai" })).toBe("connected");
  });

  it("marks an available CLI as detected", () => {
    expect(providerBadge({ id: "claude-cli", available: true, active: null })).toBe("detected");
  });

  it("asks for a key when an API provider is missing credentials", () => {
    expect(providerBadge({ id: "anthropic", available: false, active: null })).toBe("needs key");
  });

  it("marks a missing CLI as not available", () => {
    expect(providerBadge({ id: "codex-cli", available: false, active: null })).toBe("not available");
  });
});
