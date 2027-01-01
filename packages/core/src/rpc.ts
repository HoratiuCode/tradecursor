import { fetchJson } from "./http";

type RpcSuccess<T> = { result: T; error?: undefined };
type RpcFailure = { result?: undefined; error: { code: number; message: string } };

function rpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const body = await fetchJson<RpcSuccess<T> | RpcFailure>(rpcUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      if ("error" in body && body.error) {
        throw new Error(body.error.message || `RPC ${method} failed`);
      }
      return (body as RpcSuccess<T>).result;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : "";
      const retryable = message.includes("429") || message.toLowerCase().includes("too many");
      if (!retryable || attempt === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`RPC ${method} failed`);
}

export type ParsedMint = {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  supply: string;
  decimals: number;
};

export async function getMintAccount(mint: string): Promise<ParsedMint | null> {
  const result = await rpcCall<{
    value: {
      data?: {
        parsed?: {
          info?: {
            mintAuthority?: string | null;
            freezeAuthority?: string | null;
            supply?: string;
            decimals?: number;
          };
          type?: string;
        };
      };
    } | null;
  }>("getAccountInfo", [mint, { encoding: "jsonParsed" }]);

  const info = result.value?.data?.parsed?.info;
  if (!info || result.value?.data?.parsed?.type !== "mint") return null;
  return {
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    supply: info.supply ?? "0",
    decimals: info.decimals ?? 0,
  };
}

export async function getLargestHolders(mint: string): Promise<
  Array<{ address: string; amount: string; owner?: string }>
> {
  const largest = await rpcCall<{
    value: Array<{ address: string; amount: string; uiAmountString?: string }>;
  }>("getTokenLargestAccounts", [mint]);

  const accounts = (largest.value ?? []).slice(0, 10);
  if (accounts.length === 0) return [];

  try {
    const parsed = await rpcCall<{
      value: Array<{
        data?: { parsed?: { info?: { owner?: string } } };
      } | null>;
    }>("getMultipleAccounts", [
      accounts.map((account) => account.address),
      { encoding: "jsonParsed" },
    ]);
    return accounts.map((account, index) => ({
      address: account.address,
      amount: account.amount,
      owner: parsed.value[index]?.data?.parsed?.info?.owner,
    }));
  } catch {
    return accounts.map((account) => ({
      address: account.address,
      amount: account.amount,
    }));
  }
}
