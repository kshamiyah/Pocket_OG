import { handleMcpRequest } from "../src/http-handler.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.statusCode = 405;
    res.end("Method not allowed");
    return;
  }
  return handleMcpRequest(req, res);
}
