import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { socialService } from "@/lib/social-server";
import { avatarPngDataUri } from "@/lib/avatar-image";

export async function GET(request: Request) {
  await connection();
  const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
  const view = await socialService()
    .profile(id)
    .catch(() => null);
  if (!view) return Response.json({ error: "Profile not found" }, { status: 404 });

  const pnl = `${view.stats.pnlPct >= 0 ? "+" : ""}${view.stats.pnlPct.toFixed(2)}%`;
  const avatar = await socialService().avatarFor(view.profile.id);
  const avatarSrc = avatar ? await avatarPngDataUri(avatar.bytes) : null;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0b0d11",
          color: "#e8eaef",
          padding: 64,
        }}
      >
        <div style={{ display: "flex", fontSize: 28, color: "#8aa4ff" }}>tradecursor · paper profile</div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarSrc} width={128} height={128} alt="" style={{ borderRadius: 24 }} />
          ) : null}
          <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 64, fontWeight: 700 }}>{view.profile.displayName}</div>
          {view.profile.isDemo ? (
            <div style={{ marginTop: 12, fontSize: 28, color: "#e6b450" }}>Demo trader · example account</div>
          ) : null}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 36 }}>PnL {pnl}</div>
        <div style={{ fontSize: 22, color: "#8b93a7" }}>Not financial advice. Paper trades only.</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Content-Disposition": `attachment; filename="${view.profile.displayName.replace(/[^A-Za-z0-9]+/g, "-")}-paper.png"`,
      },
    },
  );
}
