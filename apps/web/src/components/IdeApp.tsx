"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AgentsPanel } from "@/components/AgentsPanel";
import { ConnectPanel } from "@/components/ConnectPanel";
import { PaperTradePanel } from "@/components/PaperTradePanel";
import { SocialPanel } from "@/components/SocialPanel";
import { TokenSearch } from "@/components/TokenSearch";
import { TokenStats } from "@/components/TokenStats";
import { formatUsd, shortenAddress } from "@tradecursor/core/format";
import { loadPaperBook, PAPER_STORAGE_KEY } from "@tradecursor/core/paper";
import type { Candle, PaperBook, SafetyReport, Timeframe, TokenSnapshot } from "@tradecursor/core/types";

const PAPER_EVENT = "tradecursor-paper";

function subscribePaper(onStoreChange: () => void) {
  window.addEventListener(PAPER_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(PAPER_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getPaperSnapshot() {
  return window.localStorage.getItem(PAPER_STORAGE_KEY) ?? "";
}

function getPaperServerSnapshot() {
  return "";
}

function writePaperBook(book: PaperBook) {
  window.localStorage.setItem(PAPER_STORAGE_KEY, JSON.stringify(book));
  window.dispatchEvent(new Event(PAPER_EVENT));
}

const CandleChart = dynamic(() => import("@/components/CandleChart"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">Loading chart…</div>,
});

const TIMEFRAMES: Timeframe[] = ["5m", "15m", "1h", "4h", "1d"];

export function IdeApp() {
  const [mint, setMint] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<TokenSnapshot | null>(null);
  const [candles, setCandles] = useState<Candle[]>([]);
  const [candleSource, setCandleSource] = useState<string>("");
  const [safety, setSafety] = useState<SafetyReport | null>(null);
  const [timeframe, setTimeframe] = useState<Timeframe>("15m");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const paperRaw = useSyncExternalStore(subscribePaper, getPaperSnapshot, getPaperServerSnapshot);
  const book = useMemo(() => loadPaperBook(paperRaw || null), [paperRaw]);
  const activeMint = snapshot?.mint;
  const activePool = snapshot?.pair.pairAddress;
  const [connectOpen, setConnectOpen] = useState(false);
  const [socialOpen, setSocialOpen] = useState(false);
  const [verifiedBook, setVerifiedBook] = useState(false);
  const [heldPrices, setHeldPrices] = useState<Record<string, number>>({});
  const prices = useMemo(() => {
    if (snapshot?.pair.priceUsd == null) return heldPrices;
    return { ...heldPrices, [snapshot.mint]: snapshot.pair.priceUsd };
  }, [heldPrices, snapshot]);

  useEffect(() => {
    const missing = book.positions.filter((position) => prices[position.mint] == null);
    if (missing.length === 0) return;
    let cancelled = false;
    void Promise.all(
      missing.map(async (position) => {
        try {
          const response = await fetch(`/api/token?mint=${encodeURIComponent(position.mint)}`);
          const data = (await response.json()) as TokenSnapshot;
          return [position.mint, data.pair?.priceUsd ?? position.avgPrice] as const;
        } catch {
          return [position.mint, position.avgPrice] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setHeldPrices((current) => {
        const next = { ...current };
        for (const [mintKey, price] of entries) {
          if (price != null) next[mintKey] = price;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [book.positions, prices]);

  const loadMint = useCallback(async (nextMint: string) => {
    setMint(nextMint);
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/token?mint=${encodeURIComponent(nextMint)}`);
      const data = (await response.json()) as TokenSnapshot & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load token");
      setSnapshot(data);
    } catch (err) {
      setSnapshot(null);
      setCandles([]);
      setSafety(null);
      setError(err instanceof Error ? err.message : "Could not load token");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeMint || !activePool) return;
    let cancelled = false;
    const pool = activePool;
    const currentMint = activeMint;

    async function refresh() {
      try {
        const [ohlcvRes, safetyRes, tokenRes] = await Promise.all([
          fetch(
            `/api/ohlcv?mint=${encodeURIComponent(currentMint)}&pool=${encodeURIComponent(pool)}&tf=${timeframe}`,
          ),
          fetch(`/api/safety?mint=${encodeURIComponent(currentMint)}`),
          fetch(`/api/token?mint=${encodeURIComponent(currentMint)}`),
        ]);
        const ohlcv = (await ohlcvRes.json()) as { candles?: Candle[]; source?: string; error?: string };
        const safetyJson = (await safetyRes.json()) as SafetyReport;
        const tokenJson = (await tokenRes.json()) as TokenSnapshot;
        if (cancelled) return;
        if (ohlcvRes.ok) {
          setCandles(ohlcv.candles ?? []);
          setCandleSource(ohlcv.source ?? "");
        }
        if (safetyRes.ok) setSafety(safetyJson);
        if (tokenRes.ok && tokenJson.pair) setSnapshot(tokenJson);
      } catch {
        // Keep the last good snapshot if a refresh fails.
      }
    }

    void refresh();
    const timer = window.setInterval(() => void refresh(), 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeMint, activePool, timeframe]);

  const change = snapshot?.pair.priceChange.h24;
  const headerTone = useMemo(() => {
    if (change == null) return "text-muted";
    return change >= 0 ? "text-up" : "text-down";
  }, [change]);

  return (
    <div className="flex h-dvh flex-col bg-bg text-text">
      <header className="flex items-center gap-4 border-b border-line bg-panel px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded bg-accent/20 font-mono text-xs text-accent">
            tc
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight">tradecursor</div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Solana · paper only</div>
          </div>
        </div>
        <TokenSearch onSelect={(next) => void loadMint(next)} />
        <button
          type="button"
          onClick={() => setConnectOpen(true)}
          className="rounded border border-line px-2.5 py-1 text-xs text-muted hover:text-text"
        >
          Connect
        </button>
        <button
          type="button"
          onClick={() => setSocialOpen(true)}
          className="rounded border border-line px-2.5 py-1 text-xs text-muted hover:text-text"
        >
          Social
        </button>
        <div className="ml-auto hidden text-right text-xs text-muted md:block">
          {snapshot ? (
            <>
              <div className="font-mono text-text">{snapshot.symbol}</div>
              <div>{shortenAddress(snapshot.mint, 5)}</div>
            </>
          ) : (
            "No token open"
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="flex min-h-0 flex-col">
          {!snapshot ? (
            <div className="grid flex-1 place-items-center px-6">
              <div className="max-w-lg text-center">
                <h1 className="text-2xl font-semibold tracking-tight">Open a Solana token</h1>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Paste a mint address or search a ticker. tradecursor loads a live chart, market
                  stats, and a three-agent research panel. Nothing here can sign a transaction.
                </p>
                {loading && <p className="mt-4 text-sm text-accent">Loading token…</p>}
                {error && <p className="mt-4 text-sm text-down">{error}</p>}
                {mint && !loading && !error && (
                  <p className="mt-4 font-mono text-xs text-muted">{mint}</p>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div className="flex items-center gap-3">
                  {snapshot.imageUrl ? (
                    // Token icons come from third-party CDNs; a plain img avoids a Next image allowlist.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={snapshot.imageUrl}
                      alt=""
                      className="h-9 w-9 rounded-full border border-line object-cover"
                    />
                  ) : (
                    <div className="grid h-9 w-9 place-items-center rounded-full border border-line bg-panel-2 text-xs">
                      {snapshot.symbol.slice(0, 2)}
                    </div>
                  )}
                  <div>
                    <div className="flex items-baseline gap-2">
                      <h1 className="text-lg font-semibold">{snapshot.symbol}</h1>
                      <span className="text-sm text-muted">{snapshot.name}</span>
                    </div>
                    <div className="font-mono text-xs text-muted">
                      {snapshot.pair.dexId} · {shortenAddress(snapshot.pair.pairAddress, 4)} ·{" "}
                      <a
                        href={snapshot.pair.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent hover:underline"
                      >
                        DexScreener
                      </a>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xl">{formatUsd(snapshot.pair.priceUsd)}</div>
                  <div className={`font-mono text-xs ${headerTone}`}>
                    {change == null ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`} 24h
                  </div>
                </div>
              </div>
              <div className="border-b border-line px-4 py-3">
                <TokenStats snapshot={snapshot} />
              </div>
              <div className="flex items-center justify-between px-4 py-2">
                <div className="flex gap-1">
                  {TIMEFRAMES.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTimeframe(item)}
                      className={`rounded px-2 py-1 font-mono text-xs ${
                        timeframe === item ? "bg-accent/20 text-accent" : "text-muted hover:text-text"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <div className="font-mono text-[11px] text-muted">
                  {candles.length} bars{candleSource ? ` · ${candleSource}` : ""}
                </div>
              </div>
              <div className="min-h-[280px] flex-1 px-2 pb-2">
                {candles.length > 0 ? (
                  <CandleChart candles={candles} lastPrice={snapshot.pair.priceUsd} />
                ) : (
                  <div className="grid h-full place-items-center text-sm text-muted">
                    {loading ? "Loading chart…" : "No candles returned for this pool yet."}
                  </div>
                )}
              </div>
            </>
          )}
          <PaperTradePanel
            snapshot={snapshot}
            book={book}
            prices={prices}
            verified={verifiedBook}
            onChange={writePaperBook}
            onVerified={(next) => {
              setVerifiedBook(true);
              writePaperBook(next);
            }}
          />
        </section>
        <AgentsPanel
          key={snapshot?.mint ?? "none"}
          snapshot={snapshot}
          timeframe={timeframe}
          safety={safety}
        />
      </div>

      {connectOpen && <ConnectPanel onClose={() => setConnectOpen(false)} />}
      {socialOpen && (
        <SocialPanel
          onClose={() => setSocialOpen(false)}
          onCopied={(bookJson) => {
            setVerifiedBook(true);
            window.localStorage.setItem(PAPER_STORAGE_KEY, bookJson);
            window.dispatchEvent(new Event(PAPER_EVENT));
          }}
        />
      )}

      <footer className="border-t border-line bg-panel px-4 py-1.5 text-[11px] leading-5 text-muted">
        Not financial advice. Memecoins are extremely risky and can go to zero. tradecursor is a
        research UI with paper trading only — no wallet connection, no real orders, no private keys.
      </footer>
    </div>
  );
}
