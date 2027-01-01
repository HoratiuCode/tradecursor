import { formatAge, formatCompactUsd, formatPct, formatUsd } from "@tradecursor/core/format";
import type { TokenSnapshot } from "@tradecursor/core/types";

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "up" | "down" | "muted";
}) {
  const color =
    tone === "up" ? "text-up" : tone === "down" ? "text-down" : tone === "muted" ? "text-muted" : "text-text";
  return (
    <div className="min-w-[92px] rounded-md border border-line bg-panel-2 px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className={`mt-1 font-mono text-sm ${color}`}>{value}</div>
    </div>
  );
}

export function TokenStats({ snapshot }: { snapshot: TokenSnapshot }) {
  const pair = snapshot.pair;
  const change = pair.priceChange.h24;
  const buys = pair.txns.h24?.buys ?? 0;
  const sells = pair.txns.h24?.sells ?? 0;

  return (
    <div className="flex flex-wrap gap-2">
      <Stat label="Price" value={formatUsd(pair.priceUsd)} />
      <Stat
        label="24h"
        value={formatPct(change)}
        tone={change == null ? "muted" : change >= 0 ? "up" : "down"}
      />
      <Stat label="MCap" value={formatCompactUsd(pair.marketCap)} />
      <Stat label="FDV" value={formatCompactUsd(pair.fdv)} />
      <Stat label="Liquidity" value={formatCompactUsd(pair.liquidityUsd)} />
      <Stat label="Vol 24h" value={formatCompactUsd(pair.volume.h24)} />
      <Stat label="Txns 24h" value={`${buys + sells}`} />
      <Stat label="Age" value={formatAge(pair.pairCreatedAt)} />
    </div>
  );
}
