import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { socialService } from "@/lib/social-server";
import { TraderAvatar } from "@/components/TraderAvatar";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  try {
    const view = await socialService().profile(id);
    const title = `${view.profile.displayName} · tradecursor paper profile`;
    return {
      title,
      description: `Paper PnL ${view.stats.pnlPct.toFixed(2)}%. Not financial advice.`,
      openGraph: { title, images: [`/api/social/card?id=${encodeURIComponent(id)}`] },
    };
  } catch {
    return { title: "Trader profile" };
  }
}

export default async function TraderProfilePage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let view;
  try {
    view = await socialService().profile(id);
  } catch {
    notFound();
  }

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-8">
      <Link href="/" className="text-sm text-accent hover:underline">
        Back to IDE
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <TraderAvatar
            traderId={view.profile.id}
            name={view.profile.displayName}
            updatedAt={view.profile.avatarUpdatedAt}
            size={56}
          />
          <div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Public paper profile</div>
          <h1 className="text-2xl font-semibold">{view.profile.displayName}</h1>
          {view.profile.isDemo && (
            <p className="mt-1 text-sm text-warn">Demo trader. Example account, not a real user.</p>
          )}
          </div>
        </div>
        <a
          href={`/api/social/card?id=${encodeURIComponent(id)}`}
          className="rounded border border-line px-3 py-1.5 text-sm hover:border-accent"
        >
          Download share card
        </a>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Stat label="PnL %" value={`${view.stats.pnlPct.toFixed(2)}%`} />
        <Stat label="Win rate" value={view.stats.winRate == null ? "—" : `${view.stats.winRate.toFixed(0)}%`} />
        <Stat label="Trades" value={String(view.stats.trades)} />
      </div>

      {view.stats.bestTrade && (
        <p className="mt-4 text-sm text-muted">
          Best trade: {view.stats.bestTrade.symbol}{" "}
          <span className={view.stats.bestTrade.pnlUsd >= 0 ? "text-up" : "text-down"}>
            {view.stats.bestTrade.pnlUsd >= 0 ? "+" : ""}
            {view.stats.bestTrade.pnlUsd.toFixed(2)} USD
          </span>
        </p>
      )}

      <h2 className="mt-6 text-sm font-medium">History</h2>
      <ul className="mt-2 grid gap-2">
        {view.fills.map((fill) => (
          <li key={fill.id} className="rounded border border-line bg-panel px-3 py-2 font-mono text-xs">
            {fill.side} {fill.symbol} · ${fill.usd.toFixed(2)} @ {fill.price} · {fill.priceSource}
          </li>
        ))}
      </ul>

      <p className="mt-6 text-xs leading-5 text-muted">
        {view.disclaimer} Not financial advice. Memecoins are extremely risky. No wallet, no real
        transactions, no private keys.
      </p>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-line bg-panel px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
      <div className="font-mono text-lg">{value}</div>
    </div>
  );
}
