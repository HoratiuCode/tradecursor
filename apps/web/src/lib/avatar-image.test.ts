import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { normalizeAvatarUpload } from "./avatar-image";

describe("normalizeAvatarUpload", () => {
  it("crops to a square and strips metadata", async () => {
    const input = await sharp({
      create: { width: 80, height: 40, channels: 3, background: "#8aa4ff" },
    })
      .jpeg()
      .withMetadata({ orientation: 1 })
      .toBuffer();

    const output = await normalizeAvatarUpload(new Uint8Array(input));
    const meta = await sharp(output.bytes).metadata();
    expect(output.mime).toBe("image/webp");
    expect(meta.width).toBe(256);
    expect(meta.height).toBe(256);
    expect(meta.exif).toBeUndefined();
  });

  it("rejects a non-image upload", async () => {
    await expect(normalizeAvatarUpload(new TextEncoder().encode("hello"))).rejects.toThrow(
      "JPEG, PNG, or WebP",
    );
  });
});
