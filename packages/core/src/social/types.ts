import type { PaperBook } from "../types";

export type LeaderboardWindow = "24h" | "7d" | "all";
export type LeaderboardSort = "pnl" | "winRate" | "trades";

export type SocialProfile = {
  id: string;
  displayName: string;
  optedIn: boolean;
  isDemo: boolean;
  createdAt: number;
  avatarId: string;
  avatarKind: "preset" | "upload";
  avatarUpdatedAt: number;
};

export type SocialFill = {
  id: string;
  traderId: string;
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  usd: number;
  ts: number;
  priceSource: string;
  priceFetchedAt: number;
  verified: true;
};

export type MarketQuote = {
  mint: string;
  symbol: string;
  price: number;
  source: string;
  fetchedAt: number;
};

export type PriceOracle = (mint: string) => Promise<MarketQuote>;

export type TraderStats = {
  traderId: string;
  displayName: string;
  isDemo: boolean;
  avatarId: string;
  avatarKind: "preset" | "upload";
  avatarUpdatedAt: number;
  pnlPct: number;
  winRate: number | null;
  trades: number;
  closedTrades: number;
  equity: number;
  bestTrade: {
    symbol: string;
    mint: string;
    pnlUsd: number;
    pnlPct: number;
    closed: boolean;
  } | null;
};

export type LeaderboardRow = TraderStats & {
  rank: number;
};

export type RadarTrade = {
  id: string;
  traderId: string;
  displayName: string;
  isDemo: boolean;
  avatarUpdatedAt: number;
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  usd: number;
  price: number;
  ts: number;
};

export type TopBoughtToken = {
  mint: string;
  symbol: string;
  buyUsd: number;
  buyers: number;
};

export type TraderProfileView = {
  profile: SocialProfile;
  stats: TraderStats;
  fills: SocialFill[];
  book: PaperBook;
  disclaimer: string;
};

export type SocialDatabase = {
  profiles: SocialProfile[];
  fills: SocialFill[];
  books: Record<string, PaperBook>;
  /** sha256(session token) -> public trader id. The raw token stays in the httpOnly cookie. */
  sessions: Record<string, string>;
};

export interface SocialStore {
  read(): Promise<SocialDatabase>;
  write(db: SocialDatabase): Promise<void>;
  /** Serializes a full read, validate, update, and write. */
  mutate<T>(task: (db: SocialDatabase) => Promise<{ db: SocialDatabase; result: T }>): Promise<T>;
  readAvatar(traderId: string): Promise<{ mime: string; bytes: Uint8Array } | null>;
  writeAvatar(traderId: string, avatar: { mime: string; bytes: Uint8Array }): Promise<void>;
}

export const SOCIAL_STARTING_CASH = 10_000;
export const SOCIAL_DISCLAIMER =
  "Paper trades only. Radar activity is not a financial signal and is not a recommendation to buy or sell.";
