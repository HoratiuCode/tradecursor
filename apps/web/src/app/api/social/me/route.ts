import { connection } from "next/server";
import { socialService, traderIdFromSession } from "@/lib/social-server";

export async function GET() {
  await connection();
  const id = await traderIdFromSession();
  const profile = await socialService().ensureProfile(id);
  return Response.json({ profile });
}

export async function POST(request: Request) {
  await connection();
  const id = await traderIdFromSession();
  const body = (await request.json()) as { displayName?: string; optedIn?: boolean };
  try {
    const service = socialService();
    await service.ensureProfile(id);
    const profile = await service.updateProfile(id, {
      displayName: body.displayName ?? "",
      optedIn: Boolean(body.optedIn),
    });
    return Response.json({ profile });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not save profile" },
      { status: 400 },
    );
  }
}
