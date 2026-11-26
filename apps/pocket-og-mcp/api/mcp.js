import { handleMcpRequest } from "../src/http-handler.js";

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60 * 1000;
const requestsByIp = new Map();

function send(res, status, body = "", headers = {}) {
  res.statusCode = status;
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.end(body);
}

function isRateLimited(req, res) {
  const ip = String(req.headers?.["x-forwarded-for"] ?? req.socket?.remoteAddress ?? "unknown").split(",")[0].trim();
  const now = Date.now();
  if (requestsByIp.size > 10_000) {
    for (const [key, value] of requestsByIp) {
      if (now - value.startedAt >= RATE_WINDOW_MS) requestsByIp.delete(key);
    }
    if (requestsByIp.size > 10_000) requestsByIp.delete(requestsByIp.keys().next().value);
  }
  let entry = requestsByIp.get(ip);
  if (!entry || now - entry.startedAt >= RATE_WINDOW_MS) {
    entry = { startedAt: now, count: 0 };
    requestsByIp.set(ip, entry);
  }
  entry.count += 1;
  if (entry.count <= RATE_LIMIT) return false;
  send(res, 429, "Too many requests", { "Retry-After": String(Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - entry.startedAt)) / 1000))) });
  return true;
}

async function readBody(req, res) {
  const declaredLength = Number(req.headers?.["content-length"] ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    send(res, 413, "Request body too large");
    return false;
  }
  if (req.body !== undefined) {
    const body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(body ?? "") > MAX_BODY_BYTES) {
      send(res, 413, "Request body too large");
      return false;
    }
    try {
      req.body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    } catch {
      send(res, 400, "Invalid JSON body");
      return false;
    }
    return true;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      send(res, 413, "Request body too large");
      return false;
    }
    chunks.push(chunk);
  }
  if (!size) {
    req.body = undefined;
    return true;
  }
  try {
    req.body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    send(res, 400, "Invalid JSON body");
    return false;
  }
  return true;
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    send(res, 204, "", { Allow: "POST, OPTIONS" });
    return;
  }
  if (req.method !== "POST") {
    send(res, 405, "Method not allowed", { Allow: "POST" });
    return;
  }
  if (isRateLimited(req, res)) return;
  if (!await readBody(req, res)) return;
  try {
    return await handleMcpRequest(req, res);
  } catch (error) {
    console.error("MCP request error:", error instanceof Error ? error.message : "Unknown error");
    if (!res.writableEnded) send(res, 500, JSON.stringify({ error: "MCP request failed" }), { "content-type": "application/json" });
  }
}

export const config = { api: { bodyParser: false } };
