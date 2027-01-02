import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { defaultAvatarId } from "./avatars";
import { withDemoTraders } from "./demo";
import type { SocialDatabase, SocialStore } from "./types";

const queues = new Map<string, Promise<unknown>>();

export function emptySocialDatabase(): SocialDatabase {
  return { profiles: [], fills: [], books: {}, sessions: {} };
}

function normalize(db: Partial<SocialDatabase> | null | undefined): SocialDatabase {
  const normalized = withDemoTraders({
    profiles: Array.isArray(db?.profiles) ? db.profiles : [],
    fills: Array.isArray(db?.fills) ? db.fills : [],
    books: db?.books && typeof db.books === "object" ? db.books : {},
    sessions: db?.sessions && typeof db.sessions === "object" ? db.sessions : {},
  });
  return {
    ...normalized,
    profiles: normalized.profiles.map((profile) => ({
      ...profile,
      avatarId: profile.avatarId || defaultAvatarId(profile.id),
      avatarKind: profile.avatarKind === "upload" ? "upload" : "preset",
      avatarUpdatedAt: profile.avatarUpdatedAt || profile.createdAt,
    })),
  };
}

function safeTraderFile(traderId: string) {
  if (!/^[A-Za-z0-9._-]+$/.test(traderId)) throw new Error("Invalid trader id.");
  return traderId;
}

function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) ?? Promise.resolve();
  const next = previous.then(task, task);
  queues.set(
    key,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}

function lockedStore(
  key: string,
  readDb: () => Promise<SocialDatabase>,
  writeDb: (db: SocialDatabase) => Promise<void>,
): Omit<SocialStore, "readAvatar" | "writeAvatar"> {
  return {
    read: readDb,
    write: writeDb,
    mutate(task) {
      return enqueue(key, async () => {
        const current = await readDb();
        const updated = await task(structuredClone(current));
        await writeDb(updated.db);
        return updated.result;
      });
    },
  };
}

export function memorySocialStore(initial: SocialDatabase = emptySocialDatabase()): SocialStore {
  let db = normalize(initial);
  const key = `memory-${Math.random().toString(16).slice(2)}`;
  const avatars = new Map<string, { mime: string; bytes: Uint8Array }>();
  const store = lockedStore(
    key,
    async () => structuredClone(db),
    async (next) => {
      db = structuredClone(next);
    },
  );
  return {
    ...store,
    async readAvatar(traderId) {
      return avatars.get(traderId) ?? null;
    },
    async writeAvatar(traderId, avatar) {
      avatars.set(traderId, { mime: avatar.mime, bytes: avatar.bytes });
    },
  };
}

export function socialStorePath() {
  return process.env.TRADECURSOR_SOCIAL_PATH || path.join(os.homedir(), ".tradecursor", "social.json");
}

export function fileSocialStore(filePath = socialStorePath()): SocialStore {
  async function readDb() {
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as SocialDatabase;
      const rawCount = Array.isArray(parsed.profiles) ? parsed.profiles.length : 0;
      const db = normalize(parsed);
      if (db.profiles.length !== rawCount) {
        mkdirSync(path.dirname(filePath), { recursive: true });
        writeFileSync(filePath, JSON.stringify(db, null, 2));
      }
      return db;
    } catch {
      const db = normalize(emptySocialDatabase());
      mkdirSync(path.dirname(filePath), { recursive: true });
      writeFileSync(filePath, JSON.stringify(db, null, 2));
      return db;
    }
  }

  const store = lockedStore(filePath, readDb, async (db) => {
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, JSON.stringify(db, null, 2));
  });
  const avatarDir = path.join(path.dirname(filePath), "avatars");
  return {
    ...store,
    async readAvatar(traderId) {
      const file = path.join(avatarDir, `${safeTraderFile(traderId)}.webp`);
      try {
        return { mime: "image/webp", bytes: new Uint8Array(readFileSync(file)) };
      } catch {
        return null;
      }
    },
    async writeAvatar(traderId, avatar) {
      mkdirSync(avatarDir, { recursive: true });
      writeFileSync(path.join(avatarDir, `${safeTraderFile(traderId)}.webp`), avatar.bytes);
    },
  };
}
