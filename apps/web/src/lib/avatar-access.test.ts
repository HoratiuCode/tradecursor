import { describe, expect, it } from "vitest";
import { avatarVisibility, rejectOversizedUpload } from "./avatar-access";

describe("avatarVisibility", () => {
  it("hides an opted-out trader's upload from everyone except the owner", () => {
    expect(
      avatarVisibility({ optedIn: false, avatarKind: "upload", owner: false }),
    ).toMatchObject({ serveUpload: false, servePreset: true, cacheControl: "private, no-store" });
    expect(
      avatarVisibility({ optedIn: false, avatarKind: "upload", owner: true }),
    ).toMatchObject({ serveUpload: true, servePreset: false, cacheControl: "private, no-store", vary: "Cookie" });
  });

  it("keeps a public trader's upload visible", () => {
    expect(
      avatarVisibility({ optedIn: true, avatarKind: "upload", owner: false }),
    ).toMatchObject({ serveUpload: true, cacheControl: "public, max-age=60" });
  });
});

describe("rejectOversizedUpload", () => {
  it("rejects a declared body or file larger than 2 MB before buffering", () => {
    expect(() => rejectOversizedUpload({ contentLength: String(3_000_000) })).toThrow("2 MB");
    expect(() => rejectOversizedUpload({ contentLength: "1000", fileSize: 2_000_001 })).toThrow("2 MB");
  });

  it("rejects an upload with no Content-Length", () => {
    expect(() => rejectOversizedUpload({ contentLength: null })).toThrow("Content-Length");
  });

  it("allows a 2 MB file plus multipart overhead", () => {
    expect(() => rejectOversizedUpload({ contentLength: "2001000", fileSize: 2_000_000 })).not.toThrow();
  });
});
