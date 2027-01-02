import { cookies } from "next/headers";
import { createSocialService, fileSocialStore } from "@tradecursor/core";

const COOKIE = "tc_trader";

export function socialService() {
  return createSocialService(fileSocialStore());
}

export async function traderIdFromCookie() {
  const jar = await cookies();
  const existing = jar.get(COOKIE)?.value;
  if (existing) return existing;
  const id = `local-${crypto.randomUUID()}`;
  jar.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}
