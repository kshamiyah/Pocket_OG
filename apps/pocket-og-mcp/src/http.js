import { createServer as createHttpServer } from "node:http";
import { handleMcpRequest } from "./http-handler.js";

const port = Number(process.env.PORT || 4180);
const httpServer = createHttpServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("ok");
    return;
  }
  if (req.method === "POST" && req.url === "/mcp") {
    handleMcpRequest(req, res).catch(error => console.error("MCP request error:", error.message));
    return;
  }
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
  res.end("Not found");
});
httpServer.listen(port, "0.0.0.0", () => console.log(`Pocket O&G MCP listening on http://localhost:${port}/mcp`));
