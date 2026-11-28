import Sheet from "../ui/Sheet";
import { TYPE_META } from "../ui/styles";
import { clock, fmtAge } from "../utils/time";
import { lastVE, stageLabel } from "../utils/bedModel";
import { dueCentre, shortLabel } from "../utils/triage";

const TONE = {
  urgent: "bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300",
  warning: "bg-claude-50 dark:bg-claude-950/40 text-claude-800 dark:text-claude-300",
  info: "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300",
};

function BedLine({ bed }) {
  const ve = lastVE(bed);
  return (
    <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
      {stageLabel(bed)}{ve ? ` · ${ve.dilation} cm` : " · no VE"} · {bed.parity ?? "parity ?"} · {bed.gestation ?? "gest ?"}
    </span>
  );
}

/**
 * What's due now and what's next, per bed. Opened from the board header.
 */
export default function DueSheet({ rows, now, onClose, onOpenBed }) {
  const { dueNow, coming } = dueCentre(rows);
  const empty = dueNow.length === 0 && coming.length === 0;

  return (
    <Sheet open onClose={onClose} title="Due & coming up" sub="Tap a bed to open it">
      {empty && (
        <p className={`${TYPE_META} text-center py-8`}>Nothing due, and nothing coming up in the next few hours.</p>
      )}
      {dueNow.length > 0 && (
        <section className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300 px-1">Due now · {dueNow.length}</p>
          {dueNow.map(({ bed, t }) => (
            <button key={bed.id} type="button" onClick={() => onOpenBed(bed.id)}
              className="w-full text-left rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900/60 px-3 py-2.5 flex items-start gap-3 active:scale-[0.99]">
              <span className={`shrink-0 min-w-10 h-10 px-1.5 rounded-lg font-bold grid place-items-center ${t.tier === "urgent" ? "bg-red-600 text-white" : "bg-claude-500 text-white"}`}>
                {bed.bedNumber}
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap gap-1">
                  {t.shown.slice(0, 4).map(a => (
                    <span key={a.id} className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${TONE[a.severity] ?? TONE.info}`}>{shortLabel(a)}</span>
                  ))}
                  {t.shown.length > 4 && <span className="text-[11px] font-semibold text-gray-400">+{t.shown.length - 4}</span>}
                </span>
                <BedLine bed={bed} />
                {t.next && <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400">Next: {t.next.label} {clock(t.next.at, now)} (in {fmtAge(t.next.at - now)})</span>}
              </span>
            </button>
          ))}
        </section>
      )}
      {coming.length > 0 && (
        <section className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-600 dark:text-gray-300 px-1">Coming up · {coming.length}</p>
          {coming.map(({ bed, t }) => (
            <button key={bed.id} type="button" onClick={() => onOpenBed(bed.id)}
              className="w-full text-left rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 px-3 py-2.5 flex items-start gap-3 active:scale-[0.99]">
              <span className="shrink-0 min-w-10 h-10 px-1.5 rounded-lg bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-100 font-bold grid place-items-center">
                {bed.bedNumber}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 dark:text-white">{t.next.label} {clock(t.next.at, now)}</span>
                <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400">in {fmtAge(t.next.at - now)}</span>
                <BedLine bed={bed} />
              </span>
            </button>
          ))}
        </section>
      )}
    </Sheet>
  );
}
