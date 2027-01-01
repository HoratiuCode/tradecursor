import { loadCandles, summarizeCandles } from "../ohlcv";
import { loadSafetyReport } from "../safety";
import { loadTokenSnapshot } from "../dexscreener";
import { chatComplete, llmConfig } from "./llm";
import {
  MARKET_PROMPT,
  ORCHESTRATOR_PROMPT,
  SAFETY_PROMPT,
  STRATEGY_PROMPT,
} from "./prompts";
import { AGENT_TITLES, selectAgents } from "./router";
import type { AgentId, AgentsResponse, Timeframe } from "../types";

const AGENT_PROMPTS: Record<AgentId, string> = {
  safety: SAFETY_PROMPT,
  market: MARKET_PROMPT,
  strategy: STRATEGY_PROMPT,
};

export async function runAgents(input: {
  mint: string;
  question: string;
  timeframe?: Timeframe;
}): Promise<AgentsResponse> {
  const snapshot = await loadTokenSnapshot(input.mint);
  if (!snapshot) {
    return { configured: llmConfig().configured, message: "Token not found on Solana DexScreener pairs." };
  }

  const timeframe = input.timeframe ?? "15m";
  const [safety, candles] = await Promise.all([
    loadSafetyReport(input.mint, snapshot),
    loadCandles({ mint: input.mint, pool: snapshot.pair.pairAddress, timeframe }).catch(() => ({
      candles: [],
      source: "none",
    })),
  ]);

  const facts = {
    token: {
      mint: snapshot.mint,
      name: snapshot.name,
      symbol: snapshot.symbol,
      pair: snapshot.pair.pairAddress,
      dex: snapshot.pair.dexId,
      priceUsd: snapshot.pair.priceUsd,
      marketCap: snapshot.pair.marketCap,
      fdv: snapshot.pair.fdv,
      liquidityUsd: snapshot.pair.liquidityUsd,
      volume: snapshot.pair.volume,
      txns: snapshot.pair.txns,
      priceChange: snapshot.pair.priceChange,
      pairCreatedAt: snapshot.pair.pairCreatedAt,
    },
    safety,
    candles: {
      timeframe,
      source: candles.source,
      summary: summarizeCandles(candles.candles),
      lastBars: candles.candles.slice(-12),
    },
  };

  const { configured } = llmConfig();
  if (!configured) {
    return {
      configured: false,
      message:
        "No AI provider is available. Set OPENAI_API_KEY or ANTHROPIC_API_KEY, or install and sign in to the Claude Code CLI (`claude`) or Codex CLI (`codex`). Chart and stats still work without a provider.",
      answer: factsBrief(facts),
    };
  }

  const routed = selectAgents(input.question);
  const traces = await Promise.all(
    routed.map(async (id) => {
      const content = await chatComplete([
        { role: "system", content: AGENT_PROMPTS[id] },
        {
          role: "user",
          content: `Question: ${input.question}\n\nFacts JSON:\n${JSON.stringify(facts, null, 2)}`,
        },
      ]);
      return { id, title: AGENT_TITLES[id], content };
    }),
  );

  const answer = await chatComplete([
    { role: "system", content: ORCHESTRATOR_PROMPT },
    {
      role: "user",
      content: [
        `User question: ${input.question}`,
        `Facts JSON:\n${JSON.stringify(facts, null, 2)}`,
        ...traces.map((trace) => `${trace.title} agent:\n${trace.content}`),
      ].join("\n\n"),
    },
  ]);

  return { configured: true, answer, agents: traces, routed };
}

function factsBrief(facts: {
  token: { symbol: string; priceUsd: number | null; liquidityUsd: number | null };
  safety: { flags: Array<{ title: string; detail: string }> };
}): string {
  const flags = facts.safety.flags
    .slice(0, 4)
    .map((flag) => `• ${flag.title}: ${flag.detail}`)
    .join("\n");
  return [
    `Live facts for ${facts.token.symbol} are loaded, but the language model is offline.`,
    `Price: ${facts.token.priceUsd ?? "unknown"} · Liquidity: ${facts.token.liquidityUsd ?? "unknown"}`,
    flags,
  ].join("\n");
}
