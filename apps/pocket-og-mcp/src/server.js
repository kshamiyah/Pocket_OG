import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { listGuidelines, readGuideline, searchContent, listDivergences, getDivergence } from "./tools.js";

export const SERVER_INSTRUCTIONS = `Pocket O&G is a decision aid for UK obstetrics and gynaecology clinicians, drawn verbatim from national guidance. Always cite the guideline code and issuer returned with each result. Never add thresholds, doses or recommendations that are not in the returned text. Point the user to the full guideline and local protocol. Where sources differ, present every position with equal weight, newest first, and do not choose between them.`;
const readOnly = { readOnlyHint: true, openWorldHint: false };

export function createServer() {
  const server = new McpServer({ name: "pocket-og-mcp", version: "0.1.0" }, { instructions: SERVER_INSTRUCTIONS });
  server.registerTool("list_guidelines", {
    description: "List non-shelved Pocket O&G guidelines, optionally filtered by issuing body.",
    inputSchema: { issuer: z.string().optional().describe("Optional case-insensitive issuer/body filter") },
    annotations: readOnly,
  }, args => listGuidelines(args));
  server.registerTool("read_guideline", {
    description: "Read a non-shelved guideline. Without section_id, return its table of contents and full text when within the documented size limit; otherwise use a section_id.",
    inputSchema: {
      code: z.string().describe("Guideline code, for example NG126"),
      section_id: z.string().optional().describe("Optional section id from the table of contents"),
    },
    annotations: readOnly,
  }, args => readGuideline(args));
  server.registerTool("search", {
    description: "Search guideline sections and divergences using Pocket O&G's own ranked search index.",
    inputSchema: {
      query: z.string().min(1).describe("Search terms"),
      limit: z.number().int().min(1).max(20).default(8).describe("Maximum number of results, up to 20"),
    },
    annotations: readOnly,
  }, args => searchContent(args));
  server.registerTool("get_divergences", {
    description: "List non-shelved divergences or read every position in a divergence, newest first and at equal weight.",
    inputSchema: { id: z.string().optional().describe("Optional divergence id from the list") },
    annotations: readOnly,
  }, args => args.id ? getDivergence(args) : listDivergences());
  return server;
}
