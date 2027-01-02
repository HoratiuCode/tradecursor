"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LeaderboardRow, RadarTrade, SocialProfile, TopBoughtToken } from "@tradecursor/core";
import { loadSocialProfile, notifySocialProfileChanged } from "@/lib/social-profile";
import { TraderAvatar } from "@/components/TraderAvatar";
import { PRESET_AVATAR_IDS } from "@tradecursor/core/social/avatars";

type Board = {
  rows: LeaderboardRow[];
  demoNotice: string;
  disclaimer: string;
};

type Radar = {
  trades: RadarTrade[];
  topBought: TopBoughtToken[];
  demoNotice: string;
  disclaimer: string;
};

function pct(value: number) {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function SocialPanel({
  onClose,
  onCopied,
}: {
  onClose: () => void;
  onCopied: (bookJson: string) => void;
}) {
  const [tab, setTab] = useState<"board" | "radar">("board");
  const [windowKey, setWindowKey] = useState<"24h" | "7d" | "all">("all");
  const [sort, setSort] = useState<"pnl" | "winRate" | "trades">("pnl");
  const [board, setBoard] = useState<Board | null>(null);
  const [radar, setRadar] = useState<Radar | null>(null);
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    loadSocialProfile()
      .then((data) => {
        if (!data.profile) throw new Error("missing profile");
        setProfile(data.profile as SocialProfile);
        setName(data.profile.displayName);
      })
      .catch(() => setMessage("Could not load your trader profile."));
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/social/leaderboard?window=${windowKey}&sort=${sort}`)
      .then((response) => response.json())
      .then((data: Board) => {
        if (!cancelled) setBoard(data);
      })
      .catch(() => {
        if (!cancelled) setMessage("Could not load the leaderboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [windowKey, sort]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/social/radar")
        .then((response) => response.json())
        .then((data: Radar) => {
          if (!cancelled) setRadar(data);
        })
        .catch(() => {
          if (!cancelled) setMessage("Could not load the radar.");
        });
    };
    load();
    const timer = window.setInterval(load, 20_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  async function saveProfile(optedIn: boolean) {
    const response = await fetch("/api/social/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: name, optedIn }),
    });
    const data = (await response.json()) as { profile?: SocialProfile; error?: string };
    if (!response.ok || !data.profile) {
      setMessage(data.error || "Could not save profile.");
      return;
    }
    setProfile(data.profile);
    notifySocialProfileChanged();
    setMessage(data.profile.optedIn ? "You are on the public paper leaderboard." : "You are hidden from the leaderboard.");
  }

  async function chooseAvatar(avatarId: string) {
    const response = await fetch("/api/social/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatarId }),
    });
    const data = (await response.json()) as { profile?: SocialProfile; error?: string };
    if (!response.ok || !data.profile) {
      setMessage(data.error || "Could not update avatar.");
      return;
    }
    setProfile(data.profile);
    notifySocialProfileChanged();
    setMessage("Avatar updated.");
  }

  async function uploadAvatar(file: File) {
    const body = new FormData();
    body.set("avatar", file);
    const response = await fetch("/api/social/avatar", { method: "POST", body });
    const data = (await response.json()) as { profile?: SocialProfile; error?: string };
    if (!response.ok || !data.profile) {
      setMessage(data.error || "Could not upload avatar.");
      return;
    }
    setProfile(data.profile);
    notifySocialProfileChanged();
    setMessage("Avatar uploaded.");
  }

  async function copyTrade(fillId: string) {
    if (!profile?.optedIn) {
      setMessage("Opt in with a display name before copying a paper trade.");
      return;
    }
    const response = await fetch("/api/social/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fillId }),
    });
    const data = (await response.json()) as { book?: unknown; error?: string; fill?: { symbol: string; price: number } };
    if (!response.ok || !data.book) {
      setMessage(data.error || "Copy failed.");
      return;
    }
    onCopied(JSON.stringify(data.book));
    setMessage(`Copied ${data.fill?.symbol ?? "trade"} to your paper book at the current market price.`);
  }

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-auto rounded-lg border border-line bg-panel p-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Social</div>
            <h2 className="text-lg font-semibold">Paper leaderboard and radar</h2>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
            Close
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-muted">
          Paper trades only. Demo rows are example traders, not real users. Radar activity is not a
          financial signal. Fill prices are recorded by the server from the market quote at trade time.
        </p>

        <div className="mt-3 flex flex-wrap items-end gap-2 rounded border border-line bg-panel-2 p-3">
          {profile && (
            <button type="button" onClick={() => setPickerOpen((open) => !open)} className="shrink-0">
              <TraderAvatar traderId={profile.id} name={profile.displayName || "You"} updatedAt={profile.avatarUpdatedAt} size={40} />
            </button>
          )}
          <label className="text-xs text-muted">
            Display name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 block rounded border border-line bg-bg px-2 py-1 text-sm text-text outline-none"
              placeholder="Your public name"
            />
          </label>
          <button
            type="button"
            onClick={() => void saveProfile(true)}
            className="rounded bg-accent/20 px-3 py-1.5 text-sm text-accent"
          >
            Opt in
          </button>
          <button
            type="button"
            onClick={() => void saveProfile(false)}
            className="rounded border border-line px-3 py-1.5 text-sm text-muted"
          >
            Stay private
          </button>
          {profile?.optedIn && (
            <Link href={`/traders/${profile.id}`} className="text-xs text-accent hover:underline">
              Open my public profile
            </Link>
          )}
        </div>

        {pickerOpen && profile && (
          <div className="mt-3 rounded border border-line bg-panel-2 p-3">
            <div className="text-sm font-medium">Choose an avatar</div>
            <div className="mt-2 grid grid-cols-5 gap-2 sm:grid-cols-10">
              {PRESET_AVATAR_IDS.map((avatarId) => (
                <button
                  key={avatarId}
                  type="button"
                  onClick={() => void chooseAvatar(avatarId)}
                  className={`rounded-md border p-0.5 ${profile.avatarId === avatarId && profile.avatarKind === "preset" ? "border-accent" : "border-line"}`}
                >
                  {/* Preset art is generated by this app. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/social/avatar/preset?id=${avatarId}`} alt="" className="h-10 w-10 rounded" />
                </button>
              ))}
            </div>
            <label className="mt-3 block text-xs text-muted">
              Upload your own image
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="mt-1 block text-xs"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadAvatar(file);
                }}
              />
            </label>
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab("board")}
            className={`rounded px-3 py-1 text-sm ${tab === "board" ? "bg-accent/20 text-accent" : "text-muted"}`}
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={() => setTab("radar")}
            className={`rounded px-3 py-1 text-sm ${tab === "radar" ? "bg-accent/20 text-accent" : "text-muted"}`}
          >
            Radar
          </button>
        </div>

        {tab === "board" && (
          <div className="mt-3">
            <div className="flex flex-wrap gap-2">
              {(["24h", "7d", "all"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setWindowKey(item)}
                  className={`rounded px-2 py-1 font-mono text-xs ${
                    windowKey === item ? "bg-accent/20 text-accent" : "text-muted"
                  }`}
                >
                  {item === "all" ? "all-time" : item}
                </button>
              ))}
              <span className="mx-1 text-line">|</span>
              {(
                [
                  ["pnl", "PnL %"],
                  ["winRate", "Win rate"],
                  ["trades", "Trades"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSort(id)}
                  className={`rounded px-2 py-1 text-xs ${sort === id ? "bg-panel-2 text-text" : "text-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-3 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-[11px] uppercase tracking-wide text-muted">
                  <tr>
                    <th className="py-1 pr-2">#</th>
                    <th className="py-1 pr-2">Trader</th>
                    <th className="py-1 pr-2">PnL %</th>
                    <th className="py-1 pr-2">Win rate</th>
                    <th className="py-1">Trades</th>
                  </tr>
                </thead>
                <tbody>
                  {(board?.rows ?? []).map((row) => (
                    <tr key={row.traderId} className="border-t border-line">
                      <td className="py-2 pr-2 font-mono text-muted">{row.rank}</td>
                      <td className="py-2 pr-2">
                        <Link href={`/traders/${row.traderId}`} className="inline-flex items-center gap-2 hover:text-accent">
                          <TraderAvatar traderId={row.traderId} name={row.displayName} updatedAt={row.avatarUpdatedAt} />
                          {row.displayName}
                        </Link>
                        {row.isDemo && (
                          <span className="ml-2 rounded-full bg-warn/15 px-2 py-0.5 text-[10px] uppercase text-warn">
                            Demo
                          </span>
                        )}
                      </td>
                      <td className={`py-2 pr-2 font-mono ${row.pnlPct >= 0 ? "text-up" : "text-down"}`}>
                        {pct(row.pnlPct)}
                      </td>
                      <td className="py-2 pr-2 font-mono">
                        {row.winRate == null ? "—" : `${row.winRate.toFixed(0)}%`}
                      </td>
                      <td className="py-2 font-mono">{row.trades}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-muted">{board?.demoNotice}</p>
          </div>
        )}

        {tab === "radar" && (
          <div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
            <div>
              <div className="text-sm font-medium">Top 20 paper trades</div>
              <ul className="mt-2 grid gap-2">
                {(radar?.trades ?? []).map((trade) => (
                  <li key={trade.id} className="flex items-center gap-2 rounded border border-line bg-panel-2 px-3 py-2 text-sm">
                    <TraderAvatar traderId={trade.traderId} name={trade.displayName} updatedAt={trade.avatarUpdatedAt} />
                    <div className="min-w-0 flex-1">
                      <div>
                        <Link href={`/traders/${trade.traderId}`} className="hover:text-accent">
                          {trade.displayName}
                        </Link>
                        {trade.isDemo && <span className="ml-2 text-[10px] uppercase text-warn">Demo</span>}
                      </div>
                      <div className="font-mono text-xs text-muted">
                        {trade.side} {trade.symbol} · ${trade.usd.toFixed(0)} @ {trade.price}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyTrade(trade.id)}
                      className="rounded border border-line px-2 py-1 text-xs hover:border-accent"
                    >
                      Copy to paper
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <div className="text-sm font-medium">Most bought, last hour</div>
              <ul className="mt-2 grid gap-2">
                {(radar?.topBought ?? []).map((token) => (
                  <li key={token.mint} className="rounded border border-line bg-panel-2 px-3 py-2 text-sm">
                    <div className="font-medium">{token.symbol}</div>
                    <div className="font-mono text-xs text-muted">
                      ${token.buyUsd.toFixed(0)} · {token.buyers} traders
                    </div>
                  </li>
                ))}
                {(radar?.topBought.length ?? 0) === 0 && (
                  <li className="text-xs text-muted">No top-trader buys in the last hour.</li>
                )}
              </ul>
            </div>
          </div>
        )}

        {message && <p className="mt-3 text-xs text-accent">{message}</p>}
        <p className="mt-3 text-[11px] text-muted">{board?.disclaimer ?? radar?.disclaimer}</p>
      </div>
    </div>
  );
}
