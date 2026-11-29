import { useMemo, useState } from "react";
import Sheet from "../ui/Sheet";
import { Label, WhenPicker } from "../ui/atoms";
import { BTN, BTN_PRIMARY, BTN_SECONDARY, INPUT, TYPE_META } from "../ui/styles";
import { resolveWhen } from "../utils/time";
import { computeAlerts } from "../utils/wardAlerts";
import { isDiabetic, obsProblem, recordObs, stampObs } from "../utils/bedModel";
import { tidy } from "../utils/triage";

// Which alerts belong to which field, so the box can colour itself from the
// engine's own thresholds (no numbers are repeated here).
const FIELD_ALERTS = {
  pulse: ["tachycardia"],
  bp: ["bp-severe", "bp-elevated", "bp-low"],
  temp: ["temp-38", "temp-375", "temp-low"],
  rr: ["rr-high", "rr-low"],
  bgl: ["bgl-low", "bgl-high"],
};
const FIELD_TONE = {
  urgent: "border-red-400 dark:border-red-700 bg-red-50 dark:bg-red-950/30",
  warning: "border-claude-400 dark:border-claude-700 bg-claude-50 dark:bg-claude-950/30",
};

// The last value sits beside the unit, not inside the box, so an empty box
// never looks as if a number has been typed.
function NumBox({ id, label, unit, value, onChange, decimal = false, tone, last }) {
  return (
    <label htmlFor={id} className="block">
      <span className="flex items-baseline justify-between mb-1">
        <span className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</span>
        <span className="text-[11px] text-gray-400">{unit}{last ? ` · last ${last}` : ""}</span>
      </span>
      <input id={id} type="text" inputMode={decimal ? "decimal" : "numeric"} autoComplete="off" value={value}
        onChange={e => onChange(e.target.value.replace(decimal ? /[^\d.]/g : /\D/g, "").slice(0, decimal ? 4 : 3))}
        className={`${INPUT} !h-11 text-lg font-semibold tabular-nums ${tone ? FIELD_TONE[tone] : ""}`} />
    </label>
  );
}

/** Quick obs: enter what you have, backdate if needed, see abnormal values at once. */
export default function ObsSheet({ bed, onSave, onClose }) {
  const obs = bed.observations ?? {};
  const [v, setV] = useState({ pulse: "", sys: "", dia: "", temp: "", rr: "", bgl: "" });
  const [when, setWhen] = useState({ minsAgo: 0 });
  const iso = resolveWhen(when);
  const set = k => x => setV(p => ({ ...p, [k]: x }));
  const entries = {
    pulse: v.pulse, temp: v.temp, rr: v.rr,
    ...(v.sys && v.dia ? { bp: [v.sys, v.dia] } : {}),
    ...(isDiabetic(bed) ? { bgl: v.bgl } : {}),
  };
  const any = Object.values(entries).some(x => Array.isArray(x) ? x.every(Boolean) : !!x);
  const bpHalf = (v.sys && !v.dia) || (!v.sys && v.dia);
  const problem = Object.entries(entries).map(([k, x]) => obsProblem(k, x)).find(Boolean) ?? null;

  // Preview the alerts these values would raise.
  const preview = useMemo(() => {
    if (!any || !iso || problem) return [];
    const next = { ...bed, ...recordObs(bed, iso, entries) };
    const ids = new Set(Object.values(FIELD_ALERTS).flat());
    return computeAlerts(next).filter(a => ids.has(a.id));
  }, [v, iso]); // eslint-disable-line react-hooks/exhaustive-deps
  // "All normal" marks the obs as checked; an older abnormal number still
  // shows until a new number replaces it, so say so rather than hide it.
  const stale = useMemo(() => {
    const ids = new Set(Object.values(FIELD_ALERTS).flat());
    return computeAlerts(bed).filter(a => ids.has(a.id));
  }, [bed]);
  const toneOf = field => {
    const hit = preview.filter(a => FIELD_ALERTS[field].includes(a.id));
    return hit.some(a => a.severity === "urgent") ? "urgent" : hit.length ? "warning" : null;
  };

  return (
    <Sheet open dense onClose={onClose} title={`Obs · Bed ${bed.bedNumber}`} sub="Enter what you have. Values stay until a newer one replaces them."
      footer={
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" disabled={!iso} onClick={() => iso && onSave(stampObs(bed, iso), "Obs all normal")}
            className={`${BTN} ${BTN_SECONDARY} whitespace-nowrap`}>All normal</button>
          <button type="button" disabled={!iso || !any || bpHalf || !!problem} onClick={() => onSave(recordObs(bed, iso, entries), "Obs recorded")}
            className={`${BTN} ${BTN_PRIMARY} min-h-[3.25rem] text-base`}>{problem ? "Check values" : bpHalf ? "Add both BP numbers" : "Save obs"}</button>
        </div>
      }>
      <div className="grid grid-cols-2 gap-3">
        <NumBox id="obs-pulse" label="Pulse" unit="bpm" value={v.pulse} onChange={set("pulse")} tone={toneOf("pulse")} last={obs.pulseValue} />
        <NumBox id="obs-temp" label="Temp" unit="°C" decimal value={v.temp} onChange={set("temp")} tone={toneOf("temp")} last={obs.tempValue} />
        <div className="col-span-2 grid grid-cols-2 gap-3">
          <NumBox id="obs-sys" label="BP systolic" unit="mmHg" value={v.sys} onChange={set("sys")} tone={toneOf("bp")} last={obs.bpSystolic} />
          <NumBox id="obs-dia" label="Diastolic" unit="mmHg" value={v.dia} onChange={set("dia")} tone={toneOf("bp")} last={obs.bpDiastolic} />
        </div>
        <NumBox id="obs-rr" label="Resp rate" unit="/min" value={v.rr} onChange={set("rr")} tone={toneOf("rr")} last={obs.rrValue} />
        {isDiabetic(bed) && <NumBox id="obs-bgl" label="Glucose" unit="mmol/L" decimal value={v.bgl} onChange={set("bgl")} tone={toneOf("bgl")} last={obs.bglValue} />}
      </div>
      {stale.length > 0 && !any && (
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Still showing from an earlier reading: <b>{stale.map(a => tidy(a.title)).join("; ")}</b>. "All normal" will not clear it; type the new number to replace it.
        </p>
      )}
      {problem && <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">{problem}</p>}
      {preview.length > 0 && (
        <div className="space-y-1">
          {preview.map(a => <p key={a.id} className={`text-sm font-semibold ${a.severity === "urgent" ? "text-red-600 dark:text-red-400" : "text-claude-700 dark:text-claude-400"}`}>{tidy(a.title)}</p>)}
        </div>
      )}
      <WhenPicker tight label="Taken" value={when} onChange={setWhen} presets={[0, 15, 30, 60]} />
      <div>
        <Label tight>Schedule</Label>
        <p className={TYPE_META}>Pulse hourly; BP, temperature and respiratory rate 4-hourly (BP hourly if hypertensive){isDiabetic(bed) ? "; glucose hourly. All normal marks the glucose check as done too" : ""}. NICE NG235 1.8.19, NG133 1.7.3{isDiabetic(bed) ? ", NG3 1.4.10" : ""}.</p>
      </div>
    </Sheet>
  );
}
