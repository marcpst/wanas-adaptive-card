/* Small local harness for WANAS Adaptive Card browser tests: mock Home Assistant only. */
(function () {
  "use strict";

  const test = window.__WA_TEST__;
  const stage = document.getElementById("stage");
  const I = window.WanasAdaptiveV3Card.internals;

  if (!customElements.get("ha-icon")) {
    customElements.define("ha-icon", class extends HTMLElement {
      connectedCallback() {
        this.style.display = "inline-flex";
        this.style.alignItems = "center";
        this.style.justifyContent = "center";
        this.textContent = "◆";
      }
    });
  }

  // Standard Home Assistant-like tokens. None of these themes defines a --halcyon-* property.
  const THEMES = {
    "default-light": {
      colorScheme: "light",
      "--primary-background-color": "#fafafa", "--secondary-background-color": "#e8e8e8",
      "--card-background-color": "#ffffff", "--ha-card-background": "#ffffff",
      "--ha-card-border-color": "#d0d0d0", "--ha-card-border-width": "1px", "--ha-card-border-radius": "12px",
      "--ha-card-box-shadow": "0 2px 4px rgba(0,0,0,.08)",
      "--primary-text-color": "#1a1a1a", "--secondary-text-color": "#555555", "--disabled-text-color": "#767676",
      "--primary-color": "#1565c0", "--accent-color": "#b45309", "--text-primary-color": "#ffffff",
      "--success-color": "#1b7a43", "--warning-color": "#8a5300", "--error-color": "#b3261e", "--info-color": "#0b6bcb",
      "--divider-color": "rgba(0,0,0,.20)", "--input-fill-color": "rgba(0,0,0,.04)", "--input-ink-color": "#1a1a1a",
      "--state-active-color": "#1565c0", "--state-inactive-color": "#666666", "--state-icon-color": "#555555",
      "--state-unavailable-color": "#666666", "--state-icon-error-color": "#b3261e",
      "--ha-font-family-body": "Arial, Helvetica, sans-serif", "--ha-font-family-heading": "Arial, Helvetica, sans-serif",
      "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
    "default-dark": {
      colorScheme: "dark",
      "--primary-background-color": "#111111", "--secondary-background-color": "#1c1c1c",
      "--card-background-color": "#1c1c1c", "--ha-card-background": "#242424",
      "--ha-card-border-color": "#4a4a4a", "--ha-card-border-width": "1px", "--ha-card-border-radius": "12px",
      "--ha-card-box-shadow": "none",
      "--primary-text-color": "#f2f2f2", "--secondary-text-color": "#b8b8b8", "--disabled-text-color": "#9a9a9a",
      "--primary-color": "#64b5f6", "--accent-color": "#ffb74d", "--text-primary-color": "#0b1020",
      "--success-color": "#66bb6a", "--warning-color": "#f2c35c", "--error-color": "#ff8a80", "--info-color": "#5fb4ff",
      "--divider-color": "rgba(255,255,255,.16)", "--input-fill-color": "rgba(255,255,255,.06)", "--input-ink-color": "#f2f2f2",
      "--state-active-color": "#64b5f6", "--state-inactive-color": "#b0b0b0", "--state-icon-color": "#b8b8b8",
      "--state-unavailable-color": "#a8a8a8", "--state-icon-error-color": "#ff8a80",
      "--ha-font-family-body": "Arial, Helvetica, sans-serif", "--ha-font-family-heading": "Arial, Helvetica, sans-serif",
      "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
  };
  const HALCYON_PROFILE_THEMES = window.__HALCYON_THEMES_V1152__ || {};

  function applyTheme(name) {
    const theme = THEMES[name] || HALCYON_PROFILE_THEMES[name];
    if (!theme) throw new Error(`Unknown test theme: ${name}`);
    const root = document.documentElement;
    for (const key of Array.from(root.style)) if (key.startsWith("--")) root.style.removeProperty(key);
    for (const [key, value] of Object.entries(theme)) if (key !== "colorScheme") root.style.setProperty(key, value);
    root.style.colorScheme = theme.colorScheme || "light";
    root.dataset.testTheme = name;
    return name;
  }

  const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  const freshTimestamp = () => new Date().toISOString();
  function id(key) {
    const entityId = window.WANAS_ADAPTIVE_FIXTURE_IDS && window.WANAS_ADAPTIVE_FIXTURE_IDS[key];
    if (!entityId) throw new Error(`Unknown mock entity: ${key}`);
    return entityId;
  }
  function baseStates() {
    const states = clone(window.WANAS_ADAPTIVE_STATES || {});
    const now = freshTimestamp();
    for (const state of Object.values(states)) { state.last_updated = now; state.last_changed = now; }
    return states;
  }

  function makeHass(options = {}) {
    const entityIdFor = (key) => (options.entityIdByKey && options.entityIdByKey[key]) || id(key);
    let states = baseStates();
    if (options.entityIdByKey) {
      const renamed = {};
      for (const key of Object.keys(window.WANAS_ADAPTIVE_FIXTURE_IDS || {})) {
        const oldId = id(key); const nextId = entityIdFor(key);
        if (!states[oldId]) continue;
        states[oldId].entity_id = nextId; renamed[nextId] = states[oldId];
      }
      states = renamed;
    }
    for (const [key, value] of Object.entries(options.byKey || {})) {
      const entityId = entityIdFor(key);
      if (!states[entityId]) states[entityId] = { entity_id: entityId, state: String(value), attributes: {} };
      states[entityId].state = String(value);
      states[entityId].last_updated = freshTimestamp();
    }
    for (const [key, remove] of Object.entries(options.removeByKey || {})) if (remove) delete states[entityIdFor(key)];

    const deviceId = options.deviceId === undefined ? "dev-mock-wanas" : options.deviceId;
    const entities = {}; const devices = {};
    if (deviceId) {
      devices[deviceId] = { id: deviceId, identifiers: [["wanas", "integration-device-mock"]], name: "Wanas 355V XF (mock)" };
      if (options.deviceMeta) Object.assign(devices[deviceId], clone(options.deviceMeta));
      const omitted = new Set(options.omitRegistryKeys || []);
      for (const key of Object.keys(I.ENTITY_META)) {
        if (omitted.has(key)) continue;
        const entityId = entityIdFor(key);
        entities[entityId] = { entity_id: entityId, device_id: deviceId, platform: "wanas", translation_key: key };
      }
    }
    function applyService(domain, service, data) {
      if (domain === "wanas" && service === "update_weekly_schedule_zone") {
        const schedule = states[entityIdFor("weekly_schedule")];
        if (schedule) { I.updateScheduleStateFromService(schedule, data); schedule.last_updated = freshTimestamp(); }
        return;
      }
      if (domain === "switch" && (service === "turn_on" || service === "turn_off")) {
        const state = states[data.entity_id];
        if (state) { state.state = service === "turn_on" ? "on" : "off"; state.last_updated = freshTimestamp(); }
        return;
      }
      if ((domain === "number" || domain === "time") && service === "set_value") {
        const state = states[data.entity_id];
        if (state) { state.state = String(domain === "number" ? data.value : data.time); state.last_updated = freshTimestamp(); }
      }
    }
    const hass = {
      states, entities, devices, areas: {}, language: "pl", locale: { language: "pl-PL", time_format: "24" }, themes: { theme: "mock" },
      callService(domain, service, rawData) {
        const data = clone(rawData || {});
        test.serviceCalls.push({ domain, service, data, at: Date.now() });
        try { applyService(domain, service, data); return Promise.resolve(); }
        catch (error) { return Promise.reject(error); }
      },
      callWS(message) { test.wsCalls.push(clone(message)); return Promise.reject(new Error("Blocked callWS in mock harness")); },
    };
    return hass;
  }

  window.addEventListener("hass-more-info", (event) => test.moreInfoEvents.push(clone(event.detail || {})), true);

  function resetRecorders() {
    test.serviceCalls.length = 0; test.wsCalls.length = 0; test.moreInfoEvents.length = 0;
    test.jsErrors.length = 0; test.consoleErrors.length = 0; test.consoleWarnings.length = 0;
  }
  function loadCard(config, hass) {
    stage.innerHTML = '<wanas-adaptive-v3-card id="wa3-card"></wanas-adaptive-v3-card>';
    const card = stage.querySelector("#wa3-card");
    card.setConfig(clone(config)); card.hass = hass; return card;
  }
  function waitFrames(count = 2) {
    return new Promise((resolve) => {
      let left = count;
      const step = () => { left -= 1; if (left <= 0) resolve(); else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  const waitMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function waitFor(fn, timeoutMs = 1500, intervalMs = 15) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      try { if (fn()) return true; } catch (_error) { /* retry */ }
      await waitMs(intervalMs);
    }
    try { return !!fn(); } catch (_error) { return false; }
  }
  const q = (card, selector) => card && card.shadowRoot ? card.shadowRoot.querySelector(selector) : null;
  const qa = (card, selector) => card && card.shadowRoot ? Array.from(card.shadowRoot.querySelectorAll(selector)) : [];
  function modalHost() { return document.querySelector('[data-wa3-modal="open"]'); }
  function modalRoot() {
    const host = modalHost();
    if (!host) return null;
    return host.dataset.wa3ModalHost === "native" ? host : (host.shadowRoot || host);
  }
  const modalQuery = (selector) => { const root = modalRoot(); return root ? root.querySelector(selector) : null; };
  const modalQueryAll = (selector) => { const root = modalRoot(); return root ? Array.from(root.querySelectorAll(selector)) : []; };
  function isVisible(element) {
    if (!element) return false;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" && style.visibility !== "hidden" && parseFloat(style.opacity || "1") > 0.01 && rect.width > 0 && rect.height > 0;
  }
  function closeModalByCancel() {
    const cancel = modalQuery('[data-modal-action="cancel"]');
    if (cancel) cancel.click();
  }

  window.__WA3_TEST__ = {
    api: {
      themes: Object.keys(THEMES), halcyonProfileThemes: Object.keys(HALCYON_PROFILE_THEMES), applyTheme, makeHass, baseStates,
      resetRecorders, loadCard, waitFrames, waitMs, waitFor, q, qa, modalHost, modalRoot, modalQuery, modalQueryAll,
      isVisible, closeModalByCancel, stage, clone, id, internals: I,
      setStageWidth(width) { stage.style.width = `${width}px`; stage.style.maxWidth = `${width}px`; },
      resetStageWidth() { stage.style.width = "100%"; stage.style.maxWidth = "980px"; },
      clearStorage() { try { window.localStorage.clear(); } catch (_error) { /* ignore */ } },
    },
    results: null,
  };
  applyTheme("default-light");
})();
