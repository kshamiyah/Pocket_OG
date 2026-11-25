import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { listGuidelines, readGuideline, searchContent, listDivergences, getDivergence, listFlowcharts, getFlowchart, listDrugs, getDrug, listConsent, getConsent } from "./tools.js";

export const SERVER_INSTRUCTIONS = `Pocket O&G is a decision aid for UK obstetrics and gynaecology clinicians, drawn verbatim from national guidance. Always cite the sources returned with each result. Never add thresholds, doses or recommendations that are not in the returned text. Point the user to the full guideline and local protocol. Where sources differ, present every position with equal weight, newest first, and do not choose between them. For flowcharts, walk the pathway in order and do not skip steps. For drug cards, quote every dose verbatim and advise checking the BNF and local protocol. For consent, quote risk frequencies verbatim.`;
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
    description: "Search Pocket O&G guidelines, divergences, flowcharts, Rx drugs and consent pages using its own ranked search index. Each result names the follow-up tool and arguments.",
    inputSchema: {
      query: z.string().min(1).describe("Search terms"),
      limit: z.number().int().min(1).max(20).default(8).describe("Maximum number of results, up to 20"),
      kind: z.enum(["guideline", "divergence", "flowchart", "drug", "consent"]).optional().describe("Optional content type filter. Omit to search all supported types."),
    },
    annotations: readOnly,
  }, args => searchContent(args));
  server.registerTool("get_divergences", {
    description: "List non-shelved divergences or read every position in a divergence, newest first and at equal weight.",
    inputSchema: { id: z.string().optional().describe("Optional divergence id from the list") },
    annotations: readOnly,
  }, args => args.id ? getDivergence(args) : listDivergences());
  server.registerTool("list_flowcharts", {
    description: "List non-shelved flowcharts, optionally filtered by linked guideline code.",
    inputSchema: { guideline: z.string().optional().describe("Optional guideline code, for example GTG50") },
    annotations: readOnly,
  }, args => listFlowcharts(args));
  server.registerTool("get_flowchart", {
    description: "Read a full non-shelved flowchart in pathway order, or walk it by supplying decision labels or option indexes in sequence. Follow every step. Classifier nodes report the interactive inputs needed.",
    inputSchema: {
      id: z.string().describe("Flowchart id, for example GTG50_CORD"),
      answers: z.array(z.string()).optional().describe("Optional successive decision answers, each an option label or index"),
    },
    annotations: readOnly,
  }, args => getFlowchart(args));
  server.registerTool("list_drugs", {
    description: "List Pocket O&G Rx drugs by name, class and category.",
    inputSchema: { category: z.string().optional().describe("Optional exact category, for example Uterotonic") },
    annotations: readOnly,
  }, args => listDrugs(args));
  server.registerTool("get_drug", {
    description: "Read every displayed field on a Pocket O&G drug card. Doses are for checking against the BNF and local protocol.",
    inputSchema: { id_or_name: z.string().describe("Drug id or name, for example carboprost") },
    annotations: readOnly,
  }, args => getDrug(args));
  server.registerTool("list_consent", {
    description: "List consent counselling procedures with subtypes and source.",
    inputSchema: {},
    annotations: readOnly,
  }, () => listConsent());
  server.registerTool("get_consent", {
    description: "Read counselling content for a procedure, including benefits, risks with verbatim frequencies, FAQs and source. Supply the app's context and patient-factor ids when relevant; without them, valid values are listed.",
    inputSchema: {
      id: z.string().describe("Procedure id, for example CS"),
      context: z.string().optional().describe("Optional app context id, such as elective or emergency"),
      patient_factors: z.array(z.string()).optional().describe("Optional app patient-factor ids that modify applicable risks"),
    },
    annotations: readOnly,
  }, args => getConsent(args));
  return server;
}
