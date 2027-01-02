import { cookies } from "next/headers";
import {
  createSocialService,
  fileSocialStore,
  newSessionToken,
  newTraderId,
} from "@tradecursor/core";

const SESSION_COOKIE = "tc_session";
const LEGACY_COOKIE = "tc_trader";

export const socialStore = fileSocialStore();

export function socialService() {
  return createSocialService(socialStore);
}

export async function viewerTraderId() {
  const jar = await cookies();
  const existing = jar.get(SESSION_COOKIE)?.value ?? "";
  if (!existing) return null;
  return socialService().traderIdForSession(existing);
}

export async function traderIdFromSession() {
  const jar = await cookies();
  const service = socialService();
  const existing = jar.get(SESSION_COOKIE)?.value ?? "";
  const mapped = existing ? await service.traderIdForSession(existing) : null;
  if (mapped) return mapped;

  const token = newSessionToken();
  const traderId = newTraderId();
  await service.bindSession(token, traderId);
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  jar.set(LEGACY_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return traderId;
}
