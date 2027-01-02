import { describe, expect, it } from "vitest";
import { createSocialService } from "./service";
import { hashSessionToken, isOpaqueSessionToken, newSessionToken, newTraderId } from "./session";
import { memorySocialStore } from "./store";

describe("social sessions", () => {
  it("does not treat a public trader id as a session credential", async () => {
    const service = createSocialService(memorySocialStore());
    const traderId = newTraderId();
    await service.ensureProfile(traderId);
    expect(isOpaqueSessionToken(traderId)).toBe(false);
    expect(await service.traderIdForSession(traderId)).toBeNull();
    expect(await service.traderIdForSession("demo-tape-reader")).toBeNull();
  });

  it("maps an opaque session token to the trader and stores only the hash", async () => {
    const store = memorySocialStore();
    const service = createSocialService(store);
    const token = newSessionToken();
    const traderId = newTraderId();
    await service.bindSession(token, traderId);
    expect(await service.traderIdForSession(token)).toBe(traderId);
    const db = await store.read();
    expect(db.sessions[hashSessionToken(token)]).toBe(traderId);
    expect(JSON.stringify(db)).not.toContain(token);
  });
});
