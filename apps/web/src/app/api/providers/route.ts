import { connection } from "next/server";
import {
  providerStatus,
  setRuntimeKeys,
  setRuntimeProvider,
  type ProviderId,
} from "@tradecursor/core";

const PROVIDERS = new Set<ProviderId>(["auto", "openai", "anthropic", "claude-cli", "codex-cli"]);

export async function GET() {
  await connection();
  return Response.json({
    ...providerStatus(),
    localCliNote:
      "Claude Code and Codex CLIs can run only when this web server is started on the same machine, for example with `tradecursor web`. A remote deploy cannot spawn those CLIs. Use an API key there.",
    paperTradingOnly: true,
  });
}

export async function POST(request: Request) {
  await connection();
  const body = (await request.json()) as {
    provider?: ProviderId;
    openaiKey?: string;
    anthropicKey?: string;
  };
  if (body.provider) {
    if (!PROVIDERS.has(body.provider)) {
      return Response.json({ error: "Unknown provider." }, { status: 400 });
    }
    setRuntimeProvider(body.provider);
  }
  if (body.openaiKey !== undefined || body.anthropicKey !== undefined) {
    setRuntimeKeys({ openaiKey: body.openaiKey, anthropicKey: body.anthropicKey });
  }
  return Response.json(providerStatus());
}
