import { loadTokenSnapshot } from "../dexscreener";
import { emptyBook } from "../paper";
import { isSolanaAddress } from "../solana";
import { defaultAvatarId, isPresetAvatarId, renderPresetAvatar } from "./avatars";
import { hashSessionToken, isOpaqueSessionToken } from "./session";
import { rankTraders, replayFills, scoreTrader } from "./stats";
import type {
  LeaderboardSort,
  LeaderboardWindow,
  MarketQuote,
  PriceOracle,
  RadarTrade,
  SocialDatabase,
  SocialFill,
  SocialProfile,
  SocialStore,
  TopBoughtToken,
  TraderProfileView,
} from "./types";
import { SOCIAL_DISCLAIMER, SOCIAL_STARTING_CASH } from "./types";

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,23}$/;

export async function dexscreenerOracle(mint: string): Promise<MarketQuote> {
  const snapshot = await loadTokenSnapshot(mint);
  const price = snapshot?.pair.priceUsd;
  if (!snapshot || price == null || !Number.isFinite(price) || price <= 0) {
    throw new Error("Market price is unavailable.");
  }
  return {
    mint,
    symbol: snapshot.symbol,
    price,
    source: "dexscreener",
    fetchedAt: Date.now(),
  };
}

function fillId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function publicProfiles(db: SocialDatabase) {
  return db.profiles.filter((profile) => profile.optedIn && profile.displayName.trim().length > 0);
}

async function marksForFills(fills: SocialFill[], oracle: PriceOracle) {
  const mints = [...new Set(fills.map((fill) => fill.mint))];
  const marks: Record<string, number> = {};
  await Promise.all(
    mints.map(async (mint) => {
      try {
        const quote = await oracle(mint);
        marks[mint] = quote.price;
      } catch {
        const last = fills.filter((fill) => fill.mint === mint).sort((a, b) => b.ts - a.ts)[0];
        if (last) marks[mint] = last.price;
      }
    }),
  );
  return marks;
}

export function createSocialService(store: SocialStore, oracle: PriceOracle = dexscreenerOracle) {
  async function load() {
    return store.read();
  }

  function ensureProfileIn(db: SocialDatabase, id: string): SocialProfile {
    const existing = db.profiles.find((profile) => profile.id === id);
    if (existing) return existing;
    const profile: SocialProfile = {
      id,
      displayName: "",
      optedIn: false,
      isDemo: false,
      createdAt: Date.now(),
      avatarId: defaultAvatarId(id),
      avatarKind: "preset",
      avatarUpdatedAt: Date.now(),
    };
    db.profiles.push(profile);
    db.books[id] = emptyBook();
    db.books[id].cashUsd = SOCIAL_STARTING_CASH;
    return profile;
  }

  async function executeTradeIn(
    db: SocialDatabase,
    traderId: string,
    input: { mint: string; side: "buy" | "sell"; usd?: number; qty?: number; price?: unknown },
  ) {
      // Client-submitted prices are discarded. The oracle price is the fill price.
      void input.price;
      if (!isSolanaAddress(input.mint)) throw new Error("Provide a valid Solana mint.");
      const profile = db.profiles.find((item) => item.id === traderId);
      if (!profile || profile.isDemo) throw new Error("Profile not found.");
      if (!profile.optedIn) throw new Error("Opt in with a display name before leaderboard trades.");

      const quote = await oracle(input.mint);
      const book = db.books[traderId] ?? { ...emptyBook(), cashUsd: SOCIAL_STARTING_CASH };
      let fill: SocialFill;

      if (input.side === "buy") {
        const usd = Number(input.usd);
        if (!Number.isFinite(usd) || usd <= 0) throw new Error("Enter a USD amount greater than 0.");
        if (usd > book.cashUsd + 1e-9) throw new Error("Not enough paper cash.");
        const qty = usd / quote.price;
        fill = {
          id: fillId(),
          traderId,
          mint: input.mint,
          symbol: quote.symbol,
          side: "buy",
          qty,
          price: quote.price,
          usd,
          ts: Date.now(),
          priceSource: quote.source,
          priceFetchedAt: quote.fetchedAt,
          verified: true,
        };
      } else {
        const position = book.positions.find((item) => item.mint === input.mint);
        if (!position) throw new Error("No paper position for this token.");
        const qty = input.qty == null ? position.qty : Number(input.qty);
        if (!Number.isFinite(qty) || qty <= 0) throw new Error("Enter a token quantity greater than 0.");
        if (qty > position.qty + 1e-12) throw new Error("Sell quantity exceeds the paper position.");
        fill = {
          id: fillId(),
          traderId,
          mint: input.mint,
          symbol: position.symbol,
          side: "sell",
          qty,
          price: quote.price,
          usd: qty * quote.price,
          ts: Date.now(),
          priceSource: quote.source,
          priceFetchedAt: quote.fetchedAt,
          verified: true,
        };
      }

      const fills = [...db.fills, fill];
      db.fills = fills;
      db.books[traderId] = replayFills(fills.filter((item) => item.traderId === traderId));
      return { fill, book: db.books[traderId], quote };
  }

  return {
    async ensureProfile(id: string): Promise<SocialProfile> {
      return store.mutate(async (db) => {
        const profile = ensureProfileIn(db, id);
        return { db, result: profile };
      });
    },

    async traderIdForSession(token: string): Promise<string | null> {
      if (!isOpaqueSessionToken(token)) return null;
      const db = await load();
      return db.sessions[hashSessionToken(token)] ?? null;
    },

    async bindSession(token: string, traderId: string) {
      if (!isOpaqueSessionToken(token)) throw new Error("Session token is invalid.");
      return store.mutate(async (db) => {
        ensureProfileIn(db, traderId);
        db.sessions[hashSessionToken(token)] = traderId;
        return { db, result: traderId };
      });
    },

    async setPresetAvatar(traderId: string, avatarId: string) {
      if (!isPresetAvatarId(avatarId)) throw new Error("Unknown avatar.");
      return store.mutate(async (db) => {
        const profile = db.profiles.find((item) => item.id === traderId);
        if (!profile || profile.isDemo) throw new Error("Profile not found.");
        profile.avatarId = avatarId;
        profile.avatarKind = "preset";
        profile.avatarUpdatedAt = Date.now();
        return { db, result: profile };
      });
    },

    async markUploadedAvatar(traderId: string) {
      return store.mutate(async (db) => {
        const profile = db.profiles.find((item) => item.id === traderId);
        if (!profile || profile.isDemo) throw new Error("Profile not found.");
        profile.avatarKind = "upload";
        profile.avatarUpdatedAt = Date.now();
        return { db, result: profile };
      });
    },

    async getProfile(id: string) {
      const db = await load();
      return db.profiles.find((item) => item.id === id) ?? null;
    },

    async avatarFor(traderId: string) {
      const db = await load();
      const profile = db.profiles.find((item) => item.id === traderId);
      if (!profile) return null;
      if (profile.avatarKind === "upload") {
        const uploaded = await store.readAvatar(traderId);
        if (uploaded) return uploaded;
      }
      return {
        mime: "image/svg+xml",
        bytes: new TextEncoder().encode(renderPresetAvatar(profile.avatarId || defaultAvatarId(traderId))),
      };
    },

    async updateProfile(id: string, input: { displayName: string; optedIn: boolean }) {
      const displayName = input.displayName.trim();
      if (input.optedIn && !NAME_PATTERN.test(displayName)) {
        throw new Error("Display name must be 2-24 letters, numbers, spaces, dots, or dashes.");
      }
      if (displayName.toLowerCase().startsWith("demo")) {
        throw new Error("Display names cannot start with Demo.");
      }
      return store.mutate(async (db) => {
        const profile = db.profiles.find((item) => item.id === id);
        if (!profile || profile.isDemo) throw new Error("Profile not found.");
        profile.displayName = displayName;
        profile.optedIn = input.optedIn;
        if (!db.books[id]) {
          db.books[id] = emptyBook();
          db.books[id].cashUsd = SOCIAL_STARTING_CASH;
        }
        return { db, result: profile };
      });
    },

    async executeTrade(
      traderId: string,
      input: { mint: string; side: "buy" | "sell"; usd?: number; qty?: number; price?: unknown },
    ) {
      return store.mutate(async (db) => {
        const result = await executeTradeIn(db, traderId, input);
        return { db, result };
      });
    },

    async copyTrade(traderId: string, radarFillId: string) {
      return store.mutate(async (db) => {
        const source = db.fills.find((fill) => fill.id === radarFillId);
        if (!source) throw new Error("That radar trade is no longer available.");
        const sourceProfile = db.profiles.find((profile) => profile.id === source.traderId);
        if (!sourceProfile?.optedIn) throw new Error("That trader is not public.");
        const result =
          source.side === "buy"
            ? await executeTradeIn(db, traderId, {
                mint: source.mint,
                side: "buy",
                usd: Math.min(source.usd, 2500),
              })
            : await executeTradeIn(db, traderId, { mint: source.mint, side: "sell" });
        return { db, result };
      });
    },

    async leaderboard(window: LeaderboardWindow, sort: LeaderboardSort, now = Date.now()) {
      const db = await load();
      const profiles = publicProfiles(db);
      const fills = db.fills.filter((fill) => profiles.some((profile) => profile.id === fill.traderId));
      const marks = await marksForFills(fills, oracle);
      const rows = profiles.map((profile) =>
        scoreTrader({ profile, fills, liveMarks: marks, window, now }),
      );
      return {
        window,
        sort,
        rows: rankTraders(rows, sort),
        demoNotice: "Rows marked Demo are example traders, not real users.",
        disclaimer: SOCIAL_DISCLAIMER,
      };
    },

    async radar(now = Date.now()) {
      const board = await this.leaderboard("all", "pnl", now);
      const topIds = new Set(board.rows.slice(0, 20).map((row) => row.traderId));
      const db = await load();
      const names = new Map(db.profiles.map((profile) => [profile.id, profile]));
      const trades: RadarTrade[] = db.fills
        .filter((fill) => topIds.has(fill.traderId))
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 30)
        .map((fill) => {
          const profile = names.get(fill.traderId);
          return {
            id: fill.id,
            traderId: fill.traderId,
            displayName: profile?.displayName ?? "Unknown",
            isDemo: Boolean(profile?.isDemo),
            avatarUpdatedAt: profile?.avatarUpdatedAt ?? 0,
            mint: fill.mint,
            symbol: fill.symbol,
            side: fill.side,
            usd: fill.usd,
            price: fill.price,
            ts: fill.ts,
          };
        });

      const hourAgo = now - 60 * 60 * 1000;
      const bought = new Map<string, TopBoughtToken>();
      for (const fill of db.fills) {
        if (!topIds.has(fill.traderId) || fill.side !== "buy" || fill.ts < hourAgo) continue;
        const current = bought.get(fill.mint) ?? {
          mint: fill.mint,
          symbol: fill.symbol,
          buyUsd: 0,
          buyers: 0,
        };
        current.buyUsd += fill.usd;
        bought.set(fill.mint, current);
      }
      const buyerSets = new Map<string, Set<string>>();
      for (const fill of db.fills) {
        if (!topIds.has(fill.traderId) || fill.side !== "buy" || fill.ts < hourAgo) continue;
        const set = buyerSets.get(fill.mint) ?? new Set<string>();
        set.add(fill.traderId);
        buyerSets.set(fill.mint, set);
      }
      const topBought = [...bought.values()]
        .map((item) => ({ ...item, buyers: buyerSets.get(item.mint)?.size ?? 0 }))
        .sort((a, b) => b.buyUsd - a.buyUsd)
        .slice(0, 8);

      return {
        trades,
        topBought,
        demoNotice: "Demo traders are examples, not real users.",
        disclaimer: SOCIAL_DISCLAIMER,
      };
    },

    async profile(id: string, now = Date.now()): Promise<TraderProfileView> {
      const db = await load();
      const profile = db.profiles.find((item) => item.id === id);
      if (!profile || !profile.optedIn) throw new Error("This trader is not public.");
      const fills = db.fills.filter((fill) => fill.traderId === id).sort((a, b) => b.ts - a.ts);
      const marks = await marksForFills(fills, oracle);
      return {
        profile,
        stats: scoreTrader({ profile, fills, liveMarks: marks, window: "all", now }),
        fills,
        book: db.books[id] ?? replayFills(fills),
        disclaimer: SOCIAL_DISCLAIMER,
      };
    },
  };
}

export type SocialService = ReturnType<typeof createSocialService>;
