import { defaultAvatarId } from "./avatars";
import { replayFills } from "./stats";
import type { SocialDatabase, SocialFill, SocialProfile } from "./types";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

type SeedFill = {
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  usd: number;
  price: number;
  agoMs: number;
};

const DEMO_TRADERS: Array<{ id: string; displayName: string; fills: SeedFill[] }> = [
  {
    id: "demo-tape-reader",
    displayName: "Demo · Tape Reader",
    fills: [
      { mint: BONK, symbol: "BONK", side: "buy", usd: 1800, price: 0.000018, agoMs: 12 * 86400000 },
      { mint: WIF, symbol: "WIF", side: "buy", usd: 1600, price: 1.15, agoMs: 9 * 86400000 },
      { mint: WIF, symbol: "WIF", side: "sell", usd: 900, price: 1.42, agoMs: 6 * 86400000 },
      { mint: JUP, symbol: "JUP", side: "buy", usd: 1200, price: 0.62, agoMs: 2 * 86400000 },
      { mint: BONK, symbol: "BONK", side: "buy", usd: 700, price: 0.00002, agoMs: 40 * 60000 },
    ],
  },
  {
    id: "demo-flow-desk",
    displayName: "Demo · Flow Desk",
    fills: [
      { mint: JUP, symbol: "JUP", side: "buy", usd: 2200, price: 0.71, agoMs: 8 * 86400000 },
      { mint: JUP, symbol: "JUP", side: "sell", usd: 800, price: 0.66, agoMs: 5 * 86400000 },
      { mint: BONK, symbol: "BONK", side: "buy", usd: 1400, price: 0.000021, agoMs: 20 * 3600000 },
      { mint: WIF, symbol: "WIF", side: "buy", usd: 1100, price: 1.28, agoMs: 25 * 60000 },
    ],
  },
  {
    id: "demo-quiet-book",
    displayName: "Demo · Quiet Book",
    fills: [
      { mint: WIF, symbol: "WIF", side: "buy", usd: 900, price: 1.05, agoMs: 15 * 86400000 },
      { mint: WIF, symbol: "WIF", side: "sell", usd: 980, price: 1.22, agoMs: 11 * 86400000 },
      { mint: BONK, symbol: "BONK", side: "buy", usd: 600, price: 0.000019, agoMs: 3 * 86400000 },
    ],
  },
  {
    id: "demo-late-entry",
    displayName: "Demo · Late Entry",
    fills: [
      { mint: BONK, symbol: "BONK", side: "buy", usd: 2500, price: 0.000024, agoMs: 30 * 3600000 },
      { mint: JUP, symbol: "JUP", side: "buy", usd: 800, price: 0.74, agoMs: 50 * 60000 },
      { mint: BONK, symbol: "BONK", side: "sell", usd: 400, price: 0.000022, agoMs: 18 * 60000 },
    ],
  },
  {
    id: "demo-range-fade",
    displayName: "Demo · Range Fade",
    fills: [
      { mint: JUP, symbol: "JUP", side: "buy", usd: 1500, price: 0.58, agoMs: 4 * 86400000 },
      { mint: WIF, symbol: "WIF", side: "buy", usd: 1300, price: 1.34, agoMs: 26 * 3600000 },
      { mint: WIF, symbol: "WIF", side: "sell", usd: 700, price: 1.21, agoMs: 8 * 3600000 },
      { mint: JUP, symbol: "JUP", side: "buy", usd: 500, price: 0.69, agoMs: 12 * 60000 },
    ],
  },
];

function toFill(traderId: string, seed: SeedFill, now: number, index: number): SocialFill {
  const ts = now - seed.agoMs;
  const qty = seed.side === "buy" ? seed.usd / seed.price : seed.usd / seed.price;
  return {
    id: `${traderId}-${index}`,
    traderId,
    mint: seed.mint,
    symbol: seed.symbol,
    side: seed.side,
    qty,
    price: seed.price,
    usd: seed.side === "buy" ? seed.usd : qty * seed.price,
    ts,
    priceSource: "demo-seed",
    priceFetchedAt: ts,
    verified: true,
  };
}

export function demoProfiles(now = Date.now()): SocialProfile[] {
  return DEMO_TRADERS.map((trader) => ({
    id: trader.id,
    displayName: trader.displayName,
    optedIn: true,
    isDemo: true,
    createdAt: now - 20 * 86400000,
    avatarId: defaultAvatarId(trader.id),
    avatarKind: "preset" as const,
    avatarUpdatedAt: now - 20 * 86400000,
  }));
}

export function withDemoTraders(db: SocialDatabase, now = Date.now()): SocialDatabase {
  const existing = new Set(db.profiles.map((profile) => profile.id));
  const profiles = [...db.profiles];
  const fills = [...db.fills];
  const books = { ...db.books };

  for (const trader of DEMO_TRADERS) {
    if (existing.has(trader.id)) continue;
    const traderFills = trader.fills.map((fill, index) => toFill(trader.id, fill, now, index));
    // Sell seeds are sized in USD at the sell price. Cap the sell to the replayed position.
    const normalized: SocialFill[] = [];
    for (const fill of traderFills) {
      if (fill.side === "buy") {
        normalized.push(fill);
        continue;
      }
      const book = replayFills(normalized);
      const position = book.positions.find((item) => item.mint === fill.mint);
      if (!position) continue;
      const qty = Math.min(fill.qty, position.qty);
      normalized.push({ ...fill, qty, usd: qty * fill.price });
    }
    profiles.push({
      id: trader.id,
      displayName: trader.displayName,
      optedIn: true,
      isDemo: true,
      createdAt: now - 20 * 86400000,
      avatarId: defaultAvatarId(trader.id),
      avatarKind: "preset",
      avatarUpdatedAt: now - 20 * 86400000,
    });
    fills.push(...normalized);
    books[trader.id] = replayFills(normalized);
  }

  return { profiles, fills, books, sessions: db.sessions ?? {} };
}
