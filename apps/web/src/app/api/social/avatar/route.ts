import { connection } from "next/server";
import { defaultAvatarId, renderPresetAvatar } from "@tradecursor/core/social/avatars";
import { avatarVisibility, rejectOversizedUpload } from "@/lib/avatar-access";
import { socialService, socialStore, traderIdFromSession, viewerTraderId } from "@/lib/social-server";
import { normalizeAvatarUpload } from "@/lib/avatar-image";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  const service = socialService();
  const profile = id ? await service.getProfile(id) : null;
  const stored = id ? await service.avatarFor(id) : null;
  if (!profile || !stored) return Response.json({ error: "Avatar not found" }, { status: 404 });

  const viewer = await viewerTraderId();
  const visibility = avatarVisibility({
    optedIn: profile.optedIn,
    avatarKind: profile.avatarKind === "upload" ? "upload" : "preset",
    owner: viewer === id,
  });

  const avatar = visibility.serveUpload
    ? stored
    : {
        mime: "image/svg+xml",
        bytes: new TextEncoder().encode(
          renderPresetAvatar(profile.avatarId || defaultAvatarId(id)),
        ),
      };

  return new Response(Buffer.from(avatar.bytes), {
    headers: {
      "Content-Type": avatar.mime,
      "Cache-Control": visibility.cacheControl,
      Vary: visibility.vary,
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

    rejectOversizedUpload({ contentLength: request.headers.get("content-length") });
    const form = await request.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) throw new Error("Choose an image to upload.");
    rejectOversizedUpload({
      contentLength: request.headers.get("content-length"),
      fileSize: file.size,
    });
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
