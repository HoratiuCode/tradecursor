import { afterEach, describe, expect, it } from "vitest";
import {
  SOCIAL_PROFILE_EVENT,
  loadSocialProfile,
  notifySocialProfileChanged,
  usesVerifiedPaperTrades,
} from "./social-profile";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("paper trade mode", () => {
  it("switches to verified server fills after opt-in", () => {
    expect(usesVerifiedPaperTrades(false)).toBe(false);
    expect(usesVerifiedPaperTrades(true)).toBe(true);
  });

  it("uses a profile-change event so the trade panel can refresh", () => {
    expect(SOCIAL_PROFILE_EVENT).toBe("tradecursor-social-profile");
  });

  it("shares one profile request across callers", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return new Response(JSON.stringify({ profile: { optedIn: true } }), {
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    if (typeof window === "undefined") {
      (globalThis as { window?: { dispatchEvent: (event: Event) => boolean } }).window = {
        dispatchEvent: () => true,
      };
    }
    notifySocialProfileChanged();
    await Promise.all([loadSocialProfile(), loadSocialProfile()]);
    expect(calls).toBe(1);
  });
});
