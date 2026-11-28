import { useState } from "react";
import Sheet from "../ui/Sheet";
import { Label } from "../ui/atoms";
import { ALERT_BOX, BTN, BTN_SECONDARY, SEV_TEXT, TYPE_META } from "../ui/styles";
import { IconChevron, IconInfo, IconX } from "../ui/icons";
import { shouldTryPhraseParse } from "../utils/admitPhraseParse";
import { fmtAge, clock } from "../utils/time";
import {
  ACTION_ALERTS, DECLINABLE, STILL_HERE, STAGES, STAGE_SHORT, capitalise, currentOxytocin, fixLabel, lastCTG, lastVE, obsStatus, obsTracked,
  parityWithHistory, riskShort, stageLabel, canIgnore, suggestedStage, secondStageUnlocked, isKnownRiskFlag,
} from "../utils/bedModel";
import { shortLabel, tidy } from "../utils/triage";
import { useRules } from "../ui/rulesContext";
import { RULE_FOR_ALERT } from "../data/ruleCatalogue";

/**
 * Alerts, most urgent first. With `limit`, only the first few are shown in
 * full when the sheet opens; the rest are named on one line that expands, so
 * nothing is hidden without a trace.
 */
export function AlertList({ alerts, ignored = [], onFix, limit = null, compact = false }) {
  const { openRule } = useRules();
  const [expanded, setExpanded] = useState(false);
  const [showIgnored, setShowIgnored] = useState(false);
  // Tap an alert to read its details (with this woman's numbers); the top
  // unreviewed one starts open.
  const [openId, setOpenId] = useState(() => alerts.find(a => !a.reviewed)?.id ?? null);
  if (!alerts.length && !ignored.length) return null;
  const collapsed = limit != null && !expanded && alerts.length > limit + 1;
  const visible = collapsed ? alerts.slice(0, limit) : alerts;
  const rest = alerts.slice(limit ?? alerts.length);
  const restUrgent = rest.filter(a => a.severity === "urgent").length;
  return (
    <div className="space-y-1.5">
      {visible.map(a => {
        const fix = a.reviewed ? null : fixLabel(a.id);
        return (
          <div key={a.id} className={`rounded-xl border px-3 ${compact ? "py-2" : "py-2.5"} flex items-center gap-2.5 ${ALERT_BOX[a.severity]} ${openId === a.id && a.body ? "flex-wrap justify-end" : ""}`}>
            {/* Open: the text takes the full width and the actions sit underneath,
                so long advice is not squeezed into a thin column beside them. */}
            <div className={`flex-1 min-w-0 ${openId === a.id && a.body ? "basis-full" : ""}`}>
              <button type="button" onClick={() => setOpenId(o => (o === a.id ? null : a.id))} aria-expanded={openId === a.id}
                className="w-full py-2 -my-2 text-left flex items-start gap-1 active:opacity-70">
                <span className={`flex-1 text-sm font-semibold leading-snug ${SEV_TEXT[a.severity]}`}>{tidy(a.title)}</span>
                {a.body && <span aria-hidden="true" className={`shrink-0 text-xs mt-0.5 text-gray-400 transition-transform ${openId === a.id ? "rotate-90" : ""}`}>›</span>}
              </button>
              {openId === a.id && a.body && <p className="text-xs leading-snug text-gray-700 dark:text-gray-300 mt-1">{tidy(a.body)}</p>}
              {a.reviewed && (
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mt-0.5">
                  Reviewed {clock(a.reviewed.at)}{a.reviewed.by ? ` by ${a.reviewed.by}` : ""} · returns {clock(a.reviewed.until)} if still present
                </p>
              )}
              {compact ? null : openRule && RULE_FOR_ALERT[a.id] ? (
                <button type="button" onClick={() => openRule(a.id)} aria-label={`Source for this alert: ${a.citation}`}
                  className="text-left text-[11px] font-semibold text-claude-700 dark:text-claude-400 mt-0.5 underline decoration-dotted underline-offset-2 active:opacity-70">
                  {a.citation}
                </button>
              ) : (
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 mt-0.5">{a.citation}</p>
              )}
            </div>
            {compact && openRule && RULE_FOR_ALERT[a.id] && (
              <button type="button" onClick={() => openRule(a.id)} aria-label={`Why: ${a.citation}`}
                className="shrink-0 w-10 h-10 -my-1 -mr-1 rounded-full flex items-center justify-center text-gray-500 dark:text-gray-400 active:scale-95">
                <IconInfo className="w-4 h-4" />
              </button>
            )}
            {fix && onFix && (
              <div className="shrink-0 flex flex-col gap-1">
                <button type="button" onClick={() => onFix(a.id)}
                  className={`min-h-9 px-3 rounded-lg border text-xs font-bold active:scale-95 ${ACTION_ALERTS[a.id] && a.severity === "urgent" ? "bg-red-600 border-red-600 text-white" : "bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-200"}`}>
                  {fix}
                </button>
                {(DECLINABLE.has(a.id) || a.id === STILL_HERE) && (
                  <button type="button" onClick={() => onFix(a.id, "decline")}
                    className="min-h-8 px-3 rounded-lg border bg-white dark:bg-gray-950 border-gray-200 dark:border-gray-800 text-xs font-semibold text-gray-500 dark:text-gray-400 active:scale-95">
                    {a.id === STILL_HERE ? "Not here" : "Not given"}
                  </button>
                )}
              </div>
            )}
            {onFix && canIgnore(a) && (
              <button type="button" onClick={() => onFix(a.id, "ignore")} aria-label={`Ignore: ${tidy(a.title)}`}
                className="shrink-0 w-10 h-10 -my-1 -mr-1 rounded-full flex items-center justify-center text-gray-500 dark:text-gray-400 active:scale-95">
                <IconX className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      })}
      {ignored.length > 0 && (
        <div className="px-1">
          <button type="button" onClick={() => setShowIgnored(v => !v)} aria-expanded={showIgnored}
            className="min-h-10 text-xs font-semibold text-gray-500 dark:text-gray-400 underline underline-offset-4">
            {ignored.length} ignored
          </button>
          {showIgnored && ignored.map(a => (
            <div key={a.id} className="flex items-center gap-2 py-1">
              <span className="flex-1 min-w-0 text-xs text-gray-600 dark:text-gray-300">{tidy(a.title)}</span>
              <button type="button" onClick={() => onFix(a.id, "unignore")}
                className="shrink-0 min-h-10 px-2 text-xs font-semibold text-claude-700 dark:text-claude-400">Bring back</button>
            </div>
          ))}
        </div>
      )}
      {collapsed && (
        <button type="button" onClick={() => setExpanded(true)} aria-expanded="false"
          className="w-full min-h-10 px-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60 flex items-center gap-2 text-left">
          <span className={`shrink-0 text-xs font-bold ${restUrgent ? "text-red-600 dark:text-red-400" : "text-gray-700 dark:text-gray-300"}`}>
            +{rest.length} more{restUrgent ? ` (${restUrgent} urgent)` : ""}
          </span>
          <span className="flex-1 min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">{rest.map(shortLabel).join(" · ")}</span>
          <IconChevron className="w-3.5 h-3.5 shrink-0 rotate-90 text-gray-500" />
        </button>
      )}
      {limit != null && expanded && alerts.length > limit + 1 && (
        <button type="button" onClick={() => setExpanded(false)} aria-expanded="true"
          className="w-full min-h-9 text-xs font-semibold text-claude-700 dark:text-claude-400">Show fewer</button>
      )}
    </div>
  );
}


// Tile tone from the alerts that concern it: red needs you, amber is due.
const TONE = {
  red: "bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-900 text-red-700 dark:text-red-300",
  amber: "bg-claude-50 dark:bg-claude-950/40 border-claude-300 dark:border-claude-800 text-claude-800 dark:text-claude-300",
  ok: "bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-800 text-gray-900 dark:text-gray-100",
};
const TILE_ALERTS = {
  ve: { red: ["ve-overdue", "ve-never", "slow-progress", "oxytocin-poor-progress"], amber: ["ve-due", "arm-reassess", "active-phase-limit"] },
  ctg: { red: ["ctg-pathological", "ctg-suspicious-overdue", "oxytocin-stop-pathological"], amber: ["ctg-suspicious", "ctg-review-due", "ctg-not-documented"] },
  obs: { red: ["bp-severe", "bp-low", "temp-38", "rr-low", "bgl-low", "bgl-high", "bgl-due", "bgl-never"], amber: ["tachycardia", "oliguria", "bp-elevated", "temp-375", "temp-low", "rr-high", "pulse-due", "bp-due", "bp-never", "temp-due", "rr-due"] },
  oxy: { red: ["hyperstim", "oxytocin-max", "oxytocin-stop-pathological"], amber: ["oxytocin-increment"] },
  memb: { red: ["mec-thick", "liquor-blood", "prom-48h", "prom-24h", "pprom-antibiotics"], amber: ["mec-thin"] },
};

/** Tile taps for alerts surfaced in the Do now strip (layout B). */
const DO_NOW_TILE = {
  ve: new Set(["ve-overdue", "ve-never", "ve-due"]),
  ctg: new Set(["ctg-not-documented", "ctg-review-due", "ctg-suspicious-overdue", "ctg-suspicious", "ctg-pathological"]),
  obs: new Set(["bgl-due", "bgl-never", "bp-due", "bp-never", "pulse-due", "temp-due", "rr-due"]),
};

function doNowItems(shown, { onVE, onCTGConcern, onObs }) {
  const seen = new Set();
  const out = [];
  for (const a of shown.filter(x => !x.reviewed)) {
    let go = null;
    if (DO_NOW_TILE.ve.has(a.id)) go = onVE;
    else if (DO_NOW_TILE.ctg.has(a.id)) go = onCTGConcern;
    else if (DO_NOW_TILE.obs.has(a.id)) go = onObs;
    else continue;
    const key = DO_NOW_TILE.ve.has(a.id) ? "ve" : DO_NOW_TILE.ctg.has(a.id) ? "ctg" : "obs";
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: a.id, label: shortLabel(a), onClick: go });
    if (out.length >= 4) break;
  }
  return out;
}

function BedSummaryChips({ bed }) {
  const ve = lastVE(bed);
  const phase = stageLabel(bed);
  const gest = bed.gestation ?? "?";
  const chips = (bed.riskFlags ?? [])
    .filter(v => isKnownRiskFlag(v) || (!shouldTryPhraseParse(v) && v.length <= 32))
    .map(riskShort);
  return (
    <div className="space-y-1.5 -mt-1">
      <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Parity </span>
        <span className="font-semibold text-gray-900 dark:text-gray-100">{parityWithHistory(bed)}</span>
        <span className="text-gray-300 dark:text-gray-600" aria-hidden> · </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Gestation </span>
        <span className="font-semibold text-gray-900 dark:text-gray-100">{gest}{gest !== "?" ? " wks" : ""}</span>
        <span className="text-gray-300 dark:text-gray-600" aria-hidden> · </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Phase </span>
        <span className="font-semibold text-gray-900 dark:text-gray-100">{phase}</span>
        {ve && !bed.delivery && (
          <>
            <span className="text-gray-300 dark:text-gray-600" aria-hidden> · </span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">Cervix </span>
            <span className="font-semibold text-gray-900 dark:text-gray-100">{ve.dilation} cm</span>
          </>
        )}
      </p>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {chips.map(c => (
            <span key={c} className="px-2 py-0.5 rounded-full border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900 text-[11px] font-semibold text-gray-700 dark:text-gray-300">
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function DoNowStrip({ items }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/80 dark:bg-red-950/30 px-2.5 py-2 space-y-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">Do now</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map(it => (
          <button key={it.id} type="button" onClick={it.onClick}
            className="min-h-8 px-2.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-gray-950 text-xs font-bold text-red-800 dark:text-red-300 active:scale-[0.98]">
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
function toneFor(kind, alerts) {
  const ids = new Set(alerts.map(a => a.id));
  // An urgent obs-due (hypertensive BP) counts as red.
  if (TILE_ALERTS[kind].red.some(id => ids.has(id)) || alerts.some(a => a.severity === "urgent" && TILE_ALERTS[kind].amber.includes(a.id))) return "red";
  return TILE_ALERTS[kind].amber.some(id => ids.has(id)) ? "amber" : "ok";
}

/** A status tile that is also the button for its action. */
function Tile({ label, value, meta, tone, onClick, ariaLabel }) {
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel}
      className={`min-w-0 min-h-[4.75rem] rounded-xl border border-b-[3px] shadow-sm px-2 py-2 flex flex-col items-start justify-between text-left active:scale-[0.97] active:border-b transition-transform ${TONE[tone]}`}>
      {/* A raised edge and a "+" mark say "tap me": each tile is the button for its action. */}
      <span className="w-full flex items-center justify-between gap-0.5">
        <span className="min-w-0 truncate text-[10px] font-semibold uppercase opacity-70">{label}</span>
        <span aria-hidden="true" className="shrink-0 max-[380px]:hidden w-3.5 h-3.5 rounded-full flex items-center justify-center text-[12px] font-bold leading-none bg-current/10 opacity-80">+</span>
      </span>
      <span className="text-base font-semibold leading-tight tabular-nums line-clamp-2 w-full">{value}</span>
      <span className="text-[11px] leading-tight opacity-80 line-clamp-2 w-full">{meta}</span>
    </button>
  );
}

const STAGE_BAR = { "Latent": "Latent", "Active first stage": "Active", "Passive second stage": "Passive", "Active second stage": "Pushing" };

export default function BedSheet({ bed, t, now, onClose, onEdit, onCTGConcern, onVE, onObs, onFix, onStage, onDelivered, onOxy, onRecord, onRemove }) {
  if (!bed) return null;
  const ve = lastVE(bed);
  const ctg = lastCTG(bed);
  const oxy = currentOxytocin(bed);
  const alertIds = new Set(t.shown.map(a => a.id));

  const editBtn = onEdit && (
    <button type="button" onClick={onEdit}
      className="shrink-0 min-h-9 px-3 rounded-full bg-gray-100 dark:bg-gray-900 text-sm font-semibold text-claude-700 dark:text-claude-400 active:scale-95">Edit</button>
  );

  const obs = obsStatus(bed, now);
  const ago = iso => fmtAge(now - new Date(iso).getTime());
  const obsDue = obs.filter(o => !o.done);
  // An abnormal value outranks "done": the tile names it until a newer value replaces it.
  const obsAbnormal = t.alerts.find(a => TILE_ALERTS.obs.red.includes(a.id) && !a.id.startsWith("bgl-d") && !a.id.startsWith("bgl-n"))
    ?? t.alerts.find(a => ["tachycardia", "rr-high", "bp-elevated", "temp-375", "temp-low", "oliguria"].includes(a.id));
  // When any obs were last recorded (for women not on the labour schedule).
  const obsLastAt = Math.max(0, ...obs.map(o => o.at ?? 0)) || null;
  if (bed.delivery) {
    const d = bed.delivery;
    return (
      <Sheet open onClose={onClose} title={`Bed ${bed.bedNumber}`} action={editBtn}>
        {(t.shown.length > 0 || t.ignored.length > 0) && <AlertList alerts={t.shown} ignored={t.ignored} onFix={onFix} limit={2} compact />}
        <div className="rounded-xl border px-3 py-2.5 bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-800">
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-400">{d.mode} at {clock(d.time)}</p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400/80">{d.ebl != null ? `EBL ${d.ebl} mL` : "EBL not recorded"}{d.notes ? ` · ${d.notes}` : ""}</p>
        </div>
        {/* Postnatal obs feed the PPH and sepsis checks, so recording them stays one tap away. */}
        {(() => {
          const lastAt = obsLastAt;
          return (
            <div className="grid">
              <Tile label="Obs" tone={toneFor("obs", t.alerts)} onClick={onObs} ariaLabel="Record obs"
                value={obsAbnormal ? "Check" : lastAt ? `Last ${fmtAge(now - lastAt)} ago` : "None recorded"}
                meta={obsAbnormal ? shortLabel(obsAbnormal) : "tap to log"} />
            </div>
          );
        })()}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onDelivered} className={`${BTN} ${BTN_SECONDARY}`}>Edit delivery</button>
          <button type="button" onClick={onRecord} className={`${BTN} ${BTN_SECONDARY}`}>Full record</button>
        </div>
        <button type="button" onClick={onRemove} className={`${BTN} ${BTN_SECONDARY} w-full`}>Remove from board</button>
      </Sheet>
    );
  }

  const CTG_WORD = { normal: "Normal", suspicious: "Susp.", pathological: "Path." };
  const veDue = ["ve-overdue", "ve-never"].some(id => alertIds.has(id));
  const veTileValue = veDue ? (alertIds.has("ve-never") ? "No VE" : "VE due") : ve ? `${ve.dilation} cm` : "None";
  let veMeta = veDue && ve ? `last ${ve.dilation} cm · ${ago(ve.time)}` : ve ? `${ago(ve.time)} ago` : "tap to log";
  if (!veDue && ve?.contractions != null) veMeta = `${veMeta}${veMeta ? " · " : ""}${ve.contractions}/10`;

  const ctgNotLogged = alertIds.has("ctg-not-documented");
  const ctgValue = ctgNotLogged && !ctg ? "Not logged" : ctg ? CTG_WORD[ctg.classification] ?? capitalise(ctg.classification) : "None";
  const ctgMeta = ctgNotLogged && !ctg ? "tap to review" : ctg ? `${ago(ctg.time)} ago` : "not logged";

  const dueLabels = obsDue.map(o => o.label);
  const obsNamedDue = dueLabels.length ? `${dueLabels.slice(0, 2).join(", ")}${dueLabels.length > 2 ? ` +${dueLabels.length - 2}` : ""}` : null;
  const obsValue = obsAbnormal ? "Check"
    : !obsTracked(bed) ? (obsLastAt ? `${fmtAge(now - obsLastAt)} ago` : "None")
      : obsDue.length ? (obsNamedDue ?? `${obsDue.length} due`) : "Done";
  const obsMeta = obsAbnormal ? shortLabel(obsAbnormal)
    : obsTracked(bed) && obsDue.length ? "tap to record"
      : obsTracked(bed) ? obs.map(o => `${o.letter}${o.done ? "✓" : "·"}`).join(" ")
        : obsLastAt ? "last obs, tap to log" : "tap to log";

  let oxyMeta = oxy ? (bed.oxytocinHeld ? "held" : `since ${clock(oxy.lastIncrementTime ?? oxy.startTime)}`) : "tap to start";
  if (!oxy && ve?.contractions != null) oxyMeta = `${ve.contractions}/10 on VE`;

  const doNow = doNowItems(t.shown, { onVE, onCTGConcern, onObs });
  const doNowIds = new Set(doNow.map(d => d.id));
  const panelAlerts = t.shown.filter(a => !doNowIds.has(a.id));

  return (
    <Sheet open onClose={onClose} title={`Bed ${bed.bedNumber}`} action={editBtn}>
      <BedSummaryChips bed={bed} />
      <DoNowStrip items={doNow} />
      <div className="grid grid-cols-[1fr_1fr_1fr_1.2fr] gap-1.5">
        <Tile label="VE" tone={toneFor("ve", t.alerts)} onClick={onVE} ariaLabel="Log a VE" value={veTileValue} meta={veMeta} />
        <Tile label="CTG" tone={toneFor("ctg", t.alerts)} onClick={onCTGConcern} ariaLabel="CTG review" value={ctgValue} meta={ctgMeta} />
        <Tile label="Obs" tone={toneFor("obs", t.alerts)} onClick={onObs} ariaLabel="Record obs" value={obsValue} meta={obsMeta} />
        <Tile label="Oxytocin" tone={toneFor("oxy", t.alerts)} onClick={onOxy} ariaLabel={oxy ? "Oxytocin" : "Start oxytocin"}
          value={oxy ? `${oxy.dose} mU` : "Off"} meta={oxyMeta} />
      </div>

      {ctg?.comment && (
        <p className="text-xs text-gray-600 dark:text-gray-400 px-1 -mt-1 truncate"><span className="font-semibold">CTG {clock(ctg.time)}:</span> {ctg.comment}</p>
      )}

      {panelAlerts.length || t.ignored.length ? <AlertList alerts={panelAlerts} ignored={t.ignored} onFix={onFix} limit={2} compact /> : (
        <p className="text-sm text-gray-600 dark:text-gray-400 px-1">
          Nothing due.{t.next ? <> Next: <span className="font-semibold text-gray-900 dark:text-gray-100">{t.next.label} {clock(t.next.at)}</span> (in {fmtAge(t.next.at - now)})</> : null}
        </p>
      )}

      <div>
        <Label tight hint="Latent/Active from VE; passive and pushing from 10 cm">Phase</Label>
        {(() => {
          const secondOk = secondStageUnlocked(bed);
          const inferred = ve?.dilation != null ? suggestedStage(bed, ve.dilation) : null;
          const stripeClass = (selected, veFit) => selected
            ? "bg-claude-600 text-white"
            : veFit
              ? "bg-claude-50 dark:bg-claude-950/40 text-claude-800 dark:text-claude-300"
              : "bg-gray-50 dark:bg-gray-900/60 text-gray-500 dark:text-gray-400";
          const inferredEarly = inferred && STAGES.indexOf(inferred) < 2;
          const showVeHint = inferredEarly && inferred !== bed.labourStage && STAGES.indexOf(bed.labourStage) < 2;
          return (
            <>
              <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden divide-x divide-gray-200 dark:divide-gray-800">
                {STAGES.map((st, idx) => {
                  const selected = bed.labourStage === st;
                  const veFit = inferred === st;
                  const label = STAGE_BAR[st] ?? STAGE_SHORT[st];
                  if (idx < 2 || (idx >= 2 && !secondOk && !selected)) {
                    return (
                      <div key={st} role="status" aria-current={selected ? "step" : undefined} aria-disabled={idx >= 2 && !secondOk ? true : undefined}
                        className={`min-h-10 px-1 flex items-center justify-center text-xs font-semibold text-center ${stripeClass(selected, veFit)} ${idx >= 2 && !secondOk ? "opacity-40" : ""}`}>
                        {label}
                      </div>
                    );
                  }
                  return (
                    <button key={st} type="button" onClick={() => onStage(st)} aria-pressed={selected}
                      className={`min-h-10 px-1 flex items-center justify-center text-xs font-semibold text-center active:opacity-90 ${stripeClass(selected, veFit)}`}>
                      {label}
                    </button>
                  );
                })}
                <button type="button" onClick={onDelivered}
                  className="min-h-10 px-3 text-xs font-semibold bg-gray-50 dark:bg-gray-900/60 text-gray-700 dark:text-gray-300 active:bg-gray-100 dark:active:bg-gray-800">
                  Delivered
                </button>
              </div>
              {showVeHint && (
                <p className={`${TYPE_META} mt-1`}>Latest VE {ve.dilation} cm fits <b>{STAGE_SHORT[inferred]}</b>. Log VE to update.</p>
              )}
              {!secondOk && (
                <p className={`${TYPE_META} mt-1`}>Passive and pushing unlock at <b>10 cm</b> on the latest VE{ve?.dilation != null ? ` (now ${ve.dilation} cm)` : ""}.</p>
              )}
            </>
          );
        })()}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span />
        <button type="button" onClick={onRecord} className="min-h-10 px-1 text-sm font-semibold text-claude-700 dark:text-claude-400 inline-flex items-center gap-0.5">Full record <IconChevron className="w-3.5 h-3.5" /></button>
      </div>
    </Sheet>
  );
}
