import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSocialService, fileSocialStore } from "@tradecursor/core";

const mePath = path.join(os.homedir(), ".tradecursor", "social-me.json");

export function localTraderId() {
  try {
    const parsed = JSON.parse(readFileSync(mePath, "utf8")) as { id?: string };
    if (parsed.id) return parsed.id;
  } catch {
    // Create a local id below.
  }
  const id = `cli-${Date.now().toString(16)}`;
  mkdirSync(path.dirname(mePath), { recursive: true });
  writeFileSync(mePath, JSON.stringify({ id }, null, 2));
  return id;
}

export function localSocial() {
  return createSocialService(fileSocialStore());
}
