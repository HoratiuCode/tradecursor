import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { socialService } from "@/lib/social-server";
import { avatarPngDataUri } from "@/lib/avatar-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  let name = "tradecursor";
  let pnl = "—";
  let win = "—";
  let trades = "0";
  let demo = false;
  let avatarSrc: string | null = null;
  try {
    const view = await socialService().profile(id);
    name = view.profile.displayName;
    pnl = `${view.stats.pnlPct >= 0 ? "+" : ""}${view.stats.pnlPct.toFixed(2)}%`;
    win = view.stats.winRate == null ? "—" : `${view.stats.winRate.toFixed(0)}%`;
    trades = String(view.stats.trades);
    demo = view.profile.isDemo;
    const avatar = await socialService().avatarFor(id);
    if (avatar) avatarSrc = await avatarPngDataUri(avatar.bytes);
  } catch {
    name = "Private trader";
  }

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
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28, color: "#8aa4ff" }}>
          <span>tradecursor</span>
          <span>paper only</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarSrc} width={128} height={128} alt="" style={{ borderRadius: 24 }} />
          ) : null}
          <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 64, fontWeight: 700 }}>{name}</div>
          {demo ? <div style={{ marginTop: 12, fontSize: 28, color: "#e6b450" }}>Demo trader · example account</div> : null}
          </div>
        </div>
        <div style={{ display: "flex", gap: 48, fontSize: 36 }}>
          <span>PnL {pnl}</span>
          <span>Win {win}</span>
          <span>{trades} trades</span>
        </div>
        <div style={{ fontSize: 22, color: "#8b93a7" }}>Not financial advice. Paper trades only.</div>
      </div>
    ),
    size,
  );
}
