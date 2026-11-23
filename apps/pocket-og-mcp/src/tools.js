import {
  GUIDELINES, DIVERGENCES, DIVERGENCE_LIST, SEARCH_INDEX, search as appSearch,
  SHELVED_GUIDES, SHELVED_DIVERGENCES, READER_AVAILABLE, isShelvedGuide, isShelvedDivergence,
} from "../generated/content.mjs";
import { blockDisplayStrings, renderSection } from "./render.js";

export const FOOTER = "Decision aid only; clinical responsibility remains with the treating clinician. Check the full guideline and local protocol.";
export const FULL_GUIDE_LIMIT = 18000;
const sectionsByCode = new Map();
for (const entry of SEARCH_INDEX) {
  const section = entry.page;
  if (!section.gl || !GUIDELINES[section.gl] || isShelvedGuide(section.gl) || section.id?.startsWith("differs-")) continue;
  const list = sectionsByCode.get(section.gl) ?? [];
  list.push(section);
  sectionsByCode.set(section.gl, list);
}

function sourceLabel(code) {
  const meta = GUIDELINES[code];
  return meta ? `${code} (${meta.source})` : code;
}
function clinical(text, sources) {
  const names = [...new Set(sources)].filter(Boolean).join(", ") || "Pocket O&G content";
  return `${text}\n\nSources: ${names}.\n${FOOTER}`;
}
function textResult(text, structuredContent) {
  return { content: [{ type: "text", text }], ...(structuredContent ? { structuredContent } : {}) };
}
function errorResult(text) {
  return { isError: true, content: [{ type: "text", text }] };
}
function normaliseCode(code) { return code.trim().toUpperCase(); }
function closeMatches(code) {
  const query = code.toLowerCase();
  return Object.keys(GUIDELINES).filter(key => READER_AVAILABLE.has(key) && !isShelvedGuide(key))
    .map(key => ({ key, score: key.toLowerCase().includes(query) || query.includes(key.toLowerCase()) ? 0 : levenshtein(query, key.toLowerCase()) }))
    .sort((a, b) => a.score - b.score).slice(0, 3).map(item => item.key);
}
function levenshtein(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = old;
    }
  }
  return row[b.length];
}

export function buildSearchExcerpt(page) {
  return (page.content ?? []).flatMap(block => block.type === "compare"
    ? [page.setting]
    : blockDisplayStrings(block)).filter(Boolean).join(" ").slice(0, 280);
}

export function listGuidelines({ issuer } = {}) {
  const filter = issuer?.toLowerCase();
  const records = Object.values(GUIDELINES).filter(meta => READER_AVAILABLE.has(meta.code) && !isShelvedGuide(meta.code) && (!filter || meta.source.toLowerCase().includes(filter)))
    .map(meta => ({
      code: meta.code, title: meta.label, issuer: meta.source,
      ...(meta.date ? { date: meta.date } : {}),
      ...(meta.version ? { version: meta.version } : {}),
      ...(meta.status ? { status: meta.status } : {}),
      section_count: (sectionsByCode.get(meta.code) ?? []).length,
    }));
  const text = records.map(g => `- **${g.code}**: ${g.title} (${g.issuer})${g.date ? `, ${g.date}` : ""}${g.version ? `, ${g.version}` : ""}${g.status ? `, ${g.status}` : ""}, ${g.section_count} sections`).join("\n");
  return textResult(text || "No guidelines matched.", { guidelines: records });
}

export function readGuideline({ code, section_id }) {
  const key = normaliseCode(code);
  const meta = GUIDELINES[key];
  if (!meta || !READER_AVAILABLE.has(key) || isShelvedGuide(key)) {
    const suggestions = closeMatches(key);
    return errorResult(`Unknown guideline code “${code}”.${suggestions.length ? ` Did you mean: ${suggestions.join(", ")}?` : ""}`);
  }
  const sections = sectionsByCode.get(key) ?? [];
  if (section_id) {
    const section = sections.find(item => item.id === section_id);
    if (!section) return errorResult(`Unknown section id “${section_id}” for ${key}. Use read_guideline without section_id to view the table of contents.`);
    return textResult(clinical(renderSection(section), [sourceLabel(key)]), { code: key, section_id, title: section.title });
  }
  const toc = `## ${key}: ${meta.label}\n\nIssuer: ${meta.source}${meta.date ? `\nDate: ${meta.date}` : ""}${meta.version ? `\nVersion/status: ${meta.version}` : ""}\n\n### Contents\n${sections.map(s => `- \`${s.id}\`: ${s.title}`).join("\n")}`;
  const body = sections.map(renderSection).join("\n\n");
  const text = body.length <= FULL_GUIDE_LIMIT
    ? `${toc}\n\n${body}`
    : `${toc}\n\nFull text omitted because it exceeds ${FULL_GUIDE_LIMIT.toLocaleString("en-GB")} characters. Call read_guideline with a section_id to read a section.`;
  return textResult(clinical(text, [sourceLabel(key)]), { code: key, sections: sections.length, full_text_included: body.length <= FULL_GUIDE_LIMIT });
}

export function searchContent({ query, limit = 8 }) {
  const result = appSearch(query, SEARCH_INDEX);
  const candidates = [...result.primary, ...result.fallback].filter(page =>
    (page.gl && READER_AVAILABLE.has(page.gl) && !isShelvedGuide(page.gl)) || (page.id?.startsWith("differs-") && !isShelvedDivergence(page.id.slice(8)))
  );
  const seen = new Set();
  const hits = candidates.filter(page => {
    const key = page.id;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, limit).map(page => {
    const divergence = page.id.startsWith("differs-");
    const code = page.gl ?? page.id.slice(8);
    const issuer = divergence ? "Multiple sources" : GUIDELINES[page.gl]?.source;
    const excerpt = buildSearchExcerpt(page);
    return {
      section_id: page.id,
      guideline_code: divergence ? null : page.gl,
      issuer,
      title: page.title,
      excerpt,
      fetch_with: divergence ? "get_divergences" : "read_guideline",
      ...(divergence ? { divergence_id: code } : {}),
    };
  });
  const text = hits.map((hit, i) => `${i + 1}. **${hit.title}**${hit.guideline_code ? ` (${hit.guideline_code}, ${hit.issuer})` : ` (${hit.issuer})`}\n   Section: \`${hit.section_id}\`\n   ${hit.excerpt}\n   Fetch full text with ${hit.fetch_with}${hit.divergence_id ? `({ id: "${hit.divergence_id}" })` : `({ code: "${hit.guideline_code}", section_id: "${hit.section_id}" })`}.`).join("\n\n");
  const sources = hits.flatMap(hit => hit.guideline_code
    ? [sourceLabel(hit.guideline_code)]
    : (DIVERGENCES[hit.divergence_id]?.positions ?? []).map(position => position.body));
  return textResult(hits.length ? clinical(text, sources) : "No matching guideline sections or divergences found.", { hits });
}

export function listDivergences() {
  const list = DIVERGENCE_LIST.filter(d => !isShelvedDivergence(d.id)).map(d => ({ id: d.id, question: d.question, scope: d.scope }));
  const text = list.map(d => `- **${d.id}**: ${d.question}\n  Scope: ${d.scope}`).join("\n");
  const sources = list.flatMap(d => (DIVERGENCES[d.id]?.positions ?? []).map(position => position.body));
  return textResult(list.length ? clinical(text, sources) : "No divergences available.", { divergences: list });
}

export function getDivergence({ id }) {
  const item = DIVERGENCES[id];
  if (!item || isShelvedDivergence(id)) return errorResult(`Unknown divergence “${id}”.`);
  const positions = [...(item.positions ?? [])].sort((a, b) => Number(b.year) - Number(a.year));
  const statusLabel = { current: "Current", archived: "Archived", superseded: "Superseded" };
  const lines = [`## ${item.question}`, `**Guidance differs · ${positions.length} ${positions.length === 1 ? "source" : "sources"}**`];
  if (item.scope) lines.push(`**Scope:** ${item.scope}`);
  lines.push("", ...positions.map(p => `#### ${p.body} (${p.year}, ${statusLabel[p.status] ?? statusLabel.current})\n\n${p.position}${p.citation ? `\n\nCitation: ${p.citation}` : ""}`));
  if (item.agreed) lines.push("", "### They agree on", item.agreed);
  if (item.why) lines.push("", "### Why they differ", item.why);
  const local = item.local ?? [];
  lines.push("", `Listed newest first. Pocket O&G does not rank guidance.${item.lastReviewed ? ` Last reviewed ${item.lastReviewed}.` : ""}`);
  if (local.length) {
    lines.push("", "### Local variation (optional)");
    for (const entry of local) {
      lines.push(`${entry.body}: ${entry.position}`);
      if (entry.citation) lines.push(`Citation: ${entry.citation}`);
    }
    if (item.localNote) lines.push(item.localNote);
  }
  const sources = [...positions.map(p => p.body), ...local.map(p => p.body)];
  return textResult(clinical(lines.join("\n"), sources), { id, positions: positions.map(p => ({ body: p.body, year: p.year, status: p.status, position: p.position, citation: p.citation })) });
}

export { sectionsByCode, SHELVED_GUIDES, SHELVED_DIVERGENCES };
