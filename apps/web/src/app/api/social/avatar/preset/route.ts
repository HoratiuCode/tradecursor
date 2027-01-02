import { connection } from "next/server";
import { isPresetAvatarId, renderPresetAvatar } from "@tradecursor/core";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  if (!isPresetAvatarId(id)) return Response.json({ error: "Unknown avatar" }, { status: 404 });
  return new Response(renderPresetAvatar(id), {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
