import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./server.js";

export async function handleMcpRequest(req, res) {
  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: "MCP request failed" }));
    } else if (!res.writableEnded) res.end();
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
    throw error;
  }
  res.once("close", () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
}
