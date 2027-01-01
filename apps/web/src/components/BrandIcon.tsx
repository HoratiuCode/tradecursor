type Props = {
  src: string;
  label: string;
};

export function BrandIcon({ src, label }: Props) {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-md border border-line bg-bg text-text">
      {/* Local Simple Icons SVG, served from /icons. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={label} className="h-5 w-5 opacity-90" />
    </span>
  );
}
