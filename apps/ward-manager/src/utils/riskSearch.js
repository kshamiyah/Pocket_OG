// Type-ahead for risk flags: labels, shorts, and common handover abbreviations.

import { gestFromDigits, RISK_FLAGS, RISK_GROUPS } from "./bedModel";

const ITEMS = RISK_GROUPS.flatMap(g => g.items);
const FLAG_VALUES = new Set(ITEMS.map(i => i.value));

/** Admit-type lines belong in the phrase parser, not as a custom risk chip. */
export function isAdmitPhraseText(text) {
  const t = String(text ?? "").trim();
  if (!t) return false;
  if (FLAG_VALUES.has(t)) return false;
  if (/\s|,|;/.test(t)) return true;
  return /\d\+\d|\d\s*cm|\/\s*10|^p\d$/i.test(t) || (/^\d{3}$/.test(t) && gestFromDigits(t).valid);
}

/** Extra tokens per stored value (lowercase), on top of label and short. */
export const RISK_ALIASES = {
  "GBS+": ["gbs", "gbs positive", "gbs+", "strep"],
  "GBS previous baby": ["gbs prev baby", "gbs disease"],
  "GBS previous pregnancy": ["gbs prev preg"],
  "GBS negative 35-37": ["gbs negative", "gbs neg", "neg gbs"],
  "Infection suspected": ["chorio", "chorioamnionitis", "sepsis", "iai", "pyrexia"],
  "Diabetic-T1": ["t1dm", "type 1", "type1", "t1", "insulin diabetes"],
  "Diabetic-T2": ["t2dm", "type 2", "type2", "t2"],
  "Diabetic-GDM": ["gdm", "gdm meds", "gdm medication", "gdm insulin", "gestational diabetes meds"],
  "Diabetic-GDM diet": ["gdm diet", "diet gdm", "gdm controlled", "gestational diabetes diet"],
  "Hypertensive": ["htn", "pih", "hypertension", "high bp", "chronic htn", "gestational htn"],
  "Pre-eclampsia": ["pet", "pre eclampsia", "preeclampsia", "pre-eclampsia", "pe"],
  "Eclampsia": ["eclampsia", "fit", "seizure"],
  "Previous LSCS": ["lscs", "prev cs", "previous cs", "caesarean", "cesarean", "cs", "vbac"],
  "Other uterine scar": ["uterine scar", "myomectomy"],
  "FGR": ["fgr", "iugr", "sga", "growth restriction", "small baby", "iagr"],
  "Reduced fetal movements": ["rfm", "reduced movements", "decreased movements"],
  "Non-cephalic": ["breech", "transverse", "malpresentation", "non cephalic"],
  "Liquor volume": ["poly", "polyhydramnios", "anhydramnios", "oligo", "low liquor"],
  "APH": ["aph", "bleed", "bleeding", "haemorrhage", "antepartum"],
  "Twins": ["twin", "twins", "multiple"],
  "BMI 40+": ["bmi 40", "morbid obesity"],
  "Previous PPH": ["prev pph", "previous pph"],
  "Previous shoulder dystocia": ["sd", "shoulder dystocia", "prev sd"],
  "Previous OASI": ["oasi", "3rd degree", "4th degree", "tear"],
};

function norm(s) {
  return String(s ?? "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim();
}

function tokens(s) {
  const n = norm(s);
  return n ? n.split(/\s+/).filter(Boolean) : [];
}

function haystack(item) {
  const parts = [item.value, item.label, item.short, ...(RISK_ALIASES[item.value] ?? [])];
  return norm(parts.join(" "));
}

/**
 * Ranked matches for a query. Omits values already selected.
 * @returns {{ value, label, short, effect }[]}
 */
export function searchRiskFlags(query, selected = [], limit = 8) {
  const sel = new Set(selected);
  const q = norm(query);
  if (!q) return [];

  const qTokens = tokens(q);
  const scored = [];

  for (const item of ITEMS) {
    if (sel.has(item.value)) continue;
    const hay = haystack(item);
    let score = 0;

    if (hay === q || item.short.toLowerCase() === q || item.value.toLowerCase() === q) score = 100;
    else if (hay.startsWith(q) || item.short.toLowerCase().startsWith(q)) score = 80;
    else if (qTokens.every(t => hay.includes(t))) score = 60;
    else if (hay.includes(q)) score = 40;
    else {
      const aliasHit = (RISK_ALIASES[item.value] ?? []).some(a => norm(a) === q || norm(a).startsWith(q));
      if (aliasHit) score = 70;
    }

    if (score > 0) scored.push({ ...item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.short.localeCompare(b.short));
  return scored.slice(0, limit);
}

/** Best match for Enter, or null if ambiguous or none. */
export function pickBestRisk(query, selected = []) {
  const hits = searchRiskFlags(query, selected, 4);
  if (!hits.length) return null;
  if (hits.length === 1) return hits[0].value;
  const top = hits[0];
  if (top.score >= 80 && (hits.length === 1 || hits[1].score < top.score - 15)) return top.value;
  return null;
}

/** Free-text risk for handover when the term is not in the catalogue (no alerts). */
export function canAddCustomRisk(text, values = []) {
  const typed = String(text ?? "").trim();
  if (!typed || typed.length > 40) return false;
  if (isAdmitPhraseText(typed)) return false;
  if (values.some(v => v.toLowerCase() === typed.toLowerCase())) return false;
  if (RISK_FLAGS.some(v => v.toLowerCase() === typed.toLowerCase())) return false;
  if (pickBestRisk(typed, values)) return false;
  if (searchRiskFlags(typed, values, 1).length > 0) return false;
  return true;
}
