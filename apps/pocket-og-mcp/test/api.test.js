import { EventEmitter } from "node:events";
import { createServer } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../api/mcp.js";
import { renderUrl } from "../src/output.js";

class MockResponse extends EventEmitter {
  constructor() {
    super();
    this.statusCode = 200;
    this.headers = {};
    this.chunks = [];
    this.writableEnded = false;
  }
  setHeader(name, value) { this.headers[name.toLowerCase()] = value; }
  writeHead(status, headers = {}) {
    this.statusCode = status;
    for (const [name, value] of Object.entries(headers)) this.setHeader(name, value);
    return this;
  }
  write(chunk) { this.chunks.push(Buffer.from(chunk)); return true; }
  end(chunk = "") {
    if (chunk) this.chunks.push(Buffer.from(chunk));
    this.writableEnded = true;
    this.emit("finish");
    return this;
  }
  get body() { return Buffer.concat(this.chunks).toString("utf8"); }
  get headersSent() { return Object.keys(this.headers).length > 0; }
}

function mockRequest(method, { body, headers = {} } = {}) {
  return { method, body, headers };
}

async function withHttpServer(run) {
  const server = createServer((req, res) => { void handler(req, res); });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

describe("Vercel MCP function", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("serves tools/list over a stateless MCP POST", async () => {
    await withHttpServer(async url => {
      const response = await fetch(`${url}/api/mcp`, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "x-forwarded-for": `list-${Date.now()}`,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      });
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("list_guidelines");
    });
  });

  it("rejects GET with an Allow header", async () => {
    const res = new MockResponse();
    await handler(mockRequest("GET"), res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe("POST");
  });

  it("rejects bodies larger than 64 KB before parsing", async () => {
    const res = new MockResponse();
    await handler(mockRequest("POST", { headers: { "content-length": "65537", "x-forwarded-for": `large-${Date.now()}` } }), res);
    expect(res.statusCode).toBe(413);
  });

  it("rate limits the 61st request from one IP in the minute", async () => {
    const ip = `limit-${Date.now()}`;
    for (let index = 0; index < 60; index += 1) {
      const res = new MockResponse();
      await handler(mockRequest("POST", { body: {}, headers: { "x-forwarded-for": ip } }), res);
    }
    const res = new MockResponse();
    await handler(mockRequest("POST", { body: {}, headers: { "x-forwarded-for": ip } }), res);
    expect(res.statusCode).toBe(429);
    expect(res.headers["retry-after"]).toBeTruthy();
  });

  it("defaults relative document links to Vercel's production domain", () => {
    vi.stubEnv("POCKET_OG_APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "pocketog.vercel.app");
    expect(renderUrl("Source PDF", "/consent-sources/CA1.pdf"))
      .toBe("[Source PDF](https://pocketog.vercel.app/consent-sources/CA1.pdf)");
  });
});
