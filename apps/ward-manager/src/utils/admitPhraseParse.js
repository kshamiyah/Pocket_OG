// Parse a spoken-style admit line into card patches (type bar, Enter).

import { BIRTH_SHORT, gestFromDigits, prevBirthsNeeded, prevBirthsReady } from "./bedModel";
import { onsetPatch } from "./quickHandover";
import { ADMIT_COMMANDS, pickBestAdmit } from "./admitTypeSearch";
import { pickBestRisk as pickRisk, searchRiskFlags } from "./riskSearch";
import { bedFromCard, bedToQuickCard, withInferredStage } from "./quickHandover";
import { isAdmitPhraseText } from "./riskSearch";

const PARITY = { 0: "Para 0", 1: "Para 1", 2: "Para 2", 3: "Para 3", 4: "Para 4+" };

const ONSET = [
  { re: /\bpprom\b/i, value: "PPROM" },
  { re: /\b(?:iol|induced|induction)\b/i, value: "Induced" },
  { re: /\b(?:spont|spontaneous)\b/i, value: "Spontaneous" },
];

const STAGE = [
  { re: /\b(?:pushing|push)\b/i, value: "Active second stage" },
  { re: /\b(?:passive|passive\s*2(?:nd)?|fully?\s*dil(?:ated)?|10\s*cm)\b/i, value: "Passive second stage" },
  { re: /\blatent\b/i, value: "Latent" },
];

const BIRTH = [
  { re: /\b(?:emergency\s*cs|em\s*cs)\b/i, mode: "Emergency CS" },
  { re: /\b(?:elective\s*cs|el\s*cs)\b/i, mode: "Elective CS" },
  { re: /\b(?:instrumental|instr)\b/i, mode: "Instrumental" },
  { re: /\bsvd\b/i, mode: "SVD" },
];

const IOL_METHOD = [
  { re: /\bdinoprostone\b/i, method: "Dinoprostone" },
  { re: /\bballoon\b/i, method: "Balloon" },
  { re: /\bmisoprostol\b/i, method: "Misoprostol" },
  { re: /\barm\s*\+\s*synto\b/i, method: "ARM+Synto" },
];

function hhmmOk(s) {
  if (!/^\d{4}$/.test(s ?? "")) return false;
  const h = +s.slice(0, 2), m = +s.slice(2);
  return h <= 23 && m <= 59;
}

function strip(s, re, fn) {
  const m = re.exec(s);
  if (!m) return { s, hit: false };
  fn(m);
  const out = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, " ").trim();
  return { s: out, hit: true };
}

/** Short labels for UI feedback after a phrase is applied. */
export function phraseActionSummary(actions) {
  const bits = [];
  for (const a of actions) {
    if (a.type === "parity") bits.push(a.value.replace("Para ", "P"));
    else if (a.type === "prevBirth") bits.push(BIRTH_SHORT[a.mode] ?? a.mode);
    else if (a.type === "gest") bits.push(`${a.digits.slice(0, 2)}+${a.digits[2] ?? "0"}`);
    else if (a.type === "onset") bits.push(a.value === "Spontaneous" ? "Spont" : a.value === "Induced" ? "IOL" : a.value);
    else if (a.type === "ve") bits.push(a.hhmm ? `${a.dil} cm` : `${a.dil} cm (needs time)`);
    else if (a.type === "contractions") bits.push(`${a.n}/10`);
    else if (a.type === "synto") bits.push(a.on === false ? "No synto" : `Synto ${a.dose ?? "?"}`);
    else if (a.type === "stage") bits.push(a.value === "Active second stage" ? "Pushing" : a.value);
    else if (a.type === "risk") bits.push(a.value.split("-").pop());
    else if (a.type === "cmd" && a.id === "epidural") bits.push("Epidural");
    else if (a.type === "cmd" && a.id === "srom") bits.push("SROM");
    else if (a.type === "cmd" && a.liquor) bits.push(a.liquor);
  }
  return [...new Set(bits)].join(", ");
}

/** True when Enter should run phrase parsing before single-token pick. */
export function shouldTryPhraseParse(q) {
  const t = String(q ?? "").trim();
  if (!t) return false;
  if (/\s|,|;/.test(t)) return true;
  return /\d\+\d|\d\s*cm|\/\s*10|^p\d$/i.test(t) || (/^\d{3}$/.test(t) && gestFromDigits(t).valid);
}

/**
 * @returns {{ actions: object[], remainder: string }}
 */
export function parseAdmitPhrase(text, ctx = {}) {
  let s = String(text ?? "").toLowerCase().replace(/[,;]+/g, " ").replace(/\s+/g, " ").trim();
  const actions = [];
  let pendingVeDil = null;

  const pushVe = (dil, hhmm) => {
    if (dil < 1 || dil > 10) return;
    actions.push({ type: "ve", dil, hhmm: hhmm && hhmmOk(hhmm) ? hhmm : null });
    pendingVeDil = null;
  };

  for (let guard = 0; guard < 40; guard++) {
    let hit = false;

    ({ s, hit } = strip(s, /(\d{1,2})\s*cm\s*(?:@|at)?\s*(\d{4})\b/i, m => pushVe(+m[1], m[2])));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(\d{4})\s+(\d{1,2})\s*cm\b/i, m => pushVe(+m[2], m[1])));
    if (hit) continue;

    if (pendingVeDil != null) {
      ({ s, hit } = strip(s, /\b(\d{4})\b/, m => { if (hhmmOk(m[1])) pushVe(pendingVeDil, m[1]); }));
      if (hit) continue;
    }

    ({ s, hit } = strip(s, /(\d{1,2})\s*cm\b/i, m => {
      const d = +m[1];
      if (d >= 1 && d <= 10) pendingVeDil = d;
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(\d{2})\s*\+\s*(\d)\b/, m => {
      const digits = `${m[1]}${m[2]}`;
      if (gestFromDigits(digits).valid) actions.push({ type: "gest", digits });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(\d{3})\b/, m => {
      if (gestFromDigits(m[1]).valid) actions.push({ type: "gest", digits: m[1] });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\bp\s*4\s*\+|para\s*4\s*\+/i, () => actions.push({ type: "parity", value: PARITY[4] })));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(?:para\s*|p)(\d)\b/i, m => {
      const n = +m[1];
      if (n >= 0 && n <= 4) actions.push({ type: "parity", value: PARITY[n] ?? PARITY[4] });
    }));
    if (hit) continue;

    for (const b of BIRTH) {
      ({ s, hit } = strip(s, b.re, () => actions.push({ type: "prevBirth", mode: b.mode })));
      if (hit) break;
    }
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(\d+)\s*\/\s*10\b/i, m => {
      const n = +m[1];
      if (n >= 1 && n <= 8) actions.push({ type: "contractions", n });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\bno\s+synto|off\s+synto|synto\s+off\b/i, () => actions.push({ type: "synto", on: false })));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(?:synto|oxytocin|oxy)\s+(\d+)\s*(?:@|at)?\s*(\d{4})\b/i, m => {
      if (hhmmOk(m[2])) actions.push({ type: "synto", on: true, dose: +m[1], hhmm: m[2] });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(?:synto|oxytocin|oxy)\s+(\d+)\b/i, m => actions.push({ type: "synto", on: true, dose: +m[1] })));
    if (hit) continue;

    ({ s, hit } = strip(s, /\bon\s+synto\b/i, () => actions.push({ type: "synto", on: true })));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(?:push(?:ing)?)\s+(\d{4})\b/i, m => {
      if (hhmmOk(m[1])) actions.push({ type: "pushHHMM", hhmm: m[1] });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\b(?:spont|labour)\s+(\d{4})\b/i, m => {
      if (hhmmOk(m[1])) actions.push({ type: "spontHHMM", hhmm: m[1] });
    }));
    if (hit) continue;

    ({ s, hit } = strip(s, /\brom\s+(\d{4})\b/i, m => {
      if (hhmmOk(m[1])) actions.push({ type: "romHHMM", hhmm: m[1] });
    }));
    if (hit) continue;

    for (const o of ONSET) {
      ({ s, hit } = strip(s, o.re, () => actions.push({ type: "onset", value: o.value })));
      if (hit) break;
    }
    if (hit) continue;

    for (const st of STAGE) {
      ({ s, hit } = strip(s, st.re, () => actions.push({ type: "stage", value: st.value })));
      if (hit) break;
    }
    if (hit) continue;

    for (const im of IOL_METHOD) {
      ({ s, hit } = strip(s, im.re, () => actions.push({ type: "iolMethod", method: im.method })));
      if (hit) break;
    }
    if (hit) continue;

    for (const cmd of ADMIT_COMMANDS) {
      const tags = cmd.tags ?? [];
      const tagHit = tags.find(t => {
        const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
        return re.test(s);
      });
      if (!tagHit) continue;
      const esc = tagHit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      ({ s, hit } = strip(s, new RegExp(`\\b${esc}\\b`, "i"), () => actions.push({ type: "cmd", id: cmd.id, liquor: cmd.liquor })));
      if (hit) break;
    }
    if (hit) continue;

  if (pendingVeDil != null) {
      pushVe(pendingVeDil, null);
      pendingVeDil = null;
      hit = true;
    }
    if (!hit) break;
  }

  let remainder = s;
  const flagsSoFar = [...(ctx.flags ?? []), ...actions.filter(a => a.type === "risk").map(a => a.value)];
  const whole = remainder ? pickBestAdmit(remainder, { ...ctx, flags: flagsSoFar }) : null;
  if (whole?.score >= 80) {
    if (whole.kind === "risk") actions.push({ type: "risk", value: whole.value });
    else if (whole.kind === "cmd") actions.push({ type: "cmd", id: whole.id, liquor: whole.liquor });
    remainder = "";
  } else {
    const chunks = remainder.split(/\s+/).filter(Boolean);
    const left = [];
    for (const chunk of chunks) {
      const best = pickBestAdmit(chunk, { ...ctx, flags: flagsSoFar });
      if (best?.kind === "cmd" && best.score >= 50) actions.push({ type: "cmd", id: best.id, liquor: best.liquor });
      else {
        const rv = pickRisk(chunk, flagsSoFar)
          ?? searchRiskFlags(chunk, flagsSoFar, 1)[0]?.value;
        if (rv) actions.push({ type: "risk", value: rv });
        else if (best?.kind === "risk" && best.score >= 50) actions.push({ type: "risk", value: best.value });
        else left.push(chunk);
      }
    }
    remainder = left.join(" ");
  }

  return { actions, remainder };
}

/** Merge parsed actions onto a quick-handover card (pure). */
export function applyPhraseToCard(card, actions, now = Date.now()) {
  let c = { ...card };
  let timeFor = null;
  let veDil = null;
  let flags = [...(c.flags ?? [])];
  let veWithTime = false;

  for (const a of actions) {
    if (a.type === "parity") {
      c = { ...c, parity: a.value, prevBirths: [], skipped: c.skipped.filter(x => x !== "parity") };
    } else if (a.type === "prevBirth") {
      const n = prevBirthsNeeded(c.parity);
      const list = Array.from({ length: Math.max(n, 1) }, (_, k) => c.prevBirths?.[k] ?? null);
      const slot = list.findIndex((x, i) => i < n && !x);
      const i = slot >= 0 ? slot : Math.min(list.length, n - 1);
      list[i] = a.mode;
      let fl = flags;
      if (a.mode.endsWith("CS") && !fl.includes("Previous LSCS")) fl = [...fl, "Previous LSCS"];
      c = { ...c, prevBirths: list };
      flags = fl;
      if (prevBirthsReady(c.parity, list)) c = { ...c, skipped: c.skipped.filter(x => x !== "parity") };
    }
    else if (a.type === "gest") c = { ...c, gestDigits: a.digits, skipped: c.skipped.filter(x => x !== "gest") };
    else if (a.type === "onset") {
      c = { ...c, ...onsetPatch(c, a.value), skipped: c.skipped.filter(x => x !== "onset") };
      if (a.value === "PPROM" && !c.rom.hhmm) timeFor = timeFor ?? "rom";
    } else if (a.type === "stage") {
      c = { ...c, stage: a.value, skipped: c.skipped.filter(x => x !== "stage") };
      if (a.value === "Active second stage" && !c.pushHHMM) timeFor = timeFor ?? "push";
    } else if (a.type === "iolMethod") {
      c = { ...c, iol: { ...c.iol, on: true, method: a.method }, onset: c.onset ?? "Induced" };
    } else if (a.type === "ve") {
      if (a.hhmm) {
        c = {
          ...c,
          noVE: false,
          ves: [...c.ves.filter(v => v.hhmm !== a.hhmm), { dil: a.dil, hhmm: a.hhmm }],
          skipped: c.skipped.filter(x => x !== "ve"),
        };
        veWithTime = true;
        veDil = null;
      } else veDil = a.dil;
    } else if (a.type === "contractions") c = { ...c, contractions: a.n };
    else if (a.type === "synto" && a.on === false) {
      c = { ...c, oxy: { on: false, dose: null, hhmm: null } };
      if (c.contractions != null) c = { ...c, skipped: c.skipped.filter(x => x !== "synto") };
    } else if (a.type === "synto") {
      c = { ...c, oxy: { on: true, dose: a.dose ?? c.oxy.dose, hhmm: a.hhmm ?? c.oxy.hhmm } };
      if (c.oxy.dose && c.oxy.hhmm && c.contractions != null) c = { ...c, skipped: c.skipped.filter(x => x !== "synto") };
      else if (c.oxy.dose && !c.oxy.hhmm) timeFor = timeFor ?? "oxy";
    } else if (a.type === "pushHHMM") {
      c = { ...c, stage: "Active second stage", pushHHMM: a.hhmm, skipped: c.skipped.filter(x => x !== "stage") };
    } else if (a.type === "spontHHMM") c = { ...c, onset: "Spontaneous", spontHHMM: a.hhmm };
    else if (a.type === "romHHMM") c = { ...c, rom: { ...c.rom, on: true, hhmm: a.hhmm } };
    else if (a.type === "risk" && !flags.includes(a.value)) flags = [...flags, a.value];
    else if (a.type === "cmd") {
      if (a.id === "epidural") c = { ...c, epidural: true };
      else if (a.id === "no-epidural") c = { ...c, epidural: false };
      else if (a.id === "membranes-intact") {
        c = { ...c, rom: { on: false, type: "SROM", liquor: "Clear", hhmm: null } };
        if (c.onset === "PPROM") c = { ...c, onset: null };
      } else if (a.id === "srom") {
        c = { ...c, rom: { ...c.rom, on: true, type: "SROM" } };
        if (!c.rom.hhmm && c.onset !== "PPROM") timeFor = timeFor ?? "rom";
      } else if (a.id === "arom") {
        c = { ...c, rom: { ...c.rom, on: true, type: "AROM" } };
        if (!c.rom.hhmm && c.onset !== "PPROM") timeFor = timeFor ?? "rom";
      } else if (a.liquor) {
        c = { ...c, rom: { ...c.rom, on: true, type: c.rom.type || "SROM", liquor: a.liquor } };
        if (!c.rom.hhmm && c.onset !== "PPROM") timeFor = timeFor ?? "rom";
      }
    }
  }

  c.flags = flags.filter(f => !isAdmitPhraseText(f));
  if (veWithTime) c = withInferredStage(c, now);
  const syntoReady = c.contractions != null && (!c.oxy.on || (c.oxy.dose && c.oxy.hhmm));
  if (syntoReady) c = { ...c, skipped: c.skipped.filter(x => x !== "synto") };
  return { card: c, timeFor, veDil };
}

/** When a handover line was saved as one risk flag, re-parse it into real bed fields. */
export function recoverBedIfPhraseMistake(bed, now = Date.now()) {
  const phrase = (bed.riskFlags ?? []).find(isAdmitPhraseText);
  if (!phrase) return bed;
  const card = bedToQuickCard(bed);
  const scrubbed = { ...card, flags: card.flags.filter(f => f !== phrase && !isAdmitPhraseText(f)) };
  const { actions } = parseAdmitPhrase(phrase, {
    flags: scrubbed.flags,
    epidural: scrubbed.epidural,
    rom: scrubbed.rom,
  });
  if (!actions.length) return { ...bed, riskFlags: scrubbed.flags };
  const { card: next } = applyPhraseToCard(scrubbed, actions, now);
  const rebuilt = bedFromCard(next, now, bed.id);
  return {
    ...bed,
    ...rebuilt,
    ctgLog: bed.ctgLog ?? [],
    observations: bed.observations ?? {},
    admissionTime: bed.admissionTime ?? rebuilt.admissionTime,
    addedBy: bed.addedBy ?? rebuilt.addedBy,
  };
}