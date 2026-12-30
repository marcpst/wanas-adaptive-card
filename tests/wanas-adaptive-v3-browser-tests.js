/* Focused functional and visual browser tests for WANAS Adaptive Card (mock Home Assistant only). */
(function () {
  "use strict";
  const T = window.__WA3_TEST__;
  const api = T.api;
  const test = window.__WA_TEST__;
  let passed = 0;
  const failures = [];
  const groups = [];

  const check = (condition, message) => { if (condition) { passed += 1; return true; } failures.push(message); return false; };
  const eq = (actual, expected, message) => check(actual === expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  const text = (element) => element ? (element.textContent || "").replace(/\s+/g, " ").trim() : "";
  const q = (card, selector) => api.q(card, selector);
  const qa = (card, selector) => api.qa(card, selector);
  const baseConfig = (extra = {}) => Object.assign({ type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "Rekuperacja", sections: {}, entities: {}, tiles: [] }, extra);

  async function group(name, fn) {
    const before = passed; const failedBefore = failures.length;
    try { await fn(); } catch (error) { failures.push(`${name}: exception ${error && error.message || error}`); }
    groups.push({ name, passed: passed - before, failed: failures.length - failedBefore });
  }
  function cleanup() {
    const card = document.getElementById("wa3-card");
    if (card && typeof card._closeModal === "function") { try { card._closeModal(false); } catch (_error) { /* ignore */ } }
    document.querySelectorAll('[data-wa3-modal="open"]').forEach((element) => element.remove());
    api.stage.innerHTML = "";
    api.resetRecorders();
    api.resetStageWidth();
    api.clearStorage();
  }
  async function fresh(config = baseConfig(), options = {}, open = null) {
    cleanup();
    const hass = api.makeHass(options);
    const card = api.loadCard(config, hass);
    await api.waitFrames(2);
    if (open) await openSection(card, open);
    return { card, hass };
  }
  async function openSection(card, name) {
    const button = q(card, `[data-wa3-header-nav="${name}"]`);
    check(!!button, `navigation pill ${name} exists`);
    if (button && button.getAttribute("aria-pressed") !== "true") { button.click(); await api.waitFrames(2); }
    return button;
  }
  async function setRange(element, value, commit) {
    if (!element) return false;
    element.value = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (commit) element.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    await api.waitFrames(1);
    return true;
  }
  async function setInput(element, value) {
    if (!element) return false;
    element.value = String(value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    await api.waitFrames(1);
    return true;
  }

  function parseColor(value) {
    const input = String(value || "").trim();
    let match = /^rgba?\(([^)]+)\)$/i.exec(input);
    if (match) {
      const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
    match = /^color\(srgb\s+([^)]+)\)$/i.exec(input);
    if (match) {
      const parts = match[1].split(/[\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0] * 255, g: parts[1] * 255, b: parts[2] * 255, a: parts.length > 3 ? parts[3] : 1 };
    }
    return null;
  }
  function contrast(foreground, background) {
    const fg = parseColor(foreground); const bg = parseColor(background);
    if (!fg || !bg || fg.a < 0.95 || bg.a < 0.95) return 0;
    const luminance = (color) => {
      const channel = (value) => { const v = value / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
    };
    const a = luminance(fg); const b = luminance(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  function inside(inner, outer, tolerance = 2) {
    return inner.left >= outer.left - tolerance && inner.right <= outer.right + tolerance && inner.top >= outer.top - tolerance && inner.bottom <= outer.bottom + tolerance;
  }
  function noHorizontalOverflow(card, label) {
    const root = q(card, ".wa3-root"); const cardEl = q(card, ".wa3-card");
    check(!!root && !!cardEl && api.isVisible(cardEl), `${label}: card is rendered and visible`);
    check(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `${label}: no horizontal overflow (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
    check(root.scrollWidth <= Math.ceil(root.clientWidth) + 1, `${label}: root has no horizontal overflow (${root.scrollWidth}/${root.clientWidth})`);
    check(document.documentElement.scrollWidth <= window.innerWidth + 1, `${label}: document has no horizontal overflow`);
  }
  function assertMainView(card, label) {
    const title = q(card, ".wa3-card-title");
    const cardEl = q(card, ".wa3-card");
    eq(text(title), "Rekuperacja", `${label}: title`);
    check(api.isVisible(title) && parseFloat(getComputedStyle(title).fontSize) >= 20, `${label}: title is readable`);
    const titleContrast = contrast(getComputedStyle(title).color, getComputedStyle(cardEl).backgroundColor);
    check(titleContrast >= 4.5, `${label}: title contrast ${titleContrast.toFixed(2)} >= 4.5`);

    const telemetry = qa(card, ".wa3-telemetry-tile");
    eq(telemetry.length, 2, `${label}: two telemetry tiles`);
    check(telemetry.every((tile) => api.isVisible(tile)), `${label}: telemetry tiles visible`);
    const efficiency = q(card, "[data-wa3-efficiency]");
    const reading = efficiency && efficiency.querySelector(".wa3-efficiency-value");
    const unit = efficiency && efficiency.querySelector(".wa3-efficiency-unit");
    const gauge = efficiency && efficiency.querySelector("[data-wa3-efficiency-gauge]");
    check(!!reading && !!unit && !!gauge && api.isVisible(reading) && api.isVisible(unit), `${label}: efficiency reading, unit and gauge visible`);
    const rr = reading.getBoundingClientRect(); const ur = unit.getBoundingClientRect(); const gr = gauge.getBoundingClientRect();
    check(rr.right <= gr.left + 6 && ur.right <= gr.left + 6, `${label}: reading and unit do not collide with gauge (${rr.right.toFixed(1)}/${ur.right.toFixed(1)} vs ${gr.left.toFixed(1)})`);
    check(inside(rr, efficiency.getBoundingClientRect(), 3) && inside(gr, efficiency.getBoundingClientRect(), 3), `${label}: efficiency contents stay inside tile`);
    const readingContrast = contrast(getComputedStyle(reading).color, getComputedStyle(efficiency).backgroundColor);
    check(readingContrast >= 4.5, `${label}: main reading contrast ${readingContrast.toFixed(2)} >= 4.5`);

    const tiles = qa(card, ".wa3-status-tile");
    eq(tiles.length, 6, `${label}: six compact function tiles`);
    const contentProblems = []; const geometryProblems = []; const typeProblems = [];
    for (const tile of tiles) {
      const key = tile.dataset.wa3Function;
      const tileRect = tile.getBoundingClientRect();
      const head = tile.querySelector(":scope > .wa3-tile-head"); const copy = tile.querySelector(":scope > .wa3-tile-copy");
      const name = head && head.querySelector(".wa3-tile-name"); const value = copy && copy.querySelector(".wa3-tile-value");
      if (!name || !value || !text(name) || !text(value) || !api.isVisible(name) || !api.isVisible(value)) { contentProblems.push(key); continue; }
      const nr = name.getBoundingClientRect(); const vr = value.getBoundingClientRect(); const hr = head.getBoundingClientRect();
      if (!inside(nr, tileRect, 2) || !inside(vr, tileRect, 2) || vr.top < hr.bottom - 1.5) geometryProblems.push(key);
      const ns = getComputedStyle(name); const number = value.querySelector(".wa3-tile-value-number"); const vs = getComputedStyle(number || value);
      if (ns.overflowWrap === "anywhere" || ns.wordBreak === "break-all" || name.scrollWidth > Math.ceil(name.clientWidth) + 3 || value.scrollWidth > Math.ceil(value.clientWidth) + 3 || parseFloat(vs.fontSize) < 16 || parseFloat(ns.fontSize) < 13) typeProblems.push(key);
    }
    check(contentProblems.length === 0, `${label}: all tiles have visible names and values (${contentProblems.join(",")})`);
    check(geometryProblems.length === 0, `${label}: all values stay below the icon/name row inside their tiles (${geometryProblems.join(",")})`);
    check(typeProblems.length === 0, `${label}: tile text remains readable and unclipped without mid-word splitting (${typeProblems.join(",")})`);
    noHorizontalOverflow(card, label);
  }
  async function assertScheduleView(card, label) {
    await openSection(card, "schedule");
    const wrap = q(card, ".wa3-schedule-wrap");
    check(!!wrap && api.isVisible(wrap), `${label}: schedule is visible`);
    const days = qa(card, ".wa3-day");
    check(days.length === 7 && days.every((day) => api.isVisible(day) && day.getBoundingClientRect().width >= 20), `${label}: seven usable weekday buttons`);
    check((text(wrap).match(/\d{2}:\d{2}/g) || []).length >= 5 && /Bieg|Temp/.test(text(wrap)), `${label}: schedule periods and values are rendered`);
    check(wrap.scrollWidth <= Math.ceil(wrap.clientWidth) + 1, `${label}: schedule has no hidden horizontal overflow (${wrap.scrollWidth}/${wrap.clientWidth})`);
    return wrap;
  }
  async function assertSettingsView(card, label) {
    await openSection(card, "settings");
    const list = q(card, "[data-wa3-settings-grid]");
    check(!!list && api.isVisible(list), `${label}: settings list is visible`);
    const tiles = qa(card, "[data-wa3-setting]").filter((tile) => api.isVisible(tile));
    check(tiles.length >= 10 && tiles.every((tile) => text(tile).length > 0), `${label}: settings controls are readable`);
    check(list.scrollWidth <= Math.ceil(list.clientWidth) + 1, `${label}: settings have no hidden horizontal overflow`);
    return list;
  }
  async function assertDiagnosticsView(card, label) {
    const details = q(card, "details[data-wa3-diagnostics-details]");
    check(!!details && text(q(card, ".wa3-diag-summary-title")) === "Diagnostyka", `${label}: diagnostics disclosure exists`);
    const summary = q(card, ".wa3-diag-summary");
    if (details && !details.open) { summary.click(); await api.waitFrames(2); }
    const panel = q(card, "[data-wa3-diag-panel]");
    check(!!panel && details.open && api.isVisible(panel), `${label}: diagnostics panel opens`);
    const rows = qa(card, ".wa3-diag-row").filter((row) => text(row).length > 0);
    check(rows.length >= 20 && text(panel).includes("Wersja karty") && text(panel).includes("3.8.16"), `${label}: diagnostics rows and card version are visible`);
    check(panel.scrollWidth <= Math.ceil(panel.clientWidth) + 1, `${label}: diagnostics panel has no hidden horizontal overflow`);
  }
  async function closeModal(card) {
    const close = api.modalQuery(".wa3-modal-close");
    if (close) close.click(); else if (card && typeof card._closeModal === "function") card._closeModal(false);
    await api.waitFrames(2);
  }

  async function run() {
    await group("initialization and navigation", async () => {
      api.applyTheme("default-light");
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }));
      eq(window.WanasAdaptiveV3Card.version, "3.8.16", "public version");
      eq(window.WanasAdaptiveV3Card.schemaVersion, 4, "public schema version");
      eq(card.dataset.wa3Version, "3.8.16", "card version dataset");
      check(!!customElements.get("wanas-adaptive-v3-card") && !!customElements.get("wanas-adaptive-v3-card-editor"), "card and editor are registered");
      check(api.isVisible(q(card, ".wa3-top-row")) && qa(card, ".wa3-top-pill").length === 3, "status/date/time pills render");
      check(!!q(card, '[data-wa3-header-shortcut="cooler_mode"]') && !!q(card, '[data-wa3-header-shortcut="fireplace_mode"]'), "Cooling and Fireplace shortcuts render");
      eq(qa(card, '[data-wa3-header-nav]').length, 2, "Settings and Schedule navigation pills");
      eq(q(card, ".wa3-settings-list"), null, "settings are initially closed");
      assertMainView(card, "initial light");
      await assertScheduleView(card, "navigation schedule");
      check(q(card, '[data-wa3-header-nav="schedule"]').getAttribute("aria-pressed") === "true" && q(card, ".wa3-settings-list") === null, "opening schedule keeps settings closed");
      await assertSettingsView(card, "navigation settings");
      check(q(card, '[data-wa3-header-nav="settings"]').getAttribute("aria-pressed") === "true" && q(card, ".wa3-schedule-wrap") === null, "switching to settings closes schedule");
      q(card, '[data-wa3-header-nav="settings"]').click();
      await api.waitFrames(2);
      check(q(card, '[data-wa3-header-nav="settings"]').getAttribute("aria-pressed") === "false" && q(card, "[data-wa3-settings-grid]") === null, "second click closes settings");
      eq(test.serviceCalls.length, 0, "rendering and navigation do not call services");
    });

    await group("functional: settings and ventilation control", async () => {
      api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig(), {}, "settings");
      const toggle = q(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      toggle.click();
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "switch service completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "switch", "switch domain");
      eq(test.serviceCalls[0].service, "turn_on", "switch turn_on");
      eq(test.serviceCalls[0].data.entity_id, api.id("summer_bypass_mode"), "switch entity mapping");
      eq(hass.states[api.id("summer_bypass_mode")].state, "on", "switch state applied without writing config");
      check(toggle.getAttribute("aria-checked") === "true" && text(q(card, '[data-wa3-setting-value="summer_bypass_mode"]')) === "włączone", "switch UI follows state");
      toggle.click();
      check(await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy), "second switch service completes");
      eq(test.serviceCalls[1].service, "turn_off", "second click turns switch off");

      api.resetRecorders();
      q(card, '[data-action="open-setting-modal"][data-key="party_mode"]').click();
      await api.waitFrames(2);
      check(!!api.modalHost() && api.isVisible(api.modalQuery('[role="dialog"]')), "numeric setting opens an accessible modal");
      eq(text(api.modalQuery(".wa3-modal-title")), "Impreza", "modal title uses friendly setting label");
      const range = api.modalQuery("input.wa3-vrange");
      check(!!range && getComputedStyle(range).writingMode.includes("vertical"), "vertical range control is rendered");
      await setRange(range, 30, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "range preview updates live");
      eq(test.serviceCalls.length, 0, "preview does not save before interaction ends");
      range.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "settings autosave completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "number", "setting uses number domain");
      eq(test.serviceCalls[0].service, "set_value", "setting uses set_value");
      eq(test.serviceCalls[0].data.entity_id, api.id("party_mode"), "setting entity mapping");
      eq(test.serviceCalls[0].data.value, 30, "saved setting value");
      eq(hass.states[api.id("party_mode")].state, "30", "mock state updated");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "30 min", "setting tile reflects saved value");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "modal stays open with saved value");
      api.resetRecorders();
      await setInput(api.modalQuery("[data-wa3-modal-number]"), 999);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "invalid value is not sent");
      check(text(api.modalQuery(".wa3-modal-error")).includes("zakresie"), "range validation error is shown");
      eq(hass.states[api.id("party_mode")].state, "30", "invalid value leaves device state unchanged");
      await closeModal(card);
      eq(api.modalHost(), null, "close button dismisses modal");
      eq(test.serviceCalls.length, 0, "closing after validation error does not save");

      q(card, '[data-action="open-setting-modal"][data-key="manual_fan_speed"]').click();
      await api.waitFrames(2);
      api.resetRecorders();
      const fan = api.modalQuery("input.wa3-vrange");
      await setRange(fan, 0, true);
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "ventilation speed command completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "number", "fan speed uses number domain");
      eq(test.serviceCalls[0].data.entity_id, api.id("manual_fan_speed"), "fan speed entity mapping");
      eq(test.serviceCalls[0].data.value, 0, "fan speed stop command value");
      eq(hass.states[api.id("manual_fan_speed")].state, "0", "ventilation control state updated");
      check(text(api.modalQuery("[data-wa3-modal-value]")).includes("postój"), "zero speed is presented as stop");
      await closeModal(card);
    });

    await group("functional: schedule editing", async () => {
      api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig(), {}, "schedule");
      await openSection(card, "schedule");
      q(card, '[data-action="select-day"][data-day="1"]').click();
      await api.waitFrames(2);
      api.resetRecorders();
      q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]').click();
      await api.waitFrames(2);
      check(!!api.modalHost(), "schedule speed cell opens modal");
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw wydajność", "speed modal title");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "2", "speed modal initial value");
      const slider = api.modalQuery("input.wa3-vrange");
      await setRange(slider, 3, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "3", "speed preview updates live");
      eq(test.serviceCalls.length, 0, "speed preview is local until commit");
      slider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "schedule speed save completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "wanas", "schedule domain");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "schedule service");
      deepScheduleCheck(test.serviceCalls[0].data, { device_id: "dev-mock-wanas", day: 1, zone: 1, speed: 3 });
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].speed, 3, "mock schedule state updated");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "3", "schedule cell reflects saved speed");
      await closeModal(card);
      eq(test.serviceCalls.length, 1, "closing saved schedule modal does not duplicate service");

      api.resetRecorders();
      q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]').click();
      await api.waitFrames(2);
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw temperaturę", "temperature modal title");
      const temp = api.modalQuery("input.wa3-vrange");
      await setRange(temp, 21, true);
      check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), "schedule temperature save completes");
      await api.waitFrames(2);
      eq(test.serviceCalls[0].data.temp, 21, "temperature payload");
      eq(test.serviceCalls[0].data.speed, undefined, "temperature call omits speed");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "21°C", "schedule cell reflects saved temperature");
      await closeModal(card);
    });

    await group("functional: diagnostics and unavailable data", async () => {
      api.applyTheme("default-light");
      const config = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } });
      const { card, hass } = await fresh(config, { deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "0.2.1", serial_number: "SN-MOCK-001" } });
      const details = q(card, "details[data-wa3-diagnostics-details]");
      check(!!details && !details.open, "diagnostics start collapsed");
      q(card, ".wa3-diag-summary").click();
      await api.waitFrames(2);
      const value = (key) => text(q(card, `[data-wa3-diag-row="${key}"] .wa3-diag-value`));
      check(api.isVisible(q(card, "[data-wa3-diag-panel]")), "diagnostics panel expands");
      eq(value("device-name"), "Wanas 355V XF (mock)", "device name from registry");
      eq(value("manufacturer"), "Wanas", "manufacturer from registry");
      eq(value("model"), "Display V2", "model from registry");
      eq(value("card-version"), "3.8.16", "diagnostics card version");
      eq(value("connection"), "Połączono", "connection status from entity");
      check(value("summary-message").includes("Komunikacja działa poprawnie"), "healthy diagnostics summary");

      hass.states[api.id("outdoor_temp")].state = "unavailable";
      hass.states[api.id("supply_airflow")].state = "unknown";
      delete hass.states[api.id("filter_wear_status")];
      api.resetRecorders();
      card.hass = hass;
      await api.waitFrames(3);
      check(api.isVisible(q(card, ".wa3-card")) && qa(card, ".wa3-status-tile").length === 6, "card remains rendered with unavailable/unknown/missing data");
      const filterTile = q(card, '[data-wa3-function="filter_wear_status"]');
      check(filterTile.classList.contains("wa3-status-tile") && /unavailable|unknown|missing/.test(filterTile.dataset.state || "") && text(filterTile).length > 0, "missing entity degrades to an unavailable tile");
      check(q(card, ".wa3-diag-summary") && value("card-version") === "3.8.16", "diagnostics remains available after state degradation");
      noHorizontalOverflow(card, "degraded data");
      eq(test.jsErrors.length + test.consoleErrors.length, 0, "degraded states do not produce runtime errors");
    });

    const sizes = [280, 390, 610];
    for (const themeName of ["default-light", "default-dark"]) {
      await group(`independence: standard HA ${themeName} without Halcyon`, async () => {
        for (const width of sizes) {
          cleanup(); api.applyTheme(themeName);
          const rootStyle = getComputedStyle(document.documentElement);
          const halcyonProps = Array.from(document.documentElement.style).filter((key) => key.startsWith("--halcyon") || key === "--hx-g");
          eq(halcyonProps.length, 0, `${themeName} ${width}: no Halcyon custom properties are defined`);
          check(typeof window.Halcyon === "undefined" && !customElements.get("halcyon-sensor-card"), `${themeName} ${width}: no Halcyon runtime or elements are loaded`);
          check(!rootStyle.getPropertyValue("--halcyon-pad") && !rootStyle.getPropertyValue("--halcyon-on"), `${themeName} ${width}: inherited Halcyon values are absent`);
          const { card } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } }));
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `${themeName} ${width}px`;
          assertMainView(card, label);
          const cardEl = q(card, ".wa3-card"); const cs = getComputedStyle(cardEl);
          check(parseColor(cs.backgroundColor)?.a === 1 && parseColor(getComputedStyle(q(card, ".wa3-status-tile")).backgroundColor)?.a === 1, `${label}: standard HA supplies opaque card and tile backgrounds`);
          eq(getComputedStyle(q(card, ".wa3-tile-value-number")).fontWeight, "650", `${label}: compact fallback weight`);
          eq(getComputedStyle(q(card, ".wa3-efficiency-value")).fontWeight, "600", `${label}: reading fallback weight`);
          await assertSettingsView(card, label);
          q(card, '[data-action="open-setting-modal"][data-key="party_mode"]').click(); await api.waitFrames(2);
          check(!!api.modalHost() && api.isVisible(api.modalQuery('[role="dialog"]')), `${label}: modal opens with only HA tokens`);
          eq(text(api.modalQuery(".wa3-modal-title")), "Impreza", `${label}: modal content visible`);
          const modalPanel = api.modalQuery(".wa3-modal-panel");
          check(!!modalPanel && parseColor(getComputedStyle(modalPanel).backgroundColor)?.a === 1 && contrast(getComputedStyle(api.modalQuery(".wa3-modal-title")).color, getComputedStyle(modalPanel).backgroundColor) >= 3, `${label}: modal surface and title remain readable`);
          api.resetRecorders();
          const modalRange = api.modalQuery("input.wa3-vrange");
          await setRange(modalRange, 30, true);
          check(await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy), `${label}: modal interaction completes`);
          eq(test.serviceCalls[0].domain, "number", `${label}: interaction sends existing service`);
          await closeModal(card);
          await assertScheduleView(card, label);
          await assertDiagnosticsView(card, label);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      });
    }

    const profiles = [
      ["halcyon-v1152-modern-dark", 650, 600], ["halcyon-v1152-modern-light", 650, 600],
      ["halcyon-v1152-minimal-dark", 280, 580], ["halcyon-v1152-minimal-light", 280, 580],
      ["halcyon-v1152-tactile-dark", 700, 600], ["halcyon-v1152-tactile-light", 700, 600],
    ];
    await group("visual: selected Halcyon profiles at 280/390/610 px", async () => {
      for (const [themeName, tileWeight, readingWeight] of profiles) {
        api.applyTheme(themeName);
        check(Array.from(document.documentElement.style).some((key) => key.startsWith("--halcyon-")), `${themeName}: real profile tokens are active`);
        for (const width of sizes) {
          cleanup(); api.applyTheme(themeName);
          const { card } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } }));
          api.setStageWidth(width + 32); await api.waitFrames(3);
          const label = `${themeName.replace("halcyon-v1152-", "")} ${width}px`;
          assertMainView(card, label);
          eq(getComputedStyle(q(card, ".wa3-tile-value-number")).fontWeight, String(tileWeight), `${label}: profile compact numeric weight`);
          eq(getComputedStyle(q(card, ".wa3-efficiency-value")).fontWeight, String(readingWeight), `${label}: profile reading weight`);
          await assertScheduleView(card, label);
          await assertSettingsView(card, label);
          if (width === 390) await assertDiagnosticsView(card, label);
          eq(test.jsErrors.length + test.consoleErrors.length + test.networkAttempts.length, 0, `${label}: no runtime, console or network errors`);
        }
      }
    });

    eq(test.jsErrors.length, 0, "no JavaScript errors during browser suite");
    eq(test.consoleErrors.length, 0, "no console errors during browser suite");
    eq(test.consoleWarnings.length, 0, "no console warnings during browser suite");
    eq(test.wsCalls.length, 0, "no Home Assistant WebSocket calls");
    eq(test.networkAttempts.length, 0, "no network access attempts");
    window.__WA3_TEST_RESULTS__ = { done: true, passed, failed: failures.length, failures, groups, jsErrors: test.jsErrors, consoleErrors: test.consoleErrors, consoleWarnings: test.consoleWarnings, serviceCalls: test.serviceCalls.length, wsCalls: test.wsCalls.length, networkAttempts: test.networkAttempts.length };
  }

  function deepScheduleCheck(actual, expected) {
    for (const [key, value] of Object.entries(expected)) eq(actual[key], value, `schedule payload.${key}`);
    check(!("temp" in actual) && !("start" in actual) && !("end" in actual), "speed payload contains no unrelated fields");
  }

  run().catch((error) => {
    failures.push(`fatal browser test error: ${error && error.stack || error}`);
    window.__WA3_TEST_RESULTS__ = { done: true, passed, failed: failures.length, failures, groups, jsErrors: test.jsErrors, consoleErrors: test.consoleErrors, consoleWarnings: test.consoleWarnings, serviceCalls: test.serviceCalls.length, wsCalls: test.wsCalls.length, networkAttempts: test.networkAttempts.length };
  });
})();
