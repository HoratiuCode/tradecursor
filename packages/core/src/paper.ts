import type { PaperBook, PaperFill, PaperPosition } from "./types";

export const PAPER_STARTING_CASH = 10_000;
export const PAPER_STORAGE_KEY = "tradecursor.paper.v1";

export function emptyBook(): PaperBook {
  return { cashUsd: PAPER_STARTING_CASH, positions: [], fills: [] };
}

function fillId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function buyPaper(
  book: PaperBook,
  input: { mint: string; symbol: string; usd: number; price: number; ts?: number },
): PaperBook {
  const usd = Number(input.usd);
  const price = Number(input.price);
  if (!Number.isFinite(usd) || usd <= 0) throw new Error("Enter a USD amount greater than 0.");
  if (!Number.isFinite(price) || price <= 0) throw new Error("Token price is unavailable.");
  if (usd > book.cashUsd + 1e-9) throw new Error("Not enough paper cash.");

  const qty = usd / price;
  const existing = book.positions.find((position) => position.mint === input.mint);
  const positions: PaperPosition[] = existing
    ? book.positions.map((position) => {
        if (position.mint !== input.mint) return position;
        const nextQty = position.qty + qty;
        const avgPrice = (position.avgPrice * position.qty + price * qty) / nextQty;
        return { ...position, qty: nextQty, avgPrice };
      })
    : [
        ...book.positions,
        {
          mint: input.mint,
          symbol: input.symbol,
          qty,
          avgPrice: price,
          openedAt: input.ts ?? Date.now(),
        },
      ];

  const fill: PaperFill = {
    id: fillId(),
    mint: input.mint,
    symbol: input.symbol,
    side: "buy",
    qty,
    price,
    usd,
    ts: input.ts ?? Date.now(),
  };

  return {
    cashUsd: book.cashUsd - usd,
    positions,
    fills: [fill, ...book.fills].slice(0, 50),
  };
}

export function sellPaper(
  book: PaperBook,
  input: { mint: string; qty: number; price: number; ts?: number },
): PaperBook {
  const qty = Number(input.qty);
  const price = Number(input.price);
  if (!Number.isFinite(qty) || qty <= 0) throw new Error("Enter a token quantity greater than 0.");
  if (!Number.isFinite(price) || price <= 0) throw new Error("Token price is unavailable.");

  const existing = book.positions.find((position) => position.mint === input.mint);
  if (!existing) throw new Error("No paper position for this token.");
  if (qty > existing.qty + 1e-12) throw new Error("Sell quantity exceeds the paper position.");

  const usd = qty * price;
  const remaining = existing.qty - qty;
  const positions =
    remaining <= 1e-12
      ? book.positions.filter((position) => position.mint !== input.mint)
      : book.positions.map((position) =>
          position.mint === input.mint ? { ...position, qty: remaining } : position,
        );

  const fill: PaperFill = {
    id: fillId(),
    mint: input.mint,
    symbol: existing.symbol,
    side: "sell",
    qty,
    price,
    usd,
    ts: input.ts ?? Date.now(),
  };

  return {
    cashUsd: book.cashUsd + usd,
    positions,
    fills: [fill, ...book.fills].slice(0, 50),
  };
}

export function markToMarket(book: PaperBook, prices: Record<string, number | null | undefined>) {
  let equity = book.cashUsd;
  let unrealized = 0;
  for (const position of book.positions) {
    const price = prices[position.mint];
    if (price == null || !Number.isFinite(price)) continue;
    const value = position.qty * price;
    equity += value;
    unrealized += (price - position.avgPrice) * position.qty;
  }
  return { equity, unrealized, cashUsd: book.cashUsd };
}

export function loadPaperBook(raw: string | null): PaperBook {
  if (!raw) return emptyBook();
  try {
    const parsed = JSON.parse(raw) as PaperBook;
    if (!parsed || typeof parsed.cashUsd !== "number" || !Array.isArray(parsed.positions)) {
      return emptyBook();
    }
    return {
      cashUsd: parsed.cashUsd,
      positions: parsed.positions,
      fills: Array.isArray(parsed.fills) ? parsed.fills : [],
    };
  } catch {
    return emptyBook();
  }
}
