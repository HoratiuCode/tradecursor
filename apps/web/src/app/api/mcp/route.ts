import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createTradecursorMcpServer } from "@tradecursor/core/mcp/server";
import { memoryPaperStore } from "@tradecursor/core/paper-store";

const paper = memoryPaperStore();

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id",
};

async function handle(request: Request) {
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  const server = createTradecursorMcpServer(paper);
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS)) headers.set(key, value);
  return new Response(response.body, { status: response.status, headers });
}

export async function GET(request: Request) {
  const accept = request.headers.get("accept") ?? "";
  if (!accept.includes("text/event-stream") && !accept.includes("application/json")) {
    return Response.json(
      {
        name: "tradecursor",
        transport: "streamable-http",
        endpoint: "/api/mcp",
        paperTradingOnly: true,
      },
      { headers: CORS },
    );
  }
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}

export async function DELETE(request: Request) {
  return handle(request);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
