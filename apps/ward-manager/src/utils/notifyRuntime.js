import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { plannedNotifications } from "./localNotify";

const native = () => Capacitor.isNativePlatform();

export function notificationsSupported() {
  return native();
}

export async function notifyStatus() {
  if (!native()) return { native: false, granted: false };
  try {
    const s = await LocalNotifications.checkPermissions();
    return { native: true, granted: s.display === "granted" };
  } catch {
    return { native: true, granted: false };
  }
}

/** System permission prompt. Returns whether banners are allowed. */
export async function requestNotifyPermission() {
  if (!native()) return false;
  try {
    const s = await LocalNotifications.requestPermissions();
    return s.display === "granted";
  } catch {
    return false;
  }
}

async function cancelPending() {
  const pending = await LocalNotifications.getPending();
  const ids = (pending.notifications ?? []).map(n => ({ id: n.id }));
  if (ids.length) await LocalNotifications.cancel({ notifications: ids });
}

/**
 * Replace every pending reminder with the current board's next-due times.
 * No-ops in the browser. `foreground: false` so banners only appear off-screen.
 */
export async function syncNotifications(rows, now, enabled) {
  if (!native()) return;
  try {
    await cancelPending();
    if (!enabled) return;
    const st = await LocalNotifications.checkPermissions();
    if (st.display !== "granted") return;
    const list = plannedNotifications(rows, now);
    if (!list.length) return;
    await LocalNotifications.schedule({
      notifications: list.map(n => ({
        id: n.id,
        title: n.title,
        body: n.body,
        extra: n.extra,
        schedule: { at: new Date(n.at), allowWhileIdle: true },
        foreground: false,
      })),
    });
  } catch {
    /* permission denied, or iOS rejected a past date */
  }
}

/** Tap a banner: call `handler(bedId)`. Returns an unsubscribe function. */
export function onNotificationTap(handler) {
  if (!native()) return () => {};
  let handle = null;
  LocalNotifications.addListener("localNotificationActionPerformed", e => {
    const bedId = e?.notification?.extra?.bedId;
    if (bedId) handler(bedId);
  }).then(h => { handle = h; });
  return () => { handle?.remove(); };
}
