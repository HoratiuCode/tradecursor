import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { withDemoTraders } from "./demo";
import type { SocialDatabase, SocialStore } from "./types";

export function emptySocialDatabase(): SocialDatabase {
  return { profiles: [], fills: [], books: {} };
}

export function memorySocialStore(initial: SocialDatabase = emptySocialDatabase()): SocialStore {
  let db = withDemoTraders(initial);
  return {
    async read() {
      return db;
    },
    async write(next) {
      db = next;
    },
  };
}

export function socialStorePath() {
  return process.env.TRADECURSOR_SOCIAL_PATH || path.join(os.homedir(), ".tradecursor", "social.json");
}

export function fileSocialStore(filePath = socialStorePath()): SocialStore {
  return {
    async read() {
      try {
        const parsed = JSON.parse(readFileSync(filePath, "utf8")) as SocialDatabase;
        const raw = {
          profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
          fills: Array.isArray(parsed.fills) ? parsed.fills : [],
          books: parsed.books && typeof parsed.books === "object" ? parsed.books : {},
        };
        const db = withDemoTraders(raw);
        if (db.profiles.length !== raw.profiles.length) {
          mkdirSync(path.dirname(filePath), { recursive: true });
          writeFileSync(filePath, JSON.stringify(db, null, 2));
        }
        return db;
      } catch {
        const db = withDemoTraders(emptySocialDatabase());
        mkdirSync(path.dirname(filePath), { recursive: true });
        writeFileSync(filePath, JSON.stringify(db, null, 2));
        return db;
      }
    },
    async write(db) {
      mkdirSync(path.dirname(filePath), { recursive: true });
      writeFileSync(filePath, JSON.stringify(db, null, 2));
    },
  };
}
