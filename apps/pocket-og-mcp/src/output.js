function encodePath(path) {
  return path.split("/").map(segment => {
    try { return encodeURIComponent(decodeURIComponent(segment)); }
    catch { return encodeURIComponent(segment); }
  }).join("/");
}

export function renderUrl(label, url) {
  if (!url) return label;
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith("//")) return `[${label}](${url})`;
  const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const appUrl = (process.env.POCKET_OG_APP_URL || (productionHost ? `https://${productionHost}` : "")).replace(/\/$/, "");
  if (!appUrl) return `${label} (document available in the Pocket O&G app)`;
  const relative = url.startsWith("/") ? url : `/${url}`;
  const match = relative.match(/^([^?#]*)([?#].*)?$/);
  return `[${label}](${appUrl}${encodePath(match[1])}${match[2] ?? ""})`;
}

export function renderOutputText(text) {
  return text.replace(/\[([^\]]+)\]\(((?![a-z][a-z\d+.-]*:|\/\/)[^)]+)\)/gi, (_match, label, url) => renderUrl(label, url));
}

export function renderStructuredUrls(value) {
  if (Array.isArray(value)) return value.map(renderStructuredUrls);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => {
    if (typeof entry === "string" && (entry.startsWith("/") || ["href", "url", "pdfUrl", "bnfUrl"].includes(key))) {
      const label = value.label ?? value.title ?? "Document";
      const rendered = renderUrl(label, entry);
      return [key, rendered.match(/^\[[^\]]+\]\((.+)\)$/)?.[1] ?? rendered];
    }
    return [key, renderStructuredUrls(entry)];
  }));
}
