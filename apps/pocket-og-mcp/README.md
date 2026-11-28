# Pocket O&G MCP server

A read-only Model Context Protocol server that exposes the guideline content shipped by Pocket O&G. It uses the app's stored content and search ranking, and excludes shelved guidance.

## Tools

- `list_guidelines`: list non-shelved guidelines, with an optional issuer filter.
- `read_guideline`: read a guideline table of contents and full text when it is at most 18,000 characters, or read one section by id.
- `search`: search guideline sections and divergences using Pocket O&G's bundled BM25 search and synonyms.
- `get_divergences`: list divergences or read all positions, newest first and at equal weight.
- `list_flowcharts` / `get_flowchart`: list non-shelved pathways or render one in breadth-first order, or walk it using decision answers. A classifier reports the app inputs it needs.
- `list_drugs` / `get_drug`: list Rx cards or read a complete card, including every route field, cautions and source link. Doses are for checking against the BNF and local protocol.
- `list_consent` / `get_consent`: list procedures or read their counselling content. Context and patient-factor ids follow the app's selectors and logic; risk frequencies are preserved verbatim.
- `list_calculators` / `run_calculator`: list calculator schemas or run one of the eight app calculators. Results quote the app's result, caveats and advisories, sources, PDF links and decision-aid framing.
- `get_pearls`: read the app's pearls with their detail, guideline and active flowchart/calculator links. Supports a text query or guideline code, default limit 10 and maximum 50.
- `list_quickref` / `get_quickref`: list or render the app's complete quick reference sections.
- `search` accepts an optional `kind`: `guideline`, `divergence`, `flowchart`, `drug`, `consent`, `calculator`, `pearl` or `quickref`. Each hit names the follow-up tool and arguments to fetch the full result. Calculator hits point to `run_calculator` and `list_calculators`.

## Calculator inputs

`run_calculator` accepts `{ id, inputs }`. `list_calculators` returns these schemas in tool output as well.

| Calculator id | Input fields |
| --- | --- |
| `PUL` | `mode` (`quick` or `guided`); `hcg1`, `hcg2` in IU/L and `hoursBetween` in hours. Guided mode also takes `haemodynamicInstability`, `worseningPain`, `heavyBleeding` booleans and `tvsDone`; if TVS is done, provide `iupSeen` and `adnexalMassOrFreeFluid`. If TVS is non-diagnostic, provide both hCG values and interval. |
| `ECTOPIC_DECISION` | `hcg` in IU/L, `massSize` in mm, booleans `clinicallyStable`, `significantPain`, `fetalHeartbeat`, `iupExcluded`, `canReturnFollowUp`; when `significantPain` is false, `painFree` is required. |
| `EXPECTANT_SURVEILLANCE` | `day0`, `day2`, `day4`, `day7` hCG in IU/L. Optional guided symptom booleans: `haemodynamicInstability`, `worseningPain`, `heavyBleeding`. |
| `MTX_SURVEILLANCE` | `day1`, `day4`, `day7` hCG in IU/L. Optional guided symptom booleans: `haemodynamicInstability`, `worseningPain`, `heavyBleeding`. |
| `VTE_RISK` | `phase` (`antenatal` or `postnatal`), `riskFactorIds` from the ids returned by `list_calculators`, optional `weightKg` for the LMWH dose bands. The tool checks phase-specific ids and mutually exclusive BMI bands. |
| `PUQE` | `nausea`, `vomiting`, `retching`, each an integer from 1 to 5 using the app's displayed answers. |
| `RMI` | `features` array from `multilocular`, `solid`, `metastases`, `ascites`, `bilateral`; `postmenopausal` boolean; `ca125` in IU/ml. |
| `CORD_GAS` | Required `aPh`; optional `aPco2` and `vPco2` in kPa, `aBd` in mmol/L, `vPh`, and `lactate` in mmol/L. |

The IOL prioritiser is an app-only ward worklist, not an MCP calculator. Never calculate or adjust a score outside `run_calculator`; quote its result and caveats verbatim and retain the treating clinician decision-aid framing.

The server asks Claude to label content that does not come from Pocket O&G, though this is a request Claude normally follows rather than something the server can enforce. Turn off web search in the chat to keep answers to Pocket O&G alone.

Results are decision aids. Follow the source citations and check the full guideline and local protocol. Walk flowcharts in order without skipping steps. Quote drug doses and consent frequencies verbatim. Check drug doses against the BNF and local protocol. For calculators, always call `run_calculator`, never compute scores yourself, and quote its result and caveats verbatim.

## Production

The hosted MCP endpoint is `https://pocketog.vercel.app/api/mcp`. It is served
by the existing Pocket O&G Vercel app project. The app build generates the MCP
content bundle first, so guideline and app content updates are included with
each app deployment.

### Claude.ai

Open **Settings → Connectors → Add custom connector** and enter:

```text
https://pocketog.vercel.app/api/mcp
```

### Claude Code

```sh
claude mcp add --transport http pocket-og https://pocketog.vercel.app/api/mcp
```

### Claude Desktop

In Claude Desktop, open **Settings → Connectors → Add custom connector** and
use `https://pocketog.vercel.app/api/mcp`. If your Desktop version does not
show custom connectors, use the remote MCP bridge in its configuration file:

```json
{
  "mcpServers": {
    "pocket-og": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://pocketog.vercel.app/api/mcp"]
    }
  }
}
```

The public endpoint has no sign-in. It rejects request bodies over 64 KB,
limits selected string inputs to 500 characters for searches and 100
characters for ids, and limits answer and factor arrays to 200 items. Each
serverless instance also applies a best-effort limit of 60 requests per minute
per forwarded IP address. That in-memory limit is not shared between Vercel
instances, so a Vercel Firewall rate-limit rule is still needed for a reliable
public limit. `GET` and `DELETE` return 405, and `OPTIONS` returns 204; the
endpoint does not provide an SSE stream.

## Run locally over HTTP

From this workspace directory:

```sh
npm run build:content
npm run dev
```

The server listens on `http://localhost:4180/mcp` by default. Set `PORT` to use another port. `GET /health` returns `ok`. `npm run dev` builds the generated bundle before starting the server.

Set `POCKET_OG_APP_URL` to the public Pocket O&G app base URL, without a
trailing slash, to make app-hosted consent and drug source documents clickable
in MCP results. On Vercel, the server defaults to the production domain using
`VERCEL_PROJECT_PRODUCTION_URL`. Outside Vercel, if the setting is unset,
results identify the document as available in the Pocket O&G app without
returning a broken link.

To run the smoke check, start the server in one terminal, then run `npm run smoke` in another.

## Claude Code locally

With the local HTTP server running:

```sh
claude mcp add --transport http pocket-og http://localhost:4180/mcp
```

## Claude Desktop with stdio

Build the content bundle first with `npm run build:content`. In Claude Desktop's MCP server configuration, use the absolute path to this workspace's `apps/pocket-og-mcp/src/stdio.js`:

```json
{
  "mcpServers": {
    "pocket-og": {
      "command": "node",
      "args": ["/absolute/path/to/repo/apps/pocket-og-mcp/src/stdio.js"]
    }
  }
}
```

