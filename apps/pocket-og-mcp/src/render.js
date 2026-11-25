import { DIVERGENCES, isShelvedDivergence } from "../generated/content.mjs";

function asText(value) {
  if (typeof value === "string") return value;
  if (value == null) return "";
  return String(value);
}

function renderListItem(item) {
  if (typeof item === "string") return `- ${item}`;
  if (!item || typeof item !== "object") return `- ${asText(item)}`;
  const text = asText(item.text);
  const mbrrace = asText(item.mbrrace);
  return [`- ${text}`, mbrrace ? `  MBRRACE-UK: ${mbrrace}` : ""].filter(Boolean).join("\n");
}

function renderKnown(block) {
  switch (block.type) {
    case "text": return asText(block.value);
    case "alert": {
      const title = asText(block.title);
      const level = asText(block.level);
      const value = asText(block.value);
      const label = [level, title].filter(Boolean).join(": ");
      return [label ? `> **${label}**` : "", value ? `> ${value}` : ""].filter(Boolean).join("\n");
    }
    case "subheading": return block.value ? `#### ${asText(block.value)}` : "";
    case "list": return (block.items ?? []).map(renderListItem).join("\n");
    case "table": {
      const headers = (block.headers ?? []).map(asText);
      const rows = block.rows ?? [];
      const width = Math.max(headers.length, ...rows.map(row => row.length), 0);
      const head = headers.length ? headers : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
      const line = row => `| ${Array.from({ length: width }, (_, i) => asText(row[i])).join(" | ")} |`;
      return [line(head), line(Array(width).fill("---")), ...rows.map(line)].join("\n");
    }
    case "compare": {
      const item = DIVERGENCES[block.id];
      if (!item || isShelvedDivergence(block.id)) return "";
      return `Guidance differs on this point: ${item.question}. Call get_divergences with id "${block.id}" to see every position.`;
    }
    default: return null;
  }
}

export function renderBlock(block, { strict = false } = {}) {
  const rendered = renderKnown(block);
  if (rendered === null) {
    if (strict) throw new Error(`Unknown content block type: ${block.type}`);
    return `\`\`\`json\n${JSON.stringify(block, null, 2)}\n\`\`\``;
  }
  return rendered;
}

export function renderSection(section, options) {
  const title = section.title ? `### ${section.title}` : "";
  return [title, ...(section.content ?? []).map(block => renderBlock(block, options))]
    .filter(Boolean).join("\n\n");
}

export function blockDisplayStrings(block) {
  switch (block.type) {
    case "text":
    case "alert":
    case "subheading": return [block.value, ...(block.type === "alert" ? [block.title, block.level] : [])].filter(value => typeof value === "string" && value);
    case "list": return (block.items ?? []).flatMap(item => typeof item === "string" ? [item] : [item?.text, item?.mbrrace].filter(value => typeof value === "string" && value));
    case "table": return [...(block.headers ?? []), ...(block.rows ?? []).flat()].filter(value => typeof value === "string" && value);
    case "compare": {
      const item = DIVERGENCES[block.id];
      return !item || isShelvedDivergence(block.id) ? [] : [item.question];
    }
    default: return [];
  }
}
