import { useState } from "react";
import Sheet from "../ui/Sheet";
import { Chip, Label } from "../ui/atoms";
import { BTN, BTN_PRIMARY, BTN_SECONDARY, INPUT, TYPE_META } from "../ui/styles";
import { TASK_QUICK } from "../utils/bedModel";

/**
 * Add a to-do from the board, in the same spirit as Handover's add-job sheet:
 * pick the bed, then tap VBG / bloods / a custom line.
 */
export default function TaskSheet({ rows, onAdd, onClose }) {
  const live = rows.filter(r => r.bed);
  const [bedId, setBedId] = useState(live.length === 1 ? live[0].bed.id : null);
  const [text, setText] = useState("");
  const [added, setAdded] = useState([]);
  const bed = live.find(r => r.bed.id === bedId)?.bed ?? null;

  const add = raw => {
    const label = String(raw ?? text).trim();
    if (!bed || !label) return;
    onAdd(bed.id, label);
    setAdded(list => [...list, { bed: bed.bedNumber, text: label }]);
    setText("");
  };

  return (
    <Sheet dense open onClose={onClose} title="Add task"
      sub={bed ? `Bed ${bed.bedNumber}` : "Pick a bed, then what needs doing"}
      footer={
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} className={`${BTN} ${BTN_SECONDARY}`}>Done</button>
          <button type="button" disabled={!bed || !text.trim()} onClick={() => add()}
            className={`${BTN} ${BTN_PRIMARY}`}>{bed ? "Add" : "Pick a bed"}</button>
        </div>
      }>
      {live.length === 0 ? (
        <p className={`${TYPE_META} text-center py-8`}>Admit a woman first, then add tasks from here.</p>
      ) : (
        <>
          <div>
            <Label tight>Bed</Label>
            <div className="flex flex-wrap gap-1.5">
              {live.map(r => (
                <Chip key={r.bed.id} small on={bedId === r.bed.id} onClick={() => setBedId(r.bed.id)}>
                  {r.bed.bedNumber}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <Label tight>What needs doing?</Label>
            <div className="flex flex-wrap gap-1.5">
              {TASK_QUICK.map(q => (
                <Chip key={q} small disabled={!bed} onClick={() => add(q)}>+ {q}</Chip>
              ))}
            </div>
          </div>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(); }}>
            <input value={text} onChange={e => setText(e.target.value)} disabled={!bed}
              placeholder={bed ? "Custom task, e.g. chase VBG" : "Pick a bed first"}
              enterKeyHint="done" aria-label="Custom task"
              className={`${INPUT} flex-1`} />
            <button type="submit" disabled={!bed || !text.trim()} className={`${BTN} ${BTN_PRIMARY} px-5`}>Add</button>
          </form>
          {added.length > 0 && (
            <div className="space-y-1">
              <Label tight hint="this visit">Added</Label>
              {[...added].reverse().map((a, i) => (
                <p key={`${a.bed}-${a.text}-${i}`} className="text-sm text-gray-800 dark:text-gray-200">
                  Bed {a.bed}: {a.text}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
