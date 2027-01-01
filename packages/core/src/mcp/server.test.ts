import { describe, expect, it } from "vitest";
import { memoryPaperStore } from "../paper-store";
import { createTradecursorMcpServer, MCP_TOOL_NAMES } from "./server";

describe("MCP server", () => {
  it("exposes paper-only tools and no wallet or swap tools", () => {
    const server = createTradecursorMcpServer(memoryPaperStore());
    expect(server).toBeTruthy();
    expect(MCP_TOOL_NAMES).toContain("paper_open");
    expect(MCP_TOOL_NAMES.join(" ")).not.toMatch(/wallet|swap|sign|transfer|private/i);
  });
});
