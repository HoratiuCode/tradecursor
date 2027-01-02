import sharp from "sharp";
import { AVATAR_MAX_BYTES, AVATAR_SIZE, detectImageType } from "@tradecursor/core";

export async function normalizeAvatarUpload(bytes: Uint8Array) {
  if (bytes.byteLength === 0 || bytes.byteLength > AVATAR_MAX_BYTES) {
    throw new Error("Avatar must be an image under 2 MB.");
  }
  if (!detectImageType(bytes)) {
    throw new Error("Avatar must be a JPEG, PNG, or WebP image.");
  }

  const output = await sharp(bytes, { failOn: "error" })
    .rotate()
    .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
    .webp({ quality: 86 })
    .toBuffer();

  return { mime: "image/webp" as const, bytes: new Uint8Array(output) };
}

export async function avatarPngDataUri(bytes: Uint8Array) {
  const png = await sharp(bytes).resize(128, 128, { fit: "cover" }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
