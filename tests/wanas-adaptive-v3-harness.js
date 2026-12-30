/* Lokalny harness WANAS Adaptive 3.0 — wyłącznie mocki Home Assistant.
 * Brak sieci, brak realnego HA; wszystkie usługi są przechwytywane lokalnie. */
(function () {
  "use strict";

  const test = window.__WA_TEST__;
  const stage = document.getElementById("stage");
  const WA3 = window.WanasAdaptiveV3Card;
  const I = WA3.internals;

  // Stub natywnej ikony HA (fallback SVG pozostaje testowany jednostkowo).
  if (!customElements.get("ha-icon")) {
    customElements.define("ha-icon", class extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: "open" }); }
      static get observedAttributes() { return ["icon"]; }
      attributeChangedCallback() { this._render(); }
      connectedCallback() { this._render(); }
      _render() {
        if (!this.shadowRoot) return;
        const icon = this.getAttribute("icon") || "";
        const glyph = icon.includes("alert") ? "!" : icon.includes("fan") ? "✱" : icon.includes("thermometer") ? "T" : icon.includes("water") ? "%" : icon.includes("molecule") ? "C" : icon.includes("wifi") ? "≈" : icon.includes("calendar") ? "▦" : icon.includes("eye") ? "◉" : icon.includes("filter") ? "▽" : icon.includes("radiator") ? "≋" : icon.includes("snow") ? "✳" : icon.includes("bag") ? "▣" : icon.includes("arrow") ? "⇄" : icon.includes("cog") ? "⚙" : "•";
        this.shadowRoot.innerHTML = `<style>:host{display:inline-flex;align-items:center;justify-content:center;width:1em;height:1em;line-height:1;color:currentColor;font-size:18px;flex:none}span{font-family:ui-monospace,monospace;font-weight:700}</style><span aria-hidden="true">${glyph}</span>`;
      }
    });
  }

  const THEMES = {
    "default-light": {
      colorScheme: "light",
      "--primary-background-color": "#fafafa", "--secondary-background-color": "#e8e8e8",
      "--card-background-color": "#ffffff", "--ha-card-background": "#ffffff",
      "--ha-card-border-color": "#d0d0d0", "--ha-card-border-width": "1px", "--ha-card-border-radius": "12px",
      "--ha-card-box-shadow": "0 2px 4px rgba(0,0,0,.08)",
      "--primary-text-color": "#1a1a1a", "--secondary-text-color": "#555555", "--disabled-text-color": "#8a8a8a",
      "--primary-color": "#1565c0", "--accent-color": "#b45309", "--text-primary-color": "#ffffff",
      "--success-color": "#1b7a43", "--warning-color": "#8a5300", "--error-color": "#b3261e", "--info-color": "#0b6bcb",
      "--divider-color": "rgba(0,0,0,.14)", "--input-fill-color": "rgba(0,0,0,.04)", "--input-ink-color": "#1a1a1a",
      "--state-active-color": "#1565c0", "--state-inactive-color": "#666666", "--state-icon-color": "#555555",
      "--state-unavailable-color": "#777777", "--state-icon-error-color": "#b3261e",
      "--ha-font-family-body": "Arial, Helvetica, sans-serif", "--ha-font-family-heading": "Arial, Helvetica, sans-serif", "--ha-font-family-code": "ui-monospace, Menlo, monospace",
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
      "--ha-font-family-body": "Arial, Helvetica, sans-serif", "--ha-font-family-heading": "Arial, Helvetica, sans-serif", "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
    "accent": {
      colorScheme: "light",
      "--primary-background-color": "#fff8f0", "--secondary-background-color": "#f3e9dc",
      "--card-background-color": "#fffdf9", "--ha-card-background": "#fffdf9",
      "--ha-card-border-color": "#d9c7b0", "--ha-card-border-width": "1px", "--ha-card-border-radius": "14px",
      "--ha-card-box-shadow": "0 2px 6px rgba(80,40,10,.08)",
      "--primary-text-color": "#24160c", "--secondary-text-color": "#5b4636", "--disabled-text-color": "#7d6b5d",
      "--primary-color": "#8a1a5f", "--accent-color": "#8a1a5f", "--text-primary-color": "#ffffff",
      "--success-color": "#176b4b", "--warning-color": "#7a4c00", "--error-color": "#a51d2d", "--info-color": "#005a9c",
      "--divider-color": "rgba(60,30,10,.18)", "--input-fill-color": "rgba(138,26,95,.06)", "--input-ink-color": "#24160c",
      "--state-active-color": "#8a1a5f", "--state-inactive-color": "#6b5646", "--state-icon-color": "#5b4636",
      "--state-unavailable-color": "#7d6b5d", "--state-icon-error-color": "#a51d2d",
      "--ha-font-family-body": "Verdana, sans-serif", "--ha-font-family-heading": "Georgia, serif", "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
    "high-contrast": {
      colorScheme: "dark",
      "--primary-background-color": "#000000", "--secondary-background-color": "#000000",
      "--card-background-color": "#000000", "--ha-card-background": "#000000",
      "--ha-card-border-color": "#ffffff", "--ha-card-border-width": "2px", "--ha-card-border-radius": "4px",
      "--ha-card-box-shadow": "none",
      "--primary-text-color": "#ffffff", "--secondary-text-color": "#f0f0f0", "--disabled-text-color": "#c8c8c8",
      "--primary-color": "#ffff00", "--accent-color": "#00ffff", "--text-primary-color": "#000000",
      "--success-color": "#00ff88", "--warning-color": "#ffcc00", "--error-color": "#ff6666", "--info-color": "#66ccff",
      "--divider-color": "#ffffff", "--input-fill-color": "#1a1a1a", "--input-ink-color": "#ffffff",
      "--state-active-color": "#ffff00", "--state-inactive-color": "#ffffff", "--state-icon-color": "#ffffff",
      "--state-unavailable-color": "#d0d0d0", "--state-icon-error-color": "#ff6666",
      "--ha-font-family-body": "Arial, Helvetica, sans-serif", "--ha-font-family-heading": "Arial, Helvetica, sans-serif", "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
    "custom-surfaces": {
      colorScheme: "dark",
      "--primary-background-color": "#0f1020", "--secondary-background-color": "#15162b",
      "--card-background-color": "#191b33", "--ha-card-background": "#1f2140",
      "--ha-card-border-color": "#3b3f6b", "--ha-card-border-width": "1px", "--ha-card-border-radius": "20px",
      "--ha-card-box-shadow": "0 8px 24px rgba(0,0,0,.35)",
      "--primary-text-color": "#f4f1ff", "--secondary-text-color": "#c3bfe0", "--disabled-text-color": "#a29dc4",
      "--primary-color": "#c4b2ff", "--accent-color": "#ffcc80", "--text-primary-color": "#15102b",
      "--success-color": "#7ee2b8", "--warning-color": "#ffd27a", "--error-color": "#ff8fa3", "--info-color": "#7fd1ff",
      "--divider-color": "rgba(200,190,255,.22)", "--input-fill-color": "rgba(200,190,255,.08)", "--input-ink-color": "#f4f1ff",
      "--state-active-color": "#c4b2ff", "--state-inactive-color": "#b6b1d6", "--state-icon-color": "#c3bfe0",
      "--state-unavailable-color": "#a29dc4", "--state-icon-error-color": "#ff8fa3",
      "--ha-font-family-body": "'Trebuchet MS', Verdana, sans-serif", "--ha-font-family-heading": "Georgia, serif", "--ha-font-family-code": "ui-monospace, Menlo, monospace",
    },
  };

  // Rzeczywiste wartości tokenów z zainstalowanego Halcyon 1.10.0-beta.8 (themes/halcyon.yaml).
  // Trzymane osobno od pięciu motywów regresyjnych, aby nie zmieniać ich zestawu.
  const HALCYON_MODERN_FONT = "'-apple-system', BlinkMacSystemFont, 'SF Pro Text', 'Inter', 'Segoe UI Variable Text', 'Segoe UI', Roboto, sans-serif";
  const HALCYON_MODERN_DISPLAY = "'-apple-system', BlinkMacSystemFont, 'SF Pro Display', 'Inter', 'Segoe UI Variable Display', 'Segoe UI', Roboto, sans-serif";
  const HALCYON_SHEEN = "linear-gradient(160deg, rgb(255 255 255 / .2), rgb(255 255 255 / 0) 50%, rgb(0 0 0 / .16))";
  const HALCYON_MODERN_SHAPE = {
    "--halcyon-pad": "1", "--halcyon-gap": "1", "--halcyon-round": "1", "--halcyon-line-width": "1px", "--halcyon-weight-shift": "0", "--halcyon-circle": "50%",
    "--halcyon-font": HALCYON_MODERN_FONT, "--halcyon-font-body": HALCYON_MODERN_FONT, "--halcyon-font-display": HALCYON_MODERN_DISPLAY,
    "--halcyon-font-mono": "ui-monospace, Menlo, monospace", "--ha-card-border-radius": "calc(22px * var(--halcyon-round))", "--ha-card-border-width": "var(--halcyon-line-width)", "--ha-card-box-shadow": "none",
    "--ha-font-family-body": HALCYON_MODERN_FONT, "--ha-font-family-heading": HALCYON_MODERN_DISPLAY,
  };
  const HALCYON_THEMES = {
    "halcyon-modern-dark": Object.assign({ colorScheme: "dark", "--hx-g": HALCYON_SHEEN }, HALCYON_MODERN_SHAPE, {
      "--primary-background-color": "#0b0e13", "--card-background-color": "#11161c", "--ha-card-background": "#1a1f29",
      "--ha-card-border-color": "rgba(160, 200, 255, 0.06)", "--divider-color": "rgba(160, 200, 255, 0.06)",
      "--primary-text-color": "#e9eef4", "--secondary-text-color": "#7f8a97", "--disabled-text-color": "#4c5662", "--text-primary-color": "#ffffff",
      "--primary-color": "#8e9dff", "--accent-color": "#8e9dff", "--state-active-color": "#8e9dff", "--state-inactive-color": "#7f8a97", "--state-icon-color": "#7f8a97",
      "--state-unavailable-color": "#8a93a5", "--success-color": "#4ade9a", "--warning-color": "#f2c35c", "--error-color": "#ff6b6b",
      "--halcyon-green": "#7ee2a8", "--halcyon-orange": "#ffb36b", "--halcyon-red": "#ff7a90", "--halcyon-cyan": "#6fd3ff", "--halcyon-yellow": "#f5d76e", "--halcyon-purple": "#c79bff", "--halcyon-blue": "#6fb8ff",
      "--halcyon-surface": "#151922", "--halcyon-surface-2": "#242933", "--halcyon-surface-3": "#222834", "--halcyon-bg": "#0b0e13", "--halcyon-bg-2": "#0d1016",
      "--halcyon-muted": "#8a93a5", "--halcyon-faint": "#6a7587", "--halcyon-text-3": "#aab2c3", "--halcyon-text-2": "#c9cfdc", "--halcyon-text": "#eef1f7", "--halcyon-strong": "#ffffff",
      "--halcyon-accent": "#8e9dff", "--halcyon-accent-2": "#a3b0ff", "--halcyon-accent-3": "#b6c0ff", "--halcyon-accent-text": "#c3cbff", "--halcyon-ink": "#0f1222",
      "--halcyon-teal": "#5ec4b6", "--halcyon-red": "#ff7a90", "--halcyon-line": "rgba(255, 255, 255, 0.07)",
    }),
    "halcyon-modern-light": Object.assign({ colorScheme: "light", "--hx-g": HALCYON_SHEEN }, HALCYON_MODERN_SHAPE, {
      "--primary-background-color": "#eef1f6", "--card-background-color": "#ffffff", "--ha-card-background": "#ffffff",
      "--ha-card-border-color": "rgba(15, 23, 42, 0.08)", "--divider-color": "rgba(15, 23, 42, 0.08)",
      "--primary-text-color": "#151a24", "--secondary-text-color": "#606777", "--disabled-text-color": "#a3aab6", "--text-primary-color": "#ffffff",
      "--primary-color": "#5563e0", "--accent-color": "#5563e0", "--state-active-color": "#5563e0", "--state-inactive-color": "#606777", "--state-icon-color": "#798295",
      "--state-unavailable-color": "#606777", "--success-color": "#1f9e5f", "--warning-color": "#c9971f", "--error-color": "#d9475f",
      "--halcyon-green": "#1f9e5f", "--halcyon-orange": "#d9822b", "--halcyon-red": "#d9475f", "--halcyon-cyan": "#1b8fc4", "--halcyon-yellow": "#b8961c", "--halcyon-purple": "#8a5cd6", "--halcyon-blue": "#2f7fd6",
      "--halcyon-surface": "#ffffff", "--halcyon-surface-2": "#f2f4f8", "--halcyon-surface-3": "#e7eaf0", "--halcyon-bg": "#e8ecf2", "--halcyon-bg-2": "#eef1f6",
      "--halcyon-muted": "#606777", "--halcyon-faint": "#798295", "--halcyon-text-3": "#4f5767", "--halcyon-text-2": "#363d4b", "--halcyon-text": "#151a24", "--halcyon-strong": "#0b0e14",
      "--halcyon-accent": "#5563e0", "--halcyon-accent-2": "#4855d4", "--halcyon-accent-3": "#3f4bc4", "--halcyon-accent-text": "#3f4bc4", "--halcyon-ink": "#ffffff",
      "--halcyon-teal": "#2b8f83", "--halcyon-red": "#d9475f", "--halcyon-line": "rgba(15, 23, 42, 0.08)",
    }),
    "halcyon-tactile-dark": {
      colorScheme: "dark", "--halcyon-pad": "1.12", "--halcyon-gap": "1.15", "--halcyon-round": "1.1", "--halcyon-line-width": "1px", "--halcyon-weight-shift": "0", "--halcyon-circle": "50%", "--halcyon-style": "tactile",
      "--halcyon-font": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      "--halcyon-font-body": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      "--halcyon-font-display": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      "--halcyon-label-font": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", "--halcyon-label-case": "none", "--halcyon-label-spacing": "normal",
      "--halcyon-num-font": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", "--halcyon-num-weight": "700", "--halcyon-num-spacing": "-0.02em", "--halcyon-display-spacing": "-0.01em",
      "--ha-card-border-radius": "calc(22px * var(--halcyon-round))", "--ha-card-border-width": "var(--halcyon-line-width)", "--ha-card-box-shadow": "none",
      "--ha-font-family-body": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      "--ha-font-family-heading": "'Nunito', ui-rounded, 'SF Pro Rounded', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      "--primary-background-color": "#25272b", "--card-background-color": "#27292e", "--ha-card-background": "#27292e",
      "--ha-card-border-color": "rgba(255, 255, 255, 0.06)", "--divider-color": "rgba(255, 255, 255, 0.06)",
      "--primary-text-color": "#e9eaec", "--secondary-text-color": "#a0a3a9", "--disabled-text-color": "#7f838d", "--text-primary-color": "#1b1c1f",
      "--primary-color": "#f08a4b", "--accent-color": "#f08a4b", "--state-active-color": "#f08a4b", "--state-inactive-color": "#a0a3a9", "--state-icon-color": "#a0a3a9",
      "--state-unavailable-color": "#a0a3a9", "--success-color": "#7ccf8a", "--warning-color": "#e8c55c", "--error-color": "#ff7a70",
      "--halcyon-green": "#7ccf8a", "--halcyon-orange": "#f08a4b", "--halcyon-red": "#ff7a70", "--halcyon-cyan": "#6fc3e8", "--halcyon-yellow": "#e8c55c", "--halcyon-purple": "#b59bff", "--halcyon-blue": "#6fa8ff",
      "--halcyon-surface": "#27292e", "--halcyon-surface-2": "#2f3237", "--halcyon-surface-3": "#34373d", "--halcyon-bg": "#25272b", "--halcyon-bg-2": "#202226",
      "--halcyon-muted": "#a0a3a9", "--halcyon-faint": "#7f838d", "--halcyon-text-3": "#a9acb3", "--halcyon-text-2": "#c9cbd0", "--halcyon-text": "#e9eaec", "--halcyon-strong": "#ffffff",
      "--halcyon-accent": "#f08a4b", "--halcyon-accent-2": "#f59a5f", "--halcyon-accent-3": "#e07a3b", "--halcyon-accent-text": "#f5a06a", "--halcyon-ink": "#1b1c1f",
      "--halcyon-on": "#30333a", "--halcyon-on-ink": "#f5a06a", "--halcyon-on-shadow": "-3px -3px 8px rgba(255, 255, 255, 0.05), 4px 4px 10px rgba(0, 0, 0, 0.5)",
      "--halcyon-tile-shadow": "-4px -4px 10px rgba(255, 255, 255, 0.04), 5px 5px 12px rgba(0, 0, 0, 0.45)", "--halcyon-line": "rgba(255, 255, 255, 0.06)",
    },
  };

  // Test-only snapshot generated from Halcyon v1.15.2 themes/halcyon.yaml (all 11 profiles, every shipped mode).
  const HALCYON_PROFILE_THEMES = window.__HALCYON_THEMES_V1152__ || {};

  function applyTheme(name) {
    const theme = THEMES[name] || HALCYON_THEMES[name] || HALCYON_PROFILE_THEMES[name];
    if (!theme) throw new Error("Nieznany motyw testowy: " + name);
    const root = document.documentElement;
    for (const key of Array.from(root.style)) if (key.startsWith("--")) root.style.removeProperty(key);
    for (const [key, value] of Object.entries(theme)) { if (key !== "colorScheme") root.style.setProperty(key, value); }
    root.style.colorScheme = theme.colorScheme || "light";
    root.dataset.testTheme = name;
    return name;
  }

  function clone(value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); }
  function freshTimestamp() { return new Date().toISOString(); }
  function id(key) {
    const entityId = window.WANAS_ADAPTIVE_FIXTURE_IDS && window.WANAS_ADAPTIVE_FIXTURE_IDS[key];
    if (!entityId) throw new Error("Nieznana encja: " + key);
    return entityId;
  }

  function baseStates() {
    const states = clone(window.WANAS_ADAPTIVE_STATES || {});
    const now = freshTimestamp();
    for (const s of Object.values(states)) { s.last_updated = now; s.last_changed = now; }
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
        states[oldId].entity_id = nextId;
        renamed[nextId] = states[oldId];
      }
      states = renamed;
    }
    for (const [key, value] of Object.entries(options.byKey || {})) {
      const entityId = entityIdFor(key);
      if (!states[entityId]) { states[entityId] = { entity_id: entityId, state: String(value), attributes: {} }; }
      states[entityId].state = String(value);
      states[entityId].last_updated = freshTimestamp();
    }
    for (const [key, patch] of Object.entries(options.removeByKey || {})) { if (patch) delete states[entityIdFor(key)]; }
    for (const [key, attrs] of Object.entries(options.attrsByKey || {})) {
      const entityId = entityIdFor(key);
      if (states[entityId]) states[entityId].attributes = Object.assign({}, states[entityId].attributes, clone(attrs));
    }
    for (const [entityId, value] of Object.entries(options.rawStates || {})) {
      if (states[entityId]) { states[entityId].state = String(value); states[entityId].last_updated = freshTimestamp(); }
    }
    for (const entityId of options.rawRemove || []) delete states[entityId];

    const deviceId = options.deviceId === undefined ? "dev-mock-wanas" : options.deviceId;
    const entities = {}; const devices = {};
    if (deviceId) {
      devices[deviceId] = { id: deviceId, identifiers: [["wanas", options.integrationDeviceId || "integration-device-mock"]], name: "Wanas 355V XF (mock)" };
      if (options.deviceMeta) Object.assign(devices[deviceId], clone(options.deviceMeta));
      const omitted = new Set(options.omitRegistryKeys || []);
      const platformByKey = options.platformByKey || {};
      const translationByKey = options.translationByKey || {};
      for (const key of Object.keys(I.ENTITY_META)) {
        if (omitted.has(key)) continue;
        const entityId = entityIdFor(key);
        const entry = { entity_id: entityId, device_id: options.registryDeviceId && options.registryDeviceId[key] ? options.registryDeviceId[key] : deviceId, platform: platformByKey[key] || "wanas", translation_key: translationByKey[key] || key };
        if (options.registryNames && options.registryNames[key]) entry.name = options.registryNames[key];
        entities[entityId] = entry;
      }
      if (options.extraDevices) Object.assign(devices, clone(options.extraDevices));
      if (options.extraEntities) Object.assign(entities, clone(options.extraEntities));
    } else if (options.extraEntities) {
      Object.assign(entities, clone(options.extraEntities));
    }
    let wanasCallCount = 0;
    const hass = {
      states, entities, devices, areas: {},
      locale: { language: "pl-PL", time_format: options.timeFormat || "24" },
      language: "pl",
      themes: { theme: "mock" },
      callService(domain, service, rawData) {
        const data = clone(rawData || {});
        const call = { domain, service, data, at: Date.now() };
        test.serviceCalls.push(call);
        if (typeof options.onServiceCall === "function") {
          try { options.onServiceCall(call, hass, states); } catch (err) { return Promise.reject(err); }
        }
        if (options.rejectAll) return Promise.reject(new Error("Symulowany błąd usługi mock"));
        if (options.neverResolve) return new Promise(() => {});
        if (options.delayMs > 0) return new Promise((resolve, reject) => setTimeout(() => { try { resolve(applyService(domain, service, data)); } catch (err) { reject(err); } }, options.delayMs));
        return Promise.resolve(applyService(domain, service, data));
      },
      callWS(msg) { test.wsCalls.push(clone(msg)); return Promise.reject(new Error("Zablokowane callWS w teście")); },
    };
    if (options.nativeLocaleFormat) {
      const months = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
      hass.formatEntityState = (stateObj) => {
        const state = String(stateObj && stateObj.state !== undefined ? stateObj.state : "");
        const entityId = stateObj && stateObj.entity_id ? stateObj.entity_id : Object.keys(states).find((key) => states[key] === stateObj);
        if (entityId === entityIdFor("device_time")) {
          const m = /^(\d{1,2}):(\d{2})/.exec(state);
          if (m) return `${Number(m[1])}:${m[2]}`;
        }
        if (entityId === entityIdFor("device_date")) {
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(state);
          if (m) return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
        }
        return "";
      };
    }
    function applyService(domain, service, data) {
      if (domain === "wanas" && service === "update_weekly_schedule_zone") {
        wanasCallCount += 1;
        if (options.rejectWanas) throw new Error("Symulowany błąd zapisu harmonogramu mock");
        if (options.failWanasOnCall === wanasCallCount) throw new Error("Symulowany częściowy błąd zapisu harmonogramu mock");
        if (options.timeoutWanasOnCall === wanasCallCount) return new Promise(() => {});
        if (!options.dropSchedule) {
          const schedule = states[entityIdFor("weekly_schedule")];
          if (schedule) {
            I.updateScheduleStateFromService(schedule, data);
            schedule.last_updated = freshTimestamp();
            schedule.last_changed = schedule.last_updated;
          }
        }
        return undefined;
      }
      if (domain === "switch" && (service === "turn_on" || service === "turn_off")) {
        const s = states[data.entity_id];
        if (s) { s.state = service === "turn_on" ? "on" : "off"; s.last_updated = freshTimestamp(); }
        return undefined;
      }
      if (domain === "number" && service === "set_value") {
        if (options.rejectNumber) throw new Error("Symulowany błąd zapisu liczby mock");
        const s = states[data.entity_id];
        if (s) { s.state = String(data.value); s.last_updated = freshTimestamp(); }
        return undefined;
      }
      if (domain === "time" && service === "set_value") {
        if (options.rejectTime) throw new Error("Symulowany błąd zapisu czasu mock");
        const s = states[data.entity_id];
        if (s) { s.state = String(data.time); s.last_updated = freshTimestamp(); s.last_changed = s.last_updated; }
        return undefined;
      }
      return undefined;
    }
    return hass;
  }

  window.addEventListener("hass-more-info", (event) => {
    test.moreInfoEvents.push(clone(event.detail || {}));
  }, true);

  function resetRecorders() {
    test.serviceCalls.length = 0; test.wsCalls.length = 0; test.moreInfoEvents.length = 0;
    test.jsErrors.length = 0; test.consoleErrors.length = 0; test.consoleWarnings.length = 0;
  }

  function loadCard(config, hass) {
    stage.innerHTML = '<wanas-adaptive-v3-card id="wa3-card"></wanas-adaptive-v3-card>';
    const card = stage.querySelector("#wa3-card");
    card.setConfig(clone(config));
    card.hass = hass;
    return card;
  }

  function mountEditor(config, hass) {
    stage.innerHTML = '<wanas-adaptive-v3-card-editor id="wa3-editor"></wanas-adaptive-v3-card-editor>';
    const editor = stage.querySelector("#wa3-editor");
    const events = [];
    editor.addEventListener("config-changed", (event) => events.push(clone(event.detail && event.detail.config)));
    editor.setConfig(clone(config));
    editor.hass = hass;
    return { editor, events };
  }

  function waitFrames(count = 2) {
    return new Promise((resolve) => {
      let left = count;
      const step = () => { left -= 1; if (left <= 0) resolve(); else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function waitMs(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
  async function waitFor(fn, timeoutMs = 1200, intervalMs = 15) {
    const deadline = performance.now() + timeoutMs;
    while (performance.now() < deadline) {
      try { if (fn()) return true; } catch (_err) { /* retry */ }
      await waitMs(intervalMs);
    }
    try { return !!fn(); } catch (_err) { return false; }
  }

  function q(card, selector) { return card && card.shadowRoot ? card.shadowRoot.querySelector(selector) : null; }
  function qa(card, selector) { return card && card.shadowRoot ? Array.from(card.shadowRoot.querySelectorAll(selector)) : []; }
  function modalHost() { return document.querySelector('[data-wa3-modal="open"]'); }
  function modalRoot() {
    const h = modalHost();
    if (!h) return null;
    return h.dataset.wa3ModalHost === "native" ? h : (h.shadowRoot || h);
  }
  function modalQuery(selector) { const r = modalRoot(); return r ? r.querySelector(selector) : null; }
  function modalQueryAll(selector) { const r = modalRoot(); return r ? Array.from(r.querySelectorAll(selector)) : []; }
  function deepActive(root) { return root && root.activeElement ? root.activeElement : document.activeElement; }
  function isVisible(el) {
    if (!el) return false;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  }
  function closeModalByCancel() {
    const r = modalRoot();
    if (!r) return;
    const cancel = r.querySelector('[data-modal-action="cancel"]');
    if (cancel) cancel.click();
  }

  // Opcjonalne stuby natywnych komponentów HA do testów gałęzi natywnej.
  function defineNativeStubs() {
    if (!customElements.get("ha-switch")) {
      customElements.define("ha-switch", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._checked = false;
          this.shadowRoot.innerHTML = `<style>:host{display:inline-block;width:48px;height:28px;vertical-align:middle}input{width:48px;height:28px;margin:0;accent-color:var(--primary-color,CanvasText)}</style><input type="checkbox" role="switch" aria-label="switch">`;
          const input = this.shadowRoot.querySelector("input");
          input.addEventListener("change", () => {
            this._checked = input.checked;
            this.toggleAttribute("checked", this._checked);
            this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
          });
        }
        connectedCallback() {
          const input = this.shadowRoot.querySelector("input");
          this._checked = this.hasAttribute("checked") || this._checked;
          input.checked = this._checked;
          input.disabled = this.hasAttribute("disabled");
        }
        get checked() { return this._checked; }
        set checked(v) { this._checked = !!v; const input = this.shadowRoot.querySelector("input"); if (input) input.checked = this._checked; }
        get disabled() { return this.hasAttribute("disabled"); }
        set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
      });
    }
    if (!customElements.get("ha-control-slider")) {
      customElements.define("ha-control-slider", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._min = 0; this._max = 100; this._step = 1; this._value = 0; this._disabled = false;
          this.shadowRoot.innerHTML = `<style>:host{display:block;width:100%}input{width:100%;height:44px;margin:0;accent-color:var(--primary-color,CanvasText)}</style><input type="range" class="native-range">`;
          const input = this.shadowRoot.querySelector("input");
          const emit = () => {
            if (this._disabled) return;
            this._value = Number(input.value);
            this.dispatchEvent(new CustomEvent("value-changed", { detail: { value: this._value }, bubbles: true, composed: true }));
          };
          input.addEventListener("input", emit);
          input.addEventListener("change", emit);
        }
        connectedCallback() { this._sync(); }
        _sync() {
          const input = this.shadowRoot.querySelector("input"); if (!input) return;
          input.min = this._min; input.max = this._max; input.step = this._step; input.value = this._value; input.disabled = this._disabled;
          input.setAttribute("aria-label", this._label || this.getAttribute("aria-label") || "");
        }
        get min() { return this._min; } set min(v) { this._min = Number(v); this._sync(); }
        get max() { return this._max; } set max(v) { this._max = Number(v); this._sync(); }
        get step() { return this._step; } set step(v) { this._step = Number(v); this._sync(); }
        get value() { return this._value; } set value(v) { this._value = Number(v); this._sync(); }
        get label() { return this._label || ""; } set label(v) { this._label = String(v); this._sync(); }
        get unit() { return this._unit || ""; } set unit(v) { this._unit = String(v); }
        get showHandle() { return true; } set showHandle(_v) { /* stub */ }
        get disabled() { return this._disabled; } set disabled(v) { this._disabled = !!v; this._sync(); }
        _simulateInput(v) { const input = this.shadowRoot.querySelector("input"); input.value = String(v); input.dispatchEvent(new Event("input", { bubbles: true, composed: true })); }
      });
    }
    if (!customElements.get("ha-slider")) {
      customElements.define("ha-slider", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._min = 0; this._max = 100; this._step = 1; this._value = 0; this._disabled = false;
          this.shadowRoot.innerHTML = `<style>:host{display:inline-block;width:100px;height:240px}input{writing-mode:vertical-lr;direction:rtl;width:100%;height:240px;margin:0;accent-color:var(--primary-color,CanvasText)}</style><input type="range" class="native-vslider">`;
          const input = this.shadowRoot.querySelector("input");
          const emit = (type) => {
            if (this._disabled) return;
            this._value = Number(input.value);
            this.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
          };
          input.addEventListener("input", () => emit("input"));
          input.addEventListener("change", () => emit("change"));
        }
        connectedCallback() {
          if (this.getAttribute("orientation") === "vertical") { this.setAttribute("aria-orientation", "vertical"); }
          this._sync();
        }
        _sync() {
          const input = this.shadowRoot.querySelector("input"); if (!input) return;
          input.min = this._min; input.max = this._max; input.step = this._step; input.value = this._value; input.disabled = this._disabled;
          const label = this.getAttribute("accessible-label") || this.getAttribute("aria-label") || "";
          input.setAttribute("aria-label", label); this.setAttribute("aria-label", label);
        }
        get min() { return this._min; } set min(v) { this._min = Number(v); this._sync(); }
        get max() { return this._max; } set max(v) { this._max = Number(v); this._sync(); }
        get step() { return this._step; } set step(v) { this._step = Number(v); this._sync(); }
        get value() { return this._value; } set value(v) { this._value = Number(v); this._sync(); }
        get disabled() { return this._disabled; } set disabled(v) { this._disabled = !!v; this._sync(); }
        focus(opts) { const input = this.shadowRoot.querySelector("input"); if (input) input.focus(opts); }
        _simulateInput(v) { const input = this.shadowRoot.querySelector("input"); input.value = String(v); input.dispatchEvent(new Event("input", { bubbles: true, composed: true })); }
      });
    }
    if (!customElements.get("ha-adaptive-dialog")) {
      customElements.define("ha-adaptive-dialog", class extends HTMLElement {
        constructor() {
          super();
          this.attachShadow({ mode: "open" });
          this._open = false;
          this.shadowRoot.innerHTML = `<style>:host{display:none;position:fixed;inset:0;z-index:2147482000;align-items:center;justify-content:center;background:rgba(0,0,0,.35);font-family:var(--ha-font-family-body,inherit)}:host([open]){display:flex}.panel{width:min(92vw,380px);max-height:90vh;overflow:auto;background:var(--card-background-color,Canvas);color:var(--primary-text-color,CanvasText);border-radius:var(--ha-card-border-radius,20px);padding:18px;border:1px solid var(--ha-card-border-color,var(--divider-color,currentColor))}.subtitle{color:var(--secondary-text-color,CanvasText);font-size:13px}.title{font-family:var(--ha-font-family-heading,inherit);font-size:22px;font-weight:500;margin-bottom:6px}.close{float:right;min-width:44px;min-height:44px}</style><div class="panel" role="dialog" aria-modal="true"><button type="button" class="close" aria-label="Zamknij">×</button><div class="subtitle"></div><div class="title"></div><div class="content"><slot></slot></div></div>`;
          this.shadowRoot.querySelector(".close").addEventListener("click", () => { this.open = false; });
        }
        connectedCallback() { this._sync(); }
        _sync() {
          this.toggleAttribute("open", this._open);
          const r = this.shadowRoot;
          r.querySelector(".title").textContent = this.headerTitle || "";
          r.querySelector(".subtitle").textContent = this.headerSubtitle || "";
          const panel = r.querySelector(".panel");
          panel.setAttribute("aria-label", this.accessibleLabel || this.headerTitle || "Dialog");
        }
        get open() { return this._open; }
        set open(v) {
          const next = !!v;
          if (next === this._open) { this._sync(); return; }
          this._open = next;
          this._sync();
          if (!next) this.dispatchEvent(new Event("closed"));
        }
        get width() { return this._width; } set width(v) { this._width = v; }
        get type() { return this._type; } set type(v) { this._type = v; }
        get flexContent() { return this._flexContent; } set flexContent(v) { this._flexContent = v; }
        get headerTitle() { return this._headerTitle || ""; } set headerTitle(v) { this._headerTitle = String(v); this._sync(); }
        get headerSubtitle() { return this._headerSubtitle || ""; } set headerSubtitle(v) { this._headerSubtitle = String(v); this._sync(); }
        get headerSubtitlePosition() { return this._headerSubtitlePosition || ""; } set headerSubtitlePosition(v) { this._headerSubtitlePosition = String(v); }
        get accessibleLabel() { return this._accessibleLabel || ""; } set accessibleLabel(v) { this._accessibleLabel = String(v); this._sync(); }
      });
    }
  }

  window.__WA3_TEST__ = {
    api: {
      themes: Object.keys(THEMES), THEMES, halcyonThemes: Object.keys(HALCYON_THEMES), HALCYON_THEMES,
      halcyonProfileThemes: Object.keys(HALCYON_PROFILE_THEMES), HALCYON_PROFILE_THEMES, applyTheme, makeHass, baseStates, resetRecorders, loadCard, mountEditor,
      waitFrames, waitMs, waitFor, q, qa, modalHost, modalRoot, modalQuery, modalQueryAll, deepActive, isVisible, closeModalByCancel,
      defineNativeStubs, stage, clone, id, internals: I,
      setStageWidth(width) { stage.style.width = width + "px"; stage.style.maxWidth = width + "px"; },
      resetStageWidth() { stage.style.width = "100%"; stage.style.maxWidth = "980px"; },
      clearStorage() { try { window.localStorage.clear(); } catch (_err) { /* ignore */ } },
    },
    results: null,
  };

  applyTheme("default-light");
})();
