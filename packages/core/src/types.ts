export type Timeframe = "5m" | "15m" | "1h" | "4h" | "1d";

export type AgentId = "safety" | "market" | "strategy";

export type TokenRef = {
  address: string;
  name: string;
  symbol: string;
};

export type TxnWindow = {
  buys: number;
  sells: number;
};

export type TokenPair = {
  chainId: "solana";
  dexId: string;
  pairAddress: string;
  url: string;
  labels: string[];
  baseToken: TokenRef;
  quoteToken: TokenRef;
  priceUsd: number | null;
  priceNative: number | null;
  marketCap: number | null;
  fdv: number | null;
  liquidityUsd: number | null;
  volume: Partial<Record<"m5" | "h1" | "h6" | "h24", number>>;
  txns: Partial<Record<"m5" | "h1" | "h6" | "h24", TxnWindow>>;
  priceChange: Partial<Record<"m5" | "h1" | "h6" | "h24", number>>;
  pairCreatedAt: number | null;
  imageUrl?: string;
};

export type TokenSnapshot = {
  mint: string;
  name: string;
  symbol: string;
  imageUrl?: string;
  pair: TokenPair;
  pairs: TokenPair[];
};

export type SearchHit = {
  mint: string;
  name: string;
  symbol: string;
  pairAddress: string;
  dexId: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24h: number | null;
  imageUrl?: string;
  verified?: boolean;
};

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type SafetyFlag = {
  level: "info" | "warn" | "danger";
  title: string;
  detail: string;
};

export type HolderShare = {
  address: string;
  owner?: string;
  amount: string;
  pct: number;
};

export type SafetyReport = {
  mint: string;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  mintAuthorityRenounced: boolean | null;
  freezeAuthorityRenounced: boolean | null;
  supply: string | null;
  decimals: number | null;
  topHolders: HolderShare[];
  top10Pct: number | null;
  holderSource: "rpc" | "jupiter" | "unavailable";
  lp: {
    dexId: string;
    pairAddress: string;
    liquidityUsd: number | null;
    labels: string[];
  } | null;
  flags: SafetyFlag[];
  notes: string[];
};

export type PaperPosition = {
  mint: string;
  symbol: string;
  qty: number;
  avgPrice: number;
  openedAt: number;
};

export type PaperFill = {
  id: string;
  mint: string;
  symbol: string;
  side: "buy" | "sell";
  qty: number;
  price: number;
  usd: number;
  ts: number;
};

export type PaperBook = {
  cashUsd: number;
  positions: PaperPosition[];
  fills: PaperFill[];
};

export type AgentTrace = {
  id: AgentId;
  title: string;
  content: string;
};

export type AgentsResponse = {
  configured: boolean;
  message?: string;
  answer?: string;
  agents?: AgentTrace[];
  routed?: AgentId[];
};
