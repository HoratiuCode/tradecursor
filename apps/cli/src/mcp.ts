import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createTradecursorMcpServer } from "@tradecursor/core/mcp/server";
import { filePaperStore } from "@tradecursor/core/paper-store";

export async function runMcpServer() {
  const server = createTradecursorMcpServer(filePaperStore());
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
