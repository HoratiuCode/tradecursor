import { connection } from "next/server";
import { socialService } from "@/lib/social-server";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  try {
    return Response.json(await socialService().profile(id));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Profile not found" },
      { status: 404 },
    );
  }
}
