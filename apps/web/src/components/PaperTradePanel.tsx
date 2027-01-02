"use client";

import { useEffect, useMemo, useState } from "react";
import { formatUsd } from "@tradecursor/core/format";
import { buyPaper, emptyBook, markToMarket, sellPaper } from "@tradecursor/core/paper";
import type { PaperBook, TokenSnapshot } from "@tradecursor/core/types";
import { SOCIAL_PROFILE_EVENT, loadSocialProfile, usesVerifiedPaperTrades } from "@/lib/social-profile";

type Props = {
  snapshot: TokenSnapshot | null;
  book: PaperBook;
  prices: Record<string, number>;
  onChange: (book: PaperBook) => void;
  verified?: boolean;
  onVerified?: (book: PaperBook) => void;
};

export function PaperTradePanel({ snapshot, book, prices, onChange, verified, onVerified }: Props) {
  const [usd, setUsd] = useState("250");
  const [error, setError] = useState<string | null>(null);
  const [optedIn, setOptedIn] = useState(Boolean(verified));

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      loadSocialProfile()
        .then((data) => {
          if (!cancelled) setOptedIn(usesVerifiedPaperTrades(Boolean(data.profile?.optedIn)));
        })
        .catch(() => {
          if (!cancelled) setOptedIn(false);
        });
    };
    refresh();
    window.addEventListener(SOCIAL_PROFILE_EVENT, refresh);
    return () => {
      cancelled = true;
      window.removeEventListener(SOCIAL_PROFILE_EVENT, refresh);
    };
  }, [verified]);
  const price = snapshot?.pair.priceUsd ?? null;
  const position = snapshot
    ? book.positions.find((item) => item.mint === snapshot.mint)
    : undefined;
  const marks = useMemo(() => markToMarket(book, prices), [book, prices]);

  async function verifiedTrade(side: "buy" | "sell") {
    if (!snapshot) return;
    const response = await fetch("/api/social/trade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mint: snapshot.mint,
        side,
        usd: side === "buy" ? Number(usd) : undefined,
      }),
    });
    const data = (await response.json()) as { book?: PaperBook; error?: string };
    if (!response.ok || !data.book) throw new Error(data.error || "Verified paper trade failed");
    onVerified?.(data.book);
  }

  function buy() {
    if (!snapshot || price == null) return;
    if (usesVerifiedPaperTrades(optedIn)) {
      void verifiedTrade("buy")
        .then(() => setError(null))
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Paper buy failed"));
      return;
    }
    try {
      onChange(
        buyPaper(book, {
          mint: snapshot.mint,
          symbol: snapshot.symbol,
          usd: Number(usd),
          price,
        }),
      );
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paper buy failed");
    }
  }

  function sellAll() {
    if (!snapshot || !position || price == null) return;
    if (usesVerifiedPaperTrades(optedIn)) {
      void verifiedTrade("sell")
        .then(() => setError(null))
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "Paper sell failed"));
      return;
    }
    try {
      onChange(sellPaper(book, { mint: snapshot.mint, qty: position.qty, price }));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Paper sell failed");
    }
  }

  return (
    <div className="border-t border-line bg-panel px-3 py-2">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Paper book</div>
          <div className="font-mono text-sm">
            Cash {formatUsd(marks.cashUsd)} · Equity {formatUsd(marks.equity)} · uPnL{" "}
            <span className={marks.unrealized >= 0 ? "text-up" : "text-down"}>
              {formatUsd(marks.unrealized)}
            </span>
          </div>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            value={usd}
            onChange={(event) => setUsd(event.target.value)}
            className="w-24 rounded border border-line bg-panel-2 px-2 py-1 font-mono text-sm outline-none"
            inputMode="decimal"
            aria-label="Paper buy amount in USD"
          />
          <button
            type="button"
            onClick={buy}
            disabled={!snapshot || price == null}
            className="rounded bg-up/15 px-3 py-1 text-sm text-up disabled:opacity-40"
          >
            Paper buy
          </button>
          <button
            type="button"
            onClick={sellAll}
            disabled={!position || price == null}
            className="rounded bg-down/15 px-3 py-1 text-sm text-down disabled:opacity-40"
          >
            Paper sell
          </button>
          <button
            type="button"
            onClick={() => onChange(emptyBook())}
            className="rounded border border-line px-3 py-1 text-sm text-muted hover:text-text"
          >
            Reset
          </button>
        </div>
      </div>
      {position && price != null && (
        <div className="mt-1 font-mono text-xs text-muted">
          {position.symbol} {position.qty.toPrecision(6)} @ {formatUsd(position.avgPrice)} · mark{" "}
          {formatUsd(price)}
        </div>
      )}
      {error && <div className="mt-1 text-xs text-down">{error}</div>}
      <div className="mt-1 text-[11px] text-muted">
        {optedIn
          ? "Opted in: fills use the server market price and can appear on the paper leaderboard."
          : "Simulated fills only. Stored in this browser. No wallet, no chain transaction."}
      </div>
    </div>
  );
}
