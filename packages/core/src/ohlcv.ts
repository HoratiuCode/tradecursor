import { fetchJson, toNumber } from "./http";
import { withCache } from "./cache";
import type { Candle, Timeframe } from "./types";

type GeckoOhlcv = {
  data?: {
    attributes?: {
      ohlcv_list?: Array<[number, number, number, number, number, number]>;
    };
  };
};

type DexPaprikaBar = {
  time_open?: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
};

type BirdeyeOhlcv = {
  data?: {
    items?: Array<{
      unixTime?: number;
      o?: number;
      h?: number;
      l?: number;
      c?: number;
      v?: number;
    }>;
  };
};

const GECKO_TF: Record<Timeframe, { path: string; aggregate: number }> = {
  "5m": { path: "minute", aggregate: 5 },
  "15m": { path: "minute", aggregate: 15 },
  "1h": { path: "hour", aggregate: 1 },
  "4h": { path: "hour", aggregate: 4 },
  "1d": { path: "day", aggregate: 1 },
};

const BIRDEYE_TF: Record<Timeframe, string> = {
  "5m": "5m",
  "15m": "15m",
  "1h": "1H",
  "4h": "4H",
  "1d": "1D",
};

const JUPITER_TF: Record<Timeframe, string> = {
  "5m": "5_MINUTE",
  "15m": "15_MINUTE",
  "1h": "1_HOUR",
  "4h": "4_HOUR",
  "1d": "1_DAY",
};

type JupiterChart = {
  candles?: Array<{
    time?: number;
    open?: number;
    high?: number;
    low?: number;
    close?: number;
    volume?: number;
  }>;
};

export function parseGeckoCandles(
  list: Array<[number, number, number, number, number, number]> | undefined,
): Candle[] {
  if (!list?.length) return [];
  return list
    .map(([time, open, high, low, close, volume]) => ({
      time,
      open,
      high,
      low,
      close,
      volume,
    }))
    .filter((candle) => Number.isFinite(candle.time) && Number.isFinite(candle.close))
    .sort((a, b) => a.time - b.time);
}

export function parseJupiterCandles(payload: JupiterChart | undefined): Candle[] {
  return (payload?.candles ?? [])
    .map((item) => ({
      time: item.time ?? NaN,
      open: item.open ?? NaN,
      high: item.high ?? NaN,
      low: item.low ?? NaN,
      close: item.close ?? NaN,
      volume: item.volume ?? 0,
    }))
    .filter((candle) => Number.isFinite(candle.time) && Number.isFinite(candle.close))
    .sort((a, b) => a.time - b.time);
}

export function parsePaprikaCandles(bars: DexPaprikaBar[] | undefined): Candle[] {
  if (!bars?.length) return [];
  return bars
    .map((bar) => {
      const time = bar.time_open ? Math.floor(Date.parse(bar.time_open) / 1000) : NaN;
      return {
        time,
        open: toNumber(bar.open) ?? NaN,
        high: toNumber(bar.high) ?? NaN,
        low: toNumber(bar.low) ?? NaN,
        close: toNumber(bar.close) ?? NaN,
        volume: toNumber(bar.volume) ?? 0,
      };
    })
    .filter((candle) => Number.isFinite(candle.time) && Number.isFinite(candle.close))
    .sort((a, b) => a.time - b.time);
}

async function fromBirdeye(mint: string, timeframe: Timeframe): Promise<Candle[]> {
  const key = process.env.BIRDEYE_API_KEY;
  if (!key) return [];
  const now = Math.floor(Date.now() / 1000);
  const lookback =
    timeframe === "1d" ? 90 * 86400 : timeframe === "4h" ? 30 * 86400 : 7 * 86400;
  const url = new URL("https://public-api.birdeye.so/defi/ohlcv");
  url.searchParams.set("address", mint);
  url.searchParams.set("type", BIRDEYE_TF[timeframe]);
  url.searchParams.set("time_from", String(now - lookback));
  url.searchParams.set("time_to", String(now));
  const data = await fetchJson<BirdeyeOhlcv>(url.toString(), {
    headers: { "X-API-KEY": key, "x-chain": "solana" },
  });
  return (data.data?.items ?? [])
    .map((item) => ({
      time: item.unixTime ?? NaN,
      open: item.o ?? NaN,
      high: item.h ?? NaN,
      low: item.l ?? NaN,
      close: item.c ?? NaN,
      volume: item.v ?? 0,
    }))
    .filter((candle) => Number.isFinite(candle.time) && Number.isFinite(candle.close))
    .sort((a, b) => a.time - b.time);
}

async function fromJupiter(mint: string, timeframe: Timeframe): Promise<Candle[]> {
  const url = new URL(`https://datapi.jup.ag/v2/charts/${encodeURIComponent(mint)}`);
  url.searchParams.set("interval", JUPITER_TF[timeframe]);
  url.searchParams.set("to", String(Date.now()));
  url.searchParams.set("candles", "200");
  url.searchParams.set("type", "price");
  url.searchParams.set("quote", "usd");
  const data = await fetchJson<JupiterChart>(url.toString());
  return parseJupiterCandles(data);
}

async function fromGecko(pool: string, timeframe: Timeframe): Promise<Candle[]> {
  const spec = GECKO_TF[timeframe];
  const url = `https://api.geckoterminal.com/api/v2/networks/solana/pools/${encodeURIComponent(pool)}/ohlcv/${spec.path}?aggregate=${spec.aggregate}&limit=200&currency=usd`;
  const data = await fetchJson<GeckoOhlcv>(url);
  return parseGeckoCandles(data.data?.attributes?.ohlcv_list);
}

async function fetchPaprika(pool: string, interval: string): Promise<Candle[]> {
  const url = `https://api.dexpaprika.com/networks/solana/pools/${encodeURIComponent(pool)}/ohlcv?start=-24h&limit=100&interval=${interval}`;
  const data = await fetchJson<DexPaprikaBar[]>(url);
  return parsePaprikaCandles(Array.isArray(data) ? data : []);
}

async function fromPaprika(pool: string, timeframe: Timeframe): Promise<Candle[]> {
  const interval =
    timeframe === "1d" ? "24h" : timeframe === "4h" ? "6h" : timeframe === "1h" ? "1h" : timeframe === "15m" ? "15m" : "5m";
  try {
    return await fetchPaprika(pool, interval);
  } catch (error) {
    if (interval === "5m" || interval === "15m") {
      return fetchPaprika(pool, "1h");
    }
    throw error;
  }
}

export async function loadCandles(options: {
  mint: string;
  pool: string;
  timeframe: Timeframe;
}): Promise<{ candles: Candle[]; source: string }> {
  const { mint, pool, timeframe } = options;
  return withCache(`ohlcv:${pool}:${timeframe}`, 20_000, async () => {
    const attempts: Array<() => Promise<{ candles: Candle[]; source: string }>> = [
      async () => ({ candles: await fromBirdeye(mint, timeframe), source: "birdeye" }),
      async () => ({ candles: await fromJupiter(mint, timeframe), source: "jupiter" }),
      async () => ({ candles: await fromGecko(pool, timeframe), source: "geckoterminal" }),
      async () => ({ candles: await fromPaprika(pool, timeframe), source: "dexpaprika" }),
    ];

    for (const attempt of attempts) {
      try {
        const result = await attempt();
        if (result.candles.length > 0) return result;
      } catch {
        // Try the next public source.
      }
    }

    return { candles: [], source: "none" };
  });
}

export function summarizeCandles(candles: Candle[]) {
  if (candles.length === 0) {
    return {
      count: 0,
      firstClose: null,
      lastClose: null,
      changePct: null,
      high: null,
      low: null,
      volume: 0,
    };
  }
  const first = candles[0];
  const last = candles[candles.length - 1];
  const high = Math.max(...candles.map((candle) => candle.high));
  const low = Math.min(...candles.map((candle) => candle.low));
  const volume = candles.reduce((sum, candle) => sum + candle.volume, 0);
  const changePct =
    first.close !== 0 ? ((last.close - first.close) / first.close) * 100 : null;
  return {
    count: candles.length,
    firstClose: first.close,
    lastClose: last.close,
    changePct,
    high,
    low,
    volume,
  };
}
