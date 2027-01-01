import { loadJupiterAudit } from "./jupiter";
import { getLargestHolders, getMintAccount } from "./rpc";
import type { SafetyFlag, SafetyReport, TokenSnapshot } from "./types";

function pctOfSupply(amount: string, supply: string): number | null {
  try {
    const amountN = Number(amount);
    const supplyN = Number(supply);
    if (!Number.isFinite(amountN) || !Number.isFinite(supplyN) || supplyN <= 0) return null;
    return (amountN / supplyN) * 100;
  } catch {
    return null;
  }
}

export function buildSafetyFlags(report: Omit<SafetyReport, "flags">): SafetyFlag[] {
  const flags: SafetyFlag[] = [];

  if (report.mintAuthorityRenounced === false) {
    flags.push({
      level: "danger",
      title: "Mint authority is still active",
      detail:
        "The mint authority can create more tokens. That is a common rug and dilution risk.",
    });
  } else if (report.mintAuthorityRenounced === true) {
    flags.push({
      level: "info",
      title: "Mint authority renounced",
      detail: "No mint authority is set, so new supply cannot be minted through the mint account.",
    });
  }

  if (report.freezeAuthorityRenounced === false) {
    flags.push({
      level: "danger",
      title: "Freeze authority is still active",
      detail: "A freeze authority can freeze token accounts and block sells.",
    });
  } else if (report.freezeAuthorityRenounced === true) {
    flags.push({
      level: "info",
      title: "Freeze authority renounced",
      detail: "No freeze authority is set on the mint.",
    });
  }

  if (report.top10Pct != null) {
    if (report.top10Pct >= 50) {
      flags.push({
        level: "danger",
        title: "Top holders control a majority of supply",
        detail: `The largest holders account for about ${report.top10Pct.toFixed(1)}% of supply.`,
      });
    } else if (report.top10Pct >= 30) {
      flags.push({
        level: "warn",
        title: "Holder concentration is elevated",
        detail: `The largest holders account for about ${report.top10Pct.toFixed(1)}% of supply.`,
      });
    } else {
      flags.push({
        level: "info",
        title: "Holder concentration looks moderate",
        detail: `The largest holders account for about ${report.top10Pct.toFixed(1)}% of supply.`,
      });
    }
  }

  const liquidity = report.lp?.liquidityUsd;
  if (liquidity != null) {
    if (liquidity < 10_000) {
      flags.push({
        level: "danger",
        title: "Very thin liquidity",
        detail: `The top pair shows about $${Math.round(liquidity).toLocaleString()} of liquidity.`,
      });
    } else if (liquidity < 50_000) {
      flags.push({
        level: "warn",
        title: "Liquidity is modest",
        detail: `The top pair shows about $${Math.round(liquidity).toLocaleString()} of liquidity.`,
      });
    } else {
      flags.push({
        level: "info",
        title: "Liquidity is present on the top pair",
        detail: `The top pair shows about $${Math.round(liquidity).toLocaleString()} of liquidity on ${report.lp?.dexId}.`,
      });
    }
  }

  flags.push({
    level: "warn",
    title: "LP lock or burn is not fully verified",
    detail:
      "v1 reports pool liquidity from DexScreener. It does not prove that LP tokens are locked or burned.",
  });

  return flags;
}

export async function loadSafetyReport(
  mint: string,
  snapshot: TokenSnapshot | null,
): Promise<SafetyReport> {
  const notes: string[] = [];
  let mintAuthority: string | null = null;
  let freezeAuthority: string | null = null;
  let mintAuthorityRenounced: boolean | null = null;
  let freezeAuthorityRenounced: boolean | null = null;
  let supply: string | null = null;
  let decimals: number | null = null;
  let topHolders: SafetyReport["topHolders"] = [];
  let top10Pct: number | null = null;
  let holderSource: SafetyReport["holderSource"] = "unavailable";

  try {
    const mintAccount = await getMintAccount(mint);
    if (mintAccount) {
      mintAuthority = mintAccount.mintAuthority;
      freezeAuthority = mintAccount.freezeAuthority;
      mintAuthorityRenounced = mintAccount.mintAuthority == null;
      freezeAuthorityRenounced = mintAccount.freezeAuthority == null;
      supply = mintAccount.supply;
      decimals = mintAccount.decimals;
    } else {
      notes.push("Solana RPC did not return a parsed mint account.");
    }
  } catch (error) {
    notes.push(
      `Mint account lookup failed: ${error instanceof Error ? error.message : "unknown error"}.`,
    );
  }

  try {
    const holders = await getLargestHolders(mint);
    if (holders.length > 0 && supply) {
      topHolders = holders.map((holder) => ({
        address: holder.address,
        owner: holder.owner,
        amount: holder.amount,
        pct: pctOfSupply(holder.amount, supply) ?? 0,
      }));
      top10Pct = topHolders.reduce((sum, holder) => sum + holder.pct, 0);
      holderSource = "rpc";
    }
  } catch (error) {
    notes.push(
      `Largest-holder lookup failed: ${error instanceof Error ? error.message : "unknown error"}.`,
    );
  }

  if (
    mintAuthorityRenounced == null ||
    freezeAuthorityRenounced == null ||
    holderSource === "unavailable"
  ) {
    try {
      const audit = await loadJupiterAudit(mint);
      if (audit) {
        if (mintAuthorityRenounced == null && audit.mintAuthorityDisabled != null) {
          mintAuthorityRenounced = audit.mintAuthorityDisabled;
        }
        if (freezeAuthorityRenounced == null && audit.freezeAuthorityDisabled != null) {
          freezeAuthorityRenounced = audit.freezeAuthorityDisabled;
        }
        if (holderSource === "unavailable" && audit.topHoldersPercentage != null) {
          top10Pct = audit.topHoldersPercentage;
          holderSource = "jupiter";
          notes.push("Top-holder concentration is from Jupiter audit data because RPC holder lookup was unavailable.");
        }
        if (audit.holderCount != null) {
          notes.push(`Jupiter reports about ${audit.holderCount.toLocaleString()} holders.`);
        }
      }
    } catch (error) {
      notes.push(
        `Jupiter audit lookup failed: ${error instanceof Error ? error.message : "unknown error"}.`,
      );
    }
  }

  const lp = snapshot
    ? {
        dexId: snapshot.pair.dexId,
        pairAddress: snapshot.pair.pairAddress,
        liquidityUsd: snapshot.pair.liquidityUsd,
        labels: snapshot.pair.labels,
      }
    : null;

  const base: Omit<SafetyReport, "flags"> = {
    mint,
    mintAuthority,
    freezeAuthority,
    mintAuthorityRenounced,
    freezeAuthorityRenounced,
    supply,
    decimals,
    topHolders,
    top10Pct,
    holderSource,
    lp,
    notes,
  };

  return { ...base, flags: buildSafetyFlags(base) };
}
