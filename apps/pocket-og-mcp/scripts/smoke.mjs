import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const client = new Client({ name: "pocket-og-mcp-smoke", version: "0.1.0" });
const transport = new StreamableHTTPClientTransport(new URL("http://localhost:4180/mcp"));
try {
  await client.connect(transport);
  const tools = await client.listTools();
  console.log(`Tools: ${tools.tools.map(tool => tool.name).join(", ")}`);
  const checks = [
    ["list_guidelines", {}],
    ["read_guideline", { code: "NG126", section_id: "ng126-miscarriage-management" }],
    ["search", { query: "recurrent miscarriage", limit: 3 }],
    ["get_divergences", { id: "antid-ectopic-under-12" }],
    ["list_flowcharts", { guideline: "GTG50" }],
    ["get_flowchart", { id: "GTG50_CORD" }],
    ["list_drugs", { category: "Uterotonic" }],
    ["get_drug", { id_or_name: "carboprost" }],
    ["list_consent", {}],
    ["get_consent", { id: "CS", context: "elective" }],
  ];
  for (const [name, args] of checks) {
    const result = await client.callTool({ name, arguments: args });
    const snippet = result.content?.find(item => item.type === "text")?.text?.replace(/\s+/g, " ").slice(0, 180) ?? "(no text)";
    console.log(`${name}: ${snippet}`);
  }
} finally {
  await client.close();
}
