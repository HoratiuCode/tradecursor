export const PRESET_AVATAR_IDS = Array.from({ length: 20 }, (_, index) => `avatar-${String(index + 1).padStart(2, "0")}`);

export const AVATAR_MAX_BYTES = 2_000_000;
export const AVATAR_SIZE = 256;

const PALETTES = [
  ["#151a24", "#8aa4ff", "#3dd68c"],
  ["#17141f", "#f07178", "#e6b450"],
  ["#12181c", "#3dd68c", "#8aa4ff"],
  ["#1a1620", "#e6b450", "#f07178"],
  ["#141820", "#c4b5fd", "#8aa4ff"],
] as const;

export type StoredAvatar = {
  mime: "image/webp" | "image/png" | "image/jpeg" | "image/svg+xml";
  bytes: Uint8Array;
};

export function isPresetAvatarId(id: string) {
  return PRESET_AVATAR_IDS.includes(id);
}

export function defaultAvatarId(traderId: string) {
  let hash = 2166136261;
  for (let index = 0; index < traderId.length; index += 1) {
    hash ^= traderId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return PRESET_AVATAR_IDS[(hash >>> 0) % PRESET_AVATAR_IDS.length]!;
}

export function avatarInitials(displayName: string) {
  const parts = displayName
    .replace(/^Demo ·\s*/, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = (parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "");
  return letters.toUpperCase();
}

export function detectImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function renderPresetAvatar(avatarId: string) {
  const index = Math.max(0, PRESET_AVATAR_IDS.indexOf(avatarId));
  const [bg, accent, secondary] = PALETTES[index % PALETTES.length]!;
  const motif = index % 5;
  const eyeY = 46 + (index % 3);
  const accessory =
    motif === 0
      ? `<rect x="28" y="70" width="8" height="22" fill="${secondary}"/><rect x="40" y="62" width="8" height="30" fill="${accent}"/><rect x="52" y="74" width="8" height="18" fill="${secondary}"/>`
      : motif === 1
        ? `<path d="M46 68 L58 92 L34 92 Z" fill="${accent}"/><circle cx="46" cy="62" r="5" fill="${secondary}"/>`
        : motif === 2
          ? `<rect x="30" y="40" width="36" height="10" rx="3" fill="${accent}"/><circle cx="40" cy="${eyeY}" r="4" fill="#e8eaef"/><circle cx="56" cy="${eyeY}" r="4" fill="#e8eaef"/>`
          : motif === 3
            ? `<path d="M30 78 C40 62, 56 62, 66 78" fill="none" stroke="${accent}" stroke-width="4"/><circle cx="64" cy="34" r="6" fill="${secondary}"/>`
            : `<rect x="34" y="66" width="28" height="18" rx="4" fill="${secondary}"/><path d="M38 66 L48 54 L58 66" fill="${accent}"/>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96" role="img">
  <rect width="96" height="96" rx="18" fill="${bg}"/>
  <circle cx="48" cy="40" r="18" fill="#222836"/>
  <circle cx="41" cy="${eyeY - 2}" r="2.4" fill="#e8eaef"/>
  <circle cx="55" cy="${eyeY - 2}" r="2.4" fill="#e8eaef"/>
  ${accessory}
  <rect x="10" y="10" width="18" height="4" rx="2" fill="${accent}" opacity="0.8"/>
</svg>`;
}
