/**
 * Web Push (VAPID) subscription helpers.
 * Permission is ONLY requested when the user explicitly clicks "Enable Notifications".
 */

export function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function isPushSupported(win = typeof window !== "undefined" ? window : null, nav = typeof navigator !== "undefined" ? navigator : null) {
  return Boolean(win && nav && "Notification" in win && "serviceWorker" in nav && "PushManager" in win);
}

export async function enablePushNotifications({ api, win = window, nav = navigator }) {
  if (!isPushSupported(win, nav)) {
    return { ok: false, reason: "unsupported", message: "Web Push is not supported in this browser." };
  }

  const keyInfo = await api.pushVapidKey();
  if (!keyInfo?.configured || !keyInfo?.public_key) {
    return { ok: false, reason: "not_configured", message: "Push notifications are not configured on the server (missing VAPID keys)." };
  }

  const permission = await win.Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      reason: permission === "denied" ? "permission_denied" : "permission_dismissed",
      message:
        permission === "denied"
          ? "Browser notification permission is blocked. Allow notifications in your browser site settings and try again."
          : "Notification permission was not granted.",
    };
  }

  const reg = await nav.serviceWorker.register("/sw.js");
  await nav.serviceWorker.ready;

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(keyInfo.public_key),
    });
  }

  const jsonSub = typeof sub.toJSON === "function" ? sub.toJSON() : sub;
  if (!jsonSub?.endpoint || !jsonSub?.keys?.p256dh || !jsonSub?.keys?.auth) {
    return { ok: false, reason: "invalid_subscription", message: "Browser returned an incomplete push subscription." };
  }

  await api.pushSubscribe({
    endpoint: jsonSub.endpoint,
    keys: { p256dh: jsonSub.keys.p256dh, auth: jsonSub.keys.auth },
    user_agent: (nav.userAgent || "").slice(0, 255),
  });

  return { ok: true, endpoint: jsonSub.endpoint };
}

export async function disablePushNotifications({ api, nav = navigator }) {
  let endpoint = null;
  if (nav && "serviceWorker" in nav) {
    const reg = await nav.serviceWorker.getRegistration("/sw.js");
    if (reg?.pushManager) {
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        endpoint = sub.endpoint || null;
        await sub.unsubscribe();
      }
    }
  }
  await api.pushUnsubscribe(endpoint ? { endpoint } : {});
  return { ok: true };
}
