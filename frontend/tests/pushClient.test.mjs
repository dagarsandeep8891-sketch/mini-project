import test from "node:test";
import assert from "node:assert/strict";
import {
  urlBase64ToUint8Array,
  isPushSupported,
  enablePushNotifications,
  disablePushNotifications,
} from "../src/pushClient.js";

test("urlBase64ToUint8Array decodes URL-safe base64", () => {
  const bytes = urlBase64ToUint8Array("SGVsbG8");
  assert.equal(bytes.length, 5);
  assert.deepEqual(Array.from(bytes), [72, 101, 108, 108, 111]);
});

test("isPushSupported detects browser capabilities", () => {
  assert.equal(isPushSupported({}, {}), false);
  assert.equal(
    isPushSupported({ Notification: {}, PushManager: {} }, { serviceWorker: {} }),
    true
  );
});

test("enablePushNotifications skips permission prompt when VAPID not configured", async () => {
  let asked = false;
  const res = await enablePushNotifications({
    api: { pushVapidKey: async () => ({ configured: false, public_key: null }) },
    win: {
      Notification: {
        requestPermission: async () => {
          asked = true;
          return "granted";
        },
      },
      PushManager: {},
    },
    nav: { serviceWorker: {} },
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "not_configured");
  assert.equal(asked, false);
});

test("enablePushNotifications handles denied permission cleanly", async () => {
  const res = await enablePushNotifications({
    api: { pushVapidKey: async () => ({ configured: true, public_key: "SGVsbG8" }) },
    win: {
      Notification: { requestPermission: async () => "denied" },
      PushManager: {},
    },
    nav: { serviceWorker: {} },
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "permission_denied");
});

test("enablePushNotifications registers sw.js and posts subscription to backend", async () => {
  let posted = null;
  let subscribedOpts = null;
  const fakeSub = {
    endpoint: "https://push.example.com/sub/123",
    toJSON() {
      return {
        endpoint: this.endpoint,
        keys: { p256dh: "p256dh_key_value_123", auth: "auth_secret_123" },
      };
    },
  };
  const fakeReg = {
    pushManager: {
      getSubscription: async () => null,
      subscribe: async (opts) => {
        subscribedOpts = opts;
        return fakeSub;
      },
    },
  };

  const res = await enablePushNotifications({
    api: {
      pushVapidKey: async () => ({ configured: true, public_key: "SGVsbG8" }),
      pushSubscribe: async (body) => {
        posted = body;
        return { ok: true };
      },
    },
    win: {
      Notification: { requestPermission: async () => "granted" },
      PushManager: {},
    },
    nav: {
      userAgent: "CamporaTestBrowser/1.0",
      serviceWorker: {
        register: async (path) => {
          assert.equal(path, "/sw.js");
          return fakeReg;
        },
        ready: Promise.resolve(fakeReg),
      },
    },
  });

  assert.equal(res.ok, true);
  assert.equal(subscribedOpts.userVisibleOnly, true);
  assert.equal(posted.endpoint, "https://push.example.com/sub/123");
  assert.equal(posted.keys.p256dh, "p256dh_key_value_123");
  assert.equal(posted.keys.auth, "auth_secret_123");
});

test("disablePushNotifications unsubscribes browser and notifies backend", async () => {
  let unsubscribedBrowser = false;
  let deletedPayload = null;
  const fakeReg = {
    pushManager: {
      getSubscription: async () => ({
        endpoint: "https://push.example.com/sub/123",
        unsubscribe: async () => {
          unsubscribedBrowser = true;
          return true;
        },
      }),
    },
  };

  const res = await disablePushNotifications({
    api: {
      pushUnsubscribe: async (body) => {
        deletedPayload = body;
        return { ok: true };
      },
    },
    nav: {
      serviceWorker: {
        getRegistration: async () => fakeReg,
      },
    },
  });

  assert.equal(res.ok, true);
  assert.equal(unsubscribedBrowser, true);
  assert.deepEqual(deletedPayload, { endpoint: "https://push.example.com/sub/123" });
});
