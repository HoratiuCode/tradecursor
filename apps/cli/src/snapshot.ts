import {
  formatAge,
  formatCompactUsd,
  formatPct,
  formatUsd,
  llmConfig,
  markToMarket,
  shortenAddress,
} from "@tradecursor/core";
import { renderCandleChart, renderPriceScale } from "./chart";
import { readPaperBook } from "./paper-store";
import type { Session } from "./session";

export function formatSnapshot(session: Session, width = 100): string {
  const { snapshot, candles, safety, candleSource, timeframe } = session;
  const pair = snapshot.pair;
  const chartWidth = Math.max(24, width - 14);
  const chart = renderCandleChart(candles, { width: chartWidth, height: 12 });
  const scale = renderPriceScale(candles, 12);
  const book = readPaperBook();
  const marks = markToMarket(book, { [snapshot.mint]: pair.priceUsd });
  const position = book.positions.find((item) => item.mint === snapshot.mint);
  const llm = llmConfig();

  const lines = [
    `tradecursor  ${snapshot.symbol}  ${snapshot.name}  ${shortenAddress(snapshot.mint, 5)}`,
    `price ${formatUsd(pair.priceUsd)}   24h ${formatPct(pair.priceChange.h24)}   ${pair.dexId}   ${timeframe}   ${candles.length} bars · ${candleSource}`,
    `mcap ${formatCompactUsd(pair.marketCap)}   fdv ${formatCompactUsd(pair.fdv)}   liq ${formatCompactUsd(pair.liquidityUsd)}   vol ${formatCompactUsd(pair.volume.h24)}   txns ${(pair.txns.h24?.buys ?? 0) + (pair.txns.h24?.sells ?? 0)}   age ${formatAge(pair.pairCreatedAt)}`,
    "",
    ...chart.map((row, i) => `${(scale[i] ?? "").padStart(10, " ")} │${row}`),
    "",
    "safety",
    ...safety.flags.slice(0, 5).map((flag) => `  [${flag.level}] ${flag.title} — ${flag.detail}`),
    "",
    `paper  cash ${formatUsd(marks.cashUsd)}  equity ${formatUsd(marks.equity)}  uPnL ${formatUsd(marks.unrealized)}${
      position ? `  ${position.symbol} ${position.qty.toPrecision(6)} @ ${formatUsd(position.avgPrice)}` : ""
    }`,
    llm.configured
      ? "agents  LLM ready  ·  ask in the TUI with tradecursor <mint>"
      : "agents  key needed  ·  set OPENAI_API_KEY to enable Safety / Market / Strategy",
    "",
    "Not financial advice. Memecoins are extremely risky. Paper trading only — no wallet, no real orders, no private keys.",
  ];
  return lines.join("\n");
}
