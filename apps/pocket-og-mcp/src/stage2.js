import * as content from "../generated/content.mjs";
import { renderOutputText, renderStructuredUrls, renderUrl } from "./output.js";

const clinical = (text, sources) => {
  const sourceText = [...new Set((sources ?? []).filter(Boolean))].join(", ") || "Pocket O&G content";
  return `${text}\n\nSources: ${sourceText}.\n${"Decision aid only; clinical responsibility remains with the treating clinician. Check the full guideline and local protocol."}`;
};
const result = (text, structuredContent) => ({ content: [{ type: "text", text: renderOutputText(text) }], ...(structuredContent ? { structuredContent: renderStructuredUrls(structuredContent) } : {}) });
const error = text => ({ isError: true, content: [{ type: "text", text }] });
const strings = value => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
};

const FLOWCHART_GUIDELINES = {
  GTG50: "GTG50", GTG52: "GTG52", GTG57: "GTG57", GTG63: "GTG63", GTG67: "GTG67",
  GTG31: "GTG31", GTG5: "GTG5", GTG22: "GTG22", GTG42: "GTG42", GTG64: "GTG64",
  GTG27A: "GTG27A", GTG27B: "GTG27B", GTG26: "GTG26", GTG45: "GTG45", GTG36: "GTG36",
  GTG72: "GTG72", GTG20: "GTG20", GTG68: "GTG68", GTG48: "GTG48", GTG38: "GTG38",
  GL861: "GL861", GL895: "GL895", GL952: "GL952", GL983: "GL983", GL880: "GL880", GL891: "GL891",
  CG565: "CG565", CG621: "CG621", CG623: "CG623", QS46: "NG137", QS22: "QS22", NG88: "NG88",
  NG73: "NG73", NG229: "NG229", NG133: "NG133", NG207: "NG207", NG126: "NG126", NG137: "NG137",
  NG244: "NG244", NG23: "NG23", NG123: "NG123", NG257: "NG257", PCOS2023: "PCOS2023",
  BASHH_PID: "BASHH_PID", BASHH_HSV: "BASHH_HSV", BASHH_SYPHILIS: "BASHH_SYPHILIS",
  BSH: "BSH_SCD", ESC: "ESC", NHSCSP20: "NHSCSP20", ABDO: "ABDO", IOL: "NG207", SCD: "BSH_SCD", TOG: "TOG",
};
const FLOWCHART_GUIDELINE_OVERRIDES = { MATERNAL_COLLAPSE_ARREST: "GTG56", GTG20_BREECH: "GTG20B", ESC_MWHO_TRIAGE: "ESC_CVD", ADNEXAL_MASS_TRIAGE: "GTG62", FSRH_EC_METHOD_CHOICE: "FSRH_EC" };
const flowGuideline = id => FLOWCHART_GUIDELINE_OVERRIDES[id] ?? FLOWCHART_GUIDELINES[id.split("_")[0]] ?? null;
const flowSource = code => code ? `${code}${content.GUIDELINES[code]?.source ? ` (${content.GUIDELINES[code].source})` : ""}` : null;
const flowNodeStrings = node => [node.title, node.text, ...(node.items ?? []), ...(node.measures ?? []).flatMap(m => [m.label, m.note, ...(m.values ?? [])]), ...(node.sources ?? []).flatMap(s => [s.label, s.href]), ...(node.options ?? []).flatMap(o => [o.label, ...strings(o.sublabel)]), ...Object.keys(node.resultMap ?? {})].filter(v => typeof v === "string" && v);
function nodeText(node, flowId) {
  const lines = [`#### ${node.id} · ${node.type}`, node.title ? `**${node.title}**` : ""];
  if (node.text) lines.push(node.text);
  for (const item of node.items ?? []) lines.push(`- ${item}`);
  for (const measure of node.measures ?? []) lines.push(`- **${measure.label}**${measure.note ? ` (${measure.note})` : ""}: ${(measure.values ?? []).join(", ")}`);
  for (const source of node.sources ?? []) lines.push(`- Source: ${renderUrl(source.label, source.href)}`);
  if (node.type === "decision") for (const option of node.options ?? []) {
    const sub = strings(option.sublabel).join(" · ");
    lines.push(`- **${option.label}**${sub ? `: ${sub}` : ""} → \`${option.next}\``);
  }
  if (node.type === "classifier") lines.push(`- Classifier input required: ${Object.keys(node.resultMap ?? {}).join(", ") || "interactive feature inputs"}`);
  if ((node.type === "action" || node.type === "alert") && node.next) lines.push(`- Next: \`${node.next}\``);
  const nextLinks = node.type === "end" ? content.FLOWCHART_NODE_CONNECTIONS[flowId]?.[node.id]?.whatsNext ?? [] : [];
  if (nextLinks.length) lines.push("- What's next:", ...nextLinks.map(link => `  - **${link.label}**${link.sublabel ? `: ${link.sublabel}` : ""} → ${link.type} ${link.id}`));
  return lines.filter(Boolean).join("\n");
}
function bfsNodes(flow) {
  const out = [], seen = new Set(), queue = [flow.startId];
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id) || !flow.nodes[id]) continue;
    seen.add(id); const node = { id, ...flow.nodes[id] }; out.push(node);
    if (node.type === "decision") queue.push(...(node.options ?? []).map(o => o.next));
    else if (node.type === "classifier") queue.push(...Object.values(node.resultMap ?? {}));
    else if (node.next) queue.push(node.next);
  }
  return out;
}
export function listFlowcharts({ guideline } = {}) {
  const filter = guideline?.toLowerCase();
  const charts = Object.values(content.FLOWCHARTS).map(f => ({ id: f.id, title: f.title, subtitle: f.subtitle, guideline: flowGuideline(f.id), node_count: Object.keys(f.nodes).length }))
    .filter(f => !filter || f.guideline?.toLowerCase() === filter || f.guideline?.toLowerCase().includes(filter));
  return result(clinical(charts.map(f => `- **${f.id}**: ${f.title}${f.subtitle ? ` (${f.subtitle})` : ""}; ${f.node_count} nodes${f.guideline ? `; ${f.guideline}` : ""}`).join("\n") || "No flowcharts matched.", charts.map(f => flowSource(f.guideline))), { flowcharts: charts });
}
export function getFlowchart({ id, answers }) {
  const flow = content.FLOWCHARTS[id];
  if (!flow) return error("Unknown non-shelved flowchart.");
  const sources = [flowSource(flowGuideline(id))];
  if (!answers) {
    const body = [`## ${flow.title}`, flow.subtitle ?? "", `Flowchart: ${flow.id}`, ...bfsNodes(flow).map(node => nodeText(node, flow.id)), "Always escalate when uncertain."].filter(Boolean).join("\n\n");
    return result(clinical(body, sources), { id, nodes: bfsNodes(flow).map(n => n.id) });
  }
  let current = flow.startId, answerIndex = 0, path = [], visited = new Set();
  while (current && flow.nodes[current]) {
    if (visited.has(current)) return error(`Cycle detected at node “${current}”; walking stopped to avoid looping.`);
    visited.add(current);
    const node = { id: current, ...flow.nodes[current] };
    if (answerIndex < answers.length && (node.type === "end" || (node.type === "decision" && !(node.options ?? []).length))) {
      const unused = answers.length - answerIndex;
      path.push({ id: current, type: node.type });
      const text = `## ${flow.title}\nPath taken: ${path.map(p => `${p.id}${p.choice ? ` (${p.choice})` : ""}`).join(" → ")}\n\nThe pathway ended at node “${current}”. ${unused} answer${unused === 1 ? " was" : "s were"} unused.`;
      return result(clinical(`${text}\n\n${nodeText(node, flow.id)}\n\nAlways escalate when uncertain.`, sources), { id, path, reached_node: current, unused_answers: unused, options: [] });
    }
    if (node.type === "decision") {
      const options = node.options ?? [];
      if (answerIndex >= answers.length) {
        const text = `## ${flow.title}\nPath taken: ${path.map(p => `${p.id}${p.choice ? ` (${p.choice})` : ""}`).join(" → ") || current}\n\nReached decision node:\n\n${nodeText(node)}\n\nValid options: ${options.map((o,i) => `${i + 1}. ${o.label}`).join("; ")}`;
        return result(clinical(`${text}\n\nAlways escalate when uncertain.`, sources), { id, path, reached_node: current, options });
      }
      const answer = String(answers[answerIndex++]).trim();
      let selected = options.find(o => o.label.toLowerCase() === answer.toLowerCase());
      if (!selected && /^\d+$/.test(answer)) {
        const index = Number(answer) === 0 ? 0 : Number(answer) - 1;
        selected = options[index];
      }
      if (!selected) return error(`Invalid answer at node “${current}”. Valid options: ${options.map((o,i) => `${i + 1}: ${o.label}`).join("; ")}.`);
      path.push({ id: current, choice: selected.label, next: selected.next }); current = selected.next; continue;
    }
    if (node.type === "classifier") {
      const required = Object.keys(node.resultMap ?? {});
      const classifierNeeds = flow.id === "NG229_CTG"
        ? "The app's CTG feature picker requires Baseline rate (bpm), Baseline variability, Decelerations and Contractions; some selections also require a duration."
        : "Complete the interactive inputs shown by this classifier in the app.";
      const text = `## ${flow.title}\nPath taken: ${path.map(p => `${p.id} (${p.choice})`).join(" → ") || current}\n\nReached classifier node:\n\n${nodeText(node)}\n\nThis classifier needs interactive inputs that this tool cannot accept. ${classifierNeeds}${required.length ? ` Possible result routes are ${required.join(", ")}.` : ""}`;
      return result(clinical(`${text}\n\nAlways escalate when uncertain.`, sources), { id, path, reached_node: current, needs: "interactive classifier inputs", result_routes: required });
    }
    path.push({ id: current, type: node.type });
    if (node.type === "end" || !node.next) break;
    current = node.next;
  }
  const reached = flow.nodes[current] ? { id: current, ...flow.nodes[current] } : null;
  const unused = answers.length - answerIndex;
  const ended = unused > 0 && reached && (reached.type === "end" || (!reached.next && !(reached.options ?? []).length));
  const ending = ended ? `\n\nThe pathway ended at node “${current}”. ${unused} answer${unused === 1 ? " was" : "s were"} unused.` : "";
  return result(clinical(`## ${flow.title}\nPath taken: ${path.map(p => `${p.id}${p.choice ? ` (${p.choice})` : ""}`).join(" → ")}\n\nReached node:\n\n${reached ? nodeText(reached, flow.id) : "No further node."}${ending}\n\nAlways escalate when uncertain.`, sources), { id, path, reached_node: current ?? null, options: reached?.options ?? [], ...(ended ? { unused_answers: unused } : {}) });
}

const drugArrays = Object.values(content).filter(v => Array.isArray(v) && v.some(x => x && typeof x === "object" && x.routes && x.name && x.class));
const rawDrugs = drugArrays.flat();
const categoryById = new Map(content.DRUG_SECTIONS.map(s => [s.navId, s.condition]));
const allDrugs = rawDrugs.map(d => ({ ...d, category: categoryById.get(d.id) })).filter(d => d.category);
export function listDrugs({ category } = {}) {
  const selected = allDrugs.filter(d => !category || d.category?.toLowerCase() === category.toLowerCase());
  const entries = selected.map(({ id, name, class: drugClass, category: cat }) => ({ id, name, class: drugClass, category: cat }));
  return result(clinical(entries.map(d => `- **${d.name}** (${d.id}), ${d.class}, ${d.category}`).join("\n") || "No drugs matched.", ["BNF", ...new Set(entries.map(d => d.category))]), { drugs: entries });
}
function editDistance(a,b) { const row = Array.from({length:b.length+1},(_,i)=>i); for(let i=1;i<=a.length;i++){let p=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const o=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=o;}}return row[b.length]; }
export function getDrug({ id_or_name }) {
  const q = id_or_name.trim().toLowerCase();
  const drug = allDrugs.find(d => d.id.toLowerCase() === q) ?? allDrugs.find(d => d.name.toLowerCase() === q) ?? allDrugs.find(d => d.name.toLowerCase().includes(q));
  if (!drug) {
    const suggestions = allDrugs.map(d => ({ d, score: Math.min(editDistance(q,d.id.toLowerCase()),editDistance(q,d.name.toLowerCase())) })).sort((a,b)=>a.score-b.score).slice(0,4).map(x=>`${x.d.name} (${x.d.id})`);
    return error(`Unknown drug “${id_or_name}”.${suggestions.length ? ` Close matches: ${suggestions.join(", ")}.` : ""}`);
  }
  const lines = [`## ${drug.name}`, `**Id:** ${drug.id}`, `**Class:** ${drug.class}`, `**Category:** ${drug.category}`, "", "### Routes"];
  for (const route of drug.routes ?? []) {
    lines.push(`#### ${route.label ?? route.type ?? "Route"}`);
    for (const [key,value] of Object.entries(route)) if (value != null && value !== "") lines.push(`- **${key}:** ${typeof value === "string" ? value : Array.isArray(value) ? value.join(", ") : JSON.stringify(value)}`);
  }
  for (const [label,key] of [["Contraindications","contraindications"],["Cautions","cautions"]]) if (drug[key]?.length) lines.push("", `### ${label}`, ...drug[key].map(v=>`- ${v}`));
  if (drug.pregnancySafety) lines.push("", "### Pregnancy safety", drug.pregnancySafety);
  if (drug.bnfUrl) lines.push("", `BNF monograph: ${renderUrl("BNF monograph", drug.bnfUrl)}`);
  if (drug.sources?.length) lines.push("", "### Sources", ...drug.sources.map(s=>`- ${renderUrl(s.label, s.href)}`));
  lines.push("", "Doses are for checking against the BNF and local protocol.");
  return result(clinical(lines.join("\n"), (drug.sources ?? []).map(s=>s.label)), { drug: { ...drug, color: undefined, iconColor: undefined } });
}

const P = {
  CS: ["CS", "NICE NG192 · RCOG CA14"], OVD: ["OVD", "RCOG GTG26"], IOL: ["IOL", "NICE NG207"],
  SURG_MISC: ["SURG_MISC", "RCOG CA10"], MED_MISC: ["MED_MISC", "RCOG GTG25"], LAPAROSCOPY: ["LAPAROSCOPY", "RCOG CA2"],
  HYSTEROSCOPY: ["HYSTEROSCOPY", "RCOG CA1 · GTG59"], ACS: ["ACS", "RCOG GTG (Stock 2022)"],
  VBAC: ["VBAC", "RCOG GTG45"], ECV: ["ECV", "RCOG GTG20"], GBS: ["GBS", "RCOG GTG36"],
  ECTOPIC: ["ECTOPIC", "NICE NG126 · RCOG GTG21"], LLETZ: ["LLETZ", "NHSCSP20"], ASPIRIN: ["ASPIRIN", "NICE NG133"],
};
function getData(prefix, suffix) { return content[`${prefix}_${suffix}`]; }
function consentConfig(id) {
  const [prefix, source] = P[id];
  return {
    source,
    contexts: getData(prefix, "CONTEXT_OPTIONS") ?? null,
    factors: getData(prefix, "PATIENT_FACTORS") ?? [],
    faq: getData(prefix, "FAQ") ?? [],
    pages: getData(prefix, "PAGES") ?? {},
    rawRisks: getData(prefix, "RISK_SECTIONS") ?? [],
    benefits: getData(prefix, "BENEFITS") ?? [],
    comparisons: getData(prefix, "COMPARISON_SECTIONS") ?? null,
    ppRisks: id === "CS" ? content.CS_PP_RISK_SECTIONS : null,
    electiveBenefits: id === "CS" ? content.CS_BENEFITS_ELECTIVE : null,
    emergencyBenefits: id === "CS" ? content.CS_BENEFITS_EMERGENCY : null,
    extraComparisons: id === "CS" ? content.CS_COMPARISON_SECTIONS : null,
  };
}
function contextValue(value, options) { return options?.find(o => o.id === value); }
function activeRisks(config, id, context, factors) {
  let sections = config.rawRisks;
  if (id === "CS" && factors.has("placenta_praevia")) sections = config.ppRisks;
  if (id === "ECTOPIC" || id === "ACS") sections = config.rawRisks?.[context] ?? [];
  if (id === "IOL") sections = sections.filter(s => !s.factorOnly || factors.has(s.factorOnly));
  return (sections ?? []).map(section => {
    if (section.type !== "list") return section;
    return { ...section, risks: (section.risks ?? []).filter(r => (!r.instrumentOnly || r.instrumentOnly === context) && (!r.conditions?.length || r.conditions.some(c => factors.has(c)))).map(r => {
      const by = r.byInstrument?.[context];
      return { ...r, _freqKey: by ? by.freq : r.freq, _rate: by ? by.rate : r.rate };
    }) };
  });
}
function selectBenefits(config, id, context) {
  if (id === "CS") return context === "elective" ? config.electiveBenefits : config.emergencyBenefits;
  return Array.isArray(config.benefits) ? config.benefits : config.benefits?.[context] ?? [];
}
function benefitsNote(id, context) {
  if (id === "CS") return context === "elective" ? "Population averages for planned caesarean compared with planned vaginal birth, from NICE NG192 Appendix A (2021). Tap any row for the detail." : null;
  if (id === "VBAC") return "Figures from RCOG GTG45 and its patient information; they describe planned VBAC with one previous lower-segment caesarean.";
  if (id === "ECV") return "Figures from RCOG GTG20 and its patient information.";
  if (id === "GBS") return "Figures from RCOG GTG36 and the RCOG group B Streptococcus patient information.";
  if (id === "ACS") return "Certainty ratings follow the GRADE system as used in RCOG GTG (Stock 2022). Tap any row to read the verbatim guideline wording.";
  if (id === "ECTOPIC") return "Figures from RCOG GTG21 and RCOG patient information; surgical and expectant framing from NICE NG126. Your scan and blood results decide which routes are open.";
  if (id === "LLETZ") return "Figures from NHSCSP colposcopy guidance; see the in-app Cervical Screening & Colposcopy guide.";
  if (id === "ASPIRIN") return "NICE NG133 recommends aspirin for these risk profiles; it does not quote a single patient-facing effect size, so the benefits are described without invented numbers.";
  return null;
}
function renderConsentSection(section) {
  const lines = [`#### ${section.heading ?? section.id}`];
  if (section.type === "simple") lines.push(...(section.items ?? []).map(item => `- ${item}`));
  if (section.type === "list") for (const risk of section.risks ?? []) {
    const rate = risk.byInstrument ? risk._rate : (risk.rate ?? null);
    const frequency = risk.byInstrument ? risk._freqKey : risk.freq;
    lines.push(`- **${risk.name}**${frequency ? ` · ${content.FREQ[frequency]?.label ?? frequency}` : ""}${rate ? ` · ${rate}` : ""}${risk.note ? ` · ${risk.note}` : ""}${risk.source ? ` · ${risk.source}` : ""}`);
    if (risk.plain) lines.push(`  ${risk.plain}`);
  }
  return lines.join("\n");
}
function renderBenefits(benefits) {
  return (benefits ?? []).map(b => `- **${b.name}**${b.rate ? ` · ${b.rate}` : ""}${b.detail ? ` · ${b.detail}` : ""}${b.source ? ` · ${b.source}` : ""}${b.certainty ? ` · ${content.CERTAINTY?.[b.certainty]?.label ?? b.certainty}` : ""}${b.plain ? `\n  ${b.plain}` : ""}`).join("\n");
}
export function listConsent() {
  const procedures = content.CONSENT_PROCEDURES.map(p => ({ id: p.id, title: p.title, subtypes: p.subtypes, source: p.source }));
  return result(clinical(procedures.map(p => `- **${p.id}**: ${p.title}${p.subtypes ? ` (${p.subtypes})` : ""}; ${p.source}`).join("\n"), procedures.map(p => p.source)), { procedures });
}
export function getConsent({ id, context, patient_factors = [] }) {
  const proc = content.CONSENT_PROCEDURES.find(p => p.id.toLowerCase() === id.toLowerCase());
  if (!proc || !P[proc.id]) return error(`Unknown consent procedure “${id}”.`);
  const cfg = consentConfig(proc.id), validContext = cfg.contexts ?? [], validFactors = cfg.factors ?? [];
  if (context && !validContext.some(o => o.id === context)) return error(`Invalid context “${context}” for ${proc.id}. Valid values: ${validContext.map(o => o.id).join(", ") || "none"}.`);
  const unknownFactors = patient_factors.filter(f => !validFactors.some(v => v.id === f));
  if (unknownFactors.length) return error(`Unknown patient factor(s) for ${proc.id}: ${unknownFactors.join(", ")}. Valid values: ${validFactors.map(f => f.id).join(", ") || "none"}.`);
  const active = new Set(patient_factors), chosenContext = context ?? null;
  const source = [proc.source, cfg.source];
  const lines = [`## ${proc.title}`, `**Source:** ${cfg.source}`, proc.subtypes ? `**Subtypes:** ${proc.subtypes}` : ""];
  if (proc.pdfs?.length) lines.push("", "### Source documents", ...proc.pdfs.map(pdf => `- ${renderUrl(pdf.label, pdf.url ?? `/consent-sources/${pdf.file}`)}`));
  if (!context && validContext.length) lines.push("", `### Context options`, ...validContext.map(o => `- **${o.id}**: ${o.label}${o.description ? `, ${o.description}` : ""}`));
  lines.push("", "### Patient factors", ...(validFactors.length ? validFactors.map(f => `- ${f.id}: ${f.label}`) : ["No patient factors are configured."]));
  if (validFactors.length) lines.push(`Selected: ${patient_factors.length ? patient_factors.join(", ") : "none"}.`);
  if (!context && validContext.length) lines.push("", "Select a context id above to get the matching risks, benefits and pages. The app requires this selection before counselling.");
  const renderable = chosenContext || !validContext.length;
  if (renderable) {
    const ctxOpt = contextValue(chosenContext, validContext);
    if (ctxOpt) lines.push("", `**Context:** ${ctxOpt.label}`);
    const pages = proc.id === "CS" ? cfg.pages[chosenContext] : proc.id === "OVD" ? cfg.pages[chosenContext] : (proc.id === "IOL" || proc.id === "HYSTEROSCOPY" || proc.id === "ACS" || proc.id === "ECTOPIC") ? cfg.pages[chosenContext] : cfg.pages;
    for (const key of ["what", "why", "alternatives", "decline"]) if (pages?.[key]) lines.push("", `### ${pages[key].heading}`, pages[key].body);
    const risks = activeRisks(cfg, proc.id, chosenContext, active);
    lines.push("", "### Risks");
    for (const section of risks) lines.push(renderConsentSection(section));
    const benefits = selectBenefits(cfg, proc.id, chosenContext);
    if (benefits?.length) lines.push("", "### Benefits", renderBenefits(benefits));
    const options = proc.id === "CS" && chosenContext === "elective" ? cfg.extraComparisons : proc.id === "VBAC" ? cfg.comparisons : null;
    for (const section of options ?? []) {
      lines.push("", `### ${section.heading}`);
      if (section.type === "simple") lines.push(...(section.items ?? []).map(i=>`- ${i}`));
      if (section.type === "comparison") for (const r of section.risks ?? []) lines.push(`- **${r.name}**: ${section.labels?.a ?? "CS"} ${r.a ?? r.cs}; ${section.labels?.b ?? "VB"} ${r.b ?? r.vaginal}${r.plain ? `\n  ${r.plain}` : ""}`);
    }
    const bNote = benefitsNote(proc.id, chosenContext);
    if (benefits.length && bNote) lines.push("", bNote);
    if (proc.id === "VBAC") lines.push("", "Planned VBAC compared with planned repeat caesarean (ERCS). Figures from RCOG GTG45; population averages, not specific to your situation.");
    if (proc.id === "CS" && chosenContext === "elective") lines.push("", "Planned caesarean compared with planned vaginal birth. Population averages from NICE NG192 Appendix A (2021), not specific to your situation.");
    if (cfg.faq.length) lines.push("", "### FAQs", ...cfg.faq.map(f => `- **${f.q}**\n  ${f.a}`));
  }
  return result(clinical(lines.filter(Boolean).join("\n"), source), { id: proc.id, title: proc.title, context: chosenContext, patient_factors, valid_contexts: validContext.map(o => ({ id: o.id, label: o.label })), valid_patient_factors: validFactors.map(f => ({ id: f.id, label: f.label })) });
}

