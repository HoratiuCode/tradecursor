import { connection } from "next/server";
import { llmConfig, providerStatus } from "@tradecursor/core";

export async function GET() {
  await connection();
  const { configured, model } = llmConfig();
  const status = providerStatus();
  return Response.json({
    ok: true,
    llmConfigured: configured,
    model: configured ? model : null,
    provider: status.active,
    providers: status.providers,
    paperTradingOnly: true,
    mcpEndpoint: "/api/mcp",
  });
}
