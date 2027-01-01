"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentsResponse, SafetyReport, Timeframe, TokenSnapshot } from "@tradecursor/core/types";

const PROMPTS = [
  "Analyze this token",
  "Is this token safe?",
  "Summarize the tape",
  "Give me a paper-trade plan",
];

type ChatItem = {
  role: "user" | "assistant";
  content: string;
  agents?: AgentsResponse["agents"];
};

type Props = {
  snapshot: TokenSnapshot | null;
  timeframe: Timeframe;
  safety: SafetyReport | null;
};

export function AgentsPanel({ snapshot, timeframe, safety }: Props) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const latestRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    latestRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [items, busy]);

  useEffect(() => {
    const refresh = () => {
      fetch("/api/health")
        .then((response) => response.json())
        .then((data: { llmConfigured?: boolean }) => setConfigured(Boolean(data.llmConfigured)))
        .catch(() => setConfigured(false));
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  async function ask(text: string) {
    if (!snapshot || !text.trim() || busy) return;
    const prompt = text.trim();
    setQuestion("");
    setBusy(true);
    setError(null);
    setItems((current) => [...current, { role: "user", content: prompt }]);
    try {
      const response = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mint: snapshot.mint, question: prompt, timeframe }),
      });
      const data = (await response.json()) as AgentsResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Agent request failed");
      if (!data.configured) {
        setConfigured(false);
        setItems((current) => [
          ...current,
          {
            role: "assistant",
            content: `${data.message ?? "An API key is needed."}\n\n${data.answer ?? ""}`.trim(),
          },
        ]);
        return;
      }
      setItems((current) => [
        ...current,
        { role: "assistant", content: data.answer ?? "No answer.", agents: data.agents },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="flex h-full min-h-0 flex-col border-l border-line bg-panel">
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-muted">Agents</div>
            <div className="text-sm font-medium">Safety · Market · Strategy</div>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] ${
              configured ? "bg-up/15 text-up" : "bg-warn/15 text-warn"
            }`}
          >
            {configured == null ? "Checking" : configured ? "LLM ready" : "Key needed"}
          </span>
        </div>
        {configured === false && (
          <p className="mt-2 text-xs leading-5 text-muted">
            The chart still works. Open <span className="text-text">Connect</span> to pick an API
            key, or run the local Claude Code / Codex CLI through <span className="font-mono text-text">tradecursor web</span>.
          </p>
        )}
      </div>

      {safety && (
        <div className="border-b border-line px-4 py-3">
          <div className="text-[10px] uppercase tracking-[0.16em] text-muted">Live safety facts</div>
          <ul className="mt-2 space-y-1.5">
            {safety.flags.slice(0, 4).map((flag) => (
              <li key={flag.title} className="text-xs leading-5">
                <span
                  className={
                    flag.level === "danger"
                      ? "text-down"
                      : flag.level === "warn"
                        ? "text-warn"
                        : "text-up"
                  }
                >
                  {flag.title}
                </span>
                <span className="text-muted"> — {flag.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-4 py-3">
        {items.length === 0 && (
          <div className="space-y-2">
            <p className="text-sm text-muted">
              Ask about the open token. The orchestrator routes your question to the specialist
              agents and combines their notes.
            </p>
            <div className="flex flex-wrap gap-2">
              {PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={!snapshot || busy}
                  onClick={() => ask(prompt)}
                  className="rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:text-text disabled:opacity-40"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
        {items.map((item, index) => (
          <div
            key={`${item.role}-${index}`}
            ref={index === items.length - 1 ? latestRef : undefined}
            className={`rounded-md border px-3 py-2 text-sm leading-6 ${
              item.role === "user"
                ? "border-accent/30 bg-accent/10"
                : "border-line bg-panel-2"
            }`}
          >
            <div className="mb-1 text-[10px] uppercase tracking-[0.16em] text-muted">
              {item.role === "user" ? "You" : "Orchestrator"}
            </div>
            <div className="whitespace-pre-wrap">{item.content}</div>
            {item.agents && item.agents.length > 0 && (
              <details className="mt-2 text-xs text-muted">
                <summary className="cursor-pointer">Agent notes</summary>
                <div className="mt-2 space-y-2">
                  {item.agents.map((agent) => (
                    <div key={agent.id}>
                      <div className="font-medium text-text">{agent.title}</div>
                      <div className="whitespace-pre-wrap">{agent.content}</div>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        ))}
        {busy && <div className="text-xs text-muted">Routing to agents…</div>}
        {error && <div className="text-xs text-down">{error}</div>}
      </div>

      <form
        className="border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <textarea
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={snapshot ? "Ask the agents about this token…" : "Load a token first"}
          disabled={!snapshot || busy}
          rows={3}
          className="w-full resize-none rounded-md border border-line bg-panel-2 px-3 py-2 text-sm outline-none placeholder:text-muted disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!snapshot || busy || !question.trim()}
          className="mt-2 w-full rounded-md bg-accent/20 py-2 text-sm font-medium text-accent disabled:opacity-40"
        >
          Run agents
        </button>
      </form>
    </aside>
  );
}
