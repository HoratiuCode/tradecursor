import { runAgents } from "@tradecursor/core/agents/orchestrator";
import { isSolanaAddress } from "@tradecursor/core/solana";
import type { Timeframe } from "@tradecursor/core/types";

export async function POST(request: Request) {
  let body: { mint?: string; question?: string; timeframe?: Timeframe };
  try {
    body = (await request.json()) as { mint?: string; question?: string; timeframe?: Timeframe };
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const mint = body.mint?.trim() ?? "";
  const question = body.question?.trim() ?? "";
  if (!isSolanaAddress(mint)) {
    return Response.json({ error: "Provide a valid Solana mint address." }, { status: 400 });
  }
  if (!question) {
    return Response.json({ error: "Ask a question about the open token." }, { status: 400 });
  }

  try {
    const result = await runAgents({ mint, question, timeframe: body.timeframe });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Agent run failed" },
      { status: 502 },
    );
  }
}
