import { connection } from "next/server";
import { socialService, socialStore, traderIdFromSession } from "@/lib/social-server";
import { normalizeAvatarUpload } from "@/lib/avatar-image";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  const avatar = await socialService().avatarFor(id);
  if (!avatar) return Response.json({ error: "Avatar not found" }, { status: 404 });
  return new Response(Buffer.from(avatar.bytes), {
    headers: {
      "Content-Type": avatar.mime,
      "Cache-Control": "public, max-age=60",
    },
  });
}

export async function POST(request: Request) {
  await connection();
  const traderId = await traderIdFromSession();
  const contentType = request.headers.get("content-type") ?? "";
  try {
    const service = socialService();
    await service.ensureProfile(traderId);
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { avatarId?: string };
      const profile = await service.setPresetAvatar(traderId, body.avatarId ?? "");
      return Response.json({ profile });
    }

    const form = await request.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) throw new Error("Choose an image to upload.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const normalized = await normalizeAvatarUpload(bytes);
    await socialStore.writeAvatar(traderId, normalized);
    const profile = await service.markUploadedAvatar(traderId);
    return Response.json({ profile });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not update avatar" },
      { status: 400 },
    );
  }
}
