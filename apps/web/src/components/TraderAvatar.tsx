export function avatarSrc(traderId: string, updatedAt = 0) {
  return `/api/social/avatar?id=${encodeURIComponent(traderId)}&v=${updatedAt}`;
}

export function TraderAvatar({
  traderId,
  name,
  updatedAt = 0,
  size = 28,
}: {
  traderId: string;
  name: string;
  updatedAt?: number;
  size?: number;
}) {
  return (
    // Avatars are served by this app, including generated SVGs and uploaded images.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={avatarSrc(traderId, updatedAt)}
      alt=""
      width={size}
      height={size}
      className="rounded-md border border-line bg-panel-2 object-cover"
      title={name}
    />
  );
}
