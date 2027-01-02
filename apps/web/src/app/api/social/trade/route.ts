import { connection } from "next/server";
import { socialService, traderIdFromSession } from "@/lib/social-server";

export async function POST(request: Request) {
  await connection();
  const id = await traderIdFromSession();
  const body = (await request.json()) as {
    mint?: string;
    side?: "buy" | "sell";
    usd?: number;
    qty?: number;
    price?: unknown;
  };
  try {
    const service = socialService();
    await service.ensureProfile(id);
    const result = await service.executeTrade(id, {
      mint: body.mint ?? "",
      side: body.side === "sell" ? "sell" : "buy",
      usd: body.usd,
      qty: body.qty,
      price: body.price,
    });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Paper trade failed" },
      { status: 400 },
    );
  }
}
