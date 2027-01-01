export async function POST(request: Request) {
  let url = "";
  try {
    const body = (await request.json()) as { url?: string };
    url = body.url?.trim() ?? "";
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!/^https?:\/\//.test(url)) {
    return Response.json({ error: "Enter an http(s) MCP URL." }, { status: 400 });
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/list",
        params: {},
      }),
    });
    const raw = await response.text();
    const jsonText = raw.includes("data:")
      ? raw
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .find(Boolean) ?? raw
      : raw;
    const data = JSON.parse(jsonText) as {
      result?: { tools?: Array<{ name?: string }> };
      error?: { message?: string };
    };
    if (data.error) {
      return Response.json({ error: data.error.message || "MCP server returned an error" }, { status: 502 });
    }
    const tools = (data.result?.tools ?? []).map((tool) => tool.name).filter(Boolean);
    return Response.json({ tools });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not reach that MCP server" },
      { status: 502 },
    );
  }
}
