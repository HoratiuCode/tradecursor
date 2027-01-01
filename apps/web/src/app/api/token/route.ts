import { loadTokenSnapshot } from "@tradecursor/core/dexscreener";
import { isSolanaAddress } from "@tradecursor/core/solana";

export async function GET(request: Request) {
  const mint = new URL(request.url).searchParams.get("mint")?.trim() ?? "";
  if (!isSolanaAddress(mint)) {
    return Response.json({ error: "Provide a valid Solana mint address." }, { status: 400 });
  }

  try {
    const snapshot = await loadTokenSnapshot(mint);
    if (!snapshot) {
      return Response.json({ error: "No Solana pairs found for that mint." }, { status: 404 });
    }
    return Response.json(snapshot);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Token lookup failed" },
      { status: 502 },
    );
  }
}
