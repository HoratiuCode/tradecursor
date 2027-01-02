import { connection } from "next/server";
import { socialService, traderIdFromSession } from "@/lib/social-server";

export async function POST(request: Request) {
  await connection();
  const id = await traderIdFromSession();
  const body = (await request.json()) as { fillId?: string };
  try {
    const service = socialService();
    await service.ensureProfile(id);
    const result = await service.copyTrade(id, body.fillId ?? "");
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Copy failed" },
      { status: 400 },
    );
  }
}
