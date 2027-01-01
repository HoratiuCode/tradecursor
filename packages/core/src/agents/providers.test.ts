import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { flattenMessages } from "./llm";
import { findExecutable, listProviders, resolveProvider, setRuntimeProvider } from "./providers";

const originalPath = process.env.PATH;
const originalProvider = process.env.TRADECURSOR_PROVIDER;
const originalOpenAI = process.env.OPENAI_API_KEY;
const originalAnthropic = process.env.ANTHROPIC_API_KEY;

afterEach(() => {
  process.env.PATH = originalPath;
  process.env.TRADECURSOR_PROVIDER = originalProvider;
  process.env.OPENAI_API_KEY = originalOpenAI;
  process.env.ANTHROPIC_API_KEY = originalAnthropic;
  setRuntimeProvider("auto");
});

describe("provider detection", () => {
  it("finds a stub executable on PATH", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "tradecursor-bin-"));
    const stub = path.join(dir, "claude");
    writeFileSync(stub, "#!/bin/sh\necho ok\n");
    chmodSync(stub, 0o755);
    process.env.PATH = dir;
    expect(findExecutable("claude")).toBe(stub);
  });

  it("resolves an installed Claude CLI when no API key is set", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "tradecursor-bin-"));
    const stub = path.join(dir, "claude");
    writeFileSync(stub, "#!/bin/sh\necho ok\n");
    chmodSync(stub, 0o755);
    process.env.PATH = dir;
    delete process.env.OPENAI_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.TRADECURSOR_PROVIDER;
    setRuntimeProvider("auto");
    expect(findExecutable("claude")).toBe(stub);
    expect(resolveProvider()?.id).toBe("claude-cli");
    expect(listProviders().some((provider) => provider.id === "claude-cli" && provider.available)).toBe(true);
  });

  it("returns null when nothing is configured", () => {
    process.env.PATH = "";
    delete process.env.OPENAI_API_KEY;
    delete process.env.LLM_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.TRADECURSOR_PROVIDER;
    process.env.CLAUDE_CLI_PATH = "";
    process.env.CODEX_CLI_PATH = "";
    setRuntimeProvider("auto");
    expect(resolveProvider()).toBeNull();
  });
});

describe("flattenMessages", () => {
  it("joins chat turns for CLI providers", () => {
    expect(flattenMessages([{ role: "user", content: "hi" }])).toContain("USER:");
  });
});
