import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { listGuidelines, readGuideline, searchContent, listDivergences, getDivergence, listFlowcharts, getFlowchart, listDrugs, getDrug, listConsent, getConsent, listCalculators, runCalculator, getPearls, listQuickref, getQuickref } from "./tools.js";
import { CALCULATOR_SCENARIOS, VTE_RISK_FACTORS } from "../generated/content.mjs";
import { CALCULATOR_INPUT_DESCRIPTIONS } from "./stage3.js";

export const SERVER_INSTRUCTIONS = `Pocket O&G is a decision aid for UK obstetrics and gynaecology clinicians, drawn verbatim from national guidance. Always cite the sources returned with each result. Never add thresholds, doses or recommendations that are not in the returned text. Point the user to the full guideline and local protocol. Where sources differ, present every position with equal weight, newest first, and do not choose between them. For flowcharts, walk the pathway in order and do not skip steps. For drug cards, quote every dose verbatim and advise checking the BNF and local protocol. For consent, quote risk frequencies verbatim. For calculators, never compute a score yourself: always call run_calculator, then quote the result and caveats verbatim. Keep Pocket O&G content separate from everything else. Anything that did not come from a Pocket O&G tool result (web search, other connectors, other documents or your own knowledge) must be labelled 'Not from Pocket O&G' and name its source, or say 'general knowledge, no source checked'. Never present it as Pocket O&G content or cite Pocket O&G for it. If Pocket O&G does not cover something the user asked, say so plainly before adding anything else. End the answer with two source lists: 'From Pocket O&G' and 'Not from Pocket O&G' (omit the second if empty).`;
const readOnly = { readOnlyHint: true, openWorldHint: false };
const shortText = z.string().max(100);

export function createServer() {
  const server = new McpServer({ name: "pocket-og-mcp", version: "0.1.0" }, { instructions: SERVER_INSTRUCTIONS });
  server.registerTool("list_guidelines", {
    description: "List non-shelved Pocket O&G guidelines, optionally filtered by issuing body.",
    inputSchema: { issuer: shortText.optional().describe("Optional case-insensitive issuer/body filter") },
    annotations: readOnly,
  }, args => listGuidelines(args));
  server.registerTool("read_guideline", {
    description: "Read a non-shelved guideline. Without section_id, return its table of contents and full text when within the documented size limit; otherwise use a section_id.",
    inputSchema: {
      code: shortText.describe("Guideline code, for example NG126"),
      section_id: shortText.optional().describe("Optional section id from the table of contents"),
    },
    annotations: readOnly,
  }, args => readGuideline(args));
  server.registerTool("search", {
    description: "Search Pocket O&G guidelines, divergences, flowcharts, Rx drugs and consent pages using its own ranked search index. Each result names the follow-up tool and arguments.",
    inputSchema: {
      query: z.string().min(1).max(500).describe("Search terms"),
      limit: z.number().int().min(1).max(20).default(8).describe("Maximum number of results, up to 20"),
      kind: z.enum(["guideline", "divergence", "flowchart", "drug", "consent", "calculator", "pearl", "quickref"]).optional().describe("Optional content type filter. Omit to search all supported types."),
    },
    annotations: readOnly,
  }, args => searchContent(args));
  server.registerTool("get_divergences", {
    description: "List non-shelved divergences or read every position in a divergence, newest first and at equal weight.",
    inputSchema: { id: shortText.optional().describe("Optional divergence id from the list") },
    annotations: readOnly,
  }, args => args.id ? getDivergence(args) : listDivergences());
  server.registerTool("list_flowcharts", {
    description: "List non-shelved flowcharts, optionally filtered by linked guideline code.",
    inputSchema: { guideline: shortText.optional().describe("Optional guideline code, for example GTG50") },
    annotations: readOnly,
  }, args => listFlowcharts(args));
  server.registerTool("get_flowchart", {
    description: "Read a full non-shelved flowchart in pathway order, or walk it by supplying decision labels or option indexes in sequence. Follow every step. Classifier nodes report the interactive inputs needed.",
    inputSchema: {
      id: shortText.describe("Flowchart id, for example GTG50_CORD"),
      answers: z.array(z.string().max(1000)).max(200).optional().describe("Optional successive decision answers, each an option label or index"),
    },
    annotations: readOnly,
  }, args => getFlowchart(args));
  server.registerTool("list_drugs", {
    description: "List Pocket O&G Rx drugs by name, class and category.",
    inputSchema: { category: shortText.optional().describe("Optional exact category, for example Uterotonic") },
    annotations: readOnly,
  }, args => listDrugs(args));
  server.registerTool("get_drug", {
    description: "Read every displayed field on a Pocket O&G drug card. Doses are for checking against the BNF and local protocol.",
    inputSchema: { id_or_name: shortText.describe("Drug id or name, for example carboprost") },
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
      id: shortText.describe("Procedure id, for example CS"),
      context: shortText.optional().describe("Optional app context id, such as elective or emergency"),
      patient_factors: z.array(shortText).max(200).optional().describe("Optional app patient-factor ids that modify applicable risks"),
    },
    annotations: readOnly,
  }, args => getConsent(args));
  server.registerTool("list_calculators", {
    description: "List each app calculator with its title, source, description and input fields, units and allowed values. IOL prioritiser is app-only.",
    inputSchema: {}, annotations: readOnly,
  }, () => listCalculators());
  server.registerTool("run_calculator", {
    description: `Run one of the Pocket O&G app calculators using its own scoring functions. Pass inputs as an object. Input schemas: ${CALCULATOR_SCENARIOS.map(s => `${s.id}: ${CALCULATOR_INPUT_DESCRIPTIONS[s.id]}`).join("; ")} VTE risk factor ids: ${VTE_RISK_FACTORS.map(f => f.id).join(", ")}. Use list_calculators to read this schema in a more structured form. Results include verbatim app result text, caveats, source and decision-aid framing.`,
    inputSchema: {
      id: z.enum(CALCULATOR_SCENARIOS.map(s => s.id)),
      inputs: z.record(z.string(), z.unknown()).describe("Calculator-specific inputs documented by list_calculators"),
    }, annotations: readOnly,
  }, args => runCalculator(args));
  server.registerTool("get_pearls", {
    description: "List Pocket O&G pearls, optionally filter by a text query or guideline code. Returns the full pearl, detail, linked guideline and flowchart or calculator links, and source. Default 10 results, maximum 50.",
    inputSchema: { query: z.string().max(500).optional(), guideline: shortText.optional(), limit: z.number().int().min(1).max(50).default(10) },
    annotations: readOnly,
  }, args => getPearls(args));
  server.registerTool("list_quickref", {
    description: "List Pocket O&G quick reference sections and their ids and titles.",
    inputSchema: {}, annotations: readOnly,
  }, () => listQuickref());
  server.registerTool("get_quickref", {
    description: "Render a complete Pocket O&G quick reference section, preserving all displayed strings.",
    inputSchema: { id: shortText.describe("Section id from list_quickref") }, annotations: readOnly,
  }, args => getQuickref(args));
  return server;
}
