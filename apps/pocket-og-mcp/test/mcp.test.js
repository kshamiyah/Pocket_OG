import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { renderBlock, renderSection, blockDisplayStrings } from "../src/render.js";
import {
  FOOTER, buildSearchExcerpt, listGuidelines, readGuideline, searchContent, listDivergences,
  getDivergence, SHELVED_GUIDES, SHELVED_DIVERGENCES,
} from "../src/tools.js";
import * as content from "../generated/content.mjs";

const clients = [];
async function connectedClient() {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "pocket-og-mcp-test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  clients.push({ client, server });
  return client;
}
async function call(name, args) {
  const client = await connectedClient();
  return client.callTool({ name, arguments: args });
}
function output(result) {
  return result.content.filter(item => item.type === "text").map(item => item.text).join("\n");
}
afterEach(async () => {
  await Promise.all(clients.splice(0).map(async ({ client, server }) => {
    await client.close();
    await server.close();
  }));
});

const searchableSections = content.SEARCH_INDEX.map(entry => entry.page).filter(page =>
  (page.gl && !SHELVED_GUIDES.has(page.gl)) || page.id?.startsWith("differs-")
);

describe("content renderer", () => {
  it("handles every block type in the bundled content and preserves every string", () => {
    const seen = new Set();
    for (const section of searchableSections) {
      for (const block of section.content ?? []) {
        seen.add(block.type);
        const rendered = renderBlock(block, { strict: true });
        for (const value of blockDisplayStrings(block)) {
          if (value) expect(rendered).toContain(value);
        }
        for (const line of rendered.split("\n")) {
          expect(["text", "subheading", "list", "table", "alert", "compare"]).not.toContain(line.trim());
        }
      }
      const rendered = renderSection(section, { strict: true });
      expect(rendered).toContain(section.title);
    }
    expect([...seen].sort()).toEqual(["alert", "compare", "list", "subheading", "table", "text"]);
  });

  it("renders only display fields for alerts and actionable, unshelved compare blocks", () => {
    expect(renderBlock({ type: "alert", level: "Caution", title: "Check", value: "Read this" }, { strict: true }))
      .toBe("> **Caution: Check**\n> Read this");
    const divergence = content.DIVERGENCES["antid-ectopic-under-12"];
    expect(renderBlock({ type: "compare", id: "antid-ectopic-under-12" }, { strict: true }))
      .toBe(`Guidance differs on this point: ${divergence.question}. Call get_divergences with id "antid-ectopic-under-12" to see every position.`);
  });

  it("throws for an unknown block in strict mode and prints JSON in production mode", () => {
    const block = { type: "future_kind", value: "made-up fixture text" };
    expect(() => renderBlock(block, { strict: true })).toThrow(/Unknown content block type/);
    expect(renderBlock(block)).toContain('"future_kind"');
  });
});

describe("MCP tools", () => {
  it("lists guidelines and supports issuer filtering through an SDK client", async () => {
    const all = await call("list_guidelines", {});
    const rcoG = await call("list_guidelines", { issuer: "rCoG" });
    expect(output(all)).toContain("NG126");
    expect(rcoG.structuredContent.guidelines.length).toBeGreaterThan(0);
    expect(rcoG.structuredContent.guidelines.every(guideline => guideline.issuer === "RCOG")).toBe(true);
  });

  it("reads full/small guide text, gives close matches, and round-trips every section id", async () => {
    const unknown = await call("read_guideline", { code: "NG12X" });
    expect(output(unknown)).toContain("NG126");
    const all = await call("read_guideline", { code: "NG126" });
    expect(output(all)).toContain("Contents");
    expect(output(all)).toContain(FOOTER);
    for (const section of searchableSections.filter(section => section.gl === "NG126")) {
      const result = await call("read_guideline", { code: "NG126", section_id: section.id });
      expect(result.isError).not.toBe(true);
      expect(output(result)).toContain(section.title);
    }
  });

  it("searches with the app ranker and every hit can be fetched with its named tool", async () => {
    for (const query of ["recurrent miscarriage", "anti-d ectopic"]) {
      const expected = query.startsWith("recurrent") ? "GTG17" : "NG126";
      const result = await call("search", { query, limit: 8 });
      const hits = result.structuredContent.hits;
      expect(hits.slice(0, 3).some(hit => hit.guideline_code === expected)).toBe(true);
      expect(output(result)).toContain(FOOTER);
      for (const hit of hits) {
        const fetched = hit.fetch_with === "get_divergences"
          ? await call(hit.fetch_with, hit.arguments ?? { id: hit.divergence_id })
          : await call(hit.fetch_with, hit.arguments ?? { code: hit.guideline_code, section_id: hit.section_id });
        expect(fetched.isError).not.toBe(true);
      }
    }
  });

  it("keeps object list items out of common-query search excerpts", async () => {
    const queries = [
      "pph", "miscarriage", "ectopic", "pre-eclampsia", "hypertension", "sepsis",
      "diabetes", "fetal growth", "reduced movements", "induction", "shoulder dystocia",
      "breech", "anaemia", "contraception",
    ];
    for (const query of queries) {
      const result = await call("search", { query, limit: 8 });
      expect(result.structuredContent.hits.length, query).toBeGreaterThan(0);
      expect(output(result), query).not.toContain("[object Object]");
      expect(JSON.stringify(result.structuredContent.hits), query).not.toContain("[object Object]");
      for (const hit of result.structuredContent.hits) {
        expect(hit.excerpt, query).not.toContain("[object Object]");
      }
    }
  });

  it("builds an object-free excerpt for every section in the search index", () => {
    for (const { page } of content.SEARCH_INDEX) {
      const excerpt = buildSearchExcerpt(page);
      expect(typeof excerpt).toBe("string");
      expect(excerpt.length).toBeGreaterThan(0);
      expect(excerpt).not.toContain("[object Object]");
    }
  });

  it("lists and renders divergences through an SDK client, newest first and without ranking", async () => {
    const list = await call("get_divergences", {});
    expect(output(list)).toContain("antid-ectopic-under-12");
    expect(output(list)).toContain(FOOTER);
    for (const divergence of content.DIVERGENCE_LIST.filter(item => !SHELVED_DIVERGENCES.has(item.id))) {
      const result = await call("get_divergences", { id: divergence.id });
      const text = output(result);
      expect(text).toContain(`Listed newest first. Pocket O&G does not rank guidance.${divergence.lastReviewed ? ` Last reviewed ${divergence.lastReviewed}.` : ""}`);
      if (divergence.agreed) expect(text).toContain(`### They agree on\n${divergence.agreed}`);
      if (divergence.why) expect(text).toContain(`### Why they differ\n${divergence.why}`);
      expect(text).not.toContain("Sources that agree");
      const years = divergence.positions.map(position => position.year).sort((a, b) => b - a);
      const renderedYears = [...text.matchAll(/\((\d{4}), (?:Current|Archived|Superseded)\)/g)].map(match => Number(match[1]));
      expect(renderedYears).toEqual(years);
      for (const pos of divergence.positions) expect(text).toContain(pos.position);
      for (const pos of divergence.local ?? []) {
        expect(text).toContain(`${pos.body}: ${pos.position}`);
        if (pos.citation) expect(text).toContain(`Citation: ${pos.citation}`);
      }
      const local = divergence.local ?? [];
      if (local.length) expect(text).toContain("### Local variation (optional)");
      if (local.length && divergence.localNote) expect(text).toContain(divergence.localNote);
      expect(text).toContain(FOOTER);
    }
  });

  it("never returns shelved guides or divergences", async () => {
    const listed = await call("list_guidelines", {});
    const guideText = output(listed);
    for (const code of SHELVED_GUIDES) expect(guideText).not.toContain(code);
    const divergenceList = await call("get_divergences", {});
    for (const id of SHELVED_DIVERGENCES) expect(output(divergenceList)).not.toContain(id);
    for (const code of SHELVED_GUIDES) {
      expect((await call("read_guideline", { code })).isError).toBe(true);
      const title = content.GUIDELINES[code]?.label ?? code;
      const results = await call("search", { query: title, limit: 20 });
      expect(results.structuredContent.hits.some(hit => hit.guideline_code === code)).toBe(false);
    }
    for (const id of SHELVED_DIVERGENCES) {
      expect((await call("get_divergences", { id })).isError).toBe(true);
      const title = content.DIVERGENCES[id]?.question ?? id;
      const results = await call("search", { query: title, limit: 20 });
      expect(results.structuredContent.hits.some(hit => hit.divergence_id === id)).toBe(false);
    }
  });
});
