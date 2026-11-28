// Admit type-ahead: catalogue risks plus ROM, liquor and epidural (former Extras).

import { LIQUOR_SHORT, LIQUORS } from "./bedModel";
import { canAddCustomRisk, pickBestRisk, searchRiskFlags } from "./riskSearch";

const CMD_TAG = {
  epidural: ["epidural", "epid", "epi", "eda", "spinal"],
  "no-epidural": ["no epidural", "no epid", "without epidural", "no eda"],
  srom: ["rom", "srom", "ruptured", "waters gone", "membranes ruptured"],
  arom: ["arom", "arm", "amniotomy", "artificial rom"],
  "membranes-intact": ["intact", "membranes intact", "no rom", "clear waters"],
};

const LIQUOR_TAGS = {
  "Clear": ["clear", "clear liquor"],
  "Thin meconium": ["thin meconium", "thin mec", "mec thin", "light meconium"],
  "Thick meconium": ["thick meconium", "thick mec", "mec thick", "meconium"],
  "Blood-stained": ["blood stained", "blood", "blood in liquor"],
  "Absent": ["dry", "oligo", "anhydramnios", "no liquor"],
};

export const ADMIT_COMMANDS = [
  { id: "epidural", short: "Epidural", tags: CMD_TAG.epidural, effect: "handover" },
  { id: "no-epidural", short: "No epidural", tags: CMD_TAG["no-epidural"], effect: "handover" },
  { id: "srom", short: "SROM", tags: CMD_TAG.srom, effect: "handover", needsRomTime: true, rom: { on: true, type: "SROM" } },
  { id: "arom", short: "AROM", tags: CMD_TAG.arom, effect: "handover", needsRomTime: true, rom: { on: true, type: "AROM" } },
  { id: "membranes-intact", short: "Membranes intact", tags: CMD_TAG["membranes-intact"], effect: "handover", rom: { on: false } },
  ...LIQUORS.map(liquor => ({
    id: `liquor-${liquor}`,
    short: LIQUOR_SHORT[liquor] ?? liquor,
    tags: LIQUOR_TAGS[liquor] ?? [liquor.toLowerCase()],
    effect: "handover",
    liquor,
    needsRomOn: true,
  })),
];

function norm(s) {
  return String(s ?? "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
}

function scoreTags(q, tags) {
  const nq = norm(q);
  if (!nq) return 0;
  let best = 0;
  for (const t of tags) {
    const n = norm(t);
    if (n === nq) return 100;
    if (n.startsWith(nq) || nq.startsWith(n)) best = Math.max(best, 80);
    if (n.includes(nq) || nq.includes(n)) best = Math.max(best, 50);
  }
  return best;
}

/** @returns {{ kind: "risk", value, short, label, effect, score } | { kind: "cmd", id, short, effect, score, needsRomTime?, needsRomOn?, liquor?, rom? }[]} */
export function searchAdmitSuggestions(query, ctx = {}, limit = 8) {
  const q = String(query ?? "").trim();
  if (!q) return [];
  const flags = ctx.flags ?? [];
  const risks = searchRiskFlags(q, flags, limit).map(r => ({ kind: "risk", ...r }));
  const cmds = ADMIT_COMMANDS.filter(c => {
    if (c.id === "no-epidural" && !ctx.epidural) return false;
    if (c.id === "membranes-intact" && !ctx.rom?.on) return false;
    return scoreTags(q, c.tags) > 0;
  }).map(c => ({ kind: "cmd", ...c, score: scoreTags(q, c.tags) }));
  return [...risks, ...cmds].sort((a, b) => b.score - a.score).slice(0, limit);
}

export function pickBestAdmit(query, ctx) {
  const hits = searchAdmitSuggestions(query, ctx, 4);
  if (!hits.length) return null;
  const top = hits[0];
  if (top.score < 50) return null;
  if (hits.length === 1) return top;
  if (top.score >= 80 && hits[1].score < top.score - 15) return top;
  return null;
}

export function canAddCustomAdmit(query, ctx) {
  return canAddCustomRisk(query, ctx.flags ?? []);
}