import { afterEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { FOOTER } from "../src/tools.js";
import { SHELVED_FLOWCHARTS } from "../generated/content.mjs";
import * as content from "../generated/content.mjs";

const clients = [];
async function call(name, args) {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "pocket-og-stage2-test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  clients.push({ client, server });
  return client.callTool({ name, arguments: args });
}
const text = result => result.content.filter(c => c.type === "text").map(c => c.text).join("\n");
afterEach(async () => { vi.unstubAllEnvs(); await Promise.all(clients.splice(0).map(async ({ client, server }) => { await client.close(); await server.close(); })); });

function procedureConfigLiterals(source) {
  const marker = "const PROCEDURE_CONFIG =";
  const start = source.indexOf(marker);
  if (start < 0) throw new Error("PROCEDURE_CONFIG was not found");
  const open = source.indexOf("{", start + marker.length);
  let depth = 0, quote = null, lineComment = false, blockComment = false, escaped = false, close = -1;
  for (let i = open; i < source.length; i++) {
    const char = source[i], next = source[i + 1];
    if (lineComment) { if (char === "\n") lineComment = false; continue; }
    if (blockComment) { if (char === "*" && next === "/") { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "/" && next === "/") { lineComment = true; i++; continue; }
    if (char === "/" && next === "*") { blockComment = true; i++; continue; }
    if (["'", '"', "`"].includes(char)) { quote = char; continue; }
    if (char === "{") depth++;
    if (char === "}" && --depth === 0) { close = i; break; }
  }
  if (close < 0) throw new Error("PROCEDURE_CONFIG object was not closed");
  const object = source.slice(open, close + 1), literals = [];
  quote = null; escaped = false; lineComment = false; blockComment = false;
  for (let i = 0; i < object.length; i++) {
    const char = object[i], next = object[i + 1];
    if (lineComment) { if (char === "\n") lineComment = false; continue; }
    if (blockComment) { if (char === "*" && next === "/") { blockComment = false; i++; } continue; }
    if (!quote) {
      if (char === "/" && next === "/") { lineComment = true; i++; continue; }
      if (char === "/" && next === "*") { blockComment = true; i++; continue; }
      if (["'", '"', "`"].includes(char)) { quote = char; var literalStart = i + 1; escaped = false; continue; }
    } else if (escaped) escaped = false;
    else if (char === "\\") escaped = true;
    else if (char === quote) {
      const raw = object.slice(literalStart, i);
      if (!raw.includes("${")) {
        try { literals.push(quote === '"' ? JSON.parse(`"${raw}"`) : raw.replace(/\\'/g, "'").replace(/\\n/g, "\n").replace(/\\\\/g, "\\")); }
        catch { literals.push(raw); }
      }
      quote = null;
    }
  }
  return literals.filter(Boolean);
}

function displayStrings(node) {
  const out = [node.title, node.text, ...(node.items ?? [])];
  for (const m of node.measures ?? []) out.push(m.label, m.note, ...(m.values ?? []));
  for (const s of node.sources ?? []) out.push(s.label, s.href);
  for (const o of node.options ?? []) {
    out.push(o.label);
    if (typeof o.sublabel === "string") out.push(...o.sublabel.split("·").map(v => v.trim()));
    else if (Array.isArray(o.sublabel)) out.push(...o.sublabel);
  }
  return out.filter(v => typeof v === "string" && v);
}
function firstDecision(flow) {
  const seen = new Set(); let id = flow.startId;
  while (id && flow.nodes[id] && !seen.has(id)) {
    seen.add(id); const node = flow.nodes[id];
    if (node.type === "decision") return { id, node };
    if (node.type === "classifier") return null;
    if (node.type === "end" || !node.next) return null;
    id = node.next;
  }
  return null;
}
function decisionPrefix(flow) {
  const ids = []; let id = flow.startId; const seen = new Set();
  while (id && flow.nodes[id] && !seen.has(id)) {
    seen.add(id); const node = flow.nodes[id];
    if (node.type === "decision" || node.type === "classifier" || node.type === "end") return ids;
    ids.push(id); id = node.next;
  }
  return ids;
}

describe("Stage 2 MCP tools", () => {
  it("exposes flowcharts and walks decision pathways through the SDK", async () => {
    const listed = await call("list_flowcharts", { guideline: "GTG50" });
    expect(text(listed)).toContain("GTG50_CORD");
    expect(text(listed)).toContain(FOOTER);
    const rendered = await call("get_flowchart", { id: "GTG50_CORD" });
    expect(text(rendered)).toContain("Cord Prolapse: Emergency");
    expect(rendered.structuredContent.nodes).toContain("cs");
    expect(text(await call("get_flowchart", { id: "GTG50_CORD", answers: ["2"] }))).toContain("Category 1 Caesarean Section");
    expect(text(await call("get_flowchart", { id: "GTG50_CORD", answers: ["wrong"] }))).toContain("Fully dilated, birth imminent and safe");
    const classifier = await call("get_flowchart", { id: "NG229_CTG", answers: [] });
    for (const input of ["Baseline rate (bpm)", "Baseline variability", "Decelerations", "Contractions"]) expect(text(classifier)).toContain(input);
  });

  it("reports unused answers when a flowchart reaches its end", async () => {
    const result = await call("get_flowchart", { id: "GTG42_SHOULDER", answers: Array(40).fill("1") });
    expect(result.isError).not.toBe(true);
    expect(text(result)).toMatch(/pathway ended at node/i);
    expect(text(result)).toMatch(/\d+ answers? (?:was|were) unused/i);
  });

  it("renders every reachable node field, checks every target, and never exposes shelved charts", async () => {
    for (const flow of Object.values(content.FLOWCHARTS)) {
      const result = await call("get_flowchart", { id: flow.id }); const output = text(result);
      const queue = [flow.startId], reachable = new Set();
      while (queue.length) {
        const id = queue.shift(); if (reachable.has(id)) continue;
        reachable.add(id); const node = flow.nodes[id]; expect(node, `${flow.id}:${id}`).toBeTruthy();
        for (const value of displayStrings(node)) expect(output, `${flow.id}:${id}:${value}`).toContain(value);
        if (node.type === "decision") for (const option of node.options ?? []) { expect(flow.nodes[option.next]).toBeTruthy(); queue.push(option.next); }
        else if (node.type === "classifier") for (const target of Object.values(node.resultMap ?? {})) { expect(flow.nodes[target]).toBeTruthy(); queue.push(target); }
        else if (node.next) { expect(flow.nodes[node.next]).toBeTruthy(); queue.push(node.next); }
      }
      for (const id of reachable) expect(result.structuredContent.nodes).toContain(id);
      const first = firstDecision(flow);
      if (first) {
        for (const option of first.node.options ?? []) {
          const answers = [...decisionPrefix(flow).filter(id => flow.nodes[id].type === "decision").map(id => flow.nodes[id].options[0].label), option.label];
          const walked = await call("get_flowchart", { id: flow.id, answers });
          expect(text(walked), flow.id).toContain(option.next);
        }
        const bad = await call("get_flowchart", { id: flow.id, answers: [...decisionPrefix(flow).filter(id => flow.nodes[id].type === "decision").map(id => flow.nodes[id].options[0].label), "not a made-up option"] });
        expect(text(bad)).toContain(first.node.options[0].label);
      }
    }
    const output = text(await call("list_flowcharts", {}));
    for (const id of SHELVED_FLOWCHARTS) {
      expect(output).not.toContain(id);
      expect(text(await call("get_flowchart", { id }))).not.toContain(id);
      expect(text(await call("search", { query: id, kind: "flowchart", limit: 20 }))).not.toContain(id);
    }
  });

  it("lists and renders all active drugs, including every route field and safety string", async () => {
    const listed = await call("list_drugs", {});
    expect(listed.structuredContent.drugs.length).toBe(content.DRUG_SECTIONS.length);
    expect(text(listed)).toContain(FOOTER);
    const drugs = Object.values(content).filter(v => Array.isArray(v) && v.some(x => x && typeof x === "object" && x.routes && x.name && x.class)).flat();
    const active = new Map(content.DRUG_SECTIONS.map(s => [s.navId, s.condition]));
    for (const drug of drugs.filter(d => active.has(d.id))) {
      for (const query of [drug.id, drug.name]) {
        const result = await call("get_drug", { id_or_name: query }), output = text(result);
        expect(result.isError).not.toBe(true);
        for (const route of drug.routes ?? []) for (const value of Object.values(route)) if (typeof value === "string" && value) expect(output, `${drug.id}:${value}`).toContain(value);
        for (const value of [...(drug.contraindications ?? []), ...(drug.cautions ?? []), drug.pregnancySafety, drug.bnfUrl, ...(drug.sources ?? []).flatMap(s => [s.label, s.href])].filter(Boolean)) {
          if (value.startsWith("/")) expect(output, `${drug.id}:${value}`).not.toContain(value);
          else expect(output, `${drug.id}:${value}`).toContain(value);
        }
        expect(output).toContain("BNF and local protocol");
      }
    }
    expect(text(await call("get_drug", { id_or_name: "carboprost" }))).toContain("2 mg total");
  });

  it("renders all consent procedures with risk text and app patient-factor/context selection", async () => {
    const listed = await call("list_consent", {});
    expect(listed.structuredContent.procedures).toHaveLength(content.CONSENT_PROCEDURES.length);
    expect(text(listed)).toContain(FOOTER);
    const cs = await call("get_consent", { id: "CS" });
    expect(text(cs)).toContain("placenta_praevia");
    expect(text(cs)).toContain("elective");
    const plain = await call("get_consent", { id: "CS", context: "elective" });
    const modified = await call("get_consent", { id: "CS", context: "elective", patient_factors: ["placenta_praevia"] });
    expect(text(plain)).not.toEqual(text(modified));
    for (const procedure of content.CONSENT_PROCEDURES) {
      const options = await call("get_consent", { id: procedure.id });
      const validContexts = options.structuredContent.valid_contexts;
      const contexts = validContexts.length ? validContexts.map(v => v.id) : [undefined];
      const factors = options.structuredContent.valid_patient_factors.map(f => f.id);
      for (const context of contexts) {
        const result = await call("get_consent", { id: procedure.id, ...(context ? { context } : {}), patient_factors: factors });
        expect(result.isError, procedure.id).not.toBe(true);
        const rendered = text(result);
        expect(rendered).toContain(procedure.title);
        expect(rendered).toContain(FOOTER);
        const prefix = procedure.id;
        let sections = content[`${prefix}_RISK_SECTIONS`];
        if (Array.isArray(sections)) sections = sections;
        else sections = sections?.[context] ?? [];
        if (procedure.id === "CS" && factors.includes("placenta_praevia")) sections = content.CS_PP_RISK_SECTIONS;
        if (procedure.id === "IOL") sections = sections.filter(s => !s.factorOnly || factors.includes(s.factorOnly));
        for (const section of sections ?? []) {
          for (const risk of section.risks ?? []) {
            if (risk.conditions?.length && !risk.conditions.some(f => factors.includes(f))) continue;
            if (risk.instrumentOnly && risk.instrumentOnly !== context) continue;
            expect(rendered, `${procedure.id}:${risk.name}`).toContain(risk.name);
            const frequency = risk.byInstrument?.[context]?.freq ?? risk.freq;
            if (frequency) expect(rendered, `${procedure.id}:${risk.name}:${frequency}`).toContain(content.FREQ[frequency].label);
          }
          for (const item of section.items ?? []) expect(rendered, `${procedure.id}:${item}`).toContain(item);
        }
        let benefits = content[`${prefix}_BENEFITS`] ?? [];
        if (procedure.id === "CS") benefits = context === "elective" ? content.CS_BENEFITS_ELECTIVE : content.CS_BENEFITS_EMERGENCY;
        else if (!Array.isArray(benefits)) benefits = benefits[context] ?? [];
        for (const benefit of benefits) {
          expect(rendered, `${procedure.id}:${benefit.name}`).toContain(benefit.name);
          for (const field of [benefit.rate, benefit.detail, benefit.source, benefit.plain]) if (field) expect(rendered, `${procedure.id}:${field}`).toContain(field);
        }
        for (const faq of content[`${prefix}_FAQ`] ?? []) { expect(rendered).toContain(faq.q); expect(rendered).toContain(faq.a); }
      }
    }
    expect(text(await call("get_consent", { id: "CS", context: "elective" })).slice(0, 800)).toContain("Caesarean Section");
  });

  it("mirrors every literal in the app consent procedure config", async () => {
    const appSource = await readFile(new URL("../../pocket-og/src/components/ConsentPage.jsx", import.meta.url), "utf8");
    const literals = procedureConfigLiterals(appSource);
    const mirror = [];
    for (const procedure of content.CONSENT_PROCEDURES) {
      const config = await call("get_consent", { id: procedure.id });
      const contexts = config.structuredContent.valid_contexts.map(v => v.id);
      for (const context of (contexts.length ? contexts : [undefined])) mirror.push(text(await call("get_consent", { id: procedure.id, ...(context ? { context } : {}) })));
    }
    const output = mirror.join("\n");
    // Explicit non-display values used to select content or style UI elements.
    const allowed = new Set([
      "CS", "OVD", "IOL", "SURG_MISC", "MED_MISC", "LAPAROSCOPY", "HYSTEROSCOPY", "ACS", "VBAC", "ECV", "GBS", "ECTOPIC", "LLETZ", "ASPIRIN",
      "elective", "emergency", "operative", "forceps", "ventouse", "placenta_praevia", "breech", "previous_cs", "previous_vbac", "one_previous_cs", "two_previous_cs",
      "what", "why", "alternatives", "decline", "a", "b", "cs", "vaginal", "ctx", "factors", "id", "type", "color", "dot", "rose", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "zinc", "slate", "gray", "white", "black",
    ]);
    for (const value of literals) expect(allowed.has(value) || output.includes(value), `PROCEDURE_CONFIG string literal not mirrored or allow-listed: ${JSON.stringify(value)}`).toBe(true);
  });

  it("formats relative document links with and without the app URL", async () => {
    vi.stubEnv("POCKET_OG_APP_URL", "https://pocket.example/app");
    const linked = text(await call("get_consent", { id: "CS" }));
    expect(linked).toMatch(/https:\/\/pocket\.example\/app\/consent-sources\//);
    const spacedPath = text(await call("get_consent", { id: "ACS" }));
    expect(spacedPath).toContain("BJOG%20-%202022%20-%20Stock");
    vi.stubEnv("POCKET_OG_APP_URL", "");
    const unlinked = text(await call("get_consent", { id: "CS" }));
    expect(unlinked).toContain("document available in the Pocket O&G app");
    expect(unlinked).not.toMatch(/\]\(\//);
  });

  it("never returns markdown links or root-relative URLs from any tool", async () => {
    vi.stubEnv("POCKET_OG_APP_URL", "");
    const results = [
      await call("list_guidelines", {}), await call("read_guideline", { code: "NG192" }),
      await call("search", { query: "caesarean consent", limit: 5 }), await call("get_divergences", {}),
      await call("list_flowcharts", {}), ...Object.values(content.FLOWCHARTS).map(flow => call("get_flowchart", { id: flow.id })),
      await call("list_drugs", {}),
      ...[...new Map(Object.values(content).filter(v => Array.isArray(v) && v.some(x => x && typeof x === "object" && x.routes && x.name && x.class)).flat().map(d => [d.id, d])).values()]
        .filter(d => content.DRUG_SECTIONS.some(section => section.navId === d.id)).map(drug => call("get_drug", { id_or_name: drug.id })),
      await call("list_consent", {}), ...content.CONSENT_PROCEDURES.map(procedure => call("get_consent", { id: procedure.id })),
    ];
    const output = JSON.stringify(await Promise.all(results));
    expect(output).not.toMatch(/\]\(\//);
    expect(output).not.toMatch(/(?:^|["\s:(])\/(?!\/)[A-Za-z0-9._~-]+(?:\/|\.[A-Za-z0-9]+)/);
  });

  it("searches all Stage 2 content by kind and every hit's follow-up tool succeeds", async () => {
    const acceptance = [["cord prolapse", "GTG50_CORD", "flowchart"], ["carboprost", "carboprost", "drug"], ["caesarean consent", "CS", "consent"]];
    for (const [query, expected, kind] of acceptance) {
      const result = await call("search", { query, limit: 3 });
      expect(result.structuredContent.hits.some(h => h.kind === kind && (h.arguments.id === expected || h.arguments.id_or_name === expected))).toBe(true);
      expect(text(result)).toContain(FOOTER);
    }
    for (const kind of ["guideline", "divergence", "flowchart", "drug", "consent"]) {
      const results = await call("search", { query: kind === "drug" ? "carboprost" : kind === "consent" ? "caesarean consent" : kind === "flowchart" ? "cord prolapse" : kind === "divergence" ? "anti d ectopic" : "miscarriage", kind, limit: 5 });
      expect(results.structuredContent.hits.every(h => h.kind === kind)).toBe(true);
      for (const hit of results.structuredContent.hits) {
        const fetched = await call(hit.fetch_with, hit.arguments);
        expect(fetched.isError, `${hit.fetch_with}:${JSON.stringify(hit.arguments)}`).not.toBe(true);
      }
    }
  });

  it("does not bundle distinctive strings from any shelved Rx source file", async () => {
    const bundle = await readFile(new URL("../generated/content.mjs", import.meta.url), "utf8");
    const anchors = [
      ["antiemetics.shelved.js", "Avoid if possible before 10 weeks."],
      ["tocolytics.shelved.js", "RESTRICT TO <32 WEEKS"],
      ["antibiotics.local-shelved.js", "local resistance rates are high (~50%)"],
      ["diabetes.local-shelved.js", "Intrapartum: continue long-acting insulin only alongside VRII"],
    ];
    for (const [file, anchor] of anchors) {
      const source = await readFile(new URL(`../../pocket-og/src/data/rx/${file}`, import.meta.url), "utf8");
      expect(source).toContain(anchor);
      expect(bundle, file).not.toContain(anchor);
    }
  });
});
