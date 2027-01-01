import { connection } from "next/server";
import { llmConfig } from "@tradecursor/core/agents/llm";

export async function GET() {
  await connection();
  const { configured, model, baseUrl } = llmConfig();
  return Response.json({
    ok: true,
    llmConfigured: configured,
    model: configured ? model : null,
    provider: configured ? baseUrl : null,
    paperTradingOnly: true,
  });
}
