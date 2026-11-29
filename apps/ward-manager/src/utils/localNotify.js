/**
 * Local reminder notifications from the board's "next due" times.
 * Decision aid only: copy names the due item, it does not instruct treatment.
 */

const PREF_KEY = "pocketog_notify_v1";

export function loadNotifyPref() {
  try {
    const r = JSON.parse(localStorage.getItem(PREF_KEY));
    if (r && typeof r.enabled === "boolean") return { enabled: r.enabled, asked: !!r.asked };
  } catch { /* ignore */ }
  return { enabled: true, asked: false };
}

export function saveNotifyPref(pref) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch { /* ignore */ }
}

/** Stable positive 32-bit id from a bed id (Capacitor requires an integer). */
export function notifyId(bedId) {
  const s = String(bedId ?? "");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2_000_000_000 || 1;
}

/**
 * One future reminder per live woman, from triage `next`.
 * Skips times that have already passed (or are about to, so iOS will accept them).
 */
export function plannedNotifications(rows, now = Date.now()) {
  const used = new Set();
  const out = [];
  for (const { bed, t } of rows) {
    if (bed.delivery) continue;
    const at = t?.next?.at;
    if (!at || at <= now + 2000) continue;
    let id = notifyId(bed.id);
    while (used.has(id)) id = id % 2_000_000_000 + 1;
    used.add(id);
    out.push({
      id,
      title: `Bed ${bed.bedNumber}`,
      body: `${t.next.label} due`,
      at,
      extra: { bedId: bed.id, kind: t.next.id ?? t.next.label },
    });
  }
  return out.slice(0, 60);
}
