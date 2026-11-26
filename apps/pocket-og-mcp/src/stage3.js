import { z } from "zod";
import * as content from "../generated/content.mjs";
import { renderSection } from "./render.js";
import { renderOutputText, renderUrl } from "./output.js";

export const DECISION_AID = "Decision aid only; clinical responsibility remains with the treating clinician.";
const FOOTER = `${DECISION_AID} Check the full guideline and local protocol.`;
const result = (text, structuredContent) => ({ content: [{ type: "text", text: renderOutputText(text) }], structuredContent });
const error = text => ({ isError: true, content: [{ type: "text", text }] });
const finite = z.number().finite();
const yesNo = z.boolean();
const commonFields = {
  PUL: z.object({ mode: z.enum(["quick", "guided"]), hcg1: finite.optional(), hcg2: finite.optional(), hoursBetween: finite.optional(), haemodynamicInstability: yesNo.optional(), worseningPain: yesNo.optional(), heavyBleeding: yesNo.optional(), tvsDone: yesNo.optional(), iupSeen: yesNo.optional(), adnexalMassOrFreeFluid: yesNo.optional() }),
  ECTOPIC_DECISION: z.object({ hcg: finite, massSize: finite, clinicallyStable: yesNo, significantPain: yesNo, painFree: yesNo.optional(), fetalHeartbeat: yesNo, iupExcluded: yesNo, canReturnFollowUp: yesNo }),
  EXPECTANT_SURVEILLANCE: z.object({ day0: finite, day2: finite, day4: finite, day7: finite, haemodynamicInstability: yesNo.optional(), worseningPain: yesNo.optional(), heavyBleeding: yesNo.optional() }),
  MTX_SURVEILLANCE: z.object({ day1: finite, day4: finite, day7: finite, haemodynamicInstability: yesNo.optional(), worseningPain: yesNo.optional(), heavyBleeding: yesNo.optional() }),
  VTE_RISK: z.object({ phase: z.enum(["antenatal", "postnatal"]), riskFactorIds: z.array(z.string().max(100)).max(200).refine(values => new Set(values).size === values.length, "must not contain duplicate ids"), weightKg: finite.optional() }),
  PUQE: z.object({ nausea: z.number().int().min(1).max(5), vomiting: z.number().int().min(1).max(5), retching: z.number().int().min(1).max(5) }),
  RMI: z.object({ features: z.array(z.enum(["multilocular", "solid", "metastases", "ascites", "bilateral"])).max(5).refine(values => new Set(values).size === values.length, "must not contain duplicate feature ids"), postmenopausal: yesNo, ca125: finite }),
  CORD_GAS: z.object({ aPh: finite, aPco2: finite.optional(), aBd: finite.nonnegative().optional(), vPh: finite.optional(), vPco2: finite.optional(), lactate: finite.optional() }),
};

const fieldsDescription = {
  PUL: "mode ('quick' or 'guided'); hcg1 and hcg2 in IU/L and hoursBetween in hours. Guided mode also takes haemodynamicInstability, worseningPain and heavyBleeding booleans, then tvsDone; if true, iupSeen and adnexalMassOrFreeFluid booleans.",
  ECTOPIC_DECISION: "hcg in IU/L, massSize in mm, clinicallyStable, significantPain, fetalHeartbeat, iupExcluded and canReturnFollowUp booleans; when significantPain is false, painFree is also required.",
  EXPECTANT_SURVEILLANCE: "day0, day2, day4 and day7 serum hCG in IU/L, plus optional guided symptom booleans haemodynamicInstability, worseningPain and heavyBleeding.",
  MTX_SURVEILLANCE: "day1, day4 and day7 serum hCG in IU/L, plus optional guided symptom booleans haemodynamicInstability, worseningPain and heavyBleeding.",
  VTE_RISK: "phase ('antenatal' or 'postnatal'), riskFactorIds (array of ids listed by list_calculators), and optional weightKg for LMWH dose bands.",
  PUQE: "nausea (hours of nausea in the last 24 hours: 1 = ≤1 hour, 2 = 1–3 hours, 3 = 3–6 hours, 4 = 6–9 hours, 5 = >9 hours); vomiting and retching counts in the last 24 hours (each: 1 = none, 2 = 1–2 times, 3 = 3–4 times, 4 = 5–6 times, 5 = >6 times).",
  RMI: "features (array of ultrasound feature ids: multilocular, solid, metastases, ascites, bilateral), postmenopausal (boolean), and ca125 in IU/ml.",
  CORD_GAS: "aPh (arterial pH, required); optional aPco2 and vPco2 in kPa, aBd in mmol/L, vPh, and lactate in mmol/L.",
};
export const CALCULATOR_INPUT_DESCRIPTIONS = fieldsDescription;

function validationMessage(id, inputs) {
  const schema = commonFields[id];
  if (!schema) return `Unknown calculator id “${id}”.`;
  const parsed = schema.strict().safeParse(inputs);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path.join(".") || (issue.code === "unrecognized_keys" ? issue.keys.join(", ") : "inputs");
    const allowed = id === "VTE_RISK" && field === "riskFactorIds"
      ? ` Valid factor ids: ${content.VTE_RISK_FACTORS.map(f => f.id).join(", ")}.`
      : id === "PUQE" ? " Allowed values: integers 1 to 5."
      : id === "RMI" && field === "features" ? " Allowed values: multilocular, solid, metastases, ascites, bilateral."
      : "";
    return `Invalid ${id} input field “${field}”: ${issue.message}.${allowed}`;
  }
  if (id === "PUL") {
    const v = parsed.data;
    const required = v.mode === "quick" ? ["hcg1", "hcg2", "hoursBetween"] : ["haemodynamicInstability", "worseningPain", "heavyBleeding"];
    if (v.mode === "guided" && v.haemodynamicInstability === false && v.worseningPain === false && v.heavyBleeding === false) {
      required.push("tvsDone");
      if (v.tvsDone) required.push("iupSeen", "adnexalMassOrFreeFluid");
      if (v.tvsDone && v.iupSeen === false && v.adnexalMassOrFreeFluid === false) required.push("hcg1", "hcg2", "hoursBetween");
    }
    const missing = required.filter(key => v[key] === undefined);
    if (missing.length) return `Missing required input field(s): ${missing.join(", ")}.`;
    const zeroValue = required.find(key => ["hcg1", "hcg2", "hoursBetween"].includes(key) && v[key] === 0);
    if (zeroValue) return `Invalid input field “${zeroValue}”: enter a non-zero value to calculate.`;
  }
  if (id === "ECTOPIC_DECISION" && parsed.data.significantPain === false && parsed.data.painFree === undefined) return "Missing required input field “painFree” when significantPain is false.";
  if (id === "RMI" && parsed.data.ca125 === 0) return "Invalid input field “ca125”: enter a non-zero value to calculate.";
  if (["EXPECTANT_SURVEILLANCE", "MTX_SURVEILLANCE"].includes(id)) {
    const symptomFields = ["haemodynamicInstability", "worseningPain", "heavyBleeding"];
    const supplied = symptomFields.filter(key => parsed.data[key] !== undefined);
    if (supplied.length && supplied.length !== symptomFields.length) return `Guided symptom inputs must include all fields: ${symptomFields.join(", ")}.`;
  }
  if (id === "VTE_RISK") {
    const { phase, riskFactorIds } = parsed.data;
    const ids = new Set(content.VTE_RISK_FACTORS.map(f => f.id));
    const unknown = riskFactorIds.filter(value => !ids.has(value));
    if (unknown.length) return `Unknown VTE risk factor id(s): ${unknown.join(", ")}. Valid values: ${[...ids].join(", ")}.`;
    const invalidPhase = riskFactorIds.filter(value => !content.VTE_RISK_FACTORS.find(f => f.id === value)?.phases.includes(phase));
    if (invalidPhase.length) return `VTE risk factor(s) not available for ${phase}: ${invalidPhase.join(", ")}.`;
    const selected = content.VTE_RISK_FACTORS.filter(f => riskFactorIds.includes(f.id));
    const exclusives = selected.filter(f => f.exclusiveWith?.some(id2 => riskFactorIds.includes(id2)));
    if (exclusives.length) return `Mutually exclusive VTE risk factors supplied together: ${exclusives.map(f => f.id).join(", ")}.`;
  }
  return null;
}

export function listCalculators() {
  const calculators = content.CALCULATOR_SCENARIOS.map(s => ({ id: s.id, title: s.title, subtitle: s.subtitle, source: s.source, description: s.description, inputs: fieldsDescription[s.id] }));
  const factors = content.VTE_RISK_FACTORS.map(({ id, label, score, phases }) => ({ id, label, score, phases }));
  const lines = calculators.map(c => `- **${c.id}: ${c.title}**${c.subtitle ? ` · ${c.subtitle}` : ""}\n  Source: ${c.source}\n  ${c.description}\n  Inputs: ${c.inputs}`);
  lines.push(`\nVTE_RISK factor ids: ${factors.map(f => `${f.id} (${f.score}, ${f.phases.join(" and ")})`).join("; ")}.`);
  lines.push(`\nSources: ${[...new Set(calculators.map(c => c.source))].join("; ")}.\n${FOOTER}`);
  return result(lines.join("\n"), { calculators, vte_risk_factors: factors });
}

function renderResultCard(value, heading = "###") {
  const lines = [];
  if (value?.title) lines.push(`${heading} ${value.title}`);
  if (value?.summary) lines.push(`**${value.summary}**`);
  if (value?.detail) lines.push(value.detail);
  if (value?.actions?.length) lines.push(value.actions.map((action, i) => `${i + 1}. ${action}`).join("\n"));
  if (value?.citation) lines.push(`Citation: ${value.citation}`);
  return lines.join("\n\n");
}
function renderCalculatorResult(value) {
  if (value?.pathways) return value.pathways.map(path => renderResultCard({ title: path.title, summary: path.rationale.join(" · "), detail: path.detail, actions: path.actions, citation: path.citation }, "###")).join("\n\n");
  if (value?.lmwh_dose) {
    const { lmwh_dose, high_prophylactic_50_to_90, ...base } = value;
    return `${renderResultCard(base)}\n\n### LMWH prophylactic dose — GTG37a Table 3\n- Enoxaparin: ${lmwh_dose.enoxaparin}\n- Dalteparin: ${lmwh_dose.dalteparin}\n- Tinzaparin: ${lmwh_dose.tinzaparin}\n\n* may be given in 2 divided doses. High prophylactic dose for women weighing 50–90 kg: enoxaparin ${high_prophylactic_50_to_90.enoxaparin}, dalteparin ${high_prophylactic_50_to_90.dalteparin}, tinzaparin ${high_prophylactic_50_to_90.tinzaparin}.`;
  }
  if (Array.isArray(value)) return value.map(renderCalculatorResult).join("\n\n");
  return renderResultCard(value);
}

const advisoryHeadings = {
  PUL: "Important — verbatim from NG126",
  ECTOPIC_DECISION: "Methotrexate contraindications — RCOG GTG21 App III",
  EXPECTANT_SURVEILLANCE: "NICE NG126 1.14.3 — verbatim",
  MTX_SURVEILLANCE: "General MTX advice",
  VTE_RISK: "Admission-based recommendations",
  PUQE: "PUQE is a screening tool — clinical assessment (weight, ketones, electrolytes) always takes precedence. A low PUQE with significant weight loss or electrolyte disturbance still warrants admission.",
};
const additionalAdvisoryHeadings = {
  VTE_RISK: "Contraindications / cautions to LMWH — GTG37a App III",
};
const quickEntryHeading = "Before you rely on this — read first";
const quickPulNote = "This assumes you've already excluded red-flag symptoms (haemodynamic instability, worsening pain, heavy bleeding) and that a TVS was performed and non-diagnostic (no IUP, no adnexal mass/free fluid). If not — switch to Guided.";
const quickSurveillanceNote = "This assumes you've already excluded red-flag symptoms (haemodynamic instability, worsening pain, heavy bleeding). NG126 1.8.3: symptoms outrank biochemistry — review the woman's condition if any symptoms change. If not already excluded — switch to Guided.";

export function runCalculator({ id, inputs }) {
  if (!content.CALCULATOR_SCENARIOS.some(s => s.id === id)) return error(`Unknown calculator id “${id}”. Valid ids: ${content.CALCULATOR_SCENARIOS.map(s => s.id).join(", ")}.`);
  const validation = validationMessage(id, inputs);
  if (validation) return error(validation);
  const v = commonFields[id].parse(inputs);
  let calcResult, advisories = [];
  if (id === "PUL") {
    if (v.mode === "guided") {
      const symptom = content.symptomOverride(v);
      if (symptom) calcResult = symptom;
      else {
        const tvs = content.pulTvsTriage(v);
        if (tvs) calcResult = tvs;
        else calcResult = content.interpretPUL({ hcg1: v.hcg1, hcg2: v.hcg2, hoursBetween: v.hoursBetween });
      }
    } else calcResult = content.interpretPUL({ hcg1: v.hcg1, hcg2: v.hcg2, hoursBetween: v.hoursBetween });
    advisories = [...content.PUL_CAVEATS];
    if (v.mode === "quick") advisories.unshift("This assumes you've already excluded red-flag symptoms (haemodynamic instability, worsening pain, heavy bleeding) and that a TVS was performed and non-diagnostic (no IUP, no adnexal mass/free fluid). If not — switch to Guided.");
  } else if (id === "ECTOPIC_DECISION") {
    calcResult = content.interpretEctopicDecision({ ...v, painFree: v.significantPain ? false : v.painFree });
    advisories = [...content.MTX_CONTRAINDICATIONS];
  } else if (id === "EXPECTANT_SURVEILLANCE") {
    const symptoms = ["haemodynamicInstability", "worseningPain", "heavyBleeding"].every(k => v[k] !== undefined);
    const override = symptoms ? content.symptomOverride(v) : null;
    calcResult = override ?? [
      content.interpretExpectantStep({ previous: v.day0, current: v.day2, dayLabel: "Day 2" }),
      content.interpretExpectantStep({ previous: v.day2, current: v.day4, dayLabel: "Day 4" }),
      content.interpretExpectantStep({ previous: v.day4, current: v.day7, dayLabel: "Day 7" }),
    ];
    advisories = ["For women with a tubal ectopic pregnancy being managed expectantly, repeat hCG levels on days 2, 4 and 7 after the original test. If hCG levels drop by 15% or more from the previous value on days 2, 4 and 7, then repeat weekly until a negative result (less than 20 IU/L) is obtained. If hCG levels do not fall by 15%, stay the same or rise from the previous value, review the woman's clinical condition and seek senior advice to help decide further management."];
    if (!(["haemodynamicInstability", "worseningPain", "heavyBleeding"].every(k => v[k] !== undefined))) advisories.unshift("This assumes you've already excluded red-flag symptoms (haemodynamic instability, worsening pain, heavy bleeding). NG126 1.8.3: symptoms outrank biochemistry — review the woman's condition if any symptoms change. If not already excluded — switch to Guided.");
  } else if (id === "MTX_SURVEILLANCE") {
    const symptoms = ["haemodynamicInstability", "worseningPain", "heavyBleeding"].every(k => v[k] !== undefined);
    const override = symptoms ? content.symptomOverride(v) : null;
    calcResult = override ?? content.interpretMtxStep({ day1: v.day1, day4: v.day4, day7: v.day7 });
    advisories = [...content.MTX_GENERAL_ADVICE];
    if (!(["haemodynamicInstability", "worseningPain", "heavyBleeding"].every(k => v[k] !== undefined))) advisories.unshift("This assumes you've already excluded red-flag symptoms (haemodynamic instability, worsening pain, heavy bleeding). NG126 1.8.3: symptoms outrank biochemistry — review the woman's condition if any symptoms change. If not already excluded — switch to Guided.");
  } else if (id === "VTE_RISK") {
    const total = content.VTE_RISK_FACTORS.filter(f => v.riskFactorIds.includes(f.id) && f.phases.includes(v.phase)).reduce((sum, f) => sum + f.score, 0);
    calcResult = v.phase === "antenatal" ? content.interpretVteAntenatal(total) : content.interpretVtePostnatal(total);
    if (["HIGH", "INTERMEDIATE", "INTERMEDIATE_28W"].includes(calcResult.category) && v.weightKg !== undefined) calcResult = { ...calcResult, lmwh_dose: content.lmwhDoseForWeight(v.weightKg), high_prophylactic_50_to_90: content.LMWH_HIGH_PROPHYLACTIC_50_TO_90 };
    advisories = [...content.VTE_ADMISSION_NOTES, ...content.LMWH_CONTRAINDICATIONS];
  } else if (id === "PUQE") {
    const score = v.nausea + v.vomiting + v.retching;
    calcResult = content.puqeResult(score);
    advisories = ["PUQE is a screening tool — clinical assessment (weight, ketones, electrolytes) always takes precedence. A low PUQE with significant weight loss or electrolyte disturbance still warrants admission."];
  } else if (id === "RMI") {
    calcResult = content.interpretRmi({ featureCount: v.features.length, postmenopausal: v.postmenopausal, ca125: v.ca125 });
  } else {
    calcResult = content.interpretCordGas(v);
  }
  const scenario = content.CALCULATOR_SCENARIOS.find(s => s.id === id);
  const pdfs = (scenario.pdfs ?? []).map(pdf => ({ label: pdf.label, url: renderUrl(pdf.label, pdf.url) }));
  const resultText = renderCalculatorResult(calcResult);
  const advisoryText = [];
  if (id === "VTE_RISK") {
    const admissionNotes = advisories.slice(0, content.VTE_ADMISSION_NOTES.length);
    const contraindications = advisories.slice(content.VTE_ADMISSION_NOTES.length);
    advisoryText.push(`### ${advisoryHeadings.VTE_RISK}\n${admissionNotes.map(entry => `- ${entry}`).join("\n")}`);
    advisoryText.push(`### ${additionalAdvisoryHeadings.VTE_RISK}\n${contraindications.map(entry => `- ${entry}`).join("\n")}`);
  } else if (id === "PUQE") {
    advisoryText.push(advisoryHeadings.PUQE);
  } else if (id === "PUL") {
    const quickNote = v.mode === "quick" ? advisories[0] : null;
    const caveats = quickNote ? advisories.slice(1) : advisories;
    if (quickNote) advisoryText.push(`### ${quickEntryHeading}\n${quickNote}`);
    advisoryText.push(`### ${advisoryHeadings.PUL}\n${caveats.map(entry => `- ${entry}`).join("\n")}`);
  } else if (id === "EXPECTANT_SURVEILLANCE" || id === "MTX_SURVEILLANCE") {
    const hasQuickNote = advisories[0] === quickSurveillanceNote;
    if (hasQuickNote) advisoryText.push(`### ${quickEntryHeading}\n${advisories[0]}`);
    const remaining = hasQuickNote ? advisories.slice(1) : advisories;
    if (id === "EXPECTANT_SURVEILLANCE") advisoryText.push(`### ${advisoryHeadings[id]}\n${remaining.join("\n")}`);
    else advisoryText.push(`### ${advisoryHeadings[id]}\n${remaining.map(entry => `- ${entry}`).join("\n")}`);
  } else if (advisories.length) {
    const heading = advisoryHeadings[id];
    advisoryText.push(`### ${heading}\n${advisories.map(entry => `- ${entry}`).join("\n")}`);
  }
  const source = scenario.source;
  const text = `## ${scenario.title}\nInputs: ${JSON.stringify(v)}\n\n${resultText}${advisoryText.length ? `\n\n${advisoryText.join("\n\n")}` : ""}\n\n### Source documents\n${pdfs.map(pdf => `- ${pdf.url}`).join("\n")}\n\nSources: ${source}.\n${FOOTER}`;
  return result(text, { id, inputs: v, result: calcResult, caveats_and_advisories: advisories, source, pdfs, decision_aid: DECISION_AID });
}

function pearlRecord(pearl) {
  const links = content.pearlLinks(pearl);
  return { id: pearl.id, topic: pearl.topic, pearl: pearl.pearl, detail: pearl.detail, guideline: { code: pearl.gl, label: content.GUIDELINES[pearl.gl]?.label ?? pearl.gl }, links, source: pearl.gl };
}
export function getPearls({ query, guideline, limit = 10 } = {}) {
  const q = query?.trim().toLowerCase(); const gl = guideline?.trim().toLowerCase();
  const matches = content.PEARLS.filter(p => {
    const record = pearlRecord(p);
    const text = [record.id, record.topic, record.pearl, record.detail, ...record.links.map(l => l.label), record.guideline.code, record.guideline.label].join(" ").toLowerCase();
    return (!q || text.includes(q)) && (!gl || record.guideline.code.toLowerCase() === gl || record.guideline.label.toLowerCase().includes(gl));
  }).slice(0, Math.min(limit ?? 10, 50)).map(pearlRecord);
  const body = matches.map(p => `## ${p.topic}\n${p.pearl}\n${p.detail}\nLinked guideline: ${p.guideline.code} (${p.guideline.label})\nLinks: ${p.links.map(l => `${l.label} (${l.type}${l.id ? ` ${l.id}` : ""})`).join("; ")}`).join("\n\n");
  return result(`${body || "No pearls matched."}\n\nSources: ${[...new Set(matches.map(p => p.source))].join(", ") || "Pocket O&G pearls"}.\n${FOOTER}`, { pearls: matches });
}

export function listQuickref() {
  const sections = content.QUICKREF_SECTIONS.map(({ id, title, condition, setting, gl }) => ({ id, title, condition, setting, guideline: gl }));
  const body = sections.map(s => `- **${s.id}**: ${s.title} (${s.setting})`).join("\n");
  return result(`${body}\n\nSources: Pocket O&G Quick Reference.\n${FOOTER}`, { sections });
}
export function getQuickref({ id }) {
  const section = content.QUICKREF_SECTIONS.find(entry => entry.id === id);
  if (!section) return error(`Unknown quick reference section “${id}”. Valid ids: ${content.QUICKREF_SECTIONS.map(s => s.id).join(", ")}.`);
  return result(`${renderSection(section)}\n\nSources: Pocket O&G Quick Reference.\n${FOOTER}`, { section });
}

function syntheticIndex(page, contentStrings) {
  const words = [...new Set([page.id, page.title, page.setting, ...page.tags, ...contentStrings].join(" ").toLowerCase().match(/[a-z0-9]+/g) ?? [])];
  const tagsLower = page.tags.map(value => value.toLowerCase());
  const searchableContent = contentStrings.join(" ").toLowerCase();
  return { page, titleLower: page.title.toLowerCase(), settingLower: page.setting.toLowerCase(), conditionLower: page.condition.toLowerCase(), tagsLower, tagsSet: new Set(tagsLower), tagsJoined: tagsLower.join(" · "), searchableContent, fallbackText: [page.title, page.condition, page.setting, ...page.tags].join(" ").toLowerCase(), tokens: words };
}
export function syntheticStage3Index() {
  const pearlIndex = content.PEARLS.map(p => {
    const record = pearlRecord(p); const values = [p.topic, p.pearl, p.detail, p.gl, ...record.links.map(l => l.label)];
    return syntheticIndex({ id: `pearl-${p.id}`, kind: "pearl", navId: p.id, gl: null, title: p.pearl, condition: p.topic, setting: `Pearl · ${p.gl}`, tags: ["pearl", "teaching point", p.id, p.topic, p.gl], content: values.map(value => ({ type: "text", value })) }, values);
  });
  const quickrefIndex = content.QUICKREF_SECTIONS.map(s => {
    const values = [s.title, s.condition, s.setting, ...(s.tags ?? []), ...(s.content ?? []).flatMap(block => [block.value, ...(block.headers ?? []), ...(block.rows ?? []).flat()]).filter(Boolean)];
    return syntheticIndex({ id: `quickref-${s.id}`, kind: "quickref", navId: s.id, gl: null, title: s.title, condition: s.condition, setting: s.setting, tags: ["quick reference", "quickref", ...(s.tags ?? [])], content: (s.content ?? []).map(block => ({ type: "text", value: block.value ?? "" })) }, values);
  });
  return [...pearlIndex, ...quickrefIndex];
}
