# Pocket O&G MCP server

A read-only Model Context Protocol server that exposes the guideline content shipped by Pocket O&G. It uses the app's stored content and search ranking, and excludes shelved guidance.

## Tools

- `list_guidelines`: list non-shelved guidelines, with an optional issuer filter.
- `read_guideline`: read a guideline table of contents and full text when it is at most 18,000 characters, or read one section by id.
- `search`: search guideline sections and divergences using Pocket O&G's bundled BM25 search and synonyms.
- `get_divergences`: list divergences or read all positions, newest first and at equal weight.

Results are decision aids. Follow the source citations and check the full guideline and local protocol.

## Run locally over HTTP

From this workspace directory:

```sh
npm run build:content
npm run dev
```

The server listens on `http://localhost:4180/mcp` by default. Set `PORT` to use another port. `GET /health` returns `ok`. `npm run dev` builds the generated bundle before starting the server.

To run the smoke check, start the server in one terminal, then run `npm run smoke` in another.

## Claude Code

With the local HTTP server running:

```sh
claude mcp add --transport http pocket-og http://localhost:4180/mcp
```

## Claude Desktop with stdio

Build the content bundle first with `npm run build:content`. In Claude Desktop's MCP server configuration, use the absolute path to this workspace's `apps/pocket-og-mcp/src/stdio.js`:

```json
{
  "mcpServers": {
    "pocket-og": {
      "command": "node",
      "args": ["/absolute/path/to/repo/apps/pocket-og-mcp/src/stdio.js"]
    }
  }
}
```

Stage 4 handles deployment and rate limiting. This stage does not deploy the server.
