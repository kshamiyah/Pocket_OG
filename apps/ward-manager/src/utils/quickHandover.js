// Quick handover card: one woman at a time, tap-only, in the order handover is
// spoken (bed, parity, gestation, onset, stage, VEs, extras). Anything not heard can
// be left for later; the board then shows "Add details" until it is filled in.

import { BIRTH_SHORT, gestFromDigits, newId, parityShort, prevBirthsNeeded, prevBirthsReady } from "./bedModel";
import { clock, HOUR, resolveWhen } from "./time";

export const PUSHING = "Active second stage";

export const QUICK_STEPS = ["bed", "parity", "gest", "onset", "ve", "synto", "stage", "extras"];

export function emptyCard() {
  return {
    bed: null, parity: null, gestDigits: "", stage: null, pushHHMM: null, onset: null, spontHHMM: null, iolReasons: [],
    ves: [], noVE: false, skipped: [],
    iol: { on: false, method: null, hhmm: null },
    rom: { on: false, type: "SROM", liquor: "Clear", hhmm: null, daysAgo: null },
    oxy: { on: false, dose: null, hhmm: null },
    contractions: null,
    epidural: false, flags: [], prevBirths: [],
  };
}

// IOL queue indications that carry a risk flag onto the board. Pre-eclampsia must
// arrive as Pre-eclampsia (not plain hypertension) so the MgSO4 rules run.
const IOL_FLAG = { "GDM": "Diabetic-GDM", "Pre-eclampsia": "Pre-eclampsia", "Severe pre-eclampsia": "Pre-eclampsia" };

/** The card for a woman admitted from the IOL queue, with what the queue knows. */
export function cardFromIOLEntry(entry, now = Date.now()) {
  const added = entry.addedAt ? new Date(entry.addedAt) : null;
  // A typed time can only mean the last 24 hours. Added earlier than that, the
  // start time stays blank (and is listed) rather than landing on the wrong day.
  const recent = added && now - added.getTime() < 24 * 3600000 && added.getTime() <= now;
  const hhmm = recent ? `${String(added.getHours()).padStart(2, "0")}${String(added.getMinutes()).padStart(2, "0")}` : null;
  const empty = emptyCard();
  return {
    ...empty,
    gestDigits: entry.gestWeeks != null ? `${entry.gestWeeks}${entry.gestDays ?? 0}` : "",
    stage: "Latent", onset: "Induced",
    iol: { on: true, method: null, hhmm },
    iolReasons: entry.indications ?? [],
    flags: [...new Set((entry.indications ?? []).map(i => IOL_FLAG[i]).filter(Boolean))],
  };
}

/** How labour started, as the card holds it: null until it has been answered. */
export const cardOnset = c => (c.iol.on ? "Induced" : c.onset ?? null);

/**
 * The card changes for an onset choice. PPROM means her waters have gone, so ROM
 * turns on and asks for its time; moving away from PPROM turns off a ROM with no
 * time yet, so it cannot block the save.
 */
export function onsetPatch(c, onset) {
  const rom = onset === "PPROM"
    ? { ...c.rom, on: true, type: "SROM" }
    : c.onset === "PPROM" && !c.rom.hhmm ? { ...c.rom, on: false } : c.rom;
  return { onset, iol: { ...c.iol, on: onset === "Induced" }, rom };
}

/**
 * "1345" → ISO time today at 13:45, or yesterday if 13:45 has not come yet
 * (a VE at 23:30 handed over at 08:00). Null if not a real time.
 */
export function hhmmToISO(hhmm, now = Date.now(), daysAgo = null) {
  if (!/^\d{4}$/.test(hhmm ?? "")) return null;
  const h = +hhmm.slice(0, 2), m = +hhmm.slice(2);
  if (h > 23 || m > 59) return null;
  const clock = `${hhmm.slice(0, 2)}:${hhmm.slice(2)}`;
  if (daysAgo != null) return resolveWhen({ clock, daysAgo }, now);
  return resolveWhen({ clock, daysAgo: 0 }, now) ?? resolveWhen({ clock, daysAgo: 1 }, now);
}

const dayStart = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export function daysAgoOf(iso, now = Date.now()) {
  if (!iso) return null;
  return Math.max(0, Math.round((dayStart(now) - dayStart(iso)) / 86400000));
}

/**
 * PPROM (and other ROM) date+time as 8 digits: DDMM then HHMM, same keypad as
 * time and gestation. 26111345 → 26 Nov at 13:45, this year or last if that
 * would still be in the future.
 */
export function dateTimeDigitsToISO(digits, now = Date.now()) {
  if (!/^\d{8}$/.test(digits ?? "")) return null;
  const dd = +digits.slice(0, 2), mm = +digits.slice(2, 4), hh = +digits.slice(4, 6), mi = +digits.slice(6, 8);
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12 || hh > 23 || mi > 59) return null;
  const n = new Date(now);
  const build = y => {
    const d = new Date(y, mm - 1, dd, hh, mi, 0, 0);
    if (d.getFullYear() !== y || d.getMonth() !== mm - 1 || d.getDate() !== dd) return null;
    return d;
  };
  let d = build(n.getFullYear());
  if (!d) return null;
  if (d.getTime() > now) {
    const sameCalendarDay = d.getDate() === n.getDate() && d.getMonth() === n.getMonth();
    if (sameCalendarDay) return null;
    d = build(n.getFullYear() - 1);
    if (!d || d.getTime() > now) return null;
  }
  if (now - d.getTime() > 120 * 24 * HOUR) return null;
  return d.toISOString();
}

/** Keep a typed digit only if DDMMHHMM can still be a real past date and time. */
export function typeDateTimeDigit(digits, d) {
  const next = digits + d;
  if (next.length > 8) return digits;
  if (next.length === 1 && +next > 3) return digits;
  if (next.length === 2) {
    const dd = +next;
    if (dd < 1 || dd > 31) return digits;
  }
  if (next.length === 3 && +next[2] > 1) return digits;
  if (next.length === 4) {
    const mm = +next.slice(2, 4);
    if (mm < 1 || mm > 12) return digits;
  }
  if (next.length === 5 && +next[4] > 2) return digits;
  if (next.length === 6 && +next.slice(4, 6) > 23) return digits;
  if (next.length === 7 && +next[6] > 5) return digits;
  return next;
}

/** Keep a typed digit only if the time can still be real (no 25:00, no 13:75). */
export function typeTimeDigit(digits, d) {
  const next = digits + d;
  if (next.length > 4) return digits;
  if (next.length === 1 && +next > 2) return digits;
  if (next.length === 2 && +next > 23) return digits;
  if (next.length === 3 && +next[2] > 5) return digits;
  return next;
}

export const cardGestation = c => {
  const g = gestFromDigits(c.gestDigits);
  return c.gestDigits.length === 3 && g.valid ? `${g.w}+${g.d}` : null;
};

const CHIP_STAGE = { "Latent": "Latent", "Active first stage": "Active", "Passive second stage": "Passive 2nd", "Active second stage": "Pushing" };
const CHIP_ONSET = { Spontaneous: "Spont", Induced: "IOL", PPROM: "PPROM" };

/**
 * Labels for the admit wizard pills. Partial answers show as soon as they are
 * tapped, so "No synto" appears on the Synto step instead of the generic name.
 */
export function chipLabels(card, now, { step, veDil } = {}) {
  const latest = cardVEs(card, now).at(-1);
  const onset = cardOnset(card);
  const gest = cardGestation(card) ?? (card.gestDigits
    ? (card.gestDigits.length >= 2 ? `${card.gestDigits.slice(0, 2)}+${card.gestDigits[2] ?? ""}` : card.gestDigits)
    : null);
  const syntoTouched = step === "synto" || card.oxy.on || card.oxy.dose || card.oxy.hhmm || card.contractions != null;
  let ve = card.noVE ? "No VE yet" : latest
    ? `${latest.dil} cm ${clock(latest.iso, now)}${card.ves.length > 1 ? ` (+${card.ves.length - 1})` : ""}`
    : null;
  if (!ve && veDil != null) ve = `${veDil} cm`;
  return {
    bed: card.bed ? `Bed ${card.bed}` : null,
    parity: !card.parity ? null : (() => {
      const h = (card.prevBirths ?? []).filter(Boolean).map(b => BIRTH_SHORT[b] ?? b).join(", ");
      return h ? `${parityShort(card.parity)} (${h})` : parityShort(card.parity);
    })(),
    gest,
    stage: !card.stage ? null : card.stage === PUSHING && card.pushHHMM
      ? `Pushing ${clock(hhmmToISO(card.pushHHMM, now), now)}`
      : CHIP_STAGE[card.stage],
    onset: !onset ? null : onset === "Induced"
      ? `${CHIP_ONSET.Induced}${card.iol.method ? ` ${card.iol.method}` : ""}`
      : onset === "PPROM" && card.rom.hhmm
        ? `PPROM ${clock(hhmmToISO(card.rom.hhmm, now, card.rom.daysAgo ?? null), now)}`
        : onset === "Spontaneous" && card.spontHHMM
          ? `Spont ${clock(hhmmToISO(card.spontHHMM, now), now)}`
          : CHIP_ONSET[onset],
    ve,
    synto: syntoTouched
      ? `${card.oxy.on ? (card.oxy.dose ? `Synto ${card.oxy.dose}` : "Synto") : "No synto"}${card.contractions != null ? ` · ${card.contractions}/10` : ""}`
      : null,
    extras: (() => {
      const bits = [];
      if (card.flags?.length) bits.push(`${card.flags.length} risk${card.flags.length === 1 ? "" : "s"}`);
      if (card.epidural) bits.push("Epidural");
      if (card.rom?.on) bits.push(card.rom.type === "AROM" ? "AROM" : "SROM");
      return bits.length ? bits.join(", ") : null;
    })(),
  };
}

/** VEs as entered, oldest first, with real times. */
export function cardVEs(c, now = Date.now()) {
  return c.ves.map(v => ({ ...v, iso: hhmmToISO(v.hhmm, now) })).filter(v => v.iso)
    .sort((a, b) => new Date(a.iso) - new Date(b.iso));
}

/** A later VE with less dilation than an earlier one is usually a typo. */
export const vesGoDown = (c, now = Date.now()) => cardVEs(c, now).some((v, i, a) => i > 0 && v.dil < a[i - 1].dil);

/**
 * Phase of labour from the latest VE (same thresholds as suggestedStage in bedModel).
 * Pushing cannot be inferred from dilation alone; 10 cm → passive second stage.
 */
export function inferStageFromVEs(c, now = Date.now()) {
  if (c.noVE || !c.ves.length) return null;
  const latest = cardVEs(c, now).at(-1);
  if (!latest?.dil) return null;
  if (latest.dil >= 10) return "Passive second stage";
  if (latest.dil >= 4) return "Active first stage";
  return "Latent";
}

/** Same rule as secondStageUnlocked on the board: latest VE 10 cm, or phase already passive/pushing. */
export function secondStageUnlockedCard(c, now = Date.now()) {
  if (c.stage === "Passive second stage" || c.stage === PUSHING) return true;
  if (c.noVE || !c.ves.length) return false;
  const latest = cardVEs(c, now).at(-1);
  return (latest?.dil ?? 0) >= 10;
}

/** Set stage from VEs when the clinician has not picked a phase yet. */
export function withInferredStage(c, now = Date.now()) {
  if (c.stage) return c;
  const inf = inferStageFromVEs(c, now);
  return inf ? { ...c, stage: inf } : c;
}

/** What the card is still missing; she can be saved with these gaps. */
export function cardMissing(c) {
  const m = [];
  if (!c.parity) m.push("parity");
  else if (!prevBirthsReady(c.parity, c.prevBirths)) m.push("previous births");
  if (!cardGestation(c)) m.push("gestation");
  if (!c.stage) m.push("stage");
  if (!cardOnset(c)) m.push("onset");
  if (!c.noVE && !c.ves.length) m.push("VE");
  if (c.iol.on && !c.iol.hhmm) m.push("induction start time");
  return m;
}

/**
 * Why "Next bed" cannot save yet, or null. Pushing, ruptured membranes and oxytocin
 * start clocks that drive alerts, so they are saved only with their times
 * (or turned off), never with a made-up one.
 */
export function cardBlocker(c) {
  if (!c.bed) return "Pick a bed to start";
  if (c.stage === PUSHING && !c.pushHHMM) return "Add the pushing time first";
  if (c.rom.on && !c.rom.hhmm) return "Add the ROM time first";
  if (c.oxy.on && (!c.oxy.dose || !c.oxy.hhmm)) return "Add the oxytocin dose and time first";
  return null;
}

/** The board record for a card, built the same way as Admit builds one. */
export function bedFromCard(c, now = Date.now(), id = null) {
  const at = new Date(now).toISOString();
  const romISO = c.rom.on ? hhmmToISO(c.rom.hhmm, now, c.rom.daysAgo ?? null) : null;
  const membranes = c.rom.on ? c.rom.type : "Intact";
  const list = cardVEs(c, now);
  // Membranes go on the latest VE, as on Admit; earlier VEs carry dilation only.
  let ves = list.map((v, i) => ({
    id: newId("ve"), time: v.iso, dilation: v.dil,
    ...(i === list.length - 1 ? { membranes, membranesTime: romISO, liquor: romISO ? c.rom.liquor : null } : {}),
  }));
  if (c.contractions != null && ves.length) {
    ves = ves.map((v, i) => (i === ves.length - 1 ? { ...v, contractions: c.contractions } : v));
  }
  const latest = ves.at(-1)?.time ?? null;
  // Established labour starts at the first VE of 4 cm or more (as on Admit).
  const firstActive = ves.find(v => v.dilation >= 4)?.time;
  const stageTime = (c.stage === "Active first stage" ? firstActive : null) ?? latest ?? at;
  const oxyISO = c.oxy.on ? hhmmToISO(c.oxy.hhmm, now) : null;
  const iolISO = c.iol.on ? hhmmToISO(c.iol.hhmm, now) : null;
  const spontISO = c.onset === "Spontaneous" && c.spontHHMM ? hhmmToISO(c.spontHHMM, now) : null;
  return {
    id: id ?? newId("bed"), bedNumber: c.bed, admissionTime: at,
    parity: c.parity,
    prevBirths: Array.from({ length: prevBirthsNeeded(c.parity) }, (_, i) => c.prevBirths?.[i] ?? null),
    gestation: cardGestation(c),
    modeOfOnset: cardOnset(c),
    inductionMethod: c.iol.on ? c.iol.method : null, iolReasons: c.iol.on ? c.iolReasons ?? [] : [], inductionStartTime: iolISO,
    spontaneousOnsetTime: spontISO,
    analgesia: c.epidural ? "Epidural" : "None", riskFlags: c.flags,
    labourStage: c.stage ?? inferStageFromVEs(c, now),
    activeFirstStageStartTime: c.stage === "Active first stage" ? stageTime : null,
    // Pushing runs from when she started, which the VE cannot tell us; a 10 cm VE
    // is when she was found fully dilated.
    passiveStartTime: c.stage === "Passive second stage" ? stageTime
      : c.stage === PUSHING ? ves.find(v => v.dilation >= 10)?.time ?? null : null,
    pushingStartTime: c.stage === PUSHING ? hhmmToISO(c.pushHHMM, now) : null,
    armTime: membranes === "AROM" ? romISO : null,
    membranes, membranesTime: romISO, liquor: romISO ? c.rom.liquor : null,
    // The dose is as handed over now; its start time counts towards the hours
    // on oxytocin. The next increase is timed from now, not from the start.
    oxytocinStartTime: oxyISO,
    oxytocinLog: oxyISO ? [{ id: newId("ox"), startTime: oxyISO, dose: c.oxy.dose, lastIncrementTime: at }] : [],
    ves, ctgLog: [], observations: {},
    // A VE or onset left for later is listed until it is recorded.
    pendingDetails: [...(!c.noVE && !ves.length ? ["VE"] : []), ...(!cardOnset(c) ? ["onset"] : [])],
    addedBy: "quick-handover",
  };
}

function isoToHhmm(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Rebuild a quick-handover card from an on-board bed (for phrase recovery). */
export function bedToQuickCard(bed) {
  const gestDigits = (() => {
    const m = /^(\d+)\+(\d+)$/.exec(bed.gestation ?? "");
    return m ? `${m[1]}${m[2]}` : "";
  })();
  const induced = bed.modeOfOnset === "Induced";
  return {
    ...emptyCard(),
    bed: bed.bedNumber,
    parity: bed.parity,
    prevBirths: bed.prevBirths ?? [],
    gestDigits,
    stage: bed.labourStage,
    pushHHMM: isoToHhmm(bed.pushingStartTime),
    onset: induced ? null : bed.modeOfOnset,
    spontHHMM: isoToHhmm(bed.spontaneousOnsetTime),
    iol: {
      on: induced,
      method: bed.inductionMethod ?? null,
      hhmm: isoToHhmm(bed.inductionStartTime),
    },
    iolReasons: bed.iolReasons ?? [],
    rom: {
      on: bed.membranes && bed.membranes !== "Intact",
      type: bed.membranes === "AROM" ? "AROM" : "SROM",
      liquor: bed.liquor ?? "Clear",
      hhmm: isoToHhmm(bed.membranesTime),
    },
    ves: (bed.ves ?? []).map(v => ({ dil: v.dilation, hhmm: isoToHhmm(v.time) })).filter(v => v.hhmm),
    noVE: !(bed.ves?.length),
    oxy: {
      on: !!(bed.oxytocinLog?.length),
      dose: bed.oxytocinLog?.[0]?.dose ?? null,
      hhmm: isoToHhmm(bed.oxytocinStartTime),
    },
    contractions: bed.ves?.at(-1)?.contractions ?? null,
    epidural: bed.analgesia === "Epidural",
    flags: [...(bed.riskFlags ?? [])],
  };
}
