import { accessSync, constants } from "node:fs";
import path from "node:path";

export type ProviderId = "auto" | "openai" | "anthropic" | "claude-cli" | "codex-cli";

export type ProviderInfo = {
  id: Exclude<ProviderId, "auto">;
  label: string;
  available: boolean;
  detail: string;
};

type RuntimeState = {
  provider: ProviderId;
  openaiKey?: string;
  anthropicKey?: string;
};

const runtime: RuntimeState = {
  provider: "auto",
};

export function setRuntimeProvider(provider: ProviderId) {
  runtime.provider = provider;
}

export function setRuntimeKeys(keys: { openaiKey?: string; anthropicKey?: string }) {
  if (keys.openaiKey !== undefined) runtime.openaiKey = keys.openaiKey.trim();
  if (keys.anthropicKey !== undefined) runtime.anthropicKey = keys.anthropicKey.trim();
}

export function getRuntimeProvider(): ProviderId {
  const fromEnv = process.env.TRADECURSOR_PROVIDER?.trim() as ProviderId | undefined;
  if (runtime.provider !== "auto") return runtime.provider;
  if (fromEnv && fromEnv !== "auto") return fromEnv;
  return "auto";
}

export function openaiKey(): string {
  return runtime.openaiKey || process.env.OPENAI_API_KEY?.trim() || process.env.LLM_API_KEY?.trim() || "";
}

export function anthropicKey(): string {
  return runtime.anthropicKey || process.env.ANTHROPIC_API_KEY?.trim() || "";
}

export function findExecutable(name: string): string | null {
  const override =
    name === "claude"
      ? process.env.CLAUDE_CLI_PATH?.trim()
      : name === "codex"
        ? process.env.CODEX_CLI_PATH?.trim()
        : "";
  if (override) {
    try {
      accessSync(override, constants.X_OK);
      return override;
    } catch {
      return null;
    }
  }
  const paths = (process.env.PATH ?? "").split(path.delimiter);
  const extensions = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
  for (const dir of paths) {
    for (const ext of extensions) {
      const candidate = path.join(dir, `${name}${ext}`);
      try {
        accessSync(candidate, constants.X_OK);
        return candidate;
      } catch {
        // keep looking
      }
    }
  }
  return null;
}

export function listProviders(): ProviderInfo[] {
  const claude = findExecutable("claude");
  const codex = findExecutable("codex");
  return [
    {
      id: "openai",
      label: "OpenAI-compatible API",
      available: openaiKey().length > 0,
      detail: openaiKey() ? "API key present" : "Set OPENAI_API_KEY",
    },
    {
      id: "anthropic",
      label: "Anthropic API",
      available: anthropicKey().length > 0,
      detail: anthropicKey() ? "API key present" : "Set ANTHROPIC_API_KEY",
    },
    {
      id: "claude-cli",
      label: "Claude Code CLI",
      available: Boolean(claude),
      detail: claude ? `Found ${claude}` : "Install and sign in to `claude`",
    },
    {
      id: "codex-cli",
      label: "Codex CLI",
      available: Boolean(codex),
      detail: codex ? `Found ${codex}` : "Install and sign in to `codex`",
    },
  ];
}

export function resolveProvider(): ProviderInfo | null {
  const providers = listProviders();
  const requested = getRuntimeProvider();
  if (requested !== "auto") {
    return providers.find((provider) => provider.id === requested && provider.available) ?? null;
  }
  const order: Array<ProviderInfo["id"]> = ["openai", "anthropic", "claude-cli", "codex-cli"];
  for (const id of order) {
    const match = providers.find((provider) => provider.id === id && provider.available);
    if (match) return match;
  }
  return null;
}

export function providerStatus() {
  const active = resolveProvider();
  return {
    configured: Boolean(active),
    requested: getRuntimeProvider(),
    active: active?.id ?? null,
    label: active?.label ?? null,
    providers: listProviders(),
  };
}
