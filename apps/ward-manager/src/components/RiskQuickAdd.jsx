import { useMemo, useRef, useState } from "react";
import { Label } from "../ui/atoms";
import { CARD, INPUT, TYPE_META } from "../ui/styles";
import { IconChevron, IconPlus, IconX } from "../ui/icons";
import { LIQUOR_SHORT, riskShort } from "../utils/bedModel";
import { shouldTryPhraseParse } from "../utils/admitPhraseParse";
import { canAddCustomAdmit, pickBestAdmit, searchAdmitSuggestions } from "../utils/admitTypeSearch";
import { canAddCustomRisk, pickBestRisk, searchRiskFlags } from "../utils/riskSearch";
import { RisksPage } from "./RiskPicker";
import { useSubPage } from "../ui/useSubPage";

const EFFECT_HINT = { alert: "alert", CTG: "CTG", handover: "handover" };

/**
 * Type-ahead for risks; with `admit`, also ROM, liquor and epidural (former Extras).
 */
export default function RiskQuickAdd({
  values, onChange, backLabel = "Admit", compact = false, admitWizard = false, onBrowse = null,
  admit = null, flash = null,
}) {
  const [q, setQ] = useState("");
  const [parseWarn, setParseWarn] = useState(null);
  const inputRef = useRef(null);
  const sp = useSubPage();
  const openBrowse = () => (onBrowse ? onBrowse() : sp.open("risks"));

  const ctx = admit ? { flags: values, epidural: admit.epidural, rom: admit.rom } : { flags: values };
  const hits = useMemo(() => {
    if (admit) return searchAdmitSuggestions(q, ctx, compact ? 6 : 8);
    return searchRiskFlags(q, values, compact ? 5 : 8).map(r => ({ kind: "risk", ...r }));
  }, [q, values, compact, admit, ctx.epidural, ctx.rom?.on, ctx.rom?.type]);

  const customOk = admit ? canAddCustomAdmit(q, ctx) : canAddCustomRisk(q, values);
  const addRisk = value => {
    if (!values.includes(value)) onChange([...values, value]);
    setQ("");
    inputRef.current?.focus();
  };
  const remove = value => onChange(values.filter(v => v !== value));

  const apply = hit => {
    if (hit.kind === "risk") addRisk(hit.value);
    else if (hit.kind === "cmd" && admit?.onCommand) {
      admit.onCommand(hit);
      setQ("");
      inputRef.current?.focus();
    }
  };

  const commitQuery = () => {
    const trimmed = q.trim();
    if (!trimmed) return;
    if (admit?.onPhrase && shouldTryPhraseParse(trimmed)) {
      const applied = admit.onPhrase(trimmed);
      if (applied) {
        setQ("");
        setParseWarn(null);
        inputRef.current?.focus();
        return;
      }
      setParseWarn("Could not parse that line. Use spaces between parts (P1 36+4 spont 5cm 1200…).");
      return;
    }
    const hit = admit ? pickBestAdmit(trimmed, ctx) : null;
    const riskHit = !admit ? pickBestRisk(trimmed, values) : null;
    if (hit?.kind === "cmd") apply(hit);
    else if (hit?.kind === "risk") addRisk(hit.value);
    else if (riskHit) addRisk(riskHit);
    else if (hits[0]?.score >= 50) apply(hits[0]);
    else if (customOk) addRisk(trimmed);
  };

  const onKeyDown = e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    commitQuery();
  };

  const inputCls = admitWizard
    ? "flex-1 min-w-0 h-11 px-3.5 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500"
    : compact ? `${INPUT} !h-10 text-sm flex-1 min-w-0` : `${INPUT} text-base`;
  const listPanel = admitWizard
    ? "mt-2 rounded-xl border border-gray-200 dark:border-gray-800 overflow-hidden divide-y divide-gray-200 dark:divide-gray-800 bg-white dark:bg-gray-950"
    : compact
      ? `${CARD} overflow-hidden divide-y divide-gray-200 dark:divide-gray-800 mt-1.5`
      : `${CARD} overflow-hidden divide-y divide-gray-200 dark:divide-gray-800`;
  const suggestions = q.trim() && hits.length > 0 && (
    <div className={listPanel}>
      {hits.map(h => (
        <button key={h.kind === "risk" ? h.value : h.id} type="button" onClick={() => apply(h)}
          className="w-full min-h-11 px-3 flex items-center gap-2 text-left active:bg-gray-100 dark:active:bg-gray-900">
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-gray-900 dark:text-white">{h.short}</span>
            {(!compact || admitWizard) && h.label && <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">{h.label}</span>}
          </span>
          <span className="shrink-0 text-[10px] font-semibold uppercase text-gray-400">{EFFECT_HINT[h.effect] ?? ""}</span>
        </button>
      ))}
    </div>
  );
  const customBtnCls = compact
    ? "w-full min-h-10 mt-1.5 rounded-lg border border-dashed text-sm font-semibold text-claude-700 dark:text-claude-400 flex items-center justify-center gap-1.5 active:scale-[0.99] border-claude-300 dark:border-claude-800 bg-white dark:bg-gray-900"
    : "w-full min-h-11 rounded-xl border border-dashed text-sm font-semibold text-claude-700 dark:text-claude-400 flex items-center justify-center gap-1.5 active:scale-[0.99] border-claude-300 dark:border-claude-800 mt-2";

  const extraChip = admitWizard
    ? "pl-2.5 pr-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 min-h-9"
    : "pl-2 pr-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-200 min-h-8";

  const body = (
    <>
      {!compact && (
        <div className="flex items-center justify-between gap-2">
          <Label tight hint="optional">Risks & extras</Label>
          <button type="button" onClick={openBrowse}
            className="min-h-9 px-2 text-xs font-semibold text-claude-700 dark:text-claude-400 shrink-0">
            Browse all
          </button>
        </div>
      )}
      <form
        className="flex gap-2 items-center"
        onSubmit={e => { e.preventDefault(); commitQuery(); }}
      >
        <input
          ref={inputRef}
          id={compact ? "risk-typeahead-admit" : "risk-typeahead"}
          type="text"
          inputMode={compact && admit ? "text" : "search"}
          autoComplete="off"
          enterKeyHint={compact && admit ? "go" : "done"}
          maxLength={120}
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={admitWizard ? "P1 SVD 36+4 spont 5cm 1200 epidural GDM" : compact ? "P1 SVD 36+4 spont 5cm 1200 no synto 6/10 epidural GDM" : "Type GDM, PIH, PET, IUGR, GBS…"}
          aria-label={compact && admit ? "Type admit details or risks" : "Type a risk or extra"}
          className={inputCls}
        />
        {(compact || admitWizard) && (
          <button type="button" onClick={openBrowse} aria-label="Browse all risks"
            className={`shrink-0 min-h-11 px-3.5 rounded-xl border text-xs font-semibold text-claude-700 dark:text-claude-400 ${admitWizard ? "border-claude-200 dark:border-claude-900 bg-claude-50 dark:bg-claude-950/50" : "border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900"}`}>
            All risks
          </button>
        )}
      </form>
      <div>
        {suggestions}
        {flash && (
          <p className={`mt-2 text-xs font-semibold rounded-lg px-2.5 py-2 ${admitWizard ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900" : "text-emerald-700 dark:text-emerald-400"}`} role="status">{flash}</p>
        )}
        {parseWarn && (
          <p className={`mt-2 text-xs font-semibold rounded-lg px-2.5 py-2 ${admitWizard ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900" : "text-amber-700 dark:text-amber-400"}`} role="status">{parseWarn}</p>
        )}
        {customOk && (
          <button type="button" onClick={() => addRisk(q.trim())} className={customBtnCls}>
            <IconPlus className="w-4 h-4" /> Add "{q.trim()}" (handover only)
          </button>
        )}
      </div>
      {q.trim() && hits.length === 0 && !customOk && (
        <p className={TYPE_META}>{compact ? "No match" : "No match. Try PET, PIH, or Browse all."}</p>
      )}
      {(values.length > 0 || admit?.epidural || admit?.rom?.on) && (
        <div className={`flex flex-wrap ${admitWizard ? "mt-4 pt-3 border-t border-gray-200 dark:border-gray-800 gap-2" : compact ? "mt-2 gap-1.5" : "gap-1.5"}`}>
          {values.map(v => (
            <button key={v} type="button" onClick={() => remove(v)} aria-label={`Remove ${riskShort(v)}`}
              className={`${extraChip} bg-claude-50 dark:bg-claude-950/40 border-claude-200 dark:border-claude-800 text-claude-800 dark:text-claude-300`}>
              {riskShort(v)} <IconX className="w-3 h-3 opacity-80" />
            </button>
          ))}
          {admit?.epidural && (
            <button type="button" onClick={() => admit.onCommand({ kind: "cmd", id: "no-epidural" })} className={extraChip}>
              Epidural <IconX className="w-3 h-3 opacity-80" />
            </button>
          )}
          {admit?.rom?.on && (
            <button type="button" onClick={() => admit.onCommand({ kind: "cmd", id: "membranes-intact" })} className={extraChip}>
              {admit.rom.type}{admit.rom.liquor && admit.rom.liquor !== "Clear" ? ` · ${LIQUOR_SHORT[admit.rom.liquor] ?? admit.rom.liquor}` : ""}
              <IconX className="w-3 h-3 opacity-80" />
            </button>
          )}
        </div>
      )}
      {!compact && (
        <button type="button" onClick={openBrowse}
          className="w-full min-h-10 px-3 rounded-lg border flex items-center gap-2 text-left text-sm active:scale-[0.99] bg-gray-50 dark:bg-gray-900/60 border-gray-200 dark:border-gray-800">
          <span className="flex-1 text-gray-600 dark:text-gray-300">{values.length ? `${values.length} ticked` : "Or pick from the full list"}</span>
          <IconChevron className="w-3.5 h-3.5 text-gray-500" />
        </button>
      )}
    </>
  );

  return (
    <>
      <div className={admitWizard ? "space-y-0" : compact ? "space-y-1.5" : "space-y-2"}>{body}</div>
      {!onBrowse && sp.page && (
        <RisksPage backLabel={backLabel} values={values} onChange={onChange} onClose={sp.close} closing={sp.closing} onClosed={sp.closed} />
      )}
    </>
  );
}