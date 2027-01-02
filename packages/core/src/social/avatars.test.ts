import { describe, expect, it } from "vitest";
import {
  PRESET_AVATAR_IDS,
  defaultAvatarId,
  detectImageType,
  renderPresetAvatar,
} from "./avatars";
import { createSocialService } from "./service";
import { memorySocialStore } from "./store";

describe("avatars", () => {
  it("assigns the same preset avatar for the same trader id", () => {
    expect(PRESET_AVATAR_IDS).toHaveLength(20);
    expect(defaultAvatarId("trader-abc")).toBe(defaultAvatarId("trader-abc"));
    expect(renderPresetAvatar(defaultAvatarId("trader-abc"))).toContain("<svg");
  });

  it("gives a new profile a deterministic preset avatar", async () => {
    const service = createSocialService(memorySocialStore());
    const profile = await service.ensureProfile("trader-new");
    expect(profile.avatarKind).toBe("preset");
    expect(profile.avatarId).toBe(defaultAvatarId("trader-new"));
  });

  it("lets the owner pick another preset and rejects unknown ids", async () => {
    const service = createSocialService(memorySocialStore());
    await service.ensureProfile("trader-pick");
    const updated = await service.setPresetAvatar("trader-pick", "avatar-07");
    expect(updated.avatarId).toBe("avatar-07");
    await expect(service.setPresetAvatar("trader-pick", "avatar-99")).rejects.toThrow("Unknown avatar");
  });

  it("accepts jpeg, png, and webp magic bytes only", () => {
    expect(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]))).toBe("image/jpeg");
    expect(detectImageType(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe("image/png");
    expect(detectImageType(new TextEncoder().encode("not-an-image"))).toBeNull();
  });
});
