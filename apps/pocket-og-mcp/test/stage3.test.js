import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { FOOTER } from "../src/tools.js";
import * as app from "../generated/content.mjs";
import { renderSection } from "../src/render.js";

const clients = [];
async function call(name, args) {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "pocket-og-stage3-test", version: "0.0.0" });
  await server.connect(serverTransport); await client.connect(clientTransport);
  clients.push({ client, server });
  return client.callTool({ name, arguments: args });
}
const text = result => result.content.filter(entry => entry.type === "text").map(entry => entry.text).join("\n");
function displayedResultStrings(value) {
  if (Array.isArray(value)) return value.flatMap(displayedResultStrings);
  if (!value || typeof value !== "object") return [];
  const values = value.pathways
    ? [...value.pathways.flatMap(path => [path.title, ...(path.rationale ?? []), path.detail, ...(path.actions ?? []), path.citation]), ...(value.actions ?? [])]
    : [value.title, value.summary, value.detail, value.citation, ...(value.actions ?? [])].filter(Boolean);
  for (const key of ["lmwh_dose", "high_prophylactic_50_to_90"]) if (value[key]) values.push(...Object.values(value[key]));
  return values.flatMap(v => Array.isArray(v) ? v.flatMap(displayedResultStrings) : typeof v === "string" ? [v] : []);
}
afterEach(async () => Promise.all(clients.splice(0).map(async ({ client, server }) => { await client.close(); await server.close(); })));

describe("Stage 3 MCP tools", () => {
  it("registers calculator, pearl and quick reference tools as read-only tools", async () => {
    const server = createServer();
    const [ct, st] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "pocket-og-stage3-list", version: "0.0.0" });
    await server.connect(st); await client.connect(ct);
    const listed = await client.listTools();
    for (const name of ["list_calculators", "run_calculator", "get_pearls", "list_quickref", "get_quickref"]) {
      const tool = listed.tools.find(entry => entry.name === name);
      expect(tool).toBeTruthy(); expect(tool.annotations.readOnlyHint).toBe(true);
    }
    await client.close(); await server.close();
  });

  it("lists all calculators with their exposed schemas and app-only IOL note", async () => {
    const result = await call("list_calculators", {});
    expect(result.structuredContent.calculators.map(c => c.id)).toEqual(app.CALCULATOR_SCENARIOS.map(c => c.id));
    for (const calculator of result.structuredContent.calculators) {
      expect(calculator.inputs).toBeTruthy(); expect(text(result)).toContain(calculator.source);
    }
    expect(text(result)).toContain(FOOTER);
  });

  it("matches app exported calculator functions and renders every result string", async () => {
    const verifyRun = async (id, inputs, direct) => {
      const result = await call("run_calculator", { id, inputs });
      expect(result.isError, id).not.toBe(true);
      expect(result.structuredContent.result, id).toEqual(direct(inputs));
      const output = text(result);
      for (const value of displayedResultStrings(result.structuredContent.result)) if (value) expect(output, `${id} missing ${value}`).toContain(value);
      expect(output).toContain(result.structuredContent.source);
      expect(output).toContain(FOOTER);
      expect(output).toContain("clinical responsibility remains with the treating clinician");
      return result;
    };
    const cases = [
      ["PUL", { mode: "quick", hcg1: 1000, hcg2: 1700, hoursBetween: 48 }, () => app.interpretPUL({ hcg1: 1000, hcg2: 1700, hoursBetween: 48 })],
      ["ECTOPIC_DECISION", { hcg: 1000, massSize: 25, clinicallyStable: true, significantPain: false, painFree: true, fetalHeartbeat: false, iupExcluded: true, canReturnFollowUp: true }, v => app.interpretEctopicDecision(v)],
      ["EXPECTANT_SURVEILLANCE", { day0: 1000, day2: 800, day4: 600, day7: 400 }, v => [app.interpretExpectantStep({ previous: v.day0, current: v.day2, dayLabel: "Day 2" }), app.interpretExpectantStep({ previous: v.day2, current: v.day4, dayLabel: "Day 4" }), app.interpretExpectantStep({ previous: v.day4, current: v.day7, dayLabel: "Day 7" })]],
      ["MTX_SURVEILLANCE", { day1: 1000, day4: 800, day7: 600 }, v => app.interpretMtxStep(v)],
      ["VTE_RISK", { phase: "antenatal", riskFactorIds: ["ohss"], weightKg: 70 }, v => {
        const r = app.interpretVteAntenatal(app.VTE_RISK_FACTORS.find(f => f.id === "ohss").score);
        return { ...r, lmwh_dose: app.lmwhDoseForWeight(v.weightKg), high_prophylactic_50_to_90: app.LMWH_HIGH_PROPHYLACTIC_50_TO_90 };
      }],
      ["PUQE", { nausea: 5, vomiting: 4, retching: 4 }, v => app.puqeResult(v.nausea + v.vomiting + v.retching)],
      ["RMI", { features: ["multilocular", "solid"], postmenopausal: true, ca125: 300 }, v => app.interpretRmi({ featureCount: v.features.length, postmenopausal: v.postmenopausal, ca125: v.ca125 })],
      ["CORD_GAS", { aPh: 6.95, aPco2: 10, aBd: 12, vPh: 7.02, vPco2: 8.9, lactate: 10 }, v => app.interpretCordGas(v)],
    ];
    for (const [id, inputs, direct] of cases) {
      await verifyRun(id, inputs, direct);
    }
    for (const hcg2 of [163, 163.01, 50, 49.99]) await verifyRun("PUL", { mode: "quick", hcg1: 100, hcg2, hoursBetween: 48 }, v => app.interpretPUL({ hcg1: v.hcg1, hcg2: v.hcg2, hoursBetween: v.hoursBetween }));
    for (const patch of [{ hcg: 1000 }, { hcg: 1001 }, { massSize: 35 }, { clinicallyStable: false }]) {
      const inputs = { ...cases[1][1], ...patch };
      await verifyRun("ECTOPIC_DECISION", inputs, v => app.interpretEctopicDecision(v));
    }
    for (const [day2, day4, day7] of [[850, 722.5, 614.125], [849, 721, 613]]) {
      const inputs = { day0: 1000, day2, day4, day7 };
      await verifyRun("EXPECTANT_SURVEILLANCE", inputs, v => [app.interpretExpectantStep({ previous: v.day0, current: v.day2, dayLabel: "Day 2" }), app.interpretExpectantStep({ previous: v.day2, current: v.day4, dayLabel: "Day 4" }), app.interpretExpectantStep({ previous: v.day4, current: v.day7, dayLabel: "Day 7" })]);
    }
    for (const [day4, day7] of [[900, 765], [900, 764]]) await verifyRun("MTX_SURVEILLANCE", { day1: 1000, day4, day7 }, v => app.interpretMtxStep(v));
    for (const [phase, riskFactorIds] of [["antenatal", []], ["antenatal", ["art_ivf", "pre_eclampsia", "multiple_pregnancy"]], ["postnatal", ["elective_cs", "pph"]], ["postnatal", ["previous_vte_not_major_surgery"]]]) {
      const inputs = { phase, riskFactorIds, weightKg: 70 };
      await verifyRun("VTE_RISK", inputs, v => {
        const total = app.VTE_RISK_FACTORS.filter(f => v.riskFactorIds.includes(f.id) && f.phases.includes(v.phase)).reduce((sum, f) => sum + f.score, 0);
        const interpreted = v.phase === "antenatal" ? app.interpretVteAntenatal(total) : app.interpretVtePostnatal(total);
        return ["HIGH", "INTERMEDIATE", "INTERMEDIATE_28W"].includes(interpreted.category) ? { ...interpreted, lmwh_dose: app.lmwhDoseForWeight(v.weightKg), high_prophylactic_50_to_90: app.LMWH_HIGH_PROPHYLACTIC_50_TO_90 } : interpreted;
      });
    }
    for (let score = 3; score <= 15; score++) {
      const nausea = Math.min(5, Math.max(1, score - 2)); const vomiting = Math.min(5, Math.max(1, score - nausea - 1)); const retching = score - nausea - vomiting;
      if (retching >= 1 && retching <= 5) await verifyRun("PUQE", { nausea, vomiting, retching }, v => app.puqeResult(v.nausea + v.vomiting + v.retching));
    }
    for (const features of [[], ["solid"], ["multilocular", "solid"]]) for (const postmenopausal of [false, true]) for (const ca125 of [66, 67, 68]) {
      const inputs = { features, postmenopausal, ca125 };
      await verifyRun("RMI", inputs, v => app.interpretRmi({ featureCount: v.features.length, postmenopausal: v.postmenopausal, ca125: v.ca125 }));
    }
    for (const [aPh, aBd, aPco2] of [[6.999, 11.99, 9.8], [6.999, 12, 9.8], [7, 12, 9.8], [7.1, 12, 9.8], [7.2, 12, 9.8], [7.15, 11.99, 9.79], [7.15, 11.99, 9.8], [7.15, 11.99, 9.81]]) {
      const inputs = { aPh, aBd, aPco2, vPh: aPh + 0.02, vPco2: aPco2 - 0.5, lactate: 10 };
      await verifyRun("CORD_GAS", inputs, v => app.interpretCordGas(v));
    }
    const puqe = await call("run_calculator", { id: "PUQE", inputs: cases[5][1] });
    expect(text(puqe)).toContain("Score 13 / 15");
    const rmi = await call("run_calculator", { id: "RMI", inputs: cases[6][1] });
    expect(text(rmi)).toContain("RMI 2700: high risk");
    const vte = await call("run_calculator", { id: "VTE_RISK", inputs: cases[4][1] });
    expect(text(vte)).toContain("Enoxaparin"); expect(text(vte)).toContain("40 mg daily");
  });

  it("places each app calculator list heading immediately above its items", async () => {
    const cases = [
      ["PUL", { mode: "quick", hcg1: 1000, hcg2: 1700, hoursBetween: 48 }, ["Important — verbatim from NG126"]],
      ["ECTOPIC_DECISION", { hcg: 1000, massSize: 25, clinicallyStable: true, significantPain: false, painFree: true, fetalHeartbeat: false, iupExcluded: true, canReturnFollowUp: true }, ["Methotrexate contraindications — RCOG GTG21 App III"]],
      ["EXPECTANT_SURVEILLANCE", { day0: 1000, day2: 800, day4: 600, day7: 400 }, []],
      ["MTX_SURVEILLANCE", { day1: 1000, day4: 800, day7: 600 }, ["General MTX advice"]],
      ["VTE_RISK", { phase: "antenatal", riskFactorIds: ["ohss"], weightKg: 70 }, ["Admission-based recommendations", "LMWH prophylactic dose — GTG37a Table 3", "Contraindications / cautions to LMWH — GTG37a App III"]],
      ["PUQE", { nausea: 5, vomiting: 4, retching: 4 }, []],
      ["RMI", { features: ["multilocular", "solid"], postmenopausal: true, ca125: 300 }, []],
      ["CORD_GAS", { aPh: 6.95, aPco2: 10, aBd: 12, vPh: 7.02, vPco2: 8.9, lactate: 10 }, []],
    ];
    for (const [id, inputs, headings] of cases) {
      const output = text(await call("run_calculator", { id, inputs }));
      for (const heading of headings) expect(output, `${id} heading ${heading}`).toContain(`### ${heading}\n- `);
      expect(output).not.toContain("### Caveats and advisories");
    }
  });

  it("covers scoring boundaries and rejects missing, wrong, out-of-range and unknown inputs", async () => {
    for (const [[nausea, vomiting, retching], expected] of [[[2, 2, 2], "Mild NVP"], [[5, 1, 1], "Moderate NVP"], [[5, 5, 2], "Moderate NVP"], [[5, 4, 4], "Severe NVP / Hyperemesis Gravidarum"]]) {
      const result = await call("run_calculator", { id: "PUQE", inputs: { nausea, vomiting, retching } });
      expect(result.structuredContent.result.title).toBe(expected);
    }
    for (const [ca125, expected] of [[200 / 3, "RMI 200: lower risk"], [201 / 3, "RMI 201: high risk"]]) {
      const result = await call("run_calculator", { id: "RMI", inputs: { features: ["multilocular"], postmenopausal: true, ca125 } });
      expect(result.structuredContent.result.title).toBe(expected);
    }
    const invalid = [
      ["PUQE", {}, "nausea"],
      ["PUQE", { nausea: "5", vomiting: 1, retching: 1 }, "nausea"],
      ["PUQE", { nausea: 6, vomiting: 1, retching: 1 }, "1 to 5"],
      ["VTE_RISK", { phase: "antenatal", riskFactorIds: ["not_a_real_factor"] }, "not_a_real_factor"],
      ["CORD_GAS", { aPh: 7.1, unexpected: true }, "unexpected"],
    ];
    for (const [id, inputs, field] of invalid) {
      const result = await call("run_calculator", { id, inputs });
      expect(result.isError).toBe(true); expect(text(result)).toContain(field); expect(result.structuredContent).toBeUndefined();
    }
  });

  it("returns every pearl verbatim, with only active linked guides and flowcharts", async () => {
    const defaults = await call("get_pearls", {});
    expect(defaults.structuredContent.pearls).toHaveLength(10);
    const ng126 = await call("get_pearls", { guideline: "ng126", limit: 50 });
    expect(ng126.structuredContent.pearls.every(pearl => pearl.guideline.code === "NG126")).toBe(true);
    const listed = await call("get_pearls", { limit: 50 });
    expect(listed.structuredContent.pearls).toHaveLength(50);
    for (const pearl of app.PEARLS) {
      const result = await call("get_pearls", { query: pearl.pearl, limit: 1 });
      const got = result.structuredContent.pearls[0]; const output = text(result);
      expect(got.pearl).toBe(pearl.pearl); expect(output).toContain(pearl.pearl); expect(output).toContain(pearl.detail);
      expect(output).toContain(pearl.gl);
      for (const link of app.pearlLinks(pearl)) expect(output).toContain(link.label);
      expect(got.links.every(link => link.type !== "flowchart" || !app.isShelvedFlowchart(link.id))).toBe(true);
      expect(app.isShelvedGuide(got.guideline.code)).toBe(false);
    }
    expect(text(listed)).toContain(FOOTER);
  });

  it("renders every quick reference section losslessly", async () => {
    const listed = await call("list_quickref", {});
    expect(listed.structuredContent.sections).toHaveLength(app.QUICKREF_SECTIONS.length);
    for (const section of app.QUICKREF_SECTIONS) {
      const result = await call("get_quickref", { id: section.id }); const output = text(result);
      expect(result.structuredContent.section).toEqual(section);
      expect(output).toContain(section.title);
      expect(output).toContain(renderSection(section));
      for (const block of section.content) {
        for (const key of ["value", "title", "level"]) if (typeof block[key] === "string") expect(output).toContain(block[key]);
        for (const value of [...(block.headers ?? []), ...(block.rows ?? []).flat(), ...(block.items ?? []).flatMap(x => typeof x === "string" ? [x] : [x?.text, x?.mbrrace].filter(Boolean))]) expect(output).toContain(value);
      }
      expect(output).toContain(FOOTER);
    }
  });

  it("finds Stage 3 search targets in the top three and names working fetch tools", async () => {
    const checks = [["puqe", "calculator", "PUQE"], ["rmi", "calculator", "RMI"], ["cord gas", "calculator", "CORD_GAS"], ["vte score", "calculator", "VTE_RISK"], ["hcg ratio", "calculator", "PUL"]];
    for (const [query, kind, id] of checks) {
      const result = await call("search", { query, limit: 5 });
      const hit = result.structuredContent.hits.slice(0, 3).find(entry => entry.kind === kind && entry.arguments.id === id);
      expect(hit, query).toBeTruthy();
      expect((await call("list_calculators", {})).isError).not.toBe(true);
    }
    const pearl = app.PEARLS.find(p => p.id === "mgso4-severe");
    const pearlHit = await call("search", { query: pearl.pearl, limit: 3 });
    expect(pearlHit.structuredContent.hits[0].kind).toBe("pearl");
    const quick = app.QUICKREF_SECTIONS[0];
    const quickHit = await call("search", { query: quick.title, limit: 3 });
    expect(quickHit.structuredContent.hits[0].kind).toBe("quickref");
    const filtered = await call("search", { query: "puqe", kind: "calculator", limit: 3 });
    expect(filtered.structuredContent.hits.every(hit => hit.kind === "calculator")).toBe(true);
    expect(text(filtered)).toContain(FOOTER);
  });
});
