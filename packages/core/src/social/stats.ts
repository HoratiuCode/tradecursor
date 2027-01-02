import { emptyBook, markToMarket } from "../paper";
import type { PaperBook } from "../types";
import type { LeaderboardWindow, SocialFill, SocialProfile, TraderStats } from "./types";
import { SOCIAL_STARTING_CASH } from "./types";

export function windowStart(window: LeaderboardWindow, now: number): number {
  if (window === "24h") return now - 24 * 60 * 60 * 1000;
  if (window === "7d") return now - 7 * 24 * 60 * 60 * 1000;
  return 0;
}

export function replayFills(fills: SocialFill[], until = Number.POSITIVE_INFINITY): PaperBook {
  const ordered = fills
    .filter((fill) => fill.ts <= until)
    .slice()
    .sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));

  let book = emptyBook();
  book = { ...book, cashUsd: SOCIAL_STARTING_CASH };

  for (const fill of ordered) {
    if (fill.side === "buy") {
      const existing = book.positions.find((position) => position.mint === fill.mint);
      const positions = existing
        ? book.positions.map((position) => {
            if (position.mint !== fill.mint) return position;
            const qty = position.qty + fill.qty;
            const avgPrice = (position.avgPrice * position.qty + fill.price * fill.qty) / qty;
            return { ...position, qty, avgPrice };
          })
        : [
            ...book.positions,
            {
              mint: fill.mint,
              symbol: fill.symbol,
              qty: fill.qty,
              avgPrice: fill.price,
              openedAt: fill.ts,
            },
          ];
      book = {
        cashUsd: book.cashUsd - fill.usd,
        positions,
        fills: book.fills,
      };
      continue;
    }

    const existing = book.positions.find((position) => position.mint === fill.mint);
    if (!existing) continue;
    const qty = Math.min(fill.qty, existing.qty);
    const remaining = existing.qty - qty;
    book = {
      cashUsd: book.cashUsd + qty * fill.price,
      positions:
        remaining <= 1e-12
          ? book.positions.filter((position) => position.mint !== fill.mint)
          : book.positions.map((position) =>
              position.mint === fill.mint ? { ...position, qty: remaining } : position,
            ),
      fills: book.fills,
    };
  }

  return book;
}

function lastPriceBefore(fills: SocialFill[], mint: string, before: number): number | null {
  let price: number | null = null;
  for (const fill of fills) {
    if (fill.mint === mint && fill.ts < before) price = fill.price;
  }
  return price;
}

function marksFor(
  book: PaperBook,
  fills: SocialFill[],
  live: Record<string, number>,
  at: number,
  useLive: boolean,
): Record<string, number> {
  const marks: Record<string, number> = {};
  for (const position of book.positions) {
    if (useLive && live[position.mint] != null) {
      marks[position.mint] = live[position.mint];
      continue;
    }
    marks[position.mint] = lastPriceBefore(fills, position.mint, at) ?? position.avgPrice;
  }
  return marks;
}

type ClosedTrade = {
  symbol: string;
  mint: string;
  pnlUsd: number;
  pnlPct: number;
  ts: number;
};

function closedTrades(fills: SocialFill[]): ClosedTrade[] {
  const ordered = fills.slice().sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
  const lots = new Map<string, { qty: number; avgPrice: number; symbol: string }>();
  const closed: ClosedTrade[] = [];

  for (const fill of ordered) {
    const lot = lots.get(fill.mint);
    if (fill.side === "buy") {
      if (!lot) {
        lots.set(fill.mint, { qty: fill.qty, avgPrice: fill.price, symbol: fill.symbol });
      } else {
        const qty = lot.qty + fill.qty;
        lots.set(fill.mint, {
          qty,
          avgPrice: (lot.avgPrice * lot.qty + fill.price * fill.qty) / qty,
          symbol: fill.symbol,
        });
      }
      continue;
    }
    if (!lot || lot.qty <= 0) continue;
    const qty = Math.min(fill.qty, lot.qty);
    const pnlUsd = (fill.price - lot.avgPrice) * qty;
    closed.push({
      symbol: fill.symbol,
      mint: fill.mint,
      pnlUsd,
      pnlPct: lot.avgPrice > 0 ? ((fill.price - lot.avgPrice) / lot.avgPrice) * 100 : 0,
      ts: fill.ts,
    });
    const remaining = lot.qty - qty;
    if (remaining <= 1e-12) lots.delete(fill.mint);
    else lots.set(fill.mint, { ...lot, qty: remaining });
  }

  return closed;
}

export function scoreTrader(input: {
  profile: SocialProfile;
  fills: SocialFill[];
  liveMarks: Record<string, number>;
  window: LeaderboardWindow;
  now: number;
}): TraderStats {
  const fills = input.fills.filter((fill) => fill.traderId === input.profile.id);
  const start = windowStart(input.window, input.now);
  const nowBook = replayFills(fills, input.now);
  const nowMarks = marksFor(nowBook, fills, input.liveMarks, input.now + 1, true);
  const equityNow = markToMarket(nowBook, nowMarks).equity;

  let baseline = SOCIAL_STARTING_CASH;
  if (start > 0) {
    const startBook = replayFills(fills, start - 1);
    const startMarks = marksFor(startBook, fills, input.liveMarks, start, false);
    baseline = markToMarket(startBook, startMarks).equity;
  }

  const windowFills = fills.filter((fill) => fill.ts >= start && fill.ts <= input.now);
  const closed = closedTrades(fills).filter((trade) => trade.ts >= start && trade.ts <= input.now);
  const wins = closed.filter((trade) => trade.pnlUsd > 0).length;

  const openBest = nowBook.positions
    .map((position) => {
      const mark = nowMarks[position.mint] ?? position.avgPrice;
      const pnlUsd = (mark - position.avgPrice) * position.qty;
      return {
        symbol: position.symbol,
        mint: position.mint,
        pnlUsd,
        pnlPct: position.avgPrice > 0 ? ((mark - position.avgPrice) / position.avgPrice) * 100 : 0,
        closed: false,
      };
    })
    .sort((a, b) => b.pnlUsd - a.pnlUsd)[0];

  const closedBest = closed
    .slice()
    .sort((a, b) => b.pnlUsd - a.pnlUsd)
    .map((trade) => ({
      symbol: trade.symbol,
      mint: trade.mint,
      pnlUsd: trade.pnlUsd,
      pnlPct: trade.pnlPct,
      closed: true,
    }))[0];

  const bestTrade =
    closedBest && openBest
      ? closedBest.pnlUsd >= openBest.pnlUsd
        ? closedBest
        : openBest
      : (closedBest ?? openBest ?? null);

  return {
    traderId: input.profile.id,
    displayName: input.profile.displayName,
    isDemo: input.profile.isDemo,
    avatarId: input.profile.avatarId,
    avatarKind: input.profile.avatarKind,
    avatarUpdatedAt: input.profile.avatarUpdatedAt,
    pnlPct: baseline > 0 ? ((equityNow - baseline) / baseline) * 100 : 0,
    winRate: closed.length === 0 ? null : (wins / closed.length) * 100,
    trades: windowFills.length,
    closedTrades: closed.length,
    equity: equityNow,
    bestTrade,
  };
}

export function rankTraders(rows: TraderStats[], sort: "pnl" | "winRate" | "trades") {
  const sorted = rows.slice().sort((a, b) => {
    if (sort === "winRate") {
      const left = a.winRate ?? -1;
      const right = b.winRate ?? -1;
      if (right !== left) return right - left;
    } else if (sort === "trades") {
      if (b.trades !== a.trades) return b.trades - a.trades;
    } else if (b.pnlPct !== a.pnlPct) {
      return b.pnlPct - a.pnlPct;
    }
    if (b.pnlPct !== a.pnlPct) return b.pnlPct - a.pnlPct;
    return a.displayName.localeCompare(b.displayName);
  });
  return sorted.map((row, index) => ({ ...row, rank: index + 1 }));
}
