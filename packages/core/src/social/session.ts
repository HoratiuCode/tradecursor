import { createHash, randomBytes } from "node:crypto";

export function newSessionToken() {
  return randomBytes(32).toString("hex");
}

export function newTraderId() {
  return `trader-${randomBytes(8).toString("hex")}`;
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Public profile ids and legacy cookies are not session credentials. */
export function isOpaqueSessionToken(token: string) {
  return /^[a-f0-9]{64}$/.test(token);
}
