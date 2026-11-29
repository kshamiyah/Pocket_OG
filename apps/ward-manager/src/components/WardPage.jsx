import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Board from "./Board";
import DueSheet from "./DueSheet";
import TaskSheet from "./TaskSheet";
import BedSheet from "./BedSheet";
import BedRecord from "./BedRecord";
import VESheet from "./VESheet";
import CTGSheet from "./CTGSheet";
import OxySheet from "./OxySheet";
import ObsSheet from "./ObsSheet";
import DeliverySheet from "./DeliverySheet";
import EditSheet from "./EditSheet";
import QuickHandover from "./QuickHandover";
import BoardRound from "./BoardRound";
import HandoverSheet from "./HandoverSheet";
import IOLQueue, { IOLEntrySheet } from "./IOLQueue";
import RulesPage, { RuleSheet, SourceSheet } from "./Rules";
import UnitSettings from "./UnitSettings";
import { changedSettings, saveUnitSettings } from "../data/unitSettings";
import Sheet from "../ui/Sheet";
import { RulesContext } from "../ui/rulesContext";
import UndoToast from "../ui/UndoToast";
import { ChipRow, Label } from "../ui/atoms";
import { BTN, BTN_DANGER, BTN_SECONDARY, TYPE_META } from "../ui/styles";
import { ACTION_ALERTS, STILL_HERE, addBedTask, addVE, declineAlert, doctorLabel, editVE as applyEditVE, fixAlert, fixLabel, setStage, STAGE_SHORT, ignoreAlert, unignoreAlert } from "../utils/bedModel";
import { triageWard, wardSummary } from "../utils/triage";
import { recoverBedIfPhraseMistake } from "../utils/admitPhraseParse";
import { clock } from "../utils/time";
import { loadNotifyPref, saveNotifyPref } from "../utils/localNotify";
import { notificationsSupported, notifyStatus, onNotificationTap, requestNotifyPermission, syncNotifications } from "../utils/notifyRuntime";

// Test-only clock control; the live build drops this import entirely.
const SimBar = import.meta.env.VITE_SIM === "1" ? lazy(() => import("../sim/SimBar")) : null;
import { getThemePref, isDarkResolved, setThemePref, watchSystemTheme } from "../utils/theme";

// Storage keys are unchanged so boards already on a phone carry over.
const STORAGE_KEY = "pocket_og_ward_beds";
const IOL_STORAGE_KEY = "pocket_og_iol_queue";
// Women removed from the board, kept for a day so the handover can list who
// left this shift (delivered and moved, transferred) with their timeline.
const REMOVED_KEY = "pocket_og_ward_removed";

function load(key, fallback) {
  try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

function loadBedsNormalized() {
  const raw = load(STORAGE_KEY, {});
  const now = Date.now();
  const next = {};
  let dirty = false;
  for (const [id, b] of Object.entries(raw)) {
    const fixed = recoverBedIfPhraseMistake(b, now);
    next[id] = fixed;
    dirty = dirty || JSON.stringify(fixed) !== JSON.stringify(b);
  }
  if (dirty) save(STORAGE_KEY, next);
  return next;
}

export default function WardPage({ shift, onEndShift }) {
  const [beds, setBeds] = useState(loadBedsNormalized);
  const [iolQueue, setIolQueue] = useState(() => load(IOL_STORAGE_KEY, []));
  const [removed, setRemoved] = useState(() => load(REMOVED_KEY, []));
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState("board");
  const [sheet, setSheet] = useState(null);        // { type, bedId?, edit?, entry? }
  // Rules and sources: the full page, a rule pop-up for one alert, and the
  // source pop-up. These layer above whatever is open underneath.
  const [rulesOpen, setRulesOpen] = useState(false);
  const [ruleAlert, setRuleAlert] = useState(null);
  const [sourceKey, setSourceKey] = useState(null);
  const rulesCtx = useMemo(() => ({ openRule: id => setRuleAlert(id) }), []);
  // Unit settings change the engine's local thresholds; bumping the version
  // re-runs triage with the new values.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [unitVersion, setUnitVersion] = useState(0);
  const [recordId, setRecordId] = useState(null);  // full record overlay
  const [round, setRound] = useState(null);        // { ids, index, updated:Set }
  const [toast, setToast] = useState(null);        // { message, snapshot? }
  const [flashId, setFlashId] = useState(null);
  const [themePref, setThemePrefState] = useState(getThemePref);
  const [dark, setDark] = useState(() => isDarkResolved());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmClear, setConfirmClear] = useState(null);
  const [notifyOn, setNotifyOn] = useState(() => loadNotifyPref().enabled);
  const toastTimer = useRef(null);
  const flashTimer = useRef(null);
  const notifyAsked = useRef(loadNotifyPref().asked);

  useEffect(() => { save(STORAGE_KEY, beds); }, [beds]);
  useEffect(() => { save(IOL_STORAGE_KEY, iolQueue); }, [iolQueue]);
  useEffect(() => { save(REMOVED_KEY, removed); }, [removed]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    const onVis = () => { if (!document.hidden) setNow(Date.now()); };
    document.addEventListener("visibilitychange", onVis);
    // The test board's simulated clock announces each jump (never fires in the live app).
    const onSim = () => setNow(Date.now());
    window.addEventListener("sim-clock", onSim);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("sim-clock", onSim); };
  }, []);
  // The phone's own back gesture or button closes the top layer (rule pop-up,
  // a sheet, the record, a full page) instead of leaving the app and losing a
  // half-filled form. One history entry is kept in hand for this.
  const layers = useRef({});
  const quickBack = useRef(null);
  useEffect(() => { layers.current = { ruleAlert, sourceKey, rulesOpen, settingsOpen, sheet, recordId, round }; });
  useEffect(() => {
    window.history.pushState({ pocketsuite: true }, "");
    const onPop = () => {
      const l = layers.current;
      const open = l.sourceKey || l.ruleAlert || l.rulesOpen || l.settingsOpen || l.sheet || l.recordId || l.round;
      if (!open) { window.history.back(); return; }
      window.history.pushState({ pocketsuite: true }, "");
      if (l.sourceKey) setSourceKey(null);
      else if (l.ruleAlert) setRuleAlert(null);
      else if (l.rulesOpen) setRulesOpen(false);
      else if (l.settingsOpen) setSettingsOpen(false);
      else if (l.sheet?.type === "quick" && quickBack.current) quickBack.current();
      else if (l.sheet) setSheet(null);
      else if (l.recordId) setRecordId(null);
      else setRound(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => watchSystemTheme(setDark), []);
  useEffect(() => () => { clearTimeout(toastTimer.current); clearTimeout(flashTimer.current); }, []);

  const rows = useMemo(() => triageWard(beds, now), [beds, now, unitVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = useMemo(() => wardSummary(rows), [rows]);
  const triage = useMemo(() => Object.fromEntries(rows.map(r => [r.bed.id, r.t])), [rows]);

  const setNotifyPref = enabled => {
    setNotifyOn(enabled);
    saveNotifyPref({ enabled, asked: notifyAsked.current });
  };

  useEffect(() => onNotificationTap(bedId => {
    setRecordId(null);
    setRound(null);
    setSheet({ type: "bed", bedId });
  }), []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const live = Object.values(beds).some(b => !b.delivery);
      if (notifyOn && live && notificationsSupported() && !notifyAsked.current) {
        notifyAsked.current = true;
        const granted = await requestNotifyPermission();
        saveNotifyPref({ enabled: granted, asked: true });
        if (!granted) { setNotifyOn(false); return; }
        setNotifyOn(true);
      }
      if (!cancelled) await syncNotifications(rows, now, notifyOn);
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [rows, now, notifyOn, beds]);

  // ── Changes, each with a toast and a few seconds of undo ──────────────
  const showToast = useCallback((message, snapshot) => {
    clearTimeout(toastTimer.current);
    setToast({ message, snapshot });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);
  const settingSaved = s => { setUnitVersion(v => v + 1); showToast(`Saved: ${s.label}`); };

  const flash = useCallback(id => {
    clearTimeout(flashTimer.current);
    setFlashId(id);
    flashTimer.current = setTimeout(() => setFlashId(null), 1300);
  }, []);

  const commit = useCallback((message, nextBeds, nextQueue, bedId) => {
    const snapshot = { beds, iolQueue };
    setBeds(nextBeds);
    if (nextQueue) setIolQueue(nextQueue);
    setNow(Date.now());
    if (bedId) {
      flash(bedId);
      setRound(r => (r ? { ...r, updated: new Set(r.updated).add(bedId) } : r));
    }
    showToast(message, snapshot);
  }, [beds, iolQueue, flash, showToast]);

  const updateBed = useCallback((bedId, updates, message) => {
    const bed = beds[bedId]; if (!bed) return;
    // updatedAt feeds "is she still here?": any edit counts as an entry.
    commit(message ?? `Bed ${bed.bedNumber} updated`, { ...beds, [bedId]: { ...bed, ...updates, updatedAt: new Date().toISOString() } }, null, bedId);
  }, [beds, commit]);

  const undo = () => {
    if (!toast?.snapshot) return;
    setBeds(toast.snapshot.beds);
    setIolQueue(toast.snapshot.iolQueue);
    showToast("Undone");
  };

  const closeSheet = () => setSheet(null);
  // A sheet opened from a bed card returns to that card when it closes, so the
  // result is visible and the next action is one tap away.
  const finish = () => (sheet?.from === "bed" && sheet.bedId ? setSheet({ type: "bed", bedId: sheet.bedId }) : closeSheet());
  const onCard = sheet?.type === "bed";
  const iso = () => new Date().toISOString();

  // ── Actions ──────────────────────────────────────────────────────────
  const fix = (bedId, alertId, kind) => {
    const bed = beds[bedId];
    // Ignoring is about the screen, not the woman, so it does not count as an
    // entry for "is she still here?" (updateBed would stamp that).
    if (kind === "ignore" || kind === "unignore") {
      const shown = triage[bedId]?.alerts?.find(a => a.id === alertId);
      if (kind === "ignore" && !shown) return;
      const updates = kind === "ignore" ? ignoreAlert(bed, shown, iso(), doctorLabel(shift?.doctorName)) : unignoreAlert(bed, alertId);
      commit(`${kind === "ignore" ? "Alert ignored" : "Alert back"} · Bed ${bed.bedNumber}`, { ...beds, [bedId]: { ...bed, ...updates } }, null, bedId);
      return;
    }
    // Stopping oxytocin is logged in the oxytocin sheet, with the reason.
    // Gaps left at handover: a missing VE opens the VE form, anything else Edit.
    if (alertId === "details-missing") {
      const missing = triage[bedId]?.alerts?.find(a => a.id === alertId)?.missing ?? [];
      const from = sheet?.bedId === bedId ? "bed" : undefined;
      setSheet(missing.length === 1 && missing[0] === "VE" ? { type: "ve", bedId, from } : { type: "edit", bedId, back: from });
      return;
    }
    if (ACTION_ALERTS[alertId]) { setSheet({ type: "oxy", bedId, from: sheet?.bedId === bedId ? "bed" : undefined, stop: true }); return; }
    // "Not here": open her full record, where she can be removed or updated.
    if (kind === "decline" && alertId === STILL_HERE) { closeSheet(); setRecordId(bedId); return; }
    if (kind === "decline") {
      updateBed(bedId, declineAlert(alertId, iso(), doctorLabel(shift?.doctorName)), `Not given · Bed ${bed.bedNumber}`);
      return;
    }
    const label = fixLabel(alertId);
    const shown = triage[bedId]?.alerts?.find(a => a.id === alertId) ?? null;
    updateBed(bedId, fixAlert(bed, alertId, iso(), doctorLabel(shift?.doctorName), shown), `${label === "Reviewed" ? "Reviewed" : label ?? "Done"} · Bed ${bed.bedNumber}`);
  };
  const changeStage = (bedId, stage, keepOpen = false) => {
    const bed = beds[bedId]; if (bed.labourStage === stage) return;
    updateBed(bedId, setStage(bed, stage, iso()), `Bed ${bed.bedNumber}: ${STAGE_SHORT[stage]}`);
    if (!keepOpen && !onCard) closeSheet();
  };
  const saveVE = (bedId, ve, stageTo, editing) => {
    const bed = beds[bedId];
    let updates;
    if (editing) updates = applyEditVE(bed, ve);
    else {
      const r = addVE(bed, ve);
      if (r.duplicate) { finish(); showToast("That VE is already saved"); return; }
      updates = r.updates;
    }
    if (stageTo) Object.assign(updates, setStage(bed, stageTo, ve.time));
    updateBed(bedId, updates, `${editing ? "VE updated" : `VE ${ve.dilation} cm saved`} · Bed ${bed.bedNumber}${stageTo ? ` · ${STAGE_SHORT[stageTo]}` : ""}`);
    finish();
  };
  const saveCTG = (bedId, entry, editing) => {
    const bed = beds[bedId]; const log = bed.ctgLog ?? [];
    updateBed(bedId, { ctgLog: editing ? log.map(e => (e.id === entry.id ? entry : e)) : [...log, entry] },
      `${editing ? "CTG updated" : `${entry.classification[0].toUpperCase()}${entry.classification.slice(1)} CTG logged`} · Bed ${bed.bedNumber}`);
    finish();
  };
  const saveOxy = (bedId, entry) => {
    const bed = beds[bedId]; const log = bed.oxytocinLog ?? [];
    const msg = entry.stopped ? "Oxytocin stopped" : `Oxytocin ${entry.dose} mU/min`;
    updateBed(bedId, { oxytocinLog: [...log, entry], oxytocinHeld: false, ...(log.length ? {} : { oxytocinStartTime: entry.startTime }) }, `${msg} · Bed ${bed.bedNumber}`);
    finish();
  };
  const holdOxy = (bedId, held) => {
    updateBed(bedId, { oxytocinHeld: held }, `Oxytocin ${held ? "held at current dose" : "hold released"} · Bed ${beds[bedId].bedNumber}`);
    finish();
  };
  const saveDelivery = (bedId, record) => {
    const bed = beds[bedId];
    updateBed(bedId, { delivery: record }, `Bed ${bed.bedNumber} delivered · ${record.mode}`);
    finish();
    if (round) setRound(r => {
      const ids = r.ids.filter(id => id !== bedId);
      return { ...r, ids, index: Math.min(r.index, ids.length) };
    });
  };
  const admit = (bed, iolEntry) => {
    const nextQueue = iolEntry ? iolQueue.filter(e => e.id !== iolEntry.id) : null;
    commit(`Bed ${bed.bedNumber} added`, { ...beds, [bed.id]: bed }, nextQueue, bed.id);
    setTab("board");
    closeSheet();
  };
  // Quick handover: each woman goes on the board as soon as she is saved,
  // and the card stays open for the next.
  const quickSave = (bed, correcting) => {
    const normalized = recoverBedIfPhraseMistake(bed, now);
    commit(`Bed ${bed.bedNumber} ${correcting ? "corrected" : "added"}`, { ...beds, [normalized.id]: normalized }, null, normalized.id);
  };
  const editDetails = (bedId, updates, back) => {
    updateBed(bedId, updates, `Bed ${updates.bedNumber} details saved`);
    // Opened from the bed card: go back to it, so the change is visible.
    if (back === "bed") setSheet({ type: "bed", bedId }); else closeSheet();
  };
  const removeBed = bedId => {
    const bed = beds[bedId];
    const next = { ...beds }; delete next[bedId];
    // Undo puts her back on the board; the handover then ignores this entry.
    const iso = new Date().toISOString();
    setRemoved(r => [...r.filter(x => Date.now() - new Date(x.at).getTime() < 24 * 3600000 && x.bed?.id !== bedId), { at: iso, bed }]);
    commit(`Bed ${bed.bedNumber} removed`, next);
    setRecordId(null);
    closeSheet();
  };

  // ── Board round ──────────────────────────────────────────────────────
  const startRound = () => {
    // Everyone on the board, sickest first (the board's order): a delivered
    // woman can still be bleeding, hypertensive or septic, so she is seen too.
    const ids = rows.map(r => r.bed.id);
    setRound({ ids, index: 0, updated: new Set() });
  };

  const toggleTheme = () => {
    const pref = dark ? "light" : "dark";
    setThemePrefState(pref);
    setDark(setThemePref(pref));
  };

  // ── Render ───────────────────────────────────────────────────────────
  const sb = sheet?.bedId ? beds[sheet.bedId] : null;
  const recordBed = recordId ? beds[recordId] : null;

  return (
    <RulesContext.Provider value={rulesCtx}>
      {SimBar && <Suspense fallback={null}><SimBar rows={rows} /></Suspense>}
      <Board
        rows={rows} summary={summary} now={now} shift={shift} dark={dark} flashId={flashId}
        iolQueue={iolQueue} tab={tab} onTab={setTab}
        onOpenBed={id => setSheet({ type: "bed", bedId: id })}
        onAdmit={() => setSheet({ type: "quick" })}
        onTask={() => setSheet({ type: "task" })}
        onRound={startRound}
        onHandover={() => setSheet({ type: "handover" })}
        onDue={() => setSheet({ type: "due" })}
        onToggleTheme={toggleTheme}
        onMenu={() => { setConfirmEnd(false); setConfirmClear(null); setSheet({ type: "menu" }); }}
        iolView={
          <IOLQueue queue={iolQueue} now={now}
            onAdd={() => setSheet({ type: "iol" })}
            onEdit={entry => setSheet({ type: "iol", entry })}
            onAdmit={entry => setSheet({ type: "quick", entry })}
            onRemove={entry => commit(`${entry.initials} removed from IOL queue`, beds, iolQueue.filter(e => e.id !== entry.id))} />
        }
      />

      {round && (
        <BoardRound ids={round.ids} index={round.index} beds={beds} triage={triage} updated={round.updated} now={now}
          onIndex={i => setRound(r => ({ ...r, index: Math.max(0, i) }))}
          onExit={() => setRound(null)}
          onVE={id => setSheet({ type: "ve", bedId: id })}
          onCTG={id => setSheet({ type: "ctg", bedId: id })}
          onMore={id => setSheet({ type: "bed", bedId: id })}
          onFix={fix}
          onHandover={() => { setRound(null); setSheet({ type: "handover" }); }} />
      )}

      {recordBed && (
        <BedRecord bed={recordBed} t={triage[recordBed.id]} now={now}
          onBack={() => setRecordId(null)}
          onUpdate={(u, msg) => updateBed(recordBed.id, u, msg)}
          onFix={(id, kind) => fix(recordBed.id, id, kind)}
          onStage={s => changeStage(recordBed.id, s, true)}
          onOpenVE={v => setSheet({ type: "ve", bedId: recordBed.id, edit: v })}
          onOpenCTG={c => setSheet({ type: "ctg", bedId: recordBed.id, edit: c })}
          onOpenOxy={() => setSheet({ type: "oxy", bedId: recordBed.id })}
          onOpenDelivery={() => setSheet({ type: "delivery", bedId: recordBed.id })}
          onEdit={() => setSheet({ type: "edit", bedId: recordBed.id })}
          onRemove={() => removeBed(recordBed.id)} />
      )}

      {sheet?.type === "bed" && sb && (
        <BedSheet bed={sb} t={triage[sb.id]} now={now} onClose={closeSheet}
          onEdit={() => setSheet({ type: "edit", bedId: sb.id, back: "bed" })}
          onCTGConcern={() => setSheet({ type: "ctg", bedId: sb.id, from: "bed" })}
          onVE={() => setSheet({ type: "ve", bedId: sb.id, from: "bed" })}
          onObs={() => setSheet({ type: "obs", bedId: sb.id, from: "bed" })}
          onFix={(id, kind) => fix(sb.id, id, kind)}
          onStage={s => changeStage(sb.id, s, true)}
          onDelivered={() => setSheet({ type: "delivery", bedId: sb.id, from: "bed" })}
          onOxy={() => setSheet({ type: "oxy", bedId: sb.id, from: "bed" })}
          onRecord={() => { setRecordId(sb.id); closeSheet(); }}
          onRemove={() => removeBed(sb.id)} />
      )}
      {sheet?.type === "ve" && sb && <VESheet key={sheet.edit?.id ?? "new"} bed={sb} editVE={sheet.edit ?? null} onClose={finish} onSave={(ve, stageTo) => saveVE(sb.id, ve, stageTo, !!sheet.edit)} />}
      {sheet?.type === "ctg" && sb && <CTGSheet key={sheet.edit?.id ?? "new"} bed={sb} editCTG={sheet.edit ?? null} notice={sheet.notice} onClose={finish} onSave={e => saveCTG(sb.id, e, !!sheet.edit)} />}
      {sheet?.type === "oxy" && sb && <OxySheet bed={sb} stopping={!!sheet.stop} onClose={finish} onSave={e => saveOxy(sb.id, e)} onHold={h => holdOxy(sb.id, h)} />}
      {sheet?.type === "delivery" && sb && <DeliverySheet bed={sb} onClose={finish} onSave={r => saveDelivery(sb.id, r)} />}
      {sheet?.type === "obs" && sb && (
        <ObsSheet bed={sb} onClose={finish} onSave={(u, msg) => { updateBed(sb.id, u, `${msg} · Bed ${sb.bedNumber}`); finish(); }} />
      )}
      {sheet?.type === "edit" && sb && (
        <EditSheet bed={sb} existingNumbers={Object.values(beds).map(b => b.bedNumber)}
          onClose={sheet.back === "bed" ? () => setSheet({ type: "bed", bedId: sb.id }) : closeSheet}
          onSave={u => editDetails(sb.id, u, sheet.back)} />
      )}
      {sheet?.type === "quick" && (
        <QuickHandover key={sheet.entry?.id ?? "new"} beds={beds} iolEntry={sheet.entry ?? null}
          onSave={sheet.entry ? bed => admit(bed, sheet.entry) : quickSave}
          onBackHandler={fn => { quickBack.current = fn; }} onClose={() => { closeSheet(); setTab("board"); }} />
      )}
      {sheet?.type === "handover" && <HandoverSheet beds={beds} shift={shift} now={now} removed={removed} iolQueue={iolQueue} onClose={closeSheet} />}
      {sheet?.type === "due" && (
        <DueSheet rows={rows} now={now} onClose={closeSheet} onOpenBed={id => setSheet({ type: "bed", bedId: id })} />
      )}
      {sheet?.type === "task" && (
        <TaskSheet rows={rows} onClose={closeSheet} onAdd={(bedId, text) => {
          const bed = beds[bedId];
          const added = addBedTask(bed, text);
          if (!added) return;
          updateBed(bedId, added.updates, `Task added: ${added.task.text} · Bed ${bed.bedNumber}`);
        }} />
      )}
      {sheet?.type === "iol" && (
        <IOLEntrySheet entry={sheet.entry ?? null} onClose={closeSheet} onSave={entry => {
          const exists = iolQueue.some(e => e.id === entry.id);
          commit(exists ? `${entry.initials} updated` : `${entry.initials} added to IOL queue`, beds, exists ? iolQueue.map(e => (e.id === entry.id ? entry : e)) : [...iolQueue, entry]);
          closeSheet();
        }} />
      )}
      {sheet?.type === "menu" && (
        <Sheet open onClose={closeSheet} title="Shift" sub={shift ? `${doctorLabel(shift.doctorName)} · until ${clock(shift.shiftEnd)}` : undefined}>
          <div>
            <Label hint={notificationsSupported() ? "this phone" : "iOS app only"}>Reminders</Label>
            <ChipRow small value={notifyOn ? "on" : "off"} onChange={async v => {
              if (v === "on") {
                if (!notificationsSupported()) { showToast("Reminders need the iOS app"); return; }
                const st = await notifyStatus();
                const granted = st.granted || await requestNotifyPermission();
                notifyAsked.current = true;
                setNotifyPref(granted);
                if (!granted) showToast("Allow notifications in iOS Settings for PocketSuite");
                else showToast("Reminders on");
              } else {
                setNotifyPref(false);
                syncNotifications(rows, now, false);
              }
            }} options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
            <p className={`${TYPE_META} mt-1.5`}>When on, this phone reminds you when a VE, CTG review or similar is next due. Decision aid only.</p>
          </div>
          <div>
            <Label>Appearance</Label>
            <ChipRow small value={themePref} onChange={p => { setThemePrefState(p); setDark(setThemePref(p)); }}
              options={[{ value: "system", label: "Match phone" }, { value: "light", label: "Day" }, { value: "dark", label: "Night" }]} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { closeSheet(); setRulesOpen(true); }} className={`${BTN} ${BTN_SECONDARY} whitespace-nowrap`}>
              Rules and sources
            </button>
            <button type="button" onClick={() => { closeSheet(); setSettingsOpen(true); }} className={`${BTN} ${BTN_SECONDARY} whitespace-nowrap`}>
              Unit settings{changedSettings().length ? ` (${changedSettings().length})` : ""}
            </button>
          </div>
          {confirmClear !== "ask" ? (
            <button type="button" disabled={!Object.keys(beds).length} onClick={() => setConfirmClear("ask")} className={`${BTN} ${BTN_SECONDARY} w-full`}>
              Clear the board
            </button>
          ) : (
            <div className="space-y-2">
              <p className={`${TYPE_META} text-center`}>This removes all {Object.keys(beds).length} women from this phone.</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirmClear(null)} className={`${BTN} ${BTN_SECONDARY}`}>Keep them</button>
                <button type="button" onClick={() => {
                  // Cleared women still appear under "Left the board" in the handover.
                  const iso = new Date().toISOString();
                  setRemoved(r => [...r.filter(x => Date.now() - new Date(x.at).getTime() < 24 * 3600000 && !beds[x.bed?.id]), ...Object.values(beds).map(bed => ({ at: iso, bed }))]);
                  commit("Board cleared", {}); setConfirmClear(null); closeSheet();
                }} className={`${BTN} bg-red-600 text-white`}>Clear board</button>
              </div>
            </div>
          )}
          {!confirmEnd ? (
            <button type="button" onClick={() => setConfirmEnd(true)} className={`${BTN} ${BTN_DANGER} w-full`}>End shift</button>
          ) : (
            <div className="space-y-2">
              <p className={`${TYPE_META} text-center`}>The board stays on this phone for the next shift to take over.</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirmEnd(false)} className={`${BTN} ${BTN_SECONDARY}`}>Cancel</button>
                <button type="button" onClick={() => { closeSheet(); onEndShift(); }} className={`${BTN} bg-red-600 text-white`}>End shift</button>
              </div>
            </div>
          )}
        </Sheet>
      )}

      {/* Hidden while a sheet is open so it never covers controls; it returns when the sheet closes. */}
      {(!sheet || sheet.type === "bed") && (
        <UndoToast message={toast?.message} onUndo={toast?.snapshot ? undo : null}
          top={sheet?.type === "bed" ? "calc(env(safe-area-inset-top) + 0.75rem)" : null}
          bottom={round ? "calc(env(safe-area-inset-bottom) + 9rem)" : recordBed ? "calc(env(safe-area-inset-bottom) + 1.25rem)" : undefined} />
      )}

      {rulesOpen && <RulesPage onClose={() => setRulesOpen(false)} onSource={setSourceKey} onSettings={() => setSettingsOpen(true)} onSettingSaved={settingSaved} />}
      {settingsOpen && (
        <UnitSettings onClose={() => setSettingsOpen(false)}
          onSave={draft => { saveUnitSettings(draft); setUnitVersion(v => v + 1); setSettingsOpen(false); showToast("Unit settings saved"); }} />
      )}
      {ruleAlert && (
        <RuleSheet alertId={ruleAlert} onSource={setSourceKey} onClose={() => setRuleAlert(null)}
          onSettings={() => { setRuleAlert(null); setSheet(null); setSettingsOpen(true); }}
          onSettingSaved={settingSaved}
          onAll={() => { setRuleAlert(null); setSheet(null); setRulesOpen(true); }} />
      )}
      {sourceKey && <SourceSheet sourceKey={sourceKey} onClose={() => setSourceKey(null)} />}
    </RulesContext.Provider>
  );
}
