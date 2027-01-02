import { AVATAR_MAX_BYTES } from "@tradecursor/core/social/avatars";

/** Multipart framing sits above the file bytes, so Content-Length may exceed the file limit slightly. */
export const AVATAR_MULTIPART_OVERHEAD = 64 * 1024;

export function rejectOversizedUpload(input: { contentLength: string | null; fileSize?: number }) {
  if (input.fileSize != null && input.fileSize > AVATAR_MAX_BYTES) {
    throw new Error("Avatar must be an image under 2 MB.");
  }
  if (input.contentLength == null || input.contentLength.trim() === "") {
    throw new Error("Avatar upload must declare Content-Length.");
  }
  const length = Number(input.contentLength);
  if (!Number.isFinite(length) || length <= 0) {
    throw new Error("Avatar upload must declare Content-Length.");
  }
  if (length > AVATAR_MAX_BYTES + AVATAR_MULTIPART_OVERHEAD) {
    throw new Error("Avatar must be an image under 2 MB.");
  }
}

export function avatarVisibility(input: {
  optedIn: boolean;
  avatarKind: "preset" | "upload";
  owner: boolean;
}) {
  const privateUpload = !input.optedIn && input.avatarKind === "upload" && !input.owner;
  return {
    serveUpload: input.avatarKind === "upload" && (input.optedIn || input.owner),
    servePreset: input.avatarKind !== "upload" || privateUpload,
    cacheControl: input.optedIn && !input.owner ? "public, max-age=60" : "private, no-store",
    vary: "Cookie",
  };
}
