import { searchSolanaTokens } from "@tradecursor/core/dexscreener";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!query) return Response.json({ hits: [] });

  try {
    const hits = await searchSolanaTokens(query);
    return Response.json({ hits });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Search failed" },
      { status: 502 },
    );
  }
}
