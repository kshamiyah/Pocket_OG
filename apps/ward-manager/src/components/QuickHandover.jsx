import { useEffect, useRef, useState } from "react";
import Sheet from "../ui/Sheet";
import RiskQuickAdd from "./RiskQuickAdd";
import { RisksPage } from "./RiskPicker";
import { useSubPage } from "../ui/useSubPage";
import { Chip, ChipRow, Label } from "../ui/atoms";
import { BTN, BTN_PRIMARY, BTN_SECONDARY, TYPE_META } from "../ui/styles";
import { BIRTH_MODES, BIRTH_SHORT, IND_METHODS, ONSETS, STAGES, parityShort, prevBirthsNeeded, prevBirthsReady } from "../utils/bedModel";
import { getUnitSettings } from "../data/unitSettings";
import { clock } from "../utils/time";
import {
  PUSHING, QUICK_STEPS, bedFromCard, cardBlocker, cardFromIOLEntry, cardGestation, cardMissing, cardOnset, cardVEs, dateTimeDigitsToISO, daysAgoOf, emptyCard, hhmmToISO, inferStageFromVEs, onsetPatch, secondStageUnlockedCard, typeDateTimeDigit, typeTimeDigit, vesGoDown, withInferredStage,
} from "../utils/quickHandover";
import { applyPhraseToCard, parseAdmitPhrase, phraseActionSummary, recoverBedIfPhraseMistake } from "../utils/admitPhraseParse";
import { isAdmitPhraseText } from "../utils/riskSearch";

const ROOMS = ["Pool", "HDU", "Triage", "Theatre", "Recovery"];
const PARITY = [["Para 0", "P0"], ["Para 1", "P1"], ["Para 2", "P2"], ["Para 3", "P3"], ["Para 4+", "P4+"]];
const STAGE_BTN = { "Latent": "Latent", "Active first stage": "Active", "Passive second stage": "Passive 2nd", "Active second stage": "Pushing" };
/** Manual picks only; active 1st stage is set from the latest VE (≥4 cm). */
const STAGE_PICK = STAGES.filter(s => s !== "Active first stage");
const ONSET_BTN = { Spontaneous: "Spont", Induced: "IOL", PPROM: "PPROM" };
const BIRTH_ORD = ["1st", "2nd", "3rd", "4th"];
const BIRTH_LABEL = { SVD: "SVD", Instrumental: "Instrumental", "Emergency CS": "Em CS", "Elective CS": "El CS" };
const STEP_LABEL = { bed: "Bed", parity: "Parity", gest: "Gestation", stage: "Phase", onset: "Onset", ve: "VEs", synto: "Synto", extras: "Extras" };

const norm = x => String(x ?? "").trim().toLowerCase();
const hmText = (hhmm, now) => {
  const iso = hhmmToISO(hhmm, now);
  return iso ? clock(iso, now) : `${hhmm.slice(0, 2)}:${hhmm.slice(2)}`;
};

/** Big tap target used throughout the card. */
function Key({ on = false, className = "", ...rest }) {
  return (
    <button type="button" {...rest}
      className={`min-h-12 rounded-xl border text-base font-semibold tabular-nums transition-transform active:scale-[0.96] disabled:opacity-30 disabled:line-through ${on
        ? "bg-claude-600 border-claude-600 text-white"
        : "bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100 shadow-[0_2px_0] shadow-gray-200 dark:shadow-gray-800"} ${className}`} />
  );
}

function Keypad({ onDigit, onClear, onBack }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <Key key={n} onClick={() => onDigit(String(n))}>{n}</Key>)}
      <Key className="text-sm" onClick={onClear}>Clear</Key>
      <Key onClick={() => onDigit("0")}>0</Key>
      <Key className="text-sm" onClick={onBack} aria-label="Delete last digit">⌫</Key>
    </div>
  );
}

/** "13:45" as it is typed, with the untyped digits greyed. */
function TimeDisplay({ digits }) {
  const d = digits.padEnd(4, "·");
  const c = ch => ch === "·" ? <span className="text-gray-300 dark:text-gray-700">0</span> : ch;
  return <p className="text-4xl font-bold tabular-nums text-center text-gray-900 dark:text-white">{c(d[0])}{c(d[1])}:{c(d[2])}{c(d[3])}</p>;
}

/**
 * A time typed on the keypad: 1 3 4 5 is 13:45. It saves itself on the fourth
 * digit. A time later than now is taken as yesterday.
 */
function TimeEntry({ label, onTime, allowNow = false, now }) {
  const [digits, setDigits] = useState("");
  const type = d => {
    const next = typeTimeDigit(digits, d);
    if (next.length === 4) { setDigits(""); onTime(next); } else setDigits(next);
  };
  const nowHHMM = () => { const x = new Date(now); return `${String(x.getHours()).padStart(2, "0")}${String(x.getMinutes()).padStart(2, "0")}`; };
  return (
    <div className="space-y-2">
      <p className={TYPE_META}>{label} Type 1 3 4 5 for 13:45; a time later than now counts as yesterday.</p>
      <TimeDisplay digits={digits} />
      {allowNow && <Key className="w-full text-sm" onClick={() => onTime(nowHHMM())}>Now</Key>}
      <Keypad onDigit={type} onClear={() => setDigits("")} onBack={() => setDigits(d => d.slice(0, -1))} />
    </div>
  );
}

/** "26/11 13:45" as it is typed (DDMM then HHMM). */
function DateTimeDisplay({ digits }) {
  const d = digits.padEnd(8, "·");
  const c = ch => ch === "·" ? <span className="text-gray-300 dark:text-gray-700">0</span> : ch;
  return (
    <p className="text-3xl font-bold tabular-nums text-center text-gray-900 dark:text-white">
      {c(d[0])}{c(d[1])}<span className="text-gray-300 dark:text-gray-600">/</span>{c(d[2])}{c(d[3])}
      <span className="inline-block w-3" />
      {c(d[4])}{c(d[5])}<span className="text-gray-300 dark:text-gray-600">:</span>{c(d[6])}{c(d[7])}
    </p>
  );
}

/**
 * Date then time on the same keypad as gestation and clock times. 2 6 1 1 1 3 4 5
 * is 26 Nov at 13:45 (this year, or last year if that would still be in the future).
 */
function DateTimeEntry({ label, onWhen, allowNow = false, now }) {
  const [digits, setDigits] = useState("");
  const commit = d => {
    const iso = dateTimeDigitsToISO(d, now);
    if (!iso) return false;
    onWhen(d.slice(4), daysAgoOf(iso, now) ?? 0);
    return true;
  };
  const type = x => {
    const next = typeDateTimeDigit(digits, x);
    if (next.length === 8) {
      if (commit(next)) setDigits("");
      else setDigits(next);
    } else setDigits(next);
  };
  const nowHHMM = () => { const x = new Date(now); return `${String(x.getHours()).padStart(2, "0")}${String(x.getMinutes()).padStart(2, "0")}`; };
  return (
    <div className="space-y-2">
      <p className={TYPE_META}>{label} Type 2 6 1 1 1 3 4 5 for 26 Nov at 13:45.</p>
      <DateTimeDisplay digits={digits} />
      {allowNow && <Key className="w-full text-sm" onClick={() => onWhen(nowHHMM(), 0)}>Now</Key>}
      <Keypad onDigit={type} onClear={() => setDigits("")} onBack={() => setDigits(d => d.slice(0, -1))} />
    </div>
  );
}

/**
 * Every admission: one card per woman, tap-only, in the order handover is said.
 * Each "Next bed" puts her on the board at once, so nothing is lost if the
 * phone locks; gaps show on the board as "Add details", and the rest is added
 * later from her Edit screen. With an IOL queue entry it admits that one woman,
 * pre-filled, and closes on save.
 */
export default function QuickHandover({ beds, iolEntry = null, onSave, onClose, onBackHandler = null }) {
  // Read fresh each render: a VE timed a minute ago must not read as yesterday
  // because the card has been open for a while.
  const now = Date.now();
  const [card, setCard] = useState(() => (iolEntry ? cardFromIOLEntry(iolEntry) : emptyCard()));
  const [step, setStep] = useState("bed");
  const [hist, setHist] = useState([]);
  const [veDil, setVeDil] = useState(null);     // dilation picked, waiting for its time
  const [timeFor, setTimeFor] = useState(null); // "iol" | "rom" | "oxy" while its keypad is open
  const [editingId, setEditingId] = useState(null);
  const [added, setAdded] = useState([]);       // [{ id, bed, card }] saved this handover
  const [confirmClose, setConfirmClose] = useState(false);
  const typed = useRef(null);
  const [phraseFlash, setPhraseFlash] = useState(null);
  const oxyMax = getUnitSettings().oxytocinMax;
  const riskBrowse = useSubPage();

  const patch = p => { setCard(c => ({ ...c, ...p })); setConfirmClose(false); };
  const patchIn = (key, p) => setCard(c => ({ ...c, [key]: { ...c[key], ...p } }));
  const syntoReady = c => c.contractions != null && (!c.oxy.on || (c.oxy.dose && c.oxy.hhmm));
  const done = (c, s) => s === "bed" ? !!c.bed : s === "parity" ? !!c.parity && prevBirthsReady(c.parity, c.prevBirths) : s === "gest" ? !!cardGestation(c)
    : s === "stage" ? !!c.stage : s === "onset" ? !!cardOnset(c) : s === "ve" ? c.noVE || c.ves.length > 0
    : s === "synto" ? syntoReady(c) : s === "extras" ? c.skipped.includes("extras") : true;
  const goTo = s => { setVeDil(null); setTimeFor(null); if (s !== step) { setHist(h => [...h, step]); setStep(s); } };
  const finishOnset = c => {
    setTimeFor(null);
    const next = { ...c, skipped: c.skipped.filter(x => x !== "onset") };
    setCard(next);
    advance(next, "onset");
  };
  const pickOnset = o => {
    const c = { ...card, ...onsetPatch(card, o), skipped: card.skipped.filter(x => x !== "onset") };
    setCard(c);
    setConfirmClose(false);
    if (o === "PPROM") setTimeFor(c.rom.hhmm ? null : "rom");
    else if (o === "Spontaneous") setTimeFor("spont");
    else if (o === "Induced") setTimeFor(null);
    else finishOnset(c);
  };
  // Move to the next question not yet answered or left for later.
  const advance = (c, from = step) => {
    const i = QUICK_STEPS.indexOf(from);
    const next = QUICK_STEPS.slice(i + 1).find(s => !done(c, s) && !c.skipped.includes(s));
    if (next) goTo(next);
  };
  const answer = (p, s = step) => {
    let c = { ...card, ...p, skipped: card.skipped.filter(x => x !== s) };
    if (s === "ve") c = withInferredStage(c, now);
    setCard(c); setConfirmClose(false); advance(c, s);
  };
  const leaveVEs = c => {
    const next = withInferredStage(c, now);
    setCard(next);
    setConfirmClose(false);
    advance(next, "ve");
  };
  const back = () => {
    setVeDil(null); setTimeFor(null);
    if (hist.length) { setStep(hist.at(-1)); setHist(h => h.slice(0, -1)); }
    else setStep(QUICK_STEPS[Math.max(0, QUICK_STEPS.indexOf(step) - 1)]);
  };
  const later = () => { const c = { ...card, skipped: [...new Set([...card.skipped, step])] }; setCard(c); advance(c); };

  // Beds on the board are taken, except the one being corrected.
  const editingBed = editingId ? beds[editingId]?.bedNumber : null;
  const taken = new Set(Object.values(beds).map(b => norm(b.bedNumber)).filter(n => n !== norm(editingBed)));
  const missing = cardMissing(card);
  const blocker = cardBlocker(card);
  const reset = () => { setCard(emptyCard()); setStep("bed"); setHist([]); setVeDil(null); setTimeFor(null); setEditingId(null); setConfirmClose(false); };

  const applyAdmitPhrase = text => {
    const ctx = { flags: card.flags, epidural: card.epidural, rom: card.rom };
    const { actions, remainder } = parseAdmitPhrase(text, ctx);
    if (!actions.length) return false;
    const { card: next, timeFor: tf, veDil: vd } = applyPhraseToCard(card, actions, now);
    setCard(next);
    setConfirmClose(false);
    const summary = phraseActionSummary(actions);
    setPhraseFlash(remainder ? `Filled: ${summary}. Left over: ${remainder}` : `Filled: ${summary}. Check the chips above.`);
    if (tf) setTimeFor(tf);
    if (vd != null) { setVeDil(vd); goTo("ve"); }
    else {
      const open = QUICK_STEPS.find(s => !done(next, s) && !next.skipped.includes(s));
      goTo(open ?? QUICK_STEPS.at(-1));
    }
    return true;
  };

  const ensureLscsFlag = (flags, mode) => (
    mode?.endsWith("CS") && !flags.includes("Previous LSCS") ? [...flags, "Previous LSCS"] : flags
  );
  const setPrevBirth = (i, mode) => {
    const n = prevBirthsNeeded(card.parity);
    const births = Array.from({ length: n }, (_, k) => card.prevBirths?.[k] ?? null);
    births[i] = births[i] === mode ? null : mode;
    const next = { prevBirths: births, flags: ensureLscsFlag(card.flags, births[i]) };
    if (prevBirthsReady(card.parity, births)) answer({ ...next, parity: card.parity }, "parity");
    else patch(next);
  };

  const applyAdmitCmd = hit => {
    if (hit.id === "epidural") patch({ epidural: true });
    else if (hit.id === "no-epidural") patch({ epidural: false });
    else if (hit.id === "membranes-intact") {
      if (card.onset === "PPROM") patch({ onset: null, rom: { on: false, type: "SROM", liquor: "Clear", hhmm: null } });
      else patch({ rom: { on: false, type: "SROM", liquor: "Clear", hhmm: null } });
    } else if (hit.id === "srom") {
      patch({ rom: { ...card.rom, on: true, type: "SROM" } });
      if (!card.rom.hhmm && card.onset !== "PPROM") setTimeFor("rom");
    } else if (hit.id === "arom") {
      patch({ rom: { ...card.rom, on: true, type: "AROM" } });
      if (!card.rom.hhmm && card.onset !== "PPROM") setTimeFor("rom");
    } else if (hit.liquor) {
      patch({ rom: { ...card.rom, on: true, type: card.rom.type || "SROM", liquor: hit.liquor } });
      if (!card.rom.hhmm && card.onset !== "PPROM") setTimeFor("rom");
    }
  };
  const romTimeOnOnset = step === "onset" && (timeFor === "rom" || (card.onset === "PPROM" && !card.rom.hhmm));
  const showRomTimePad = card.rom.on && !card.rom.hhmm && !romTimeOnOnset;

  const save = () => {
    if (blocker) return;
    const flags = (card.flags ?? []).filter(f => !isAdmitPhraseText(f));
    const bed = recoverBedIfPhraseMistake(bedFromCard({ ...card, flags }, Date.now(), editingId), Date.now());
    onSave(bed, !!editingId);
    if (iolEntry) return; // The queue admit closes the sheet itself.
    setAdded(list => [...list.filter(a => a.id !== bed.id), { id: bed.id, bed: bed.bedNumber, card }]);
    reset();
  };
  const reopen = a => {
    if (card.bed) { setConfirmClose("busy"); return; }
    if (!beds[a.id]) return; // removed from the board since
    setCard(a.card); setEditingId(a.id); setStep("bed"); setHist([]);
  };
  const close = () => (card.bed && !confirmClose ? setConfirmClose(true) : onClose());
  // The phone's back gesture asks the same question as the close button, so a
  // half-filled card is never thrown away by a stray swipe.
  useEffect(() => {
    if (!onBackHandler) return;
    onBackHandler(() => (card.bed ? setConfirmClose(c => c || true) : onClose()));
    return () => onBackHandler(null);
  });

  useEffect(() => {
    if (!phraseFlash) return;
    const t = setTimeout(() => setPhraseFlash(null), 6000);
    return () => clearTimeout(t);
  }, [phraseFlash]);

  // ── The current question ─────────────────────────────────────────────
  const head = (title, canSkip = true, right = null) => (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button type="button" onClick={back} disabled={step === "bed" && !hist.length} aria-label="Back to the previous question"
          className="shrink-0 min-h-9 px-3 rounded-full border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-sm font-semibold text-gray-700 dark:text-gray-200 disabled:opacity-30">‹ Back</button>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white truncate">{title}</h3>
      </div>
      {right ?? (canSkip && <button type="button" onClick={later} className="shrink-0 min-h-9 px-2 text-sm font-semibold text-gray-500 dark:text-gray-400 underline underline-offset-4">Later</button>)}
    </div>
  );

  let question;
  if (step === "bed") {
    question = (
      <>
        {head("Bed", false)}
        <div className="grid grid-cols-4 gap-2">
          {Array.from({ length: 16 }, (_, i) => String(i + 1)).map(n => (
            <Key key={n} on={card.bed === n} disabled={taken.has(n)} aria-label={taken.has(n) ? `Bed ${n}, on the board` : `Bed ${n}`}
              onClick={() => answer({ bed: n })}>{n}</Key>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ROOMS.map(r => <Chip key={r} small on={card.bed === r} disabled={taken.has(norm(r))} onClick={() => answer({ bed: r })}>{r}</Chip>)}
        </div>
        <form className="flex gap-2" onSubmit={e => {
          e.preventDefault();
          const v = typed.current?.value.trim();
          if (v && !taken.has(norm(v))) { answer({ bed: v }); typed.current.value = ""; }
        }}>
          <input ref={typed} maxLength={12} placeholder="Or type a bed or room" aria-label="Type a bed or room"
            className="flex-1 min-w-0 h-11 px-3 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-sm text-gray-900 dark:text-white" />
          <button type="submit" className={`${BTN} ${BTN_SECONDARY} !min-h-11`}>Use</button>
        </form>
        <p className={`${TYPE_META} text-center`}>Risks and a full handover line are on <span className="font-semibold text-gray-700 dark:text-gray-300">Extras</span> at the end.</p>
      </>
    );
  } else if (step === "parity") {
    const nBirths = prevBirthsNeeded(card.parity);
    const births = Array.from({ length: nBirths }, (_, i) => card.prevBirths?.[i] ?? null);
    question = (
      <>
        {head("Parity", nBirths === 0)}
        <div className="grid grid-cols-5 gap-2">
          {PARITY.map(([v, l]) => (
            <Key key={v} on={card.parity === v} onClick={() => {
              if (v === "Para 0") answer({ parity: v, prevBirths: [] });
              else patch({ parity: v, prevBirths: [] });
            }}>{l}</Key>
          ))}
        </div>
        {nBirths > 0 && (
          <div className="space-y-2.5 pt-1">
            <p className={TYPE_META}>How did she deliver previously? (oldest first)</p>
            {births.map((_, i) => (
              <div key={i} className="space-y-1">
                <span className={`${TYPE_META} font-semibold`}>{BIRTH_ORD[i] ?? `${i + 1}th`} birth</span>
                <div className="grid grid-cols-2 gap-2">
                  {BIRTH_MODES.map(m => (
                    <Key key={m} className="text-sm min-h-10" on={births[i] === m} onClick={() => setPrevBirth(i, m)}>{BIRTH_LABEL[m]}</Key>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    );
  } else if (step === "gest") {
    const d = card.gestDigits.padEnd(3, "·");
    const c = ch => ch === "·" ? <span className="text-gray-300 dark:text-gray-700">0</span> : ch;
    const typeG = x => {
      const next = card.gestDigits + x;
      const g = { ...card, gestDigits: next };
      // Only digits that can still make 22+0 to 43+0 are kept.
      if (next.length > 3 || (next.length === 1 && !"234".includes(next)) || (next.length >= 2 && (+next.slice(0, 2) < 22 || +next.slice(0, 2) > 43))
        || (next.length === 3 && (+next[2] > 6 || (next.startsWith("43") && next[2] !== "0")))) return;
      if (next.length === 3) answer({ gestDigits: next }); else setCard(g);
    };
    question = (
      <>
        {head("Gestation")}
        <p className="text-4xl font-bold tabular-nums text-center text-gray-900 dark:text-white">{c(d[0])}{c(d[1])}+{c(d[2])}</p>
        <p className={`${TYPE_META} text-center`}>Type 3 9 4 for 39+4. Moves on after the third digit.</p>
        <Keypad onDigit={typeG} onClear={() => patch({ gestDigits: "" })} onBack={() => patch({ gestDigits: card.gestDigits.slice(0, -1) })} />
      </>
    );
  } else if (step === "synto") {
    const timeLineOxy = () => {
      if (timeFor === "oxy") {
        return <TimeEntry label="When oxytocin started." allowNow now={now}
          onTime={t => { patchIn("oxy", { hhmm: t }); setTimeFor(null); }} />;
      }
      return (
        <button type="button" onClick={() => setTimeFor("oxy")}
          className={`w-full min-h-10 px-3 rounded-lg border text-left text-sm ${!card.oxy.hhmm ? "border-red-300 dark:border-red-900 text-red-700 dark:text-red-400" : "border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300"}`}>
          <b>Started:</b> {card.oxy.hhmm ? hmText(card.oxy.hhmm, now) : "needed, tap to type"}
        </button>
      );
    };
    question = (
      <>
        {head("Oxytocin")}
        <div className="grid grid-cols-2 gap-2">
          <Key className="text-sm" on={!card.oxy.on} onClick={() => patch({ oxy: { on: false, dose: null, hhmm: null } })}>No synto</Key>
          <Key className="text-sm" on={card.oxy.on} onClick={() => patchIn("oxy", { on: true })}>On synto</Key>
        </div>
        {card.oxy.on && (
          <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-800 p-2.5">
            <Label tight hint="mU/min now">Dose</Label>
            {timeFor !== "oxy" && (
              <div className="grid grid-cols-10 gap-1">
                {Array.from({ length: oxyMax }, (_, i) => i + 1).map(n => (
                  <Chip key={n} small className="!px-0" aria-label={`${n} mU/min`} on={card.oxy.dose === n}
                    onClick={() => { patchIn("oxy", { dose: n }); if (!card.oxy.hhmm) setTimeFor("oxy"); }}>{n}</Chip>
                ))}
              </div>
            )}
            {timeFor === "oxy" && card.oxy.dose && <p className="text-sm font-semibold text-gray-900 dark:text-white">{card.oxy.dose} mU/min</p>}
            {timeLineOxy()}
          </div>
        )}
        <div>
          <Label tight hint="NG229 · for CTG and hyperstimulation">Contractions in 10 min</Label>
          <ChipRow small options={[1, 2, 3, 4, 5, 6, 7, 8]} value={card.contractions} onChange={n => {
            const c = { ...card, contractions: n, skipped: card.skipped.filter(x => x !== "synto") };
            setCard(c);
            if (syntoReady(c)) advance(c, "synto");
          }} />
        </div>
      </>
    );
  } else if (step === "stage") {
    question = timeFor === "push" ? (
      <>
        {head("Pushing since when?", false, <span />)}
        <TimeEntry label="When active pushing started." allowNow now={now} onTime={t => { setTimeFor(null); answer({ pushHHMM: t }); }} />
      </>
    ) : (
      <>
        {head("Phase of labour", card.ves.length > 0)}
        {(() => {
          const inf = inferStageFromVEs(card, now);
          const latest = cardVEs(card, now).at(-1);
          const secondOk = secondStageUnlockedCard(card, now);
          return (
            <>
              {inf && latest ? (
                <p className={`${TYPE_META} -mt-1`}>Latest VE {latest.dil} cm → {STAGE_BTN[inf]}. Change if she is pushing or still latent.</p>
              ) : null}
              {!secondOk && (
                <p className={`${TYPE_META} -mt-1`}>Passive 2nd and Pushing need a <b>10 cm</b> VE{latest ? ` (latest ${latest.dil} cm)` : card.noVE ? " (none logged)" : ""}.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                {STAGE_PICK.map(s => {
                  const secondPick = s === "Passive second stage" || s === PUSHING;
                  const disabled = secondPick && !secondOk;
                  return (
                    <Key key={s} on={card.stage === s} disabled={disabled} onClick={() => {
                      if (disabled) return;
                      // Pushing asks for its start time first: the alerts run from it.
                      if (s === PUSHING && !card.pushHHMM) { patch({ stage: s }); setTimeFor("push"); }
                      else answer({ stage: s });
                    }}>{STAGE_BTN[s]}</Key>
                  );
                })}
              </div>
            </>
          );
        })()}
        {card.stage === PUSHING && (
          <button type="button" onClick={() => setTimeFor("push")}
            className={`w-full min-h-10 px-3 rounded-lg border text-left text-sm ${card.pushHHMM ? "border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300" : "border-red-300 dark:border-red-900 text-red-700 dark:text-red-400"}`}>
            <b>Pushing since:</b> {card.pushHHMM ? hmText(card.pushHHMM, now) : "needed, tap to type"}
          </button>
        )}
      </>
    );
  } else if (step === "extras") {
    question = (
      <>
        {head("Extras", false, (
          <button type="button" onClick={later} className="shrink-0 min-h-9 px-3 rounded-full border border-gray-200 dark:border-gray-800 text-sm font-semibold text-gray-600 dark:text-gray-300">
            Skip
          </button>
        ))}
        {card.bed ? (
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-gradient-to-b from-gray-50 to-white dark:from-gray-900/80 dark:to-gray-950 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200/80 dark:border-gray-800">
              <p className="text-sm font-semibold text-gray-900 dark:text-white">Type or pick</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                One line can fill parity, gestation, VE, synto, epidural and risks. Tap <span className="font-semibold">Go</span> on the keyboard.
              </p>
            </div>
            <div className="p-4">
              <RiskQuickAdd compact admitWizard values={card.flags} onChange={flags => patch({ flags })} backLabel="Admit"
                onBrowse={() => riskBrowse.open("risks")} flash={phraseFlash}
                admit={{ epidural: card.epidural, rom: card.rom, onCommand: applyAdmitCmd, onPhrase: applyAdmitPhrase }} />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 px-4 py-8 text-center">
            <p className={`${TYPE_META}`}>Choose a <button type="button" onClick={() => goTo("bed")} className="font-semibold text-claude-700 dark:text-claude-400 underline underline-offset-2">bed</button> first, then return here.</p>
          </div>
        )}
        <Key className="w-full text-sm font-semibold" onClick={() => answer({ skipped: [...new Set([...card.skipped, "extras"])] }, "extras")}>Continue</Key>
      </>
    );
  } else if (step === "onset") {
    const current = cardOnset(card);
    if (timeFor === "rom") {
      question = (
        <>
          {head("PPROM: when did waters go?", false, <span />)}
          <DateTimeEntry label="Date and time membranes ruptured (required)." allowNow now={now}
            onWhen={(hhmm, daysAgo) => finishOnset({ ...card, rom: { ...card.rom, hhmm, daysAgo } })} />
        </>
      );
    } else if (timeFor === "spont") {
      question = (
        <>
          {head("When did labour start?", false, <button type="button" onClick={() => finishOnset(card)} className="shrink-0 min-h-9 px-2 text-sm font-semibold text-gray-500 dark:text-gray-400 underline underline-offset-4">Skip</button>)}
          <TimeEntry label="If handed over, type the time labour started." allowNow now={now}
            onTime={hhmm => finishOnset({ ...card, spontHHMM: hhmm })} />
        </>
      );
    } else {
      question = (
        <>
          {head("Onset of labour")}
          <div className="grid grid-cols-3 gap-2">
            {ONSETS.map(o => <Key key={o} on={current === o} onClick={() => pickOnset(o)}>{ONSET_BTN[o]}</Key>)}
          </div>
          {card.iol.on && (
            <div className="space-y-2 rounded-xl border border-gray-200 dark:border-gray-800 p-2.5">
              <Label tight>Induction method</Label>
              <div className="flex flex-wrap gap-1.5">
                {IND_METHODS.map(m => <Chip key={m} small on={card.iol.method === m} onClick={() => patchIn("iol", { method: card.iol.method === m ? null : m })}>{m}</Chip>)}
              </div>
              {timeFor === "iol" ? (
                <TimeEntry label="When induction started." allowNow now={now}
                  onTime={hhmm => { patchIn("iol", { hhmm }); setTimeFor(null); }} />
              ) : (
                <button type="button" onClick={() => setTimeFor("iol")}
                  className={`w-full min-h-10 px-3 rounded-lg border text-left text-sm ${card.iol.hhmm ? "border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300" : "border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300"}`}>
                  <b>IOL started:</b> {card.iol.hhmm ? hmText(card.iol.hhmm, now) : "optional, tap to type"}
                </button>
              )}
              <Key className="w-full text-sm" onClick={() => finishOnset(card)}>Continue</Key>
            </div>
          )}
          {card.onset === "PPROM" && card.rom.hhmm && (
            <button type="button" onClick={() => setTimeFor("rom")}
              className="w-full min-h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-800 text-left text-sm text-gray-700 dark:text-gray-300">
              <b>Membranes ruptured:</b> {clock(hhmmToISO(card.rom.hhmm, now, card.rom.daysAgo ?? null), now)} · tap to change
            </button>
          )}
          {card.onset === "Spontaneous" && card.spontHHMM && (
            <button type="button" onClick={() => setTimeFor("spont")}
              className="w-full min-h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-800 text-left text-sm text-gray-700 dark:text-gray-300">
              <b>Labour since:</b> {hmText(card.spontHHMM, now)} · tap to change
            </button>
          )}
        </>
      );
    }
  } else if (step === "ve") {
    const list = cardVEs(card, now);
    const rows = list.length > 0 && (
      <div className="space-y-1.5">
        {list.map((v, i) => (
          <div key={v.hhmm} className="flex items-center justify-between gap-2 rounded-lg bg-gray-100 dark:bg-gray-900 px-3 py-2">
            <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-white">{v.dil} cm at {clock(v.iso, now)}{i === list.length - 1 ? " · latest" : ""}</span>
            <button type="button" onClick={() => patch({ ves: card.ves.filter(x => x.hhmm !== v.hhmm) })}
              className="min-h-10 px-2 text-xs font-semibold text-red-600 dark:text-red-400">Remove</button>
          </div>
        ))}
      </div>
    );
    const warn = vesGoDown(card, now) && (
      <p className="rounded-lg px-3 py-2 text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300">Check: dilation is lower than an earlier VE.</p>
    );
    if (veDil != null) {
      question = (
        <>
          {head(`${veDil} cm: what time?`, false, <span />)}
          {rows}
          <TimeEntry label="Time of this VE." allowNow now={now} onTime={hhmm => {
            // Stays on this page, so the next VE heard can be added in any order.
            // A second VE at the same time replaces the first (a correction).
            setCard(c => withInferredStage({ ...c, noVE: false, ves: [...c.ves.filter(v => v.hhmm !== hhmm), { dil: veDil, hhmm }], skipped: c.skipped.filter(x => x !== "ve") }, now));
            setVeDil(null);
          }} />
        </>
      );
    } else {
      question = (
        <>
          {head(list.length ? "Add another VE" : "VEs", !list.length)}
          {rows}{warn}
          <p className={TYPE_META}>Add them in any order. The times put them in order.</p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <Key key={n} onClick={() => setVeDil(n)}>{n}</Key>)}
          </div>
          {list.length
            ? <Key className="w-full text-sm" onClick={() => leaveVEs(card)}>Done with VEs</Key>
            : <Key className="w-full text-sm" on={card.noVE} onClick={() => answer({ noVE: true, ves: [] })}>No VE yet</Key>}
        </>
      );
    }
  }

  // ── Summary chips: what has been entered; tap one to go back to it ────
  const latest = cardVEs(card, now).at(-1);
  const chipText = {
    bed: card.bed ? `Bed ${card.bed}` : null,
    parity: !card.parity ? null : (() => {
      const h = (card.prevBirths ?? []).filter(Boolean).map(b => BIRTH_SHORT[b] ?? b).join(", ");
      return h ? `${parityShort(card.parity)} (${h})` : parityShort(card.parity);
    })(),
    gest: cardGestation(card),
    stage: !card.stage ? null : card.stage === PUSHING && card.pushHHMM ? `Pushing ${hmText(card.pushHHMM, now)}` : STAGE_BTN[card.stage],
    onset: !cardOnset(card) ? null : cardOnset(card) === "Induced"
      ? `${ONSET_BTN.Induced}${card.iol.method ? ` ${card.iol.method}` : ""}`
      : cardOnset(card) === "PPROM" && card.rom.hhmm
        ? `PPROM ${clock(hhmmToISO(card.rom.hhmm, now, card.rom.daysAgo ?? null), now)}`
        : cardOnset(card) === "Spontaneous" && card.spontHHMM
          ? `Spont ${hmText(card.spontHHMM, now)}`
          : ONSET_BTN[cardOnset(card)],
    ve: card.noVE ? "No VE yet" : latest ? `${latest.dil} cm ${clock(latest.iso, now)}${card.ves.length > 1 ? ` (+${card.ves.length - 1})` : ""}` : null,
    synto: syntoReady(card)
      ? `${card.oxy.on ? `Synto ${card.oxy.dose}` : "No synto"}${card.contractions != null ? ` · ${card.contractions}/10` : ""}`
      : null,
    extras: (() => {
      const bits = [];
      if (card.flags?.length) bits.push(`${card.flags.length} risk${card.flags.length === 1 ? "" : "s"}`);
      if (card.epidural) bits.push("Epidural");
      if (card.rom?.on) bits.push(card.rom.type === "AROM" ? "AROM" : "SROM");
      return bits.length ? bits.join(", ") : null;
    })(),
  };

  return (
    <Sheet dense open onClose={close} title={editingId ? `Correcting bed ${editingBed}` : iolEntry ? `Admit ${iolEntry.initials} from IOL queue` : "Admit"}
      sub={iolEntry ? "Pre-filled from the queue" : `${added.length} added · tap a step to jump back`}
      overlay={riskBrowse.page ? (
        <RisksPage backLabel="Admit" values={card.flags} onChange={flags => patch({ flags })}
          onClose={riskBrowse.close} closing={riskBrowse.closing} onClosed={riskBrowse.closed} />
      ) : null}
      footer={confirmClose ? (
        <div className="space-y-2">
          <p className={`${TYPE_META} text-center`}>{confirmClose === "busy" ? `Save or discard bed ${card.bed} first.` : `Bed ${card.bed} is not saved yet.`}</p>
          {blocker && <p className="text-sm font-semibold text-center text-red-600 dark:text-red-400">{blocker}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { reset(); if (confirmClose !== "busy") onClose(); }} className={`${BTN} ${BTN_SECONDARY}`}>Discard bed {card.bed}</button>
            <button type="button" disabled={!!blocker} onClick={() => { save(); if (confirmClose !== "busy") onClose(); }} className={`${BTN} ${BTN_PRIMARY}`}>{blocker ? "Cannot save yet" : `Save bed ${card.bed}`}</button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" onClick={close} className={`${BTN} ${BTN_SECONDARY}`}>Done</button>
          <button type="button" onClick={save} disabled={!!blocker} className={`${BTN} ${BTN_PRIMARY} flex-col !gap-0 min-h-[3.25rem]`}>
            <span className="text-base">{blocker ?? (editingId ? "Save correction" : iolEntry ? "Admit" : "Next bed")}</span>
            {!blocker && <span className="text-[11px] font-medium opacity-90">{missing.length ? `Saves with gaps: ${missing.join(", ")}` : `Saves bed ${card.bed}, complete`}</span>}
          </button>
        </div>
      )}>
      <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain py-1.5 -mx-5 px-5 scrollbar-hide">
        {QUICK_STEPS.map(s => {
          const v = chipText[s], later = card.skipped.includes(s) && !v;
          const on = step === s;
          return (
            <button key={s} type="button" onClick={() => goTo(s)} disabled={s !== "bed" && !card.bed}
              className={`shrink-0 min-h-9 px-3 rounded-full border text-xs font-semibold tabular-nums disabled:opacity-40 transition-colors ${on ? "border-claude-600 dark:border-claude-500 ring-2 ring-inset ring-claude-500" : ""} ${v
                ? "bg-gray-100 dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white max-w-[9.5rem] truncate"
                : later ? "bg-amber-50 dark:bg-amber-950/40 border-amber-200/60 dark:border-amber-900/60 text-amber-800 dark:text-amber-300"
                : "border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-950"}`}>
              {v ?? (later ? `${STEP_LABEL[s]} · later` : STEP_LABEL[s])}
            </button>
          );
        })}
      </div>
      <div className="h-[min(52dvh,28rem)] overflow-y-auto overscroll-contain flex flex-col">
        <div className="space-y-4 flex-1 pt-1">{question}</div>
      </div>
      {showRomTimePad && (
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-2.5 space-y-2">
          <DateTimeEntry label="Date and time membranes ruptured." allowNow now={now}
            onWhen={(hhmm, daysAgo) => { patchIn("rom", { hhmm, daysAgo }); setTimeFor(null); }} />
          <button type="button" onClick={() => setTimeFor(null)} className="text-sm font-semibold text-gray-500 underline underline-offset-4">Cancel</button>
        </div>
      )}
      {added.length > 0 && (
        <div className="space-y-1.5 pt-2">
          <Label tight hint="tap to correct">Added</Label>
          {[...added].reverse().map(a => {
            const b = beds[a.id];
            if (!b) return null;
            const gaps = cardMissing(a.card);
            return (
              <button key={a.id} type="button" onClick={() => reopen(a)}
                className="w-full text-left rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60 px-3 py-2 flex items-center gap-3">
                <span className="shrink-0 min-w-10 h-10 px-1.5 rounded-lg bg-claude-600 text-white font-bold grid place-items-center">{b.bedNumber}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-gray-900 dark:text-white truncate">{parityShort(b.parity)} · {b.gestation ?? "gest ?"} · {b.labourStage ? STAGE_BTN[b.labourStage] : "stage ?"}</span>
                  {gaps.length > 0 && <span className="block text-xs font-semibold text-amber-700 dark:text-amber-400">Add {gaps.join(", ")}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
