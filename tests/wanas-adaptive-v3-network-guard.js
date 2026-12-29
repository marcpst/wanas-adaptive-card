/* Fail-closed guard installed before karty WANAS Adaptive 3.0 w lokalnym harnessie.
 * Każda próba połączenia sieciowego jest rejestrowana i natychmiast odrzucana.
 * Guard nie jest częścią kodu produkcyjnego karty. */
(function () {
  "use strict";
  const test = {
    networkAttempts: [],
    serviceCalls: [],
    wsCalls: [],
    jsErrors: [],
    consoleErrors: [],
    consoleWarnings: [],
    moreInfoEvents: [],
  };
  window.__WA_TEST__ = test;

  function blocked(kind, detail) {
    test.networkAttempts.push({ kind, detail: String(detail === undefined ? "" : detail).slice(0, 160), at: Date.now() });
    throw new Error(`Zablokowana operacja sieciowa w teście: ${kind}`);
  }

  function failFetch() {
    return Promise.reject(new Error("Zablokowana operacja sieciowa w teście: fetch"));
  }
  window.fetch = new Proxy(function blockedFetchPlaceholder() {}, {
    apply(_target, _thisArg, args) {
      test.networkAttempts.push({ kind: "fetch", detail: String(args[0] || "").slice(0, 160), at: Date.now() });
      return failFetch();
    },
  });

  function BlockedXHR() {
    test.networkAttempts.push({ kind: "xhr-constructor", detail: "", at: Date.now() });
    throw new Error("Zablokowana operacja sieciowa w teście: XMLHttpRequest");
  }
  BlockedXHR.prototype.open = function () { blocked("xhr-open", arguments[1]); };
  BlockedXHR.prototype.send = function () { blocked("xhr-send", ""); };
  window.XMLHttpRequest = BlockedXHR;

  function BlockedWebSocket(url) {
    test.networkAttempts.push({ kind: "websocket", detail: String(url || "").slice(0, 160), at: Date.now() });
    throw new Error("Zablokowana operacja sieciowa w teście: WebSocket");
  }
  window.WebSocket = BlockedWebSocket;

  function BlockedEventSource(url) {
    test.networkAttempts.push({ kind: "eventsource", detail: String(url || "").slice(0, 160), at: Date.now() });
    throw new Error("Zablokowana operacja sieciowa w teście: EventSource");
  }
  window.EventSource = BlockedEventSource;

  function BlockedWorker(url) {
    test.networkAttempts.push({ kind: "worker", detail: String(url || "").slice(0, 160), at: Date.now() });
    throw new Error("Zablokowana operacja sieciowa w teście: Worker");
  }
  window.Worker = BlockedWorker;

  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon = function blockedBeacon(url) {
        test.networkAttempts.push({ kind: "sendBeacon", detail: String(url || "").slice(0, 160), at: Date.now() });
        return false;
      };
    }
  } catch (_err) { /* ignore */ }
  try {
    if (navigator.serviceWorker) {
      navigator.serviceWorker.register = function blockedServiceWorker(url) {
        test.networkAttempts.push({ kind: "serviceWorker", detail: String(url || "").slice(0, 160), at: Date.now() });
        return Promise.reject(new Error("Zablokowana rejestracja Service Worker w teście"));
      };
    }
  } catch (_err) { /* ignore */ }
  try {
    if (typeof window.EventSource !== "undefined") { /* already replaced above */ }
    window.RTCPeerConnection = function BlockedRTC() {
      test.networkAttempts.push({ kind: "rtc", detail: "", at: Date.now() });
      throw new Error("Zablokowane RTCPeerConnection w teście");
    };
  } catch (_err) { /* ignore */ }
  test.isolation = {
    origin: window.location ? window.location.origin : "",
    hasRealHassGlobal: typeof window.hass !== "undefined" || typeof window.HomeAssistant !== "undefined",
    cookie: document.cookie || "",
    csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]') || {}).content || "",
  };

  window.addEventListener("error", (event) => {
    test.jsErrors.push(event.message || (event.error && event.error.message) || "unknown error");
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    test.jsErrors.push(reason && reason.message ? reason.message : String(reason));
  });

  const originalError = console.error.bind(console);
  const originalWarn = console.warn.bind(console);
  console.error = function (...args) {
    test.consoleErrors.push(args.map((a) => String(a)).join(" "));
    originalError(...args);
  };
  console.warn = function (...args) {
    test.consoleWarnings.push(args.map((a) => String(a)).join(" "));
    originalWarn(...args);
  };
})();
