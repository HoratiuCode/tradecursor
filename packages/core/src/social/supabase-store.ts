import type { SocialDatabase, SocialStore } from "./types";

/**
 * Skeleton for a future hosted adapter. It does not connect to Supabase and
 * does not read credentials. Wire a real client here later, and keep price
 * writes on the server. See docs/social-backend.md.
 */
export function supabaseSocialStore(): SocialStore {
  const unavailable = () => {
    throw new Error(
      "Supabase social store is a stub. Use the local demo adapter until a backend is configured.",
    );
  };

  return {
    async read(): Promise<SocialDatabase> {
      return unavailable();
    },
    async write(): Promise<void> {
      unavailable();
    },
    async mutate(): Promise<never> {
      return unavailable();
    },
    async readAvatar(): Promise<null> {
      return unavailable();
    },
    async writeAvatar(): Promise<void> {
      unavailable();
    },
  };
}
