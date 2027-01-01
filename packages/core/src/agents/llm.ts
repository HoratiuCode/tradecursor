import { spawn } from "node:child_process";
import {
  anthropicKey,
  findExecutable,
  openaiKey,
  providerStatus,
  resolveProvider,
} from "./providers";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export function llmConfig() {
  const status = providerStatus();
  const baseUrl = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  return {
    apiKey: openaiKey(),
    baseUrl,
    model,
    configured: status.configured,
    provider: status.active,
    label: status.label,
  };
}

export function flattenMessages(messages: ChatMessage[]): string {
  return messages
    .map((message) => `${message.role.toUpperCase()}:\n${message.content}`)
    .join("\n\n");
}

export async function chatComplete(messages: ChatMessage[], temperature = 0.2): Promise<string> {
  const provider = resolveProvider();
  if (!provider) {
    throw new Error("LLM is not configured");
  }
  if (provider.id === "openai") return completeOpenAI(messages, temperature);
  if (provider.id === "anthropic") return completeAnthropic(messages);
  if (provider.id === "claude-cli") return completeClaudeCli(messages);
  return completeCodexCli(messages);
}

async function completeOpenAI(messages: ChatMessage[], temperature: number): Promise<string> {
  const apiKey = openaiKey();
  const baseUrl = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, temperature, messages }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`LLM request failed (${response.status}): ${detail.slice(0, 280)}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("LLM returned an empty response");
  return content;
}

async function completeAnthropic(messages: ChatMessage[]): Promise<string> {
  const apiKey = anthropicKey();
  const model = process.env.ANTHROPIC_MODEL?.trim() || "claude-sonnet-4-5";
  const system = messages.filter((message) => message.role === "system").map((message) => message.content).join("\n\n");
  const chat = messages
    .filter((message) => message.role !== "system")
    .map((message) => ({ role: message.role, content: message.content }));
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      system,
      messages: chat,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Anthropic request failed (${response.status}): ${detail.slice(0, 280)}`);
  }
  const data = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const content = data.content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join("\n").trim();
  if (!content) throw new Error("Anthropic returned an empty response");
  return content;
}

function runCli(command: string, args: string[], timeoutMs = 90_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`${command} timed out`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`${command} exited ${code}: ${(stderr || stdout).slice(0, 280)}`));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

async function completeClaudeCli(messages: ChatMessage[]): Promise<string> {
  const bin = findExecutable("claude");
  if (!bin) throw new Error("Claude Code CLI is not installed");
  const prompt = `${flattenMessages(messages)}\n\nReply with the answer only. Do not use tools, edit files, or trade.`;
  const stdout = await runCli(bin, [
    "-p",
    prompt,
    "--output-format",
    "json",
    "--max-turns",
    "1",
    "--permission-prompts",
    "none",
    "--no-session-persistence",
  ]);
  try {
    const parsed = JSON.parse(stdout) as { result?: string; is_error?: boolean };
    if (parsed.is_error) throw new Error(parsed.result || "Claude CLI returned an error");
    if (parsed.result?.trim()) return parsed.result.trim();
  } catch (error) {
    if (error instanceof Error && error.message.includes("Claude CLI")) throw error;
  }
  if (!stdout) throw new Error("Claude CLI returned an empty response");
  return stdout;
}

async function completeCodexCli(messages: ChatMessage[]): Promise<string> {
  const bin = findExecutable("codex");
  if (!bin) throw new Error("Codex CLI is not installed");
  const prompt = `${flattenMessages(messages)}\n\nReply with the answer only. Do not edit files, run trades, or request wallet access.`;
  const stdout = await runCli(bin, ["exec", "--sandbox", "read-only", "--ephemeral", prompt]);
  if (!stdout) throw new Error("Codex CLI returned an empty response");
  return stdout;
}
