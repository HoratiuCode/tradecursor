"use client";

import { useEffect, useState } from "react";
import { BrandIcon } from "@/components/BrandIcon";
import { providerBadge, type ProviderBadge } from "@/lib/provider-badge";

type Provider = {
  id: string;
  label: string;
  available: boolean;
  detail: string;
};

type Status = {
  configured: boolean;
  active: string | null;
  requested: string;
  providers: Provider[];
  localCliNote?: string;
};

const CARDS: Array<{
  id: string;
  name: string;
  icon: string;
  blurb: string;
}> = [
  {
    id: "claude-cli",
    name: "Claude Code",
    icon: "/icons/claude-code.svg",
    blurb: "Uses the local claude CLI and your existing Claude subscription.",
  },
  {
    id: "codex-cli",
    name: "OpenAI Codex",
    icon: "/icons/openai.svg",
    blurb: "Uses the local codex CLI and your existing Codex subscription.",
  },
  {
    id: "openai",
    name: "OpenAI-compatible API",
    icon: "/icons/openai.svg",
    blurb: "Uses OPENAI_API_KEY or a key saved for this server process.",
  },
  {
    id: "anthropic",
    name: "Anthropic API",
    icon: "/icons/anthropic.svg",
    blurb: "Uses ANTHROPIC_API_KEY or a key saved for this server process.",
  },
];

const MCP_CLIENTS = [
  {
    id: "cursor",
    name: "Cursor",
    icon: "/icons/cursor.svg",
    blurb: "Add tradecursor as an MCP server in Cursor.",
  },
  {
    id: "claude-mcp",
    name: "Claude",
    icon: "/icons/claude.svg",
    blurb: "Add tradecursor mcp to Claude Code or Claude Desktop.",
  },
  {
    id: "codex-mcp",
    name: "Codex",
    icon: "/icons/openai.svg",
    blurb: "Add tradecursor mcp to Codex.",
  },
];

const CLAUDE_SNIPPET = `{
  "mcpServers": {
    "tradecursor": {
      "command": "npx",
      "args": ["tradecursor", "mcp"]
    }
  }
}`;

const CODEX_SNIPPET = `[mcp_servers.tradecursor]
command = "npx"
args = ["tradecursor", "mcp"]`;

const CURSOR_SNIPPET = `{
  "mcpServers": {
    "tradecursor": {
      "url": "http://127.0.0.1:3000/api/mcp"
    }
  }
}`;

function badgeClass(badge: ProviderBadge) {
  if (badge === "connected") return "bg-up/15 text-up";
  if (badge === "detected") return "bg-accent/15 text-accent";
  if (badge === "needs key") return "bg-warn/15 text-warn";
  return "bg-panel text-muted";
}

export function ConnectPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [openaiKey, setOpenaiKey] = useState("");
  const [anthropicKey, setAnthropicKey] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [mcpFocus, setMcpFocus] = useState<string | null>(null);
  const endpoint =
    typeof window === "undefined" ? "/api/mcp" : `${window.location.origin}/api/mcp`;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((response) => response.json())
      .then((data: Status) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setMessage("Could not load provider status.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function selectProvider(provider: string) {
    const response = await fetch("/api/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        openaiKey: openaiKey || undefined,
        anthropicKey: anthropicKey || undefined,
      }),
    });
    const data = (await response.json()) as Status;
    setStatus(data);
    setOpenaiKey("");
    setAnthropicKey("");
    setMessage(data.configured ? `Using ${data.active}` : "Selected, but that provider is not available yet.");
  }

  async function probeMcp() {
    setMessage(null);
    setMcpTools([]);
    try {
      const response = await fetch("/api/mcp-probe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: mcpUrl }),
      });
      const data = (await response.json()) as { tools?: string[]; error?: string };
      if (!response.ok) throw new Error(data.error || "MCP probe failed");
      setMcpTools(data.tools ?? []);
      setMessage(`Connected. ${(data.tools ?? []).length} tools.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "MCP probe failed");
    }
  }

  const providers = status?.providers ?? [];

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-lg border border-line bg-panel p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Connect</div>
            <h2 className="text-lg font-semibold">AI providers and MCP clients</h2>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
            Close
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-muted">
          Click a card to select it. The browser cannot spawn local CLIs. Claude Code and Codex work
          when this app is served by local <span className="font-mono text-text">tradecursor web</span>.
          A remote deploy needs an API key.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {CARDS.map((card) => {
            const live = providers.find((item) => item.id === card.id);
            const badge = providerBadge({
              id: card.id,
              available: Boolean(live?.available),
              active: status?.active ?? null,
            });
            const selected = status?.requested === card.id || status?.active === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => void selectProvider(card.id)}
                className={`rounded-lg border p-3 text-left transition ${
                  selected ? "border-accent bg-accent/10" : "border-line bg-panel-2 hover:border-accent/50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <BrandIcon src={card.icon} label={card.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-medium">{card.name}</div>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide ${badgeClass(badge)}`}>
                        {badge}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-muted">{card.blurb}</p>
                    <p className="mt-1 text-[11px] text-muted">{live?.detail ?? "Checking…"}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void selectProvider("auto")}
          className={`mt-3 rounded-full border px-3 py-1 text-xs ${
            status?.requested === "auto" ? "border-accent text-accent" : "border-line text-muted"
          }`}
        >
          Auto-detect
        </button>

        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <input
            type="password"
            value={openaiKey}
            onChange={(event) => setOpenaiKey(event.target.value)}
            placeholder="OpenAI-compatible API key"
            className="rounded border border-line bg-panel-2 px-2 py-1.5 text-sm outline-none"
          />
          <input
            type="password"
            value={anthropicKey}
            onChange={(event) => setAnthropicKey(event.target.value)}
            placeholder="Anthropic API key"
            className="rounded border border-line bg-panel-2 px-2 py-1.5 text-sm outline-none"
          />
        </div>
        <p className="mt-1 text-[11px] text-muted">
          Keys stay in server memory for this process. Click the matching API card after entering a key.
        </p>

        <div className="mt-5 border-t border-line pt-4">
          <div className="text-sm font-medium">MCP clients</div>
          <p className="mt-1 font-mono text-xs text-accent">{endpoint}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {MCP_CLIENTS.map((client) => (
              <button
                key={client.id}
                type="button"
                onClick={() => setMcpFocus(client.id)}
                className={`rounded-lg border p-3 text-left ${
                  mcpFocus === client.id ? "border-accent bg-accent/10" : "border-line bg-panel-2"
                }`}
              >
                <BrandIcon src={client.icon} label={client.name} />
                <div className="mt-2 text-sm font-medium">{client.name}</div>
                <p className="mt-1 text-xs leading-5 text-muted">{client.blurb}</p>
              </button>
            ))}
          </div>
          {mcpFocus === "cursor" && (
            <pre className="mt-3 overflow-auto rounded bg-panel-2 p-2 font-mono text-[11px] text-muted">{CURSOR_SNIPPET}</pre>
          )}
          {mcpFocus === "claude-mcp" && (
            <pre className="mt-3 overflow-auto rounded bg-panel-2 p-2 font-mono text-[11px] text-muted">{CLAUDE_SNIPPET}</pre>
          )}
          {mcpFocus === "codex-mcp" && (
            <pre className="mt-3 overflow-auto rounded bg-panel-2 p-2 font-mono text-[11px] text-muted">{CODEX_SNIPPET}</pre>
          )}
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <div className="text-sm font-medium">Probe an external MCP server</div>
          <div className="mt-2 flex gap-2">
            <input
              value={mcpUrl}
              onChange={(event) => setMcpUrl(event.target.value)}
              placeholder="https://example.com/mcp"
              className="w-full rounded border border-line bg-panel-2 px-2 py-1.5 text-sm outline-none"
            />
            <button type="button" onClick={() => void probeMcp()} className="rounded border border-line px-3 py-1.5 text-sm">
              Connect
            </button>
          </div>
          {mcpTools.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-xs text-muted">
              {mcpTools.map((tool) => (
                <li key={tool}>{tool}</li>
              ))}
            </ul>
          )}
        </div>

        {status?.localCliNote && <p className="mt-3 text-xs text-muted">{status.localCliNote}</p>}
        {message && <p className="mt-2 text-xs text-accent">{message}</p>}
        <p className="mt-3 text-[11px] text-muted">
          Icons are Simple Icons SVGs bundled in this app (CC0). Brand names belong to their owners.
          Paper trading only. MCP tools cannot open a wallet, sign, or send a real transaction.
        </p>
      </div>
    </div>
  );
}
