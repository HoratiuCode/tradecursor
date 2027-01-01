import type { AgentId } from "../types";

const SAFETY = /safe|safety|rug|scam|holder|mint|freeze|lp\b|liquidity|risk|audit|honeypot|authority/;
const MARKET = /price|chart|volume|pump|dump|trend|flow|txn|mcap|market|candle|momentum/;
const STRATEGY = /should i|buy|sell|entry|exit|plan|strategy|paper|size|stop|trade|position/;

export function selectAgents(question: string): AgentId[] {
  const text = question.toLowerCase();
  const selected: AgentId[] = [];
  if (SAFETY.test(text)) selected.push("safety");
  if (MARKET.test(text)) selected.push("market");
  if (STRATEGY.test(text)) selected.push("strategy");
  if (selected.length === 0) return ["safety", "market", "strategy"];
  if (!selected.includes("safety") && /analy[sz]e|review|check|look at/.test(text)) {
    selected.unshift("safety");
  }
  return selected;
}

export const AGENT_TITLES: Record<AgentId, string> = {
  safety: "Safety",
  market: "Market",
  strategy: "Strategy",
};
