"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatCompactUsd, formatUsd, shortenAddress } from "@tradecursor/core/format";
import { isSolanaAddress } from "@tradecursor/core/solana";
import type { SearchHit } from "@tradecursor/core/types";

const EXAMPLES = [
  { label: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
  { label: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm" },
  { label: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
];

type Props = {
  onSelect: (mint: string) => void;
};

export function TokenSearch({ onSelect }: Props) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      setBusy(true);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const data = (await response.json()) as { hits?: SearchHit[] };
        if (cancelled) return;
        setHits(data.hits ?? []);
        setOpen(true);
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query]);

  const visibleHits = query.trim().length < 2 ? [] : hits;

  function choose(mint: string) {
    onSelect(mint);
    setQuery("");
    setHits([]);
    setOpen(false);
  }

  function submit() {
    const q = query.trim();
    if (isSolanaAddress(q)) {
      choose(q);
      return;
    }
    if (visibleHits[0]) choose(visibleHits[0].mint);
  }

  return (
    <div ref={boxRef} className="relative w-full max-w-xl">
      <div className="flex items-center gap-2 rounded-md border border-line bg-panel-2 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Open</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => visibleHits.length > 0 && setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
            if (event.key === "Escape") {
              setOpen(false);
              setHits([]);
            }
          }}
          placeholder="Paste a Solana mint or search BONK, WIF…"
          className="w-full bg-transparent text-sm text-text outline-none placeholder:text-muted"
          aria-autocomplete="list"
          aria-controls={listId}
        />
        <button
          type="button"
          onClick={submit}
          className="rounded bg-accent/15 px-2 py-1 text-xs font-medium text-accent hover:bg-accent/25"
        >
          Load
        </button>
      </div>
      {open && (visibleHits.length > 0 || busy) && (
        <ul
          id={listId}
          className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-md border border-line bg-panel shadow-2xl"
        >
          {busy && visibleHits.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">Searching DexScreener…</li>
          ) : (
            visibleHits.map((hit) => (
              <li key={hit.mint}>
                <button
                  type="button"
                  onClick={() => choose(hit.mint)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-panel-2"
                >
                  <span>
                    <span className="block text-sm font-medium">{hit.symbol}</span>
                    <span className="block text-xs text-muted">
                      {hit.name} · {shortenAddress(hit.mint, 4)} · {hit.dexId}
                    </span>
                  </span>
                  <span className="text-right font-mono text-xs text-muted">
                    <span className="block text-text">{formatUsd(hit.priceUsd)}</span>
                    <span>Liq {formatCompactUsd(hit.liquidityUsd)}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {EXAMPLES.map((example) => (
          <button
            key={example.mint}
            type="button"
            onClick={() => {
              setQuery("");
              setHits([]);
              setOpen(false);
              onSelect(example.mint);
            }}
            className="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-muted hover:border-accent/50 hover:text-text"
          >
            {example.label}
          </button>
        ))}
      </div>
    </div>
  );
}
