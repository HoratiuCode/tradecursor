import { loadTokenSnapshot } from "@tradecursor/core/dexscreener";
import { loadSafetyReport } from "@tradecursor/core/safety";
import { isSolanaAddress } from "@tradecursor/core/solana";

export async function GET(request: Request) {
  const mint = new URL(request.url).searchParams.get("mint")?.trim() ?? "";
  if (!isSolanaAddress(mint)) {
    return Response.json({ error: "Provide a valid Solana mint address." }, { status: 400 });
  }

  try {
    const snapshot = await loadTokenSnapshot(mint);
    const report = await loadSafetyReport(mint, snapshot);
    return Response.json(report);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Safety lookup failed" },
      { status: 502 },
    );
  }
}
