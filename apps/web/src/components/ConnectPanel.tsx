"use client";

import { useEffect, useState } from "react";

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

export function ConnectPanel({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [provider, setProvider] = useState("auto");
  const [openaiKey, setOpenaiKey] = useState("");
  const [anthropicKey, setAnthropicKey] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const endpoint =
    typeof window === "undefined" ? "/api/mcp" : `${window.location.origin}/api/mcp`;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/providers")
      .then((response) => response.json())
      .then((data: Status) => {
        if (cancelled) return;
        setStatus(data);
        setProvider(data.requested || "auto");
      })
      .catch(() => {
        if (!cancelled) setMessage("Could not load provider status.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function save() {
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
    setMessage(data.configured ? `Using ${data.active}` : "No provider available yet.");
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

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-lg border border-line bg-panel p-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Connect</div>
            <h2 className="text-lg font-semibold">AI provider and MCP</h2>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-muted hover:text-text">
            Close
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-muted">
          The browser cannot spawn local CLIs. Claude Code and Codex work when this app is served by
          the local <span className="font-mono text-text">tradecursor web</span> process on the same
          machine. A remote deploy needs an API key. Keys entered here stay in server memory for this
          process and are never written to the repo.
        </p>

        <div className="mt-4 grid gap-2">
          {(status?.providers ?? []).map((item) => (
            <label key={item.id} className="flex items-start gap-2 rounded border border-line bg-panel-2 px-3 py-2 text-sm">
              <input
                type="radio"
                name="provider"
                checked={provider === item.id}
                onChange={() => setProvider(item.id)}
              />
              <span>
                <span className="font-medium">{item.label}</span>
                <span className={item.available ? "ml-2 text-up" : "ml-2 text-warn"}>
                  {item.available ? "available" : "unavailable"}
                </span>
                <span className="mt-0.5 block text-xs text-muted">{item.detail}</span>
              </span>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="provider" checked={provider === "auto"} onChange={() => setProvider("auto")} />
            Auto-detect
          </label>
        </div>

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
        <button type="button" onClick={() => void save()} className="mt-2 rounded bg-accent/20 px-3 py-1.5 text-sm text-accent">
          Save provider
        </button>

        <div className="mt-5 border-t border-line pt-4">
          <div className="text-sm font-medium">tradecursor MCP endpoint</div>
          <p className="mt-1 font-mono text-xs text-accent">{endpoint}</p>
          <p className="mt-2 text-xs text-muted">Claude Code</p>
          <pre className="mt-1 overflow-auto rounded bg-panel-2 p-2 font-mono text-[11px] text-muted">{CLAUDE_SNIPPET}</pre>
          <p className="mt-2 text-xs text-muted">Codex</p>
          <pre className="mt-1 overflow-auto rounded bg-panel-2 p-2 font-mono text-[11px] text-muted">{CODEX_SNIPPET}</pre>
          <p className="mt-2 text-xs text-muted">
            HTTP clients can use <span className="font-mono">{endpoint}</span> with streamable HTTP.
          </p>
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
          Paper trading only. MCP tools cannot open a wallet, sign, or send a real transaction.
        </p>
      </div>
    </div>
  );
}
