import { connection } from "next/server";
import { socialService } from "@/lib/social-server";

export async function GET() {
  await connection();
  try {
    return Response.json(await socialService().radar());
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Radar failed" },
      { status: 502 },
    );
  }
}
