#!/usr/bin/env node
/* Focused unit tests for WANAS Adaptive Card: pure model/schedule logic and static independence checks. */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const CARD_PATH = path.join(ROOT, "dist/wanas-adaptive-card.js");
const STATES_PATH = path.join(__dirname, "wanas-adaptive-states.js");
let passed = 0;
const failures = [];
function check(condition, message) {
  if (condition) { passed += 1; return true; }
  failures.push(message); return false;
}
function eq(actual, expected, message) {
  return check(actual === expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function deepEq(actual, expected, message) {
  const a = JSON.stringify(actual); const b = JSON.stringify(expected);
  return check(a === b, `${message}: expected ${b}, got ${a}`);
}
const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

// Load the published distribution in a minimal VM so no browser or Home Assistant is needed.
const source = fs.readFileSync(CARD_PATH, "utf8");
const ctx = {
  window: { customCards: [] }, HTMLElement: class {}, CustomEvent: class {},
  AbortController: class { constructor() { this.signal = {}; } abort() {} },
  console, setTimeout, clearTimeout, Intl, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Error, Promise,
  atob, btoa, TextDecoder, Uint8Array, Uint32Array,
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(STATES_PATH, "utf8"), ctx);
vm.runInContext(source, ctx);
const api = ctx.window.WanasAdaptiveV3Card;
const I = api.internals;
const fixtureId = (key) => ctx.window.WANAS_ADAPTIVE_FIXTURE_IDS[key];

function makeHass(options = {}) {
  const states = clone(ctx.window.WANAS_ADAPTIVE_STATES || {});
  const now = new Date().toISOString();
  for (const state of Object.values(states)) { state.last_updated = now; state.last_reported = now; state.last_changed = now; }
  for (const [id, value] of Object.entries(options.set || {})) {
    if (states[id]) { states[id].state = String(value); states[id].last_updated = now; }
  }
  for (const id of options.remove || []) delete states[id];
  for (const [key, id] of Object.entries(options.registryIds || {})) {
    const oldId = fixtureId(key);
    if (id !== oldId && states[oldId]) { states[id] = Object.assign({}, states[oldId], { entity_id: id }); delete states[oldId]; }
  }
  const deviceId = "dev-wanas-unit";
  const devices = { [deviceId]: { id: deviceId, identifiers: [["wanas", "integration-device"]], name: "Wanas 355V XF", ...(options.deviceMeta || {}) } };
  const entities = {};
  const registryIds = options.registryIds || {};
  for (const key of Object.keys(I.ENTITY_META)) {
    const id = registryIds[key] || fixtureId(key);
    entities[id] = { entity_id: id, device_id: deviceId, platform: "wanas", translation_key: key };
  }
  const hass = {
    states, entities, devices, areas: {}, language: "pl", locale: { language: "pl-PL", time_format: "24" },
    callService() {}, callWS() { return Promise.reject(new Error("Blocked WebSocket in unit test")); },
  };
  return hass;
}
const cfg = (extra = {}) => Object.assign({ type: "custom:wanas-adaptive-v3-card", schema_version: 4 }, extra);
const model = (hass, extra = {}) => I.buildModel(hass, I.normalizeConfig(cfg(extra)));

// --- package/runtime surface -----------------------------------------------------
eq(api.version, "3.8.22", "public card version");
eq(api.schemaVersion, 4, "public schema version");
eq(I.CARD_TYPE, "wanas-adaptive-v3-card", "stable custom element name");
eq(I.EDITOR_TYPE, "wanas-adaptive-v3-card-editor", "stable editor element name");
eq(ctx.window.customCards.length, 1, "one Home Assistant customCards entry");
eq(I.WanasAdaptiveV3Card.getStubConfig({ devices: {} }).schema_version, 4, "stub config uses schema 4");
check(!/\bimport\s+|\bimportScripts\s*\(|\bfetch\s*\(|XMLHttpRequest|new WebSocket|EventSource|unpkg|jsdelivr|cdn\./i.test(source), "distribution has no imports, network clients or CDN references");
check(!/\b(?:rgba?|hsla?)\s*\(|#[0-9a-fA-F]{3,8}\b/.test(source), "distribution contains no hard-coded colour literals");
check(/const SCHEMA_VERSION = 4;/.test(source) && /window\.customCards\.push/.test(source), "schema constant and HA registration are present");

// --- Halcyon is optional: every token use is a var() with a fallback ------------
function topLevelComma(argument) {
  let depth = 0;
  for (const character of argument) {
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    else if (character === "," && depth === 0) return true;
  }
  return false;
}
const halcyonVariables = [];
for (let index = source.indexOf("var(--halcyon-"); index >= 0; index = source.indexOf("var(--halcyon-", index + 1)) halcyonVariables.push(index);
let variableUses = 0; const missingFallbacks = [];
for (const index of halcyonVariables.concat([...source.matchAll(/var\(--hx-g/g)].map((match) => match.index))) {
  let cursor = source.indexOf("(", index); let depth = 0; let end = cursor;
  for (; end < source.length; end += 1) {
    if (source[end] === "(") depth += 1;
    else if (source[end] === ")" && --depth === 0) break;
  }
  variableUses += 1;
  if (!topLevelComma(source.slice(cursor + 1, end))) missingFallbacks.push(source.slice(index, end + 1).slice(0, 80));
}
check(variableUses >= 150, `source consumes Halcyon visual tokens as optional CSS variables (${variableUses} uses)`);
check(missingFallbacks.length === 0, `all ${variableUses} Halcyon/--hx-g variable uses provide a fallback: ${missingFallbacks.slice(0, 3).join(", ")}`);
check(!/customElements\.(?:get|define)\(\s*["']halcyon-|window\.Halcyon|window\.__halcyon|createElement\(\s*["']halcyon-/i.test(source), "card does not reference Halcyon elements, globals or runtime helpers");
check(source.includes("--wa3-surface-tile-role: var(--halcyon-surface-2, color-mix(in srgb, var(--primary-text-color") && source.includes("--wa3-font-body-role: var(--halcyon-font, var(--wa3-font-body))"), "core surface and font roles fall back to Home Assistant/native values");
const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
check(!packageJson.dependencies && !packageJson.devDependencies && !packageJson.optionalDependencies, "no runtime or development package dependencies");
check(fs.readFileSync(path.join(ROOT, "dist/wanas-adaptive-card.js"), "utf8") === fs.readFileSync(path.join(ROOT, "src/wanas-adaptive-card.js"), "utf8"), "dist is byte-identical to src");

// --- configuration compatibility and migrations ---------------------------------
const defaults = I.defaultConfig();
eq(defaults.type, "custom:wanas-adaptive-v3-card", "default type");
eq(defaults.schema_version, 4, "default schema");
check(defaults.sections.diagram && defaults.sections.status && defaults.sections.schedule && defaults.sections.settings && !defaults.sections.diagnostics, "default section visibility preserved");
const migrated = I.normalizeConfig({ type: "custom:wanas-adaptive-v3-card", schema_version: 3, name: "Old", unknown_field: 123, sections: { diagnostics: true }, entities: { weekly_schedule: "sensor.custom_schedule" } });
check(migrated.ok && migrated.fromSchema === 3 && migrated.effective.schema_version === 4 && migrated.errors.length === 0, "schema 3 configuration migrates in memory to schema 4");
eq(migrated.raw.unknown_field, 123, "unknown YAML fields are preserved");
eq(migrated.effective.sections.diagnostics, true, "explicit section options survive normalization");
eq(migrated.effective.entities.weekly_schedule, "sensor.custom_schedule", "explicit entity override survives normalization");
check(migrated.warnings.some((warning) => warning.includes("unknown_field")), "unknown field produces a non-destructive warning");

// --- model, mappings, controls and degraded entities ----------------------------
const hass = makeHass();
const base = model(hass, { name: "Rekuperacja" });
eq(base.header.title, "Rekuperacja", "card title reaches model");
eq(base.deviceName, "Wanas 355V XF", "device registry name");
check(base.online && base.connectionText === "Połączono", "online connection state from mapped entity");
eq(base.heatRecovery.value, 63.8, "heat recovery computes from mapped temperatures");
eq(base.deltaT.value, 6, "delta T computes from mapped temperatures");
deepEq(base.functionTiles.map((tile) => tile.key), ["filter_wear_status", "summer_bypass", "frost_protection", "primary_heater", "vacation", "cooler"], "default compact tile order");
eq(base.functionTiles[0].valueText, "53 d.", "filter tile reading");
check(base.functionTiles[0].state === "ok" && base.functionTiles[1].state === "off", "function tile states derive from entities");
eq(base.settings.length, 10, "visible settings for mock device");
eq(base.settings[0].key, "summer_bypass_mode", "first setting mapping");
check(base.schedule.available && base.schedule.complete && base.schedule.editable && base.schedule.days.length === 7, "complete editable weekly schedule");
const customIds = { outdoor_temp: "sensor.renamed_outdoor", weekly_schedule: "sensor.renamed_schedule" };
const renamed = model(makeHass({ registryIds: customIds }), { entities: { filter_wear_status: fixtureId("filter_wear_status") } });
eq(renamed.diagram.outdoor.valueText, "8.5 °C", "registry mapping follows a renamed entity_id");
check(renamed.schedule.available, "renamed schedule entity is resolved from registry");
const disabled = model(hass, { entities: { weekly_schedule: null } });
check(!disabled.schedule.available && disabled.schedule.reason === "missing", "YAML null disables a mapping");
const flags = Object.fromEntries(["summer_bypass", "vacation"].map((key) => [fixtureId(key), "on"]));
const active = model(makeHass({ set: flags }));
eq(active.functionTiles.find((tile) => tile.key === "summer_bypass").state, "on", "active function comes from its entity state");
const degradedHass = makeHass({ set: { [fixtureId("outdoor_temp")]: "unavailable", [fixtureId("supply_temp")]: "unknown", [fixtureId("filter_wear_status")]: "unknown" }, remove: [fixtureId("party_mode")] });
const degraded = model(degradedHass);
check(degraded.diagram.outdoor.unavailable && degraded.diagram.outdoor.valueText === "Niedostępny", "unavailable temperature is reported without throwing");
eq(degraded.functionTiles.find((tile) => tile.key === "filter_wear_status").state, "unknown", "unknown filter reading degrades to unknown");
const missing = model(makeHass({ remove: [fixtureId("filter_wear_status"), fixtureId("party_mode")] }));
check(missing.functionTiles.find((tile) => tile.key === "filter_wear_status").state === "missing" && missing.settings.find((setting) => setting.key === "party_mode").stateAttr === "missing", "missing entities degrade independently");
const diag = model(makeHass({ deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "0.2.1" } }), { sections: { diagnostics: true }, diagnostics: { stale_after_minutes: 7 } });
eq(diag.diagnostics.software.cardVersion, "3.8.22", "diagnostics exposes card version");
eq(diag.diagnostics.deviceInfo.model, "Display V2", "diagnostics reads device registry metadata");
check(diag.diagnostics.summary && diag.diagnostics.entities.length >= 30 && diag.diagnostics.communication.status === "OK", "diagnostics builds communication, entity and summary information");
const diagDegraded = model(makeHass({ set: { [fixtureId("outdoor_temp")]: "unavailable" }, remove: [fixtureId("filter_wear_status")] }), { sections: { diagnostics: true } });
check(diagDegraded.diagnostics.unavailable.length >= 1 && diagDegraded.diagnostics.missing.length >= 1, "diagnostics reports unavailable and missing entities");

// --- schedule editing remains pure and produces existing service payloads --------
const parsed = I.parseSchedule(hass, fixtureId("weekly_schedule"));
const sunday = parsed.days.find((day) => day.key === 0);
deepEq(sunday.zones.map((zone) => zone.start), [0, 300, 600, 900, 1200], "parsed Sunday period boundaries");
eq(sunday.zones[4].end, 1440, "last period ends at midnight");
check(I.parseSchedule(hass, "sensor.absent").reason === "missing" && I.parseSchedule({ states: { s: { state: "unavailable", attributes: {} } } }, "s").reason === "unavailable", "missing/unavailable schedule states are distinguished");
const draft = I.dayToDraft(sunday);
check(draft && I.validateDraft(draft).valid && I.computeServiceCalls(0, sunday, draft).length === 0, "unchanged schedule draft is valid and emits no calls");
const badStep = clone(draft); badStep.starts[2] = 307;
check(!I.validateDraft(badStep).valid, "schedule rejects a boundary outside the 15-minute grid");
const badSpeed = clone(draft); badSpeed.zones[1].speed = 5;
check(!I.validateDraft(badSpeed).valid, "schedule rejects unsupported fan speed");
const moved = I.applyPeriodDraft(draft, 2, 315, 630);
check(moved.ok && moved.draft.starts[2] === 315 && moved.draft.starts[3] === 630 && moved.draft.starts[4] === 900, "period editor moves only the selected boundary pair");
const overlap = I.applyPeriodDraft(draft, 2, 15, 316);
check(!overlap.ok, "period editor rejects overlap with the preceding period");
const oneBoundary = clone(draft); oneBoundary.starts[2] = 315; oneBoundary.starts[3] = 630;
const timeCalls = I.computeServiceCalls(0, sunday, oneBoundary);
eq(timeCalls.length, 1, "adjacent moved boundaries produce one component update");
deepEq(timeCalls[0].data, { day: 0, zone: 2, start: 315, end: 630 }, "period service payload uses existing WANAS schema");
const speedDraft = clone(draft); speedDraft.zones[3].speed = 3;
const speedCalls = I.computeServiceCalls(1, sunday, speedDraft);
eq(speedCalls.length, 1, "speed-only edit produces one service call");
deepEq(speedCalls[0].data, { day: 1, zone: 3, speed: 3 }, "speed service payload keeps day and zone");
const tempDraft = clone(draft); tempDraft.zones[4].comfortTemp = 21;
deepEq(I.computeServiceCalls(2, sunday, tempDraft)[0].data, { day: 2, zone: 4, temp: 21 }, "temperature service payload keeps day and zone");
const simulated = { attributes: clone(hass.states[fixtureId("weekly_schedule")].attributes) };
for (const call of timeCalls) I.updateScheduleStateFromService(simulated, call.data);
const simulatedDay = I.parseSchedule({ states: { s: { state: "ok", attributes: simulated.attributes } } }, "s").days.find((day) => day.key === 0);
deepEq(simulatedDay.zones.map((zone) => zone.start), [0, 315, 630, 900, 1200], "service simulation updates the same schedule model");

// --- small pure helpers retained for regression coverage -------------------------
check(I.parseDeviceTimeState("20:17:00").ok && I.parseDeviceTimeState("20:17:00").serviceTime === "20:17:00" && !I.parseDeviceTimeState("24:00:00").ok && !I.parseDeviceTimeState("12:60:00").ok, "device time parser accepts valid and rejects invalid times");
eq(I.minutesToClockDisplay(795, "12"), "01:15 PM", "12-hour clock formatting");
eq(I.formatNumericDate({ exists: true, status: "ok", state: "2026-12-20" }, hass), "20.12.2026", "numeric date formatting");
const samples = I.parseHistorySamples([{ s: "16.0", lu: 1000 }, { s: "17.0", lu: 2000.5 }, { state: "17.5", last_updated: "2026-12-21T13:00:00Z" }, { s: "unavailable", lu: 4000 }]);
check(samples.length === 3 && samples[0].t === 1000000 && samples[2].t === Date.parse("2026-12-21T13:00:00Z"), "history parser handles numeric and invalid samples");
deepEq(I.buildDeltaHistory({ s: [{ s: "16.0", lu: 1000 }, { s: "17.0", lu: 2000 }, { s: "17.5", lu: 4000 }, { s: "17.5", lu: 4500 }], o: [{ s: "12.0", lu: 500 }, { s: "10.0", lu: 1000 }, { s: "12.0", lu: 3000 }] }, "s", "o"), [6, 7, 5, 5.5], "delta history joins readings chronologically");
check(I.validateDraft(draft).valid && I.diffDraft(sunday, oneBoundary).changedBoundaries.length === 2, "schedule diff reports changed boundaries");

console.log(`WANAS Adaptive Card ${api.version} Node: ${passed} assertions PASS, ${failures.length} failed`);
if (failures.length) {
  failures.forEach((failure) => console.error("FAIL:", failure));
  process.exit(1);
}
