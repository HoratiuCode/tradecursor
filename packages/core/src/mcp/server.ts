import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { loadTokenSnapshot } from "../dexscreener";
import { searchSolanaTokens } from "../search";
import { loadCandles } from "../ohlcv";
import { loadSafetyReport } from "../safety";
import { runAgents } from "../agents/orchestrator";
import { buyPaper, emptyBook, markToMarket, sellPaper } from "../paper";
import { isSolanaAddress } from "../solana";
import type { PaperStore } from "../paper-store";
import type { Timeframe } from "../types";

export const MCP_TOOL_NAMES = [
  "search_tokens",
  "lookup_token",
  "token_stats",
  "token_candles",
  "safety_check",
  "run_agents",
  "paper_positions",
  "paper_open",
  "paper_close",
  "paper_reset",
] as const;

const TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"] as const;

function text(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

async function resolveMint(query: string): Promise<string> {
  const q = query.trim();
  if (isSolanaAddress(q)) return q;
  const hits = await searchSolanaTokens(q);
  if (!hits[0]) throw new Error(`No Solana token found for "${q}".`);
  return hits[0].mint;
}

export function createTradecursorMcpServer(paper: PaperStore) {
  const server = new McpServer({
    name: "tradecursor",
    version: "0.1.0",
  });

  server.registerTool(
    "search_tokens",
    {
      description: "Search Solana tokens by ticker or mint. Paper research only.",
      inputSchema: { query: z.string() },
    },
    async ({ query }) => text(await searchSolanaTokens(query)),
  );

  server.registerTool(
    "lookup_token",
    {
      description: "Load a Solana token snapshot from public market data.",
      inputSchema: { query: z.string() },
    },
    async ({ query }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      if (!snapshot) throw new Error("Token not found");
      return text(snapshot);
    },
  );

  server.registerTool(
    "token_stats",
    {
      description: "Return price, market cap, liquidity, volume, txns, and age for a Solana token.",
      inputSchema: { query: z.string() },
    },
    async ({ query }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      if (!snapshot) throw new Error("Token not found");
      return text({
        mint,
        symbol: snapshot.symbol,
        name: snapshot.name,
        priceUsd: snapshot.pair.priceUsd,
        marketCap: snapshot.pair.marketCap,
        fdv: snapshot.pair.fdv,
        liquidityUsd: snapshot.pair.liquidityUsd,
        volume: snapshot.pair.volume,
        txns: snapshot.pair.txns,
        priceChange: snapshot.pair.priceChange,
        pairCreatedAt: snapshot.pair.pairCreatedAt,
        dexId: snapshot.pair.dexId,
        pairAddress: snapshot.pair.pairAddress,
      });
    },
  );

  server.registerTool(
    "token_candles",
    {
      description: "Return recent OHLCV candles for a Solana token.",
      inputSchema: {
        query: z.string(),
        timeframe: z.enum(TIMEFRAMES).optional(),
      },
    },
    async ({ query, timeframe }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      if (!snapshot) throw new Error("Token not found");
      const tf = (timeframe ?? "15m") as Timeframe;
      const candles = await loadCandles({ mint, pool: snapshot.pair.pairAddress, timeframe: tf });
      return text({ mint, timeframe: tf, ...candles });
    },
  );

  server.registerTool(
    "safety_check",
    {
      description: "Check mint authority, freeze authority, holder concentration, and liquidity. Not a guarantee.",
      inputSchema: { query: z.string() },
    },
    async ({ query }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      return text(await loadSafetyReport(mint, snapshot));
    },
  );

  server.registerTool(
    "run_agents",
    {
      description: "Run the Safety, Market, and Strategy agents. Research only, not financial advice.",
      inputSchema: {
        query: z.string(),
        question: z.string(),
        timeframe: z.enum(TIMEFRAMES).optional(),
      },
    },
    async ({ query, question, timeframe }) => {
      const mint = await resolveMint(query);
      return text(await runAgents({ mint, question, timeframe: timeframe as Timeframe | undefined }));
    },
  );

  server.registerTool(
    "paper_positions",
    {
      description: "Show the simulated paper book. No wallet and no real positions.",
      inputSchema: {},
    },
    async () => {
      const book = paper.read();
      return text({ ...book, marks: markToMarket(book, {}), paperOnly: true });
    },
  );

  server.registerTool(
    "paper_open",
    {
      description: "Open or add to a simulated paper position. Does not touch a wallet or send a transaction.",
      inputSchema: {
        query: z.string(),
        usd: z.number().positive(),
      },
    },
    async ({ query, usd }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      const price = snapshot?.pair.priceUsd;
      if (!snapshot || price == null) throw new Error("Token price unavailable");
      const next = buyPaper(paper.read(), { mint, symbol: snapshot.symbol, usd, price });
      paper.write(next);
      return text({ paperOnly: true, book: next });
    },
  );

  server.registerTool(
    "paper_close",
    {
      description: "Close a simulated paper position. Does not touch a wallet or send a transaction.",
      inputSchema: {
        query: z.string(),
        qty: z.number().positive().optional(),
      },
    },
    async ({ query, qty }) => {
      const mint = await resolveMint(query);
      const snapshot = await loadTokenSnapshot(mint);
      const price = snapshot?.pair.priceUsd;
      if (!price) throw new Error("Token price unavailable");
      const book = paper.read();
      const position = book.positions.find((item) => item.mint === mint);
      if (!position) throw new Error("No paper position for that token");
      const next = sellPaper(book, { mint, qty: qty ?? position.qty, price });
      paper.write(next);
      return text({ paperOnly: true, book: next });
    },
  );

  server.registerTool(
    "paper_reset",
    {
      description: "Reset the simulated paper book to the starting cash balance.",
      inputSchema: {},
    },
    async () => {
      const next = emptyBook();
      paper.write(next);
      return text({ paperOnly: true, book: next });
    },
  );

  return server;
}
