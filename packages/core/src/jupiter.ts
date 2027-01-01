import { fetchJson, toNumber } from "./http";
import { withCache } from "./cache";

export type JupiterAudit = {
  mintAuthorityDisabled?: boolean;
  freezeAuthorityDisabled?: boolean;
  topHoldersPercentage?: number;
  holderCount?: number;
};

type JupiterAsset = {
  id?: string;
  holderCount?: number;
  audit?: {
    mintAuthorityDisabled?: boolean;
    freezeAuthorityDisabled?: boolean;
    topHoldersPercentage?: number;
  };
};

export async function loadJupiterAudit(mint: string): Promise<JupiterAudit | null> {
  return withCache(`jup:${mint}`, 60_000, async () => {
    const data = await fetchJson<JupiterAsset[]>(
      `https://datapi.jup.ag/v1/assets/search?query=${encodeURIComponent(mint)}`,
    );
    const asset = data.find((item) => item.id === mint) ?? data[0];
    if (!asset) return null;
    return {
      mintAuthorityDisabled: asset.audit?.mintAuthorityDisabled,
      freezeAuthorityDisabled: asset.audit?.freezeAuthorityDisabled,
      topHoldersPercentage: toNumber(asset.audit?.topHoldersPercentage) ?? undefined,
      holderCount: toNumber(asset.holderCount) ?? undefined,
    };
  });
}
