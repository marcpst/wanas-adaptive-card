#!/usr/bin/env node
/* Testy jednostkowe WANAS Adaptive 3.8 — wyłącznie mocki, zero sieci i usług HA.
 * Ładowanie karty w VM z minimalnymi zaślepkami DOM (klasy DOM nie są instancjonowane). */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");
const zlib = require("zlib");

const PNG_FIXTURE = fs.readFileSync(path.join(__dirname, "fixtures/unit-custom.png"));
const SVG_FIXTURE = fs.readFileSync(path.join(__dirname, "fixtures/unit-custom.svg"), "utf8");

const ROOT = path.resolve(__dirname, "..");
const CARD_PATH = path.join(ROOT, "dist/wanas-adaptive-card.js");
const FIXTURE_PATH = path.join(__dirname, "wanas-adaptive-states.js");

let passed = 0;
const failures = [];
function check(cond, msg) {
  if (cond) { passed += 1; return true; }
  const line = (new Error().stack || "").split("\n")[2] || "";
  failures.push(`${msg} [${line.trim()}]`);
  return false;
}
function eq(actual, expected, msg) {
  return check(actual === expected, `${msg}: oczekiwano ${JSON.stringify(expected)}, otrzymano ${JSON.stringify(actual)}`);
}
function deepEq(actual, expected, msg) {
  const a = JSON.stringify(actual); const b = JSON.stringify(expected);
  return check(a === b, `${msg}: oczekiwano ${b}, otrzymano ${a}`);
}
function includes(haystack, needle, msg) {
  return check(String(haystack).includes(needle), `${msg}: brak ${JSON.stringify(needle)} w ${JSON.stringify(String(haystack).slice(0, 240))}`);
}
function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

// --- load card in VM ------------------------------------------------------------
const source = fs.readFileSync(CARD_PATH, "utf8");
const ctx = {
  window: { customCards: [] },
  HTMLElement: class {},
  CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
  AbortController: class { constructor() { this.signal = {}; } abort() {} },
  console, setTimeout, clearTimeout, Intl, Date, Math, JSON, Object, Array, Map, Set, Number, String, Boolean, RegExp, Error, Promise,
  atob, btoa, TextDecoder, Uint8Array, Uint32Array,
};
ctx.window.window = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(FIXTURE_PATH, "utf8"), ctx);
vm.runInContext(source, ctx);
const api = ctx.window.WanasAdaptiveV3Card;
const I = api.internals;
const BASE_STATES = clone(ctx.window.WANAS_ADAPTIVE_STATES || {});

function freshStates() { return clone(BASE_STATES); }
function fixtureId(key) {
  const id = ctx.window.WANAS_ADAPTIVE_FIXTURE_IDS[key];
  if (!id) throw new Error(`Brak identyfikatora fixture dla roli: ${key}`);
  return id;
}
function makeHass(opts = {}) {
  const states = freshStates();
  const now = new Date().toISOString();
  for (const state of Object.values(states)) { state.last_updated = now; state.last_reported = now; }
  if (opts.remove) for (const id of opts.remove) delete states[id];
  if (opts.set) for (const [id, val] of Object.entries(opts.set)) {
    if (!states[id]) continue;
    states[id].state = String(val);
    states[id].last_updated = new Date().toISOString();
    states[id].last_reported = states[id].last_updated;
  }
  if (opts.attrs) for (const [id, attrs] of Object.entries(opts.attrs)) {
    if (!states[id]) continue;
    states[id].attributes = Object.assign({}, states[id].attributes, clone(attrs));
  }
  const deviceId = opts.deviceId === undefined ? "dev-wanas-1" : opts.deviceId;
  const entities = {}; const devices = {};
  if (deviceId) {
    const integrationDeviceId = opts.integrationDeviceId || "integration-device-0001";
    devices[deviceId] = { id: deviceId, identifiers: [["wanas", integrationDeviceId]], name: "Wanas 355V XF", name_by_user: "Wanas 355V XF" };
    if (opts.deviceMeta) Object.assign(devices[deviceId], clone(opts.deviceMeta));
    const omitted = new Set(opts.omitRegistryKeys || []);
    const platformByKey = opts.platformByKey || {};
    const translationByKey = opts.translationByKey || {};
    for (const key of Object.keys(I.ENTITY_META)) {
      if (omitted.has(key)) continue;
      const id = opts.registryIds && opts.registryIds[key] ? opts.registryIds[key] : fixtureId(key);
      const entry = { entity_id: id, device_id: opts.registryDeviceId ? (opts.registryDeviceId[key] || deviceId) : deviceId, platform: platformByKey[key] || "wanas", translation_key: translationByKey[key] || key };
      if (opts.registryNames && opts.registryNames[key]) entry.name = opts.registryNames[key];
      entities[id] = entry;
    }
    if (opts.extraEntities) Object.assign(entities, clone(opts.extraEntities));
  } else if (opts.extraEntities) {
    Object.assign(entities, clone(opts.extraEntities));
  }
  if (opts.extraDevices) Object.assign(devices, opts.extraDevices);
  const calls = [];
  const hass = {
    states, entities, devices, language: "pl", locale: { language: "pl-PL", time_format: opts.timeFormat || "24" },
    calls,
    callService(domain, service, data) { calls.push({ domain, service, data: clone(data) }); return Promise.resolve(); },
    formatEntityState: opts.formatEntityState,
  };
  return hass;
}
const defaultConfig = (extra = {}) => Object.assign({ type: "custom:wanas-adaptive-v3-card", schema_version: 4 }, extra);
function buildModel(hass, cfg = defaultConfig()) {
  const n = I.normalizeConfig(cfg);
  return I.buildModel(hass, n);
}

// --- 1. static/source assertions ------------------------------------------------
eq(api.version, "3.8.15", "wersja karty");
eq(api.schemaVersion, 4, "schema_version");
eq(ctx.window.customCards[0].name, "WANAS Adaptive 3.8", "nazwa wpisu customCards zgodna z wersją");
eq(I.CARD_TYPE, "wanas-adaptive-v3-card", "typ karty (custom element bez prefiksu)");
check(JSON.stringify(I.DIAGRAM_BREAKPOINTS) === JSON.stringify(["mobile", "tablet", "desktop", "wide"]), "3.8.2: klucze zgodności konfiguracji responsive zachowane");
const haBp = I.HA_SCREEN_BREAKPOINTS;
check(haBp.mobile.min === 0 && haBp.mobile.max === 767 && haBp.tablet.min === 768 && haBp.tablet.max === 1023 && haBp.desktop.min === 1024 && haBp.desktop.max === 1279 && haBp.wide.min === 1280 && haBp.wide.max === null, "3.8.2: zakresy ekranów odpowiadają natywnym warunkom Lovelace mobile/tablet/desktop/wide");
check(haBp.mobile.query === "(min-width: 0px) and (max-width: 767px)" && haBp.tablet.query === "(min-width: 768px) and (max-width: 1023px)" && haBp.desktop.query === "(min-width: 1024px) and (max-width: 1279px)" && haBp.wide.query === "(min-width: 1280px)", "3.8.2: wygenerowane zapytania są identyczne z warunkami screen HA");
check(haBp.mobile.label === "Mobile (0–767 px)" && haBp.tablet.label === "Tablet (768–1023 px)" && haBp.desktop.label === "Desktop (1024–1279 px)" && haBp.wide.label === "Wide (≥1280 px)", "3.8.2: edytor opisuje natywne zakresy HA zamiast dawnych 480/900/1200");
check(!source.includes("≤480 px") && !source.includes("481–900") && !source.includes("901–1200") && !source.includes("≥1201"), "3.8.2: dawne lokalne progi nie występują w etykietach ani kodzie karty");
check(!/matchMedia|ResizeObserver|MutationObserver|innerWidth/.test(source.slice(0, source.indexOf("class WanasAdaptiveV3Card extends HTMLElement"))), "3.8.2: karta nie ma własnych obserwatorów szerokości ani JS-owych progów viewportu");
check(source.includes("container: wa3-card / inline-size") && source.includes("@container wa3-card (max-width: 520px)") && source.includes("2.5cqw") && source.includes("28cqw") && source.includes("38cqi"), "responsywność korzysta z lokalnych kontenerów i cqw/cqi; nazwany kontener karty przenosi natywny próg .dd b 520 px bez zależności od viewportu");
check(source.includes("const queries =") === false && source.includes("@container ${queries[bp]}") === false, "3.8.2: usunięto konkurencyjny zestaw zapytań @container (max-width:480/900/1200)");
check(I.defaultConfig().type === "custom:wanas-adaptive-v3-card", "domyślna konfiguracja ma type z prefiksem custom:");
check(I.defaultConfig().schema_version === 4, "domyślna konfiguracja ma schema_version 4");
check(!/https?:\/\//.test(source.replace(/documentationURL:\s*"[^"]+"/, "").replace(/const SVG_NAMESPACE = "http:\/\/www\.w3\.org\/2000\/svg";/, "")), "brak adresów URL / CDN w źródle karty (poza przestrzenią nazw SVG)");
check(!/unpkg|cdn\.|jsdelivr|import\s+.*from|importScripts/.test(source), "brak importów zewnętrznych/CDN");
check(!/\bfetch\s*\(/.test(source), "brak fetch() w karcie");
check(!/XMLHttpRequest|WebSocket|EventSource/.test(source), "brak bezpośrednich API sieciowych");
const wa3WsCalls = source.match(/\.callWS\s*\(/g) || [];
check(wa3WsCalls.length === 1 && source.includes('type: "history/history_during_period"') && source.includes("entity_ids: ids.slice(), minimal_response: true, no_attributes: true") && source.includes("hass.connected !== true"), "3.8.3: jedyne wywołanie callWS to odczyt historii dwóch istniejących encji, tylko przy aktywnym połączeniu HA");
check(!/addEventListener\(["'](?:DOMContentLoaded|load)/.test(source), "brak listenerów globalnego load");
check(!/MutationObserver|ResizeObserver|IntersectionObserver/.test(source), "brak niepotrzebnych observerów");
check(!/#[0-9a-fA-F]{3,8}\b/.test(source), "brak literałów HEX kolorów w źródle");
check(!/\brgba?\s*\(/.test(source), "brak literałów rgb()/rgba() w źródle");
check(!/\bhsla?\s*\(/.test(source), "brak literałów hsl()/hsla() w źródle");
check(!/wa-keep|wanas-card|wanas-adaptive-card['"`]/.test(source.replace(/wanas-adaptive-v3-card/g, "")), "karta v3 nie odwołuje się do v2/Micpub");
check(/window\.customCards\.push/.test(source), "rejestracja window.customCards");
includes(source, "wanas-adaptive-v3-card", "rejestracja typu karty");
includes(source, "wanas-adaptive-v3-card-editor", "rejestracja edytora");
check(typeof I.WanasAdaptiveV3Card === "function", "eksport klasy karty do testów");
check(typeof I.WanasAdaptiveV3CardEditor === "function", "eksport klasy edytora do testów");
check(!("buildServiceCalls" in I), "usunięta zbędna funkcja buildServiceCalls");
check(/\.wa3-vrange[^}]*writing-mode:\s*vertical-lr/s.test(source), "fallback pionowego slidera ma writing-mode vertical-lr");
check(/@media \(prefers-reduced-motion: reduce\)/.test(source), "CSS zawiera prefers-reduced-motion");
check(/container-type:\s*inline-size/.test(source), "CSS zawiera container queries / container-type");
check(!/data-wa-/.test(source), "brak kolizji atrybutów z v2 (data-wa-)");
check(!/Podgląd zmian|_scheduleChangeLines|toggle-changes|data-wa3-changes/.test(source), "brak własnego podglądu zmian w źródle karty");
check(!/\.wa3-changes\b|\.wa3-changes-row|\.wa3-change-group/.test(source), "brak nieużywanych stylów podglądu zmian");
check(/FAN_ROTOR_SVG/.test(source) && /class="wa3-fan-rotor/.test(source), "wirnik wentylatora jest osobną warstwą graficzną");
check(/wa3-fan-rotor[^`]*is-spinning[^`]*animation:\s*wa3-spin/.test(source), "animowana jest wyłącznie warstwa wirnika");
check(/unit_diagram/.test(source), "karta obsługuje konfigurację unit_diagram");
check(/data-wa3-layer="(?:art|rotors|speeds|temperatures|flows)"/.test(source), "diagram definiuje niezależne warstwy");
check(/function_tiles/.test(source), "karta obsługuje konfigurację function_tiles");

// --- 3.5: UX refinement — tytuł z ikoną, temperatura, belka dni, SVG, modale ustawień ---
const cssBlock = (selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  return match ? match[1] : "";
};
const titleCss = cssBlock(".wa3-card-title");
check(titleCss.includes("font-size: 21px"), "tytuł karty używa 21 px z natywnego Adaptive .tt b");
check(!/\b24px\b/.test(titleCss), "tytuł karty nie ma już sztywnego 24px");
check(titleCss.includes("font-weight: var(--wa3-weight-strong-role)") && source.includes("--wa3-weight-strong-role: calc(650 + var(--halcyon-weight-shift, 0))"), "tytuł używa natywnej wagi 650 + --halcyon-weight-shift (Adaptive .tt b)");
check(titleCss.includes("line-height: 1.2"), "tytuł ma zwartą interlinię 1,2");
check(titleCss.includes("font-family: var(--wa3-font-body-role)") && source.includes("--wa3-font-body-role: var(--halcyon-font, var(--wa3-font-body))"), "tytuł używa roli fontu treści z fallbackiem HA");
check(titleCss.includes("color: var(--wa3-text-primary-role)") && source.includes("--wa3-text-primary-role: var(--halcyon-text, var(--primary-text-color, CanvasText))"), "tytuł używa semantycznej roli tekstu głównego");
check(titleCss.includes("letter-spacing: -0.01em"), "tytuł ma tracking -0,01em jak natywny Adaptive .tt b");
// --- 3.7: kontener i nagłówek jak Energia, pastylki, przyciski skrótów ---
const cardCss = cssBlock(".wa3-card");
check(cardCss.includes("--wa3-card-pad: calc(22px * var(--halcyon-pad, 1))") && cardCss.includes("padding: var(--wa3-card-pad)"), "główny kontener używa paddingu karty Energia z tokenem --halcyon-pad");
const headerCss = cssBlock(".wa3-card-header");
check(headerCss.includes("display: flex") && headerCss.includes("flex-wrap: wrap") && headerCss.includes("justify-content: space-between") && headerCss.includes("gap: 8px 12px") && headerCss.includes("min-height: 48px") && headerCss.includes("margin: 0 0 12px"), "nagłówek zachowuje wysokość i odstępy 12 px, a przy braku miejsca zawija się intrinsic bez progu szerokości");
check(!source.includes("wa3-card-title-icon") && !source.includes("data-wa3-header-icon") && source.includes('<h2 class="wa3-card-title">${esc(model.header.title)}</h2>${this._renderHeaderActions(model, writable)}'), "tytuł nie ma ikony i jest pierwszym elementem nagłówka");
check(titleCss.includes("font-size: 21px") && titleCss.includes("font-weight: var(--wa3-weight-strong-role)") && titleCss.includes("color: var(--wa3-text-primary-role)"), "tytuł używa natywnej skali i wagi reagującej na shift oraz semantycznego koloru głównego");
check(JSON.stringify(I.HEADER_SHORTCUTS.map((x) => x.key)) === JSON.stringify(["cooler_mode", "fireplace_mode"]) && I.HEADER_SHORTCUTS[0].fallbackIcon === "mdi:snowflake" && I.HEADER_SHORTCUTS[1].fallbackIcon === "mdi:fireplace", "nagłówek ma skróty wyłącznie Chłodzenie i Kominek z ikonami MDI");
const shortcutCss = cssBlock(".wa3-header-shortcut");
check(shortcutCss.includes("width: 44px") && shortcutCss.includes("height: 44px") && shortcutCss.includes("border-radius: var(--wa3-circle-role)") && shortcutCss.includes("justify-content: center"), "przyciski nagłówka są okrągłe (rola circle), mają 44×44 px i centrują wyłącznie ikonę");
check(source.includes("--wa3-active-bg-role: var(--hx-g, none), var(--halcyon-on, var(--state-active-color, var(--primary-color, CanvasText)))") && source.includes("--wa3-active-ink-role: var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color, CanvasText)))") && source.includes('.wa3-header-shortcut[data-state="on"], .wa3-header-shortcut[data-state="on"]:hover:not(:disabled) { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); box-shadow: var(--wa3-active-shadow-role); }') && !/linear-gradient\s*\(/.test(source), "aktywny stan używa wspólnej roli --hx-g + --halcyon-on/on-ink, bez własnego gradientu");
check(source.includes("const active = !!(tile && tile.type === \"number\" && tile.active === true);") && source.includes('data-state="${state}"') && source.includes('data-action="open-setting-modal" data-key="${esc(shortcut.key)}"'), "stan przycisków wynika z rzeczywistych wartości encji, a kliknięcie używa istniejącej akcji modala ustawień");
const topRowCss = cssBlock(".wa3-top-row");
check(topRowCss.includes("flex-direction: row") && topRowCss.includes("flex-wrap: wrap") && topRowCss.includes("row-gap: 4px") && topRowCss.includes("justify-content: space-between") && topRowCss.includes("align-items: center") && topRowCss.includes("border-bottom: 0"), "status i metadane tworzą poziomy rząd bez linii oddzielającej; grupa metadanych może naturalnie zawinąć się w całości przy skrajnie wąskim kontenerze");
const topDateTimeCss = cssBlock(".wa3-top-date-time");
check(topDateTimeCss.includes("flex-wrap: nowrap") && topDateTimeCss.includes("justify-content: flex-end") && topDateTimeCss.includes("margin-left: auto") && !topDateTimeCss.includes("flex-direction: column"), "3.8.3: data i godzina są wyrównane do prawej w tym samym rzędzie");
const pillCss = cssBlock(".wa3-top-row .wa3-top-pill");
check(pillCss.includes("height: 28px") && pillCss.includes("font-size: clamp(var(--wa3-fs-10), 4.3cqw, var(--wa3-fs-13))") && pillCss.includes("border-radius: var(--wa3-pill-role)") && source.includes("--wa3-pill-role: calc(var(--halcyon-pill, 999px) * var(--halcyon-round, 1))") && pillCss.includes("--halcyon-surface-2") && pillCss.includes("--halcyon-muted"), "pastylki używają ról pill/surface/text i płynnie skalują typografię bez lokalnych breakpointów");
check(source.includes(".wa3-top-pill > .wa3-ico { display: none; }") && source.includes('class="wa3-connection-status" data-wa3-status'), "3.8.3: dekoracyjne ikony nie wypychają tekstu z jednego rzędu; status ma lewą grupę");
const topRowRender = source.slice(source.indexOf("    _renderTopRow(model, writable) {"), source.indexOf("    _renderErrors(model) {"));
check(topRowRender.includes('<div class="wa3-connection-status" data-wa3-status>${status}</div><div class="wa3-top-date-time">${dateBtn}${timeBtn}</div>') && !topRowRender.includes("_renderEfficiency"), "3.8.3: DOM nagłówka to status po lewej oraz data i godzina po prawej; sprawność nie jest już w nagłówku");
check(topRowRender.includes('data-wa3-connection>${esc(model.connectionText)}') && topRowRender.includes('model.connectionEntity') && source.includes('const connectionText = connection && connection.exists && connection.status === "ok"'), "3.8.3: źródło i semantyka statusu połączenia pozostały nietknięte");
// --- 3.8.4: natywne wzorce Halcyon 1.8.1 zamiast pierścienia gradientowego i starych płytek ---
const efficiencyCss = cssBlock(".wa3-efficiency");
const efficiencyValueCss = cssBlock(".wa3-efficiency-value");
const efficiencyUnitCss = cssBlock(".wa3-efficiency-unit");
const gaugeCss = cssBlock(".wa3-efficiency-gauge");
const gaugeTickCss = cssBlock(".wa3-gauge-tick");
check(efficiencyCss.includes("display: grid") && efficiencyCss.includes("grid-template-columns: minmax(0, 1fr) auto") && efficiencyCss.includes("align-content: space-between"), "3.8.4: sprawność używa dwukolumnowego układu bento — wartość po lewej, gauge po prawej");
check(gaugeCss.includes("grid-column: 2") && gaugeCss.includes("width: clamp(36px, 38cqi, 56px)") && gaugeCss.includes("aspect-ratio: 1") && gaugeCss.includes("var(--halcyon-accent, var(--primary-color, currentColor))"), "3.8.4: gauge jest kwadratowym elementem art z tokenu akcentu i płynnie skaluje się do kafelka");
check(efficiencyValueCss.includes("var(--wa3-font-reading-role)") && efficiencyValueCss.includes("font-size: 30px") && efficiencyValueCss.includes("var(--wa3-weight-reading-role)") && efficiencyValueCss.includes("letter-spacing: var(--halcyon-display-spacing, -0.02em)") && efficiencyUnitCss.includes("font-family: var(--wa3-font-reading-role)") && efficiencyUnitCss.includes("font-size: 15px") && efficiencyUnitCss.includes("font-weight: calc(500 + var(--halcyon-weight-shift, 0))") && efficiencyUnitCss.includes("opacity: 0.7") && source.includes("--wa3-weight-reading-role: calc(var(--halcyon-number-weight, 600) + var(--halcyon-weight-shift, 0))"), "duża wartość używa natywnej roli Sensor .v (30 px, number-weight/fallback 600 + shift, display-spacing), a jednostka 15 px/500 + shift/0,7");
check(gaugeTickCss.includes("fill: none") && gaugeTickCss.includes("stroke: currentColor") && gaugeTickCss.includes("stroke-width: 5") && gaugeTickCss.includes("stroke-linecap: round") && gaugeTickCss.includes("stroke-opacity: 0.28") && source.includes(".wa3-gauge-tick.is-on { stroke-opacity: 1; }"), "3.8.4: znaczniki gauge mają geometrię ART.ring — stroke 5, round, nieaktywne 0,28, aktywne 1");
check(!source.includes("wa3-efficiency-ring") && !source.includes("wa3-ring-track") && !source.includes("wa3-ring-value") && !source.includes("wa3-efficiency-ring-gradient") && !source.slice(source.indexOf("    .wa3-telemetry {"), source.indexOf("    .wa3-banner {", source.indexOf("    .wa3-telemetry {"))).includes("stroke-dashoffset") && !source.slice(source.indexOf("    _renderEfficiency(model) {"), source.indexOf("    _renderDeltaT(model) {")).includes("stroke-dashoffset"), "3.8.4: pełny pierścień gradientowy i jego animacja offsetu zostały całkowicie usunięte z telemetrii (animacja przepływu diagramu pozostaje)");
const efficiencyRender = source.slice(source.indexOf("    _renderEfficiency(model) {"), source.indexOf("    _renderDeltaT(model) {"));
check(efficiencyRender.includes('data-wa3-efficiency') && efficiencyRender.includes('class="wa3-telemetry-tile wa3-efficiency"') && efficiencyRender.includes('role="img"') && efficiencyRender.includes('aria-label="${esc(label)}"') && efficiencyRender.includes("Sprawność odzysku</span>"), "3.8.4: kafelek sprawności zachowuje nazwę, rolę obrazu i dostępny opis");
check(efficiencyRender.includes('viewBox="0 0 100 100"') && efficiencyRender.includes('class="wa3-gauge-tick${index < activeTicks ? " is-on" : ""}"') && efficiencyRender.includes('data-wa3-gauge-tick="${index}"') && efficiencyRender.includes('data-active-ticks="${activeTicks}"') && efficiencyRender.includes('data-tick-count="${EFFICIENCY_GAUGE_TICKS}"'), "3.8.4: SVG gauge renderuje 24 znaczniki z jawnym indeksem i liczbą aktywnych");
check(efficiencyRender.includes("const activeTicks = hr.available ? Math.round((progress / 100) * EFFICIENCY_GAUGE_TICKS) : 0;") && efficiencyRender.includes("EFFICIENCY_GAUGE_START_DEG") && efficiencyRender.includes("EFFICIENCY_GAUGE_SWEEP_DEG") && I.EFFICIENCY_GAUGE_TICKS === 24 && I.EFFICIENCY_GAUGE_START_DEG === 135 && I.EFFICIENCY_GAUGE_SWEEP_DEG === 270, "3.8.4: aktywne znaczniki wynikają z wartości procentowej; łuk 270° zaczyna się od 135° jak w Halcyon ART.ring");
check(!efficiencyRender.includes("<circle") && !efficiencyRender.includes("linearGradient") && !efficiencyRender.includes("pathLength") && !efficiencyRender.includes("stroke-dashoffset"), "3.8.4: render nie zawiera już pełnego okręgu ani gradientu SVG");
check(!efficiencyRender.includes("data-action=\"more-info\""), "3.8.4: pochodna sprawność nie jest przypisana do jednej fałszywej encji ani nie otwiera more-info");
const telemetryCssRegion = source.slice(source.indexOf("    .wa3-telemetry {"), source.indexOf("    .wa3-banner {", source.indexOf("    .wa3-telemetry {")));
check(telemetryCssRegion.includes("repeat(auto-fit, minmax(min(100%, 160px), 1fr))") && telemetryCssRegion.includes("grid-auto-rows: 1fr") && telemetryCssRegion.includes("align-items: stretch") && telemetryCssRegion.includes("gap: calc(clamp(8px, 2.2cqw, 12px) * var(--halcyon-gap, 1))"), "para kafelków używa wspólnej siatki auto-fit z minimalną szerokością 160 px wynikającą z natywnej treści 30 px, równej wysokości i płynnego odstępu");
check(telemetryCssRegion.includes("padding: calc(11px * var(--halcyon-pad, 1)) calc(13px * var(--halcyon-pad, 1))") && efficiencyCss.includes("column-gap: clamp(4px, 2cqi, 6px)") && cssBlock(".wa3-efficiency-reading").includes("gap: clamp(2px, 1cqi, 3px)") && efficiencyValueCss.includes("font-size: 30px") && efficiencyUnitCss.includes("font-size: 15px") && cssBlock(".wa3-delta-value").includes("font-size: 30px"), "padding 11/13×pad oraz natywne 30/15 px wartości i jednostki mieszczą odczyt obok gauge; mikirodstępy pozostają płynne w cqi");
check(telemetryCssRegion.includes("container-type: inline-size") && telemetryCssRegion.includes("background: var(--wa3-surface-tile-role)") && telemetryCssRegion.includes("border: 0;") && telemetryCssRegion.includes("box-shadow: var(--wa3-tile-shadow-role)") && telemetryCssRegion.includes("--halcyon-round") && telemetryCssRegion.includes("--halcyon-accent") && telemetryCssRegion.includes("--wa3-font-reading-role") && telemetryCssRegion.includes("--wa3-weight-reading-role") && telemetryCssRegion.includes("--halcyon-display-spacing"), "telemetria używa ról surface/typography/number-weight/display-spacing i opcjonalnego cienia tile-shadow, bez obramowania");
check(!telemetryCssRegion.includes("--hx-g") && !telemetryCssRegion.includes("linear-gradient("), "3.8.4: telemetria nie dodaje własnego gradientu tła — używa płaskiej powierzchni i tokenów natywnych");
check(!telemetryCssRegion.includes("border: var(--halcyon-line-width") && telemetryCssRegion.includes("box-shadow: var(--wa3-tile-shadow-role)") && !telemetryCssRegion.includes("--hx-g"), "główne kafelki nie mają obramowania; cień pochodzi wyłącznie z roli --halcyon-tile-shadow (none w Modern)");
check(telemetryCssRegion.includes(".wa3-delta-tile { appearance: none;") && telemetryCssRegion.includes("cursor: pointer") && telemetryCssRegion.includes("transition: background-color 0.25s, color 0.25s, box-shadow 0.25s") && telemetryCssRegion.includes('data-action="more-info"]:active { transform: scale(0.98); }'), "3.8.4: klikalny ΔT jest natywnym przyciskiem z animacją natywnego kafelka, bez własnych opóźnień");
check(cssBlock(".wa3-delta-area").includes("18%, transparent") && cssBlock(".wa3-delta-line").includes("stroke: var(--halcyon-accent"), "3.8.4: wykres ΔT zachowuje wzór SensorCard — obszar 18% i linia akcentu 2 px");
check(!/#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(/.test(telemetryCssRegion), "3.8.4: CSS telemetrii nie zawiera hardcoded HEX/RGB");

const functionalCssRegion = source.slice(source.indexOf("    .wa3-status-grid {"), source.indexOf("    .wa3-extra-groups {", source.indexOf("    .wa3-status-grid {")));
const statusBaseCss = cssBlock(".wa3-status-tile");
const iconCircleCss = cssBlock(".wa3-icon-circle");
const tileNameCss = (source.match(/\n    \.wa3-tile-name \{([^}]*)\}/) || ["", ""])[1];
const tileValueCss = cssBlock(".wa3-tile-value");
check(statusBaseCss.includes("display: flex") && statusBaseCss.includes("align-items: center") && statusBaseCss.includes("justify-content: flex-start") && statusBaseCss.includes("gap: var(--wa3-tile-gap, calc(10px * var(--halcyon-gap, 1)))") && statusBaseCss.includes("min-height: var(--wa3-tile-min-height, 56px)") && statusBaseCss.includes("padding: var(--wa3-tile-pad-y, calc(8px * var(--halcyon-pad, 1))) var(--wa3-tile-pad-x, calc(8px * var(--halcyon-pad, 1)))") && statusBaseCss.includes("container-type: inline-size"), "kafel funkcji ma układ z wartością w dolnym wierszu, odstępy i padding z ról gap/pad oraz własny kontener inline-size");
check(statusBaseCss.includes("background: var(--wa3-surface-tile-role)") && statusBaseCss.includes("border-radius: var(--wa3-tile-radius, calc(16px * var(--halcyon-round, 1)))") && statusBaseCss.includes("box-shadow: var(--wa3-tile-shadow-role)") && statusBaseCss.includes("transition: background-color 0.25s, color 0.25s, box-shadow 0.25s"), "bazowy kafel używa ról surface, round i tile-shadow oraz zachowuje animację 0,25 s");
check(iconCircleCss.includes("width: var(--wa3-icon-circle, 40px)") && iconCircleCss.includes("border-radius: var(--wa3-circle-role)") && iconCircleCss.includes("background: var(--wa3-surface-well-role)") && iconCircleCss.includes("color: var(--wa3-text-secondary-role)") && iconCircleCss.includes("box-shadow: var(--wa3-well-shadow-role)") && source.includes(".wa3-icon-circle .wa3-ico { width: var(--wa3-tile-icon-size, 18px);"), "bańka ikony używa ról circle, surface-well, text-secondary i well-shadow, z ikoną 18 px");
check(tileNameCss.includes("display: -webkit-box") && tileNameCss.includes("-webkit-line-clamp: 2") && tileNameCss.includes("line-clamp: 2") && tileNameCss.includes("max-height: calc(2 * 1.25em)") && tileNameCss.includes("overflow-wrap: normal") && tileNameCss.includes("word-break: normal") && tileNameCss.includes("hyphens: manual") && !tileNameCss.includes("overflow-wrap: anywhere") && tileNameCss.includes("white-space: normal") && tileNameCss.includes("text-overflow: clip") && !tileNameCss.includes("ellipsis") && !tileNameCss.includes("nowrap"), "nazwa ma maksymalnie dwie linie z naturalnym zawijaniem między słowami (overflow-wrap:normal), bez wielokropka");
check(tileNameCss.includes("color: var(--halcyon-muted, var(--secondary-text-color, CanvasText))") && tileNameCss.includes("font-family: var(--wa3-font-label-role)") && tileNameCss.includes("font-size: var(--wa3-tile-label-size, var(--ha-font-size-m, 14px))") && tileNameCss.includes("font-weight: var(--wa3-weight-medium-role)") && tileNameCss.includes("line-height: 1.25"), "nazwa używa roli label-font, skali 14 px, wagi medium + shift, line-height 1,25 i koloru muted (jak Sensor .n)");
const tileValueNumberCss = cssBlock(".wa3-tile-value-number");
const tileUnitCss = (source.match(/\n    \.wa3-tile-unit \{([^}]*)\}/) || ["", ""])[1];
check(tileValueCss.includes("display: flex") && tileValueCss.includes("align-items: baseline") && tileValueCss.includes("flex-wrap: wrap") && tileValueCss.includes("gap: 3px") && tileValueCss.includes("color: var(--wa3-text-primary-role)") && tileValueCss.includes("line-height: 1.2") && tileValueCss.includes("font-variant-numeric: tabular-nums") && !tileValueCss.includes("nowrap") && !tileValueCss.includes("ellipsis"), "kontener wartości ma flex wrap baseline, gap 3 px, kolor głównego tekstu, line-height 1,2 i tabular-nums");
check(tileValueNumberCss.includes("font-family: var(--wa3-font-reading-number-role)") && tileValueNumberCss.includes("font-size: var(--wa3-tile-value-size, 19px)") && tileValueNumberCss.includes("font-weight: var(--wa3-weight-tile-number-role)") && source.includes("--wa3-weight-tile-number-role: calc(var(--halcyon-number-weight, var(--halcyon-num-weight, 650)) + var(--halcyon-weight-shift, 0))") && tileValueNumberCss.includes("line-height: 1.2") && tileValueNumberCss.includes("letter-spacing: var(--halcyon-num-spacing, -0.01em)") && source.includes("--wa3-font-reading-number-role: var(--halcyon-number-font, var(--halcyon-num-font, var(--wa3-font-body-role)))") && source.includes("@container wa3-card (max-width: 520px) { .wa3-tile-value-number { font-size: var(--wa3-tile-value-narrow-size, var(--wa3-tile-value-size, 19px)); } }"), "compact reading follows Halcyon .dd b: number-font → num-font → inherited body, number-weight → num-weight → 650, shift, num-spacing fallback -0,01em, 19 px/17 px at named card query");
check(tileUnitCss.includes("flex: none") && tileUnitCss.includes("color: inherit") && tileUnitCss.includes("font-family: var(--wa3-font-reading-number-role)") && tileUnitCss.includes("letter-spacing: var(--halcyon-num-spacing, -0.01em)") && tileUnitCss.includes("font-size: 12px") && tileUnitCss.includes("font-weight: calc(600 + var(--halcyon-weight-shift, 0))") && tileUnitCss.includes("line-height: 1.2") && tileUnitCss.includes("opacity: 0.8"), "jednostka compact reading ma natywne 12 px, wagę 600 + shift i dziedziczy rodzinę liczby oraz kolor jak małe .dd b small");
check(source.includes("--wa3-weight-tile-number-role: calc(var(--halcyon-number-weight, var(--halcyon-num-weight, 650)) + var(--halcyon-weight-shift, 0))") && source.includes("const valueSizeCss = app.value_size === defaults.appearance.value_size ? \"19px\" : themedFontSize(app.value_size);") && source.includes("--wa3-tile-value-narrow-size:17px;"), "WANAS definiuje własne role typograficzne bez zależności runtime, a domyślne wartości 19/17 px nie omijają tokenów Halcyon");
const nativeOnRule = '.wa3-status-tile[data-state="on"] { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); border-color: transparent; box-shadow: var(--wa3-active-shadow-role); }';
check(source.includes(nativeOnRule), "3.8.4: aktywny kafel używa dokładnie natywnej recepty TILE_ON — --hx-g, --halcyon-on, on-ink i on-shadow");
check(source.includes('.wa3-status-tile[data-state="on"] .wa3-icon-circle { background: color-mix(in srgb, currentColor 12%, transparent); color: inherit; }'), "3.8.4: aktywna bańka przejmuje currentColor z przezroczystością 12% jak w Halcyon");
check(source.includes('.wa3-status-tile[data-state="on"] .wa3-tile-name, .wa3-status-tile[data-state="on"] .wa3-tile-value, .wa3-status-tile[data-state="on"] .wa3-tile-helper, .wa3-status-tile[data-state="on"] .wa3-tile-unit { color: inherit; }'), "3.8.12: wszystkie teksty aktywnego kafelka, w tym jednostka, dziedziczą kolor on-ink");
check(source.includes(".wa3-status-tile:active:not(:disabled) { transform: scale(0.98); }") && !functionalCssRegion.includes("linear-gradient(") && !functionalCssRegion.includes("var(--wa3-state-color) 18%"), "3.8.4: natywne wciśnięcie scale(0.98), bez własnych gradientów i starych tintów stanu");
check(!/#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(/.test(functionalCssRegion), "3.8.4: CSS kafelków funkcji nie zawiera hardcoded kolorów");
check(source.includes(".wa3-diagram { position: relative; min-width: 0; display: flex; justify-content: center; color: var(--secondary-text-color, CanvasText); padding: calc(8px * var(--halcyon-pad, 1)) 0 calc(6px * var(--halcyon-pad, 1)); margin: 0; }") && !source.includes("margin: 0 calc(10px - var(--wa3-card-pad))"), "diagram nie ma ujemnego marginesu, a jego odstęp pochodzi z roli padding");
check(source.includes("if (sections.diagram) parts.push(this._renderDiagram(model));\n      parts.push(this._renderTelemetry(model));\n      if (sections.status) parts.push(this._renderFunctionTiles(model));"), "3.8.3: para telemetryczna jest renderowana bezpośrednio po diagramie i przed kafelkami funkcji");
check(source.includes('span[data-wa3-date], .wa3-top-pill > span[data-wa3-time] { flex: 0 0 auto; overflow: visible; text-overflow: clip; white-space: nowrap; line-height: var(--wa3-lh-condensed); font-variant-numeric: tabular-nums; text-align: center; }') && source.includes(".wa3-top-pill > span[data-wa3-date] { min-inline-size: 11ch; }") && source.includes(".wa3-top-pill > span[data-wa3-time] { min-inline-size: 6ch; }") && cssBlock(".wa3-top-row").includes("flex-wrap: wrap") && cssBlock(".wa3-top-row").includes("row-gap: 4px"), "data i godzina mają dolne ograniczenia pełnej szerokości bez sztywnego inline-size/ellipsis; przy braku miejsca cała grupa metadanych zawija się do drugiego rzędu");
check(!source.includes("inline-size: 10.5ch") && !source.includes("inline-size: 5.25ch"), "usunięto sztywne sloty 10.5ch/5.25ch, które obcinały godzinę przy węższym kontenerze");
check(source.includes('class="wa3-status-dot"') && source.includes('wa3-top-status wa3-top-pill${model.online ? "" : " is-offline"}') && source.includes(":not(.is-offline) .wa3-status-dot") && source.includes("background: var(--halcyon-green, var(--success-color, var(--state-active-color, var(--primary-color, CanvasText))))") && source.includes(".wa3-top-row .wa3-top-pill.wa3-top-status { font-weight: var(--wa3-weight-strong-role); }") && source.includes(".wa3-top-row .wa3-top-pill.wa3-top-status:not(.is-offline) { background: color-mix(in srgb, var(--halcyon-green, var(--success-color, var(--state-active-color, var(--primary-color, CanvasText)))) 16%, transparent); color: var(--halcyon-green, var(--success-color, var(--state-active-color, var(--primary-color, CanvasText)))); }"), "status online używa halcyon-green i natywnej tinty .hd .pill.on, a offline tokenu błędu");
const metricCss = cssBlock(".wa3-diagram-item.wa3-metric");
check(metricCss.includes("display: grid") && metricCss.includes("grid-template-columns: auto minmax(min-content, 1fr)") && metricCss.includes("text-align: left"), "boksy temperatur używają siatki z osobną kolumną ikony");
check(metricCss.includes("border-radius: var(--wa3-radius-control-role)") && metricCss.includes("86%, transparent"), "boksy temperatur używają roli promienia kontrolki i zachowują półprzezroczystość");
check(cssBlock(".wa3-diagram-item.wa3-metric .wa3-metric-icon").includes("min-width: var(--wa3-metric-icon-size)") && metricCss.includes("--wa3-metric-icon-size: clamp(12px, 5cqw, 18px)") && !metricCss.includes("4cqw + 3px"), "ikona termometru skaluje się czystym clampem jednostek kontenera bez liniowej kompensacji");
check(cssBlock(".wa3-diagram-item.wa3-metric .wa3-metric-body").includes("flex-direction: column"), "etykieta i wartość są w jednej kolumnie tekstowej");
const metricHeadCss = cssBlock(".wa3-diagram-item.wa3-metric .wa3-metric-head");
check(metricHeadCss.includes("justify-content: flex-start") && metricHeadCss.includes("text-align: left"), "wiersz etykiety temperatury wyrównany do lewej");
const metricValueCss = cssBlock(".wa3-diagram-item.wa3-metric .wa3-metric-value");
check(metricValueCss.includes("text-align: left") && metricValueCss.includes("width: auto") && !/(?:^|;)\s*width:\s*100%/.test(metricValueCss), "wartość temperatury wyrównana do kolumny tekstu etykiety, nie do ikony");
check(!/\.wa3-diagram-item\.wa3-metric[^{]*\{[^}]*text-align:\s*center/.test(source), "brak centrowania tekstu w boksach temperatur");
check(source.includes('<span class="wa3-metric-icon wa3-diagram-label"') && source.includes('<span class="wa3-metric-body">'), "markup temperatury oddziela ikonę od treści etykiety i wartości");
const boardCss = cssBlock(".wa3-schedule-board");
check(boardCss.includes("--wa3-schedule-head-bg: var(--wa3-surface-raised-role)") && boardCss.includes("container-type: inline-size") && boardCss.includes("gap: 8px") && boardCss.includes("background: transparent") && boardCss.includes("border: none"), "kontener harmonogramu jest lokalnym kontenerem inline-size, nie łączy selektora i tabeli ramką i skaluje gap przez wspólną transformację");
const navCss = cssBlock(".wa3-schedule-nav");
check(navCss.includes("justify-content: center") && navCss.includes("background: transparent") && navCss.includes("border: none") && navCss.includes("border-radius: 0") && navCss.includes("padding: calc(4px * var(--halcyon-pad, 1)) 0"), "selektor dni jest osobnym bezramkowym obszarem nad tabelą z paddingiem z roli pad");
const daysCss = cssBlock(".wa3-days");
check(daysCss.includes("display: grid") && daysCss.includes("minmax(2px, 1fr)") && daysCss.includes("repeat(7, minmax(0, 44px) minmax(2px, 1fr))"), "dni są rozmieszczone w siatce 7 przycisków z 8 równymi odstępami (także skrajnymi); minimum 2px mieści 44px przy paddingu Energia");
check((source.match(/\.wa3-days > \.wa3-day:nth-child\(\d\) \{ grid-column: \d+; \}/g) || []).length === 7, "każdy z siedmiu dni ma jawną kolumnę siatki");
const dayCss = cssBlock(".wa3-day");
check(dayCss.includes("border-radius: var(--wa3-circle-role)") && dayCss.includes("aspect-ratio: 1 / 1"), "przyciski dni używają roli circle i zachowują kwadratowy obszar");
check(dayCss.includes("width: 100%") && dayCss.includes("min-width: 0") && dayCss.includes("max-width: none"), "przyciski dni wypełniają równe kolumny siatki i nie powodują overflow");
check(dayCss.includes("background: var(--wa3-surface-tile-role)") && dayCss.includes("color: var(--wa3-text-primary-role)") && dayCss.includes("font-weight: var(--wa3-weight-emphasis-role)") && cssBlock(".wa3-day:hover").includes("background: var(--wa3-surface-raised-role)"), "nieaktywny dzień używa natywnej powierzchni surface-2 i tekstu primary; hover przechodzi na surface-3, a waga 600 reaguje na shift");
const dayActiveCss = cssBlock('.wa3-day[aria-selected="true"]');
check(dayActiveCss.includes("background: var(--wa3-active-bg-role)") && dayActiveCss.includes("border-color: transparent") && dayActiveCss.includes("color: var(--wa3-active-ink-role)") && dayActiveCss.includes("box-shadow: var(--wa3-active-shadow-role)"), "wybrany dzień używa tej samej roli active-state co pozostałe kontrolki");
const todayCss = cssBlock(".wa3-day.is-today::after");
check(todayCss.includes("background: var(--wa3-accent-role)") && todayCss.includes("bottom: -4px") && todayCss.includes("height: 2px"), "aktualny dzień ma subtelny wskaźnik niezależny od wypełnienia wybranego dnia");
check(source.includes("_todayKey() { return new Date().getDay(); }") && source.includes('data-wa3-today="true" aria-current="date"') && source.includes("is-today"), "aktualny dzień jest wyznaczany z lokalnej daty i oznaczany niezależnie od wybranego");
const wrapCss = cssBlock(".wa3-schedule-wrap");
check(wrapCss.includes("border: 1px solid var(--wa3-line-role)") && wrapCss.includes("border-radius: var(--wa3-radius-card-role)") && wrapCss.includes("background: var(--wa3-surface-tile-role)") && wrapCss.includes("box-shadow: var(--wa3-tile-shadow-role)"), "tabela harmonogramu ma ramkę z roli line, powierzchnię tile i opcjonalny cień tile-shadow, a promień z roli card");
check(!/\.wa3-schedule-wrap\s*\{[^}]*border:\s*none/.test(source), "tabela nie jest pozbawiona własnej ramki");
check(cssBlock(".wa3-schedule-table thead th").includes("background: var(--wa3-schedule-head-bg"), "nagłówek tabeli używa tego samego tokenu tła co belka dni");
const defaultSvgTag = (source.match(/<svg class="wa3-diagram-svg"[^>]*>/) || [""])[0];
check(defaultSvgTag.includes('width="360"') && defaultSvgTag.includes('height="240"') && defaultSvgTag.includes('viewBox="0 0 360 240"') && defaultSvgTag.includes('preserveAspectRatio="xMidYMid meet"'), "domyślny SVG ma jawne wymiary, viewBox i preserveAspectRatio meet");
check(source.includes('const aspect = isCustomImage ? cfg.image.aspect_ratio : "3 / 2"') && source.includes('has-default'), "domyślny SVG wymusza proporcję 3/2 niezależnie od ustawień grafiki użytkownika");
check(cssBlock(".wa3-diagram-frame.has-default").includes("aspect-ratio: 3 / 2") && cssBlock(".wa3-diagram-frame.has-default .wa3-diagram-svg").includes("aspect-ratio: 360 / 240"), "kontener i SVG domyślnej grafiki mają spójną proporcję");
check(source.includes('<circle class="wa3-fan-seat" cx="205" cy="86.4" r="24">') && source.includes('<circle class="wa3-fan-seat" cx="205" cy="153.6" r="24">'), "gniazda wentylatorów w SVG pokrywają się z domyślnymi pozycjami nakładek");
check(!source.includes("M196 66 V174"), "usunięto linię detalu przechodzącą przez wirniki w źródłowym SVG");
check(!source.includes("ha-control-slider") && !source.includes("wa3-range") && !source.includes('class="wa3-setting-control"'), "sekcja Ustawienia nie zawiera poziomych suwaków ani ich stylów");
const settingNumberCss = cssBlock(".wa3-setting-number");
check(settingNumberCss.includes("appearance: none") && settingNumberCss.includes("cursor: pointer") && settingNumberCss.includes("width: 100%"), "kafelki liczbowe są przyciskami z resetem wyglądu");
check(source.includes('data-action="open-setting-modal"') && source.includes('aria-haspopup="dialog"'), "kafelek liczbowy ma akcję otwarcia modala i aria-haspopup");
check(source.includes("_verticalSliderHtml") && source.includes("_openModalShell") && source.includes("_openSettingModal"), "modal ustawień i harmonogramu współdzielą komponent pionowego slidera i powłokę modala");
check(source.includes("slider.addEventListener(\"value-changed\"") && source.includes("updateFromSlider(event)") && source.includes("slider.step = m.step || 1"), "wspólny slider obsługuje natywne zdarzenie value-changed i zachowuje krok");
check(!/thumb|::-webkit-slider|track-bar|slider-track/.test(source), "karta nie styluje toru ani uchwytu natywnego slidera");
const callServiceCount = (source.match(/this\._hass\.callService\(/g) || []).length;
eq(callServiceCount, 4, "istnieją dokładnie 4 wywołania usług HA: dotychczasowe harmonogram/switch/number oraz autoryzowany time.set_value dla czasu urządzenia");
check((source.match(/this\._hass\.callService\("time", "set_value", \{ entity_id: m\.timeEntityId, time: req\.sig \}\)/g) || []).length === 1 && (source.match(/this\._hass\.callService\("wanas"/g) || []).length === 1 && (source.match(/this\._hass\.callService\("switch"/g) || []).length === 1 && (source.match(/this\._hass\.callService\("number"/g) || []).length === 1, "każda domena usług ma dokładnie jedno miejsce wywołania — brak alternatywnych ścieżek zapisu");
const settingModalSlice = (() => { const a = source.indexOf("_openSettingModal(key, trigger)"); const b = source.indexOf("_bindModalControls(m)", a); return a >= 0 && b > a ? source.slice(a, b) : ""; })();
check(settingModalSlice.length > 0 && !/callService|callWS|set_value/.test(settingModalSlice), "nowy modal ustawień nie wywołuje bezpośrednio API HA ani usług");
check(source.includes("void this._onNumberControlChange(tile.key, value)") && source.includes("await this._setNumberTile(tile, item.value)") && source.includes("this._hass.callService(\"number\", \"set_value\""), "automatyczny zapis modala kieruje do istniejącej ścieżki _onNumberControlChange → kolejka → _setNumberTile → number.set_value");
check(!/_applyModal|data-modal-action="apply"|>Zatwierdź<|>Zastosuj<|>Anuluj<|>Zapisz zmiany<|>Anuluj zmiany</.test(source), "brak dodatkowego etapu zatwierdzania/anulowania w modalach i harmonogramie");
check(source.includes("_autoSaveSettingModal") && source.includes("this._autoSaveSettingModal(m, value)") && source.includes("this._autoSaveSettingModal(m, raw)") && source.includes("if (m.lastRequested === value)") && source.includes("this._validateSettingValue(tile, raw)"), "modal ustawień zapisuje po zakończeniu interakcji slidera/pola liczbowego z walidacją i no-op dla niezmienionej wartości");
check(source.includes("_queueScheduleModalSave") && source.includes("_runScheduleSaveQueue") && source.includes("_sendScheduleRequest") && source.includes('this._hass.callService("wanas", "update_weekly_schedule_zone", payload)') && source.includes('period.addEventListener("wa3-commit"') && source.includes("_emitCommit()") && source.includes("if (req.sig === m.persistedSig)") && !source.includes("commitSchedule = restoreFocus"), "harmonogram zapisuje automatycznie natychmiast po zakończeniu interakcji z suwakiem lub edytorem okresu, przez istniejącą usługę integracji i kolejkę zapisów");
check(!/this\._drafts|schedule-save|schedule-cancel|scheduleFeedback|confirmCancel|wa3-schedule-footer|wa3-section-dirty.*data-wa3-schedule-badge/.test(source), "usunięto lokalne szkice, belki statusowe i przyciski Zapisz/Anuluj harmonogramu");
check(source.includes('if (n === 0) return "0 — postój";') && !/if \(tile\.key === "manual_fan_speed" && value === 0\)/.test(source) && source.includes("this._runNumberQueue()"), "0 ręcznego biegu jest automatycznie zapisywane jako postój (nie Auto), bez dodatkowego potwierdzania");
// 3.7: własny modal czasu urządzenia i czyste helpery walidacji
const timeHelperOk = ["20:17:00", "00:00:00", "23:59:59", "7:05:00"].map((raw) => I.parseDeviceTimeState(raw));
check(timeHelperOk.every((x) => x.ok) && timeHelperOk[0].hours === 20 && timeHelperOk[0].minutes === 17 && timeHelperOk[0].text === "20:17" && timeHelperOk[0].serviceTime === "20:17:00" && timeHelperOk[3].text === "07:05", "parseDeviceTimeState czyta rzeczywisty format czasu HH:MM:SS encji time");
check(["24:00:00", "12:60:00", "abc", "", "12", "12:5", null].every((raw) => !I.parseDeviceTimeState(raw).ok), "parseDeviceTimeState odrzuca niepoprawne stany");
const vOk = I.validateDeviceTimeFields("0", "0");
check(vOk.ok && vOk.hours === 0 && vOk.minutes === 0 && vOk.text === "00:00" && vOk.serviceTime === "00:00:00", "walidacja normalizuje 00:00 i buduje format HH:MM:SS dla time.set_value");
check(I.validateDeviceTimeFields("23", "59").ok && I.validateDeviceTimeFields("23", "59").serviceTime === "23:59:00" && I.validateDeviceTimeFields("08", "07").serviceTime === "08:07:00", "walidacja przyjmuje wartości graniczne i dwucyfrowe");
check(!I.validateDeviceTimeFields("24", "00").ok && I.validateDeviceTimeFields("24", "00").field === "hour" && !I.validateDeviceTimeFields("-1", "00").ok && !I.validateDeviceTimeFields("", "00").ok && !I.validateDeviceTimeFields("1.5", "00").ok && !I.validateDeviceTimeFields("abc", "00").ok, "walidacja odrzuca niepoprawne godziny (format i zakres)");
check(!I.validateDeviceTimeFields("12", "60").ok && I.validateDeviceTimeFields("12", "60").field === "minute" && !I.validateDeviceTimeFields("12", "-1").ok && !I.validateDeviceTimeFields("12", "").ok && !I.validateDeviceTimeFields("12", "5.5").ok && !I.validateDeviceTimeFields("12", "abc").ok, "walidacja odrzuca niepoprawne minuty (format i zakres)");
const timeModalSlice = (() => { const a = source.indexOf("_openTimeModal(trigger)"); const b = source.indexOf("_normalizeModalValue(raw, m)", a); return a >= 0 && b > a ? source.slice(a, b) : ""; })();
check(timeModalSlice.length > 0 && !/callService|callWS|set_value/.test(timeModalSlice) && timeModalSlice.includes("this._openModalShell({") && timeModalSlice.includes('data-wa3-modal-kind="time"'), "modal czasu używa istniejącej powłoki _openModalShell i nie wywołuje usług bezpośrednio przy otwarciu");
const timeFieldsCss = cssBlock(".wa3-time-fields");
const timeFieldCss = cssBlock(".wa3-time-field");
const timeInputCss = cssBlock(".wa3-time-input");
const timeSepCss = cssBlock(".wa3-time-separator");
check(timeFieldsCss.includes("display: flex") && timeFieldsCss.includes("align-items: center") && timeFieldsCss.includes("gap: 8px") && timeFieldsCss.includes("max-width: 240px"), "pola hh/mm i separator są w jednym wyśrodkowanym wierszu flex z odstępem 8 px");
check(timeFieldCss.includes("flex: 1 1 0") && timeFieldCss.includes("max-width: 92px") && timeFieldCss.includes("min-width: 0") && timeFieldCss.includes("height: 56px") && !timeFieldCss.includes("position: absolute"), "pola godzin i minut mają jednakową szerokość po flex i stałą wysokość 56 px bez nakładania");
check(timeInputCss.includes("width: 100%") && timeInputCss.includes("height: 28px") && timeInputCss.includes("font-variant-numeric: tabular-nums"), "pola numeryczne wypełniają równe wrappery i mają tabularne cyfry");
check(timeSepCss.includes("flex: none") && timeSepCss.includes("width: 12px") && timeSepCss.includes("line-height: 1"), "separator jest osobnym niekurczliwym elementem dokładnie między polami");
check(source.includes('data-wa3-time-hour') && source.includes('data-wa3-time-minute') && source.includes('inputmode="numeric"') && source.includes('min="0" max="23" step="1"') && source.includes('min="0" max="59" step="1"') && source.includes('>hh</span>') && source.includes('>mm</span>') && source.includes('aria-label="Godziny (hh)"') && source.includes('aria-label="Minuty (mm)"'), "modal czasu ma pola HH/MM z czytelnymi etykietami, ograniczeniami HTML i obsługą klawiatury numerycznej");
check(source.includes('_autoSaveTimeModal(m)') && source.includes('_queueTimeModalSave(m, { sig: validation.serviceTime') && source.includes('input.addEventListener("keydown"') && source.includes('event.key !== "Enter"') && source.includes('input.addEventListener("change"') && source.includes('this._hass.callService("time", "set_value", { entity_id: m.timeEntityId, time: req.sig })'), "czas zapisuje się automatycznie po change/Enter przez standardowe time.set_value z payloadem zgodnym z natywnym HA");
check(source.includes('this._openTimeModal(el)') && source.includes('action === "open-time-modal"') && source.includes('data-action="open-time-modal"') && !source.includes('data-action="more-info" data-focus="top-time"'), "pastylka czasu otwiera własny modal zamiast natywnego more-info");
// 3.6: rozmiar elementu diagramu wpływa na wszystkie typy elementów
check(api.internals.diagramItemScale("outdoor_temp", 44) === 1 && api.internals.diagramItemScale("outdoor_temp", 88) === 2 && api.internals.diagramItemScale("supply_speed", 64) === 2 && api.internals.diagramItemScale("supply_flow", 68) === 2 && api.internals.diagramItemScale("supply_fan", 88) === null, "skala rozmiaru elementów jest liczona względem rozmiaru bazowego (fan używa bezpośrednio --wa3-item-size)");
check(source.includes("--wa3-item-scale:${scale};") && source.includes("scale(var(--wa3-item-scale, 1))") && source.includes("decl.push(`--wa3-item-scale: ${scale} !important;`)") && api.internals.diagramLabelOffset(14, 2) === 7 && api.internals.diagramLabelOffset(-6, 2) === -3 && api.internals.diagramLabelOffset(14, 1) === 14, "renderer i nadpisania responsywne przekazują skalę do CSS wszystkich skalowanych elementów, a przesunięcia etykiet są kompensowane odwrotną skalą");
check(source.includes('const labelScale = scale === null ? 1 : scale;') && source.includes('const labelDx = diagramLabelOffset(it.label_x || 0, labelScale);') && source.includes('--wa3-label-dx:${esc(String(labelDx))}px;--wa3-label-dy:${esc(String(labelDy))}px;') && source.includes('diagramLabelOffset(baseEl.label_x || 0, scale)') && source.includes('--wa3-x:${esc(String(it.x))}%;--wa3-y:${esc(String(it.y))}%;--wa3-item-size:${esc(String(it.size))}px;${scaleDecl}'), "pozycjonowanie X/Y, rozmiar i przesunięcia etykiet są przekazywane z konfiguracji bez nadpisywania domyślnym rozmiarem");
check(api.internals.SETTING_TILE_LABELS.summer_bypass_mode === "Bypass letni" && api.internals.SETTING_TILE_LABELS.cooler_mode === "Chłodzenie" && api.internals.SETTING_TILE_LABELS.fireplace_mode === "Kominek" && api.internals.SETTING_TILE_LABELS.party_mode === "Impreza" && api.internals.SETTING_TILE_LABELS.speed1_airflow === "Bieg 1" && api.internals.SETTING_TILE_LABELS.speed2_airflow === "Bieg 2" && api.internals.SETTING_TILE_LABELS.speed3_airflow === "Bieg 3" && api.internals.SETTING_TILE_LABELS.manual_fan_speed === "Ręczny bieg wentylatora", "3.8.3: mapa nazw Ustawień stosuje Bieg 1/2/3 i zachowuje pozostałe etykiety");
check(!/label: friendlyName\(hass, item\.key, r, ENTITY_META\[item\.key\]\?\.label \|\| snakeToTitle\(item\.key\)\),\n        icon: \(r\?\.attributes/.test(source) && source.includes("label: SETTING_TILE_LABELS[item.key] || friendlyName"), "kafelki Ustawień używają uproszczonych nazw niezależnie od nazw encji w rejestrze HA");

const editorStart = source.indexOf("class WanasAdaptiveV3CardEditor");
const editorEnd = source.indexOf("if (typeof customElements", editorStart);
const editorSource = editorStart >= 0 && editorEnd > editorStart ? source.slice(editorStart, editorEnd) : "";
check(editorSource.length > 0, "wyodrębniono źródło edytora do testów regresyjnych");
check(!editorSource.includes("<wanas-adaptive-v3-card"), "edytor nie osadza własnego podglądu karty");
check(!/wa3-ed-preview|_safeHass|_updatePreview|Podgląd \(bez zapisu\)|preview\.setConfig|preview\.preview/.test(source), "brak własnego podglądu konfiguracji i logiki safePreviewHass w źródle");
check(!/model\.preview|this\._preview|data-wa3-preview-note|wa3Preview/.test(source), "karta nie ma wewnętrznego trybu podglądu edytora");
const containerQueries3813 = source.match(/@container\s*\([^)]+\)/g) || [];
check(containerQueries3813.length === 2 && containerQueries3813[0].includes("max-width: 307px") && containerQueries3813[1].includes("max-width: 260px") && !source.includes("154px - 100cqw") && !source.includes("100cqw - 131px") && /wa3-function-tiles-responsive/.test(source) && source.includes("HA_SCREEN_BREAKPOINTS[bp].query") && source.includes("@media ${HA_SCREEN_BREAKPOINTS[bp].query}"), "responsywne nadpisania siatki kafelków nadal używają natywnych warunków ekranu HA; dwa lokalne @container opisują wyłącznie stany harmonogramu, a kompensacje kafelków zostały usunięte");
check(/data-wa3-function-helper/.test(source) && /data-wa3-variant/.test(source), "render kafelków obsługuje helper i warianty");
check(/data-ed-section-block="general"/.test(source) && /data-ed-section-block="advanced"/.test(source), "edytor ma logiczne sekcje");
check(/getStubConfig = \(hass\) =>/.test(source) && /type: `custom:\$\{CARD_TYPE\}`/.test(source), "getStubConfig zwraca typ z prefiksem custom:");

// --- 2. config / migration ------------------------------------------------------
eq(I.normalizeConfig(null).ok, false, "null config odrzucony");
eq(I.normalizeConfig("x").ok, false, "string config odrzucony");
const nDefault = I.normalizeConfig(defaultConfig());
check(nDefault.ok, "domyślna konfiguracja v4 poprawna");
eq(nDefault.fromSchema, 4, "domyślna schema 4");
eq(nDefault.effective.type, "custom:wanas-adaptive-v3-card", "effective.type z prefiksem custom:");
eq(nDefault.effective.schema_version, 4, "effective.schema_version 4");
deepEq(nDefault.effective.sections, { diagram: true, status: true, schedule: true, settings: true, extraSensors: true, customTiles: true, diagnostics: false }, "domyślne sekcje");
eq(nDefault.effective.unit_diagram.animations.supply_fan.enabled, true, "animacja nawiewu domyślnie włączona");
eq(nDefault.effective.unit_diagram.animations.supply_fan.speed, 1, "prędkość animacji nawiewu domyślnie 1");
eq(nDefault.effective.unit_diagram.animations.extract_fan.enabled, true, "animacja wywiewu domyślnie włączona");
eq(nDefault.effective.unit_diagram.elements.supply_fan.label_x, 0, "domyślne przesunięcie etykiety X");
eq(nDefault.effective.unit_diagram.elements.supply_fan.label_y, 0, "domyślne przesunięcie etykiety Y");
eq(Object.keys(nDefault.effective.function_tiles.items).length, 10, "10 kafelków funkcji w domyślnej konfiguracji");
eq(nDefault.effective.function_tiles.layout.columns, "auto", "kafelki domyślnie auto-kolumny");
eq(nDefault.effective.function_tiles.layout.auto_fit, true, "kafelki domyślnie auto-fit");
eq(nDefault.effective.function_tiles.layout.gap_x, 8, "domyślny odstęp poziomy kafelków");
eq(nDefault.effective.function_tiles.layout.gap_y, 8, "domyślny odstęp pionowy kafelków");
eq(nDefault.effective.function_tiles.layout.align, "stretch", "domyślne wyrównanie kafelków");
eq(nDefault.effective.function_tiles.layout.min_width, 146, "domyślna minimalna szerokość kafelka");
eq(nDefault.effective.function_tiles.appearance.height, "auto", "domyślna wysokość kafelka auto");
eq(nDefault.effective.function_tiles.appearance.min_height, 56, "3.8.4: domyślna minimalna wysokość kafelka jak natywny tog (40 px bańki + 2×8 px)");
eq(nDefault.effective.function_tiles.appearance.padding_x, 8, "domyślny padding poziomy kafelka");
eq(nDefault.effective.function_tiles.appearance.padding_y, 8, "3.8.4: domyślny padding pionowy kafelka = 8 px natywnego toga");
eq(nDefault.effective.function_tiles.appearance.border_radius, null, "domyślny promień kafelka z motywu");
eq(nDefault.effective.function_tiles.appearance.icon_size, 18, "3.8.4: domyślna wielkość ikony kafelka = 18 px natywnej bańki");
eq(nDefault.effective.function_tiles.appearance.icon_container_size, 40, "domyślna wielkość kontenera ikony");
eq(nDefault.effective.function_tiles.appearance.icon_position, "start", "3.8.4: domyślna pozycja ikony = start, jak natywny tog");
eq(nDefault.effective.function_tiles.appearance.label_size, 14, "3.8.12: domyślna nazwa kafelka = 14 px z tokenu --ha-font-size-m jak UPS");
eq(nDefault.effective.function_tiles.appearance.value_size, 19, "3.8.12: domyślna wartość płynna UPS ma bazę 19 px (min clamp 0,95×20)");
eq(nDefault.effective.function_tiles.appearance.helper_size, 11, "domyślna wielkość helpera");
eq(nDefault.effective.function_tiles.appearance.content_align, "start", "3.8.4: domyślne wyrównanie treści kafelka = start");
for (const key of I.FUNCTION_TILE_KEYS) {
  const item = nDefault.effective.function_tiles.items[key];
  check(item.visible === true && item.icon === true && item.label === true && item.value === true && item.helper === false && item.variant === "default", `domyślne ustawienia kafelka ${key}`);
}
eq(nDefault.effective.unit_diagram.image.mode, "default", "domyślny diagram: grafika wbudowana");
eq(nDefault.effective.unit_diagram.image.width, "100%", "domyślna szerokość grafiki");
eq(nDefault.effective.unit_diagram.image.max_height, 260, "domyślna maksymalna wysokość grafiki");
eq(nDefault.effective.unit_diagram.image.aspect_ratio, "3 / 2", "domyślna proporcja grafiki");
eq(nDefault.effective.unit_diagram.image.fit, "contain", "domyślny fit grafiki");
eq(Object.keys(nDefault.effective.unit_diagram.elements).length, 12, "12 konfigurowalnych elementów diagramu");
eq(nDefault.effective.unit_diagram.elements.supply_temp.x, 82.5, "domyślna pozycja X temperatury nawiewu");
eq(nDefault.effective.unit_diagram.elements.supply_fan.y, 64, "domyślna pozycja Y wentylatora nawiewu");
eq(nDefault.effective.unit_diagram.elements.supply_flow.show, "auto", "przepływ domyślnie auto (XF)");
eq(nDefault.effective.unit_diagram.elements.extra_supply_temp.show, "auto", "dodatkowa telemetria domyślnie auto");
eq(nDefault.effective.unit_diagram.labels.show, true, "etykiety diagramu domyślnie widoczne");
eq(nDefault.effective.unit_diagram.animations.enabled, true, "animacje diagramu domyślnie włączone");
eq(I.diagramAspectNumber("3 / 2"), 1.5, "aspect 3 / 2 → 1.5");
eq(I.diagramAspectNumber("auto"), null, "aspect auto → brak wymuszonej proporcji");
const nBadVersion = I.normalizeConfig({ schema_version: 9 });
eq(nBadVersion.ok, false, "nieobsługiwana wersja schematu");
check(nBadVersion.errors.join(" ").includes("9"), "błąd wersji zawiera numer");
const nLegacy1 = I.normalizeConfig({ type: "custom:wanas-adaptive-card", schema_version: 1, name: "Reku", layout: { columns: 2 }, appearance: { color: "red" } });
check(nLegacy1.ok, "migracja schema 1");
eq(nLegacy1.fromSchema, 1, "wykryta schema 1");
eq(nLegacy1.effective.sections.settings, true, "schema 1 controls→settings domyślnie");
eq(nLegacy1.effective.legacy.hasLayout, true, "zachowany layout");
eq(nLegacy1.effective.legacy.hasAppearance, true, "zachowana appearance");
const nLegacy2 = I.normalizeConfig({ schema_version: 2, sections: { diagram: { enabled: false }, controls: { enabled: false }, diagnostics: { enabled: true }, monitoring: { enabled: false } } });
check(nLegacy2.ok, "migracja schema 2");
eq(nLegacy2.effective.sections.diagram, false, "legacy diagram.enabled=false");
eq(nLegacy2.effective.sections.settings, false, "legacy controls→settings");
eq(nLegacy2.effective.sections.diagnostics, true, "legacy diagnostics.enabled=true");
eq(nLegacy2.effective.sections.status, false, "legacy monitoring→status");
eq(nLegacy2.effective.sections.schedule, true, "legacy domyślny schedule");
const nUnknown = I.normalizeConfig({ schema_version: 3, unknown_field: { a: 1 }, custom_top: "x" });
check(nUnknown.ok, "nieznane pola nie unieważniają konfiguracji");
eq(nUnknown.warnings.length, 2, "ostrzeżenia dla nieznanych pól");
check(nUnknown.raw.unknown_field && nUnknown.raw.unknown_field.a === 1, "nieznane pole zachowane w raw");
const nSections3 = I.normalizeConfig({ schema_version: 3, sections: { diagram: false, diagnostics: true, customTiles: false } });
eq(nSections3.effective.sections.diagram, false, "schema3 diagram=false");
eq(nSections3.effective.sections.diagnostics, true, "schema3 diagnostics=true");
eq(nSections3.effective.sections.settings, true, "schema3 settings default true");
const nEntities = I.normalizeConfig({ schema_version: 3, entities: { outdoor_temp: "sensor.custom_outdoor", ghe: null, party_mode: "", bad: "not an id" } });
check(nEntities.ok, "entities z poprawnymi wpisami");
eq(nEntities.effective.entities.outdoor_temp, "sensor.custom_outdoor", "entities override zachowany");
eq(nEntities.effective.entities.ghe, null, "entities null wyłącza");
eq(nEntities.effective.entities.party_mode, null, "entities pusty string wyłącza");
check(!("bad" in nEntities.effective.entities), "nieprawidłowe entity odrzucone");
check(nEntities.warnings.some((w) => w.includes("entities.bad")), "ostrzeżenie entity");
const legacyDefaults = I.LEGACY_DEFAULT_TILE_DEFS.map((d) => Object.assign({}, d, { visible: true, background: { mode: "theme" } }));
const legacyDefaultConfig = I.normalizeConfig({ schema_version: 2, entities: {}, tiles: legacyDefaults });
check(legacyDefaultConfig.ok, "legacy default tiles parsują się");
eq(legacyDefaultConfig.effective.customTiles.length, 0, "domyślne kafelki 2.0 nie duplikują widoku 3.0");
eq(legacyDefaultConfig.effective.tiles.length, I.LEGACY_DEFAULT_TILE_DEFS.length, "legacy tiles zachowane w configu");
const customTileCfg = I.normalizeConfig({ schema_version: 3, tiles: [{ id: "t1", entity_key: "filter_wear_status", format: "decimal1", visible: true, background: { mode: "color", color: "#123456" } }, { id: "t2", entity_key: "speed1_airflow", visible: false }, { id: "t3", visible: true, entity_key: "filter_wear_status", label: "Mój filtr", variant: "accent", helper: "test", order: 0 }] });
check(customTileCfg.ok, "custom tiles parsują się");
eq(customTileCfg.effective.customTiles.length, 2, "widoczne custom tiles (bez legacy default)");
eq(customTileCfg.effective.tiles[0].id, "t1", "tile id zachowany");
check(customTileCfg.effective.tiles[0].background.mode === "color" && customTileCfg.effective.tiles[0].background.color === "#123456", "legacy background color zachowany w configu i znormalizowany");
eq(customTileCfg.effective.customTiles[0].id, "t3", "sortowanie customTiles po order");
const invalidSections = I.normalizeConfig({ schema_version: 3, sections: "bad" });
check(invalidSections.ok, "sections zły typ nie blokuje karty");
check(invalidSections.warnings.some((w) => w.includes("sections")), "ostrzeżenie sections");
const stub = I.WanasAdaptiveV3Card.getStubConfig({ devices: { d1: { identifiers: [["wanas", "x"]], name: "W" } }, entities: {}, states: {} });
eq(stub.type, "custom:wanas-adaptive-v3-card", "stub type ma prefiks custom:");
check(stub.type !== I.CARD_TYPE, "stub type różni się od nazwy custom element");
eq(stub.schema_version, 4, "stub schema 4");
eq(stub.device, "d1", "stub wykrywa jedyne urządzenie WANAS");
eq(stub.sections.diagnostics, false, "stub domyślnie bez diagnostyki");
eq(stub.unit_diagram.image.mode, "default", "stub zawiera domyślny diagram");
check(!!stub.function_tiles && Object.keys(stub.function_tiles.items).length === 10, "stub zawiera domyślne function_tiles");
const nStub = I.normalizeConfig(stub);
check(nStub.ok && nStub.warnings.length === 0, "stub normalizuje się bez ostrzeżeń");
const nBareType = I.normalizeConfig({ schema_version: 4, type: "wanas-adaptive-v3-card" });
check(nBareType.warnings.some((w) => w.includes("custom:wanas-adaptive-v3-card")), "type bez prefiksu custom: jest wykrywany jako niezgodny");
const nGoodType = I.normalizeConfig({ schema_version: 4, type: "custom:wanas-adaptive-v3-card" });
check(!nGoodType.warnings.some((w) => w.includes("Pole type")), "poprawny type custom: nie generuje ostrzeżenia");
const nSchema3 = I.normalizeConfig({ schema_version: 3, type: "custom:wanas-adaptive-v3-card", name: "Legacy 3", sections: { diagram: true }, layout: { legacy: true }, unknown3: 5 });
check(nSchema3.ok, "schema_version 3 jest nadal obsługiwana");
eq(nSchema3.effective.schema_version, 4, "schema 3 normalizuje się do effective 4");
eq(nSchema3.effective.name, "Legacy 3", "schema 3 zachowuje nazwę");
eq(nSchema3.raw.layout.legacy, true, "schema 3 zachowuje layout w raw");
eq(nSchema3.raw.unknown3, 5, "schema 3 zachowuje nieznane pole w raw");
eq(nSchema3.effective.function_tiles.layout.columns, "auto", "schema 3 dostaje domyślne function_tiles");
const nLegacy1Migrated = I.normalizeConfig({ schema_version: 1, name: "V1", appearance: { x: 1 }, layout: { y: 2 }, unknown_legacy: true });
check(nLegacy1Migrated.effective.function_tiles && nLegacy1Migrated.effective.unit_diagram && nLegacy1Migrated.raw.unknown_legacy === true, "schema 1 migruje deterministycznie bez utraty pól");

// --- 2b. unit_diagram — walidacja, bezpieczeństwo, personalizacja ---------------
const diagramCfg = {
  schema_version: 3,
  unit_diagram: {
    image: { mode: "custom", url: "/local/wanas/unit.svg", width: "80%", max_height: 320, aspect_ratio: "16 / 9", fit: "cover" },
    elements: {
      supply_temp: { x: 75, y: "70%", size: 48, show: false, label: false },
      supply_fan: { x: 60, y: 61, size: 52 },
      supply_flow: { show: true },
      extract_fan: { show: "auto", label: false },
    },
    labels: { show: false },
    animations: { enabled: false },
    responsive: {
      mobile: { supply_temp: { x: 50, y: 80, size: 40 } },
      tablet: { supply_temp: { y: 60 } },
      desktop: { supply_fan: { x: 62 } },
      wide: { supply_fan: { x: 58, y: 60, size: 56 } },
    },
  },
};
const nDiagram = I.normalizeConfig(diagramCfg);
check(nDiagram.ok, "konfiguracja unit_diagram poprawna");
eq(nDiagram.warnings.length, 0, "konfiguracja unit_diagram bez ostrzeżeń");
eq(nDiagram.effective.unit_diagram.image.mode, "custom", "tryb własnej grafiki");
eq(nDiagram.effective.unit_diagram.image.url, "/local/wanas/unit.svg", "URL własnej grafiki SVG");
eq(nDiagram.effective.unit_diagram.image.width, "80%", "szerokość własnej grafiki");
eq(nDiagram.effective.unit_diagram.image.max_height, 320, "maksymalna wysokość własnej grafiki");
eq(nDiagram.effective.unit_diagram.image.aspect_ratio, "16 / 9", "proporcja własnej grafiki");
eq(nDiagram.effective.unit_diagram.image.fit, "cover", "fit własnej grafiki");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.x, 75, "pozycja X elementu");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.y, 70, "pozycja Y elementu z procentem");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.size, 48, "rozmiar elementu");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.show, false, "ukrycie elementu");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.label, false, "ukrycie etykiety elementu");
eq(nDiagram.effective.unit_diagram.elements.supply_flow.show, true, "wymuszenie widoczności przepływu");
eq(nDiagram.effective.unit_diagram.elements.extract_fan.show, "auto", "widoczność auto wentylatora");
eq(nDiagram.effective.unit_diagram.labels.show, false, "globalne ukrycie etykiet");
eq(nDiagram.effective.unit_diagram.animations.enabled, false, "wyłączenie animacji");
eq(nDiagram.effective.unit_diagram.responsive.mobile.supply_temp.x, 50, "responsive mobile X");
eq(nDiagram.effective.unit_diagram.responsive.mobile.supply_temp.y, 80, "responsive mobile Y");
eq(nDiagram.effective.unit_diagram.responsive.mobile.supply_temp.size, 40, "responsive mobile size");
eq(nDiagram.effective.unit_diagram.responsive.tablet.supply_temp.y, 60, "responsive tablet Y");
eq(nDiagram.effective.unit_diagram.responsive.desktop.supply_fan.x, 62, "responsive desktop X");
eq(nDiagram.effective.unit_diagram.responsive.wide.supply_fan.size, 56, "responsive wide size");
check(nDiagram.raw.unit_diagram && nDiagram.raw.unit_diagram.image.url === "/local/wanas/unit.svg", "raw unit_diagram zachowany w YAML/getConfig");
eq(nDiagram.effective.unit_diagram.elements.supply_temp.y, 70, "normalizacja nie nadpisuje bazowej pozycji danymi responsive");

const nPng = I.normalizeConfig({ schema_version: 3, unit_diagram: { image: { url: "/local/wanas/unit.png" } } });
eq(nPng.effective.unit_diagram.image.mode, "custom", "URL PNG automatycznie włącza tryb custom");
eq(nPng.effective.unit_diagram.image.aspect_ratio, "auto", "własna grafika bez proporcji dostaje auto");
eq(nPng.effective.unit_diagram.image.url, "/local/wanas/unit.png", "URL PNG zachowany");
eq(nPng.effective.unit_diagram.image.filename, "unit.png", "nazwa pliku legacy URL odtworzona z adresu");
eq(nDefault.effective.unit_diagram.image.filename, "", "domyślna grafika nie ma nazwy pliku");

// --- 3.3: walidacja i osadzanie grafiki w konfiguracji (data URI) ---------------
const pngBytes = new Uint8Array(PNG_FIXTURE);
const pngValid = I.validatePngBytes(pngBytes);
eq(pngValid.ok, true, "walidator PNG akceptuje poprawny plik");
eq(pngValid.width, 1, "walidator PNG odczytuje szerokość");
eq(pngValid.height, 1, "walidator PNG odczytuje wysokość");
const pngDataUri = `data:image/png;base64,${PNG_FIXTURE.toString("base64")}`;
const nEmbeddedPng = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { mode: "custom", url: pngDataUri, filename: "centrala.png" } } });
eq(nEmbeddedPng.effective.unit_diagram.image.mode, "custom", "osadzony PNG zachowuje tryb custom");
eq(nEmbeddedPng.effective.unit_diagram.image.url, pngDataUri, "osadzony PNG zachowany jako data URI");
eq(nEmbeddedPng.effective.unit_diagram.image.filename, "centrala.png", "nazwa osadzonego pliku zachowana");
eq(nEmbeddedPng.effective.unit_diagram.image.aspect_ratio, "auto", "osadzony PNG bez proporcji dostaje auto");
check(!nEmbeddedPng.warnings.some((w) => w.includes("unit_diagram.image.url")), "poprawny osadzony PNG bez ostrzeżenia URL");
const nEmbeddedPngAuto = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { url: pngDataUri } } });
eq(nEmbeddedPngAuto.effective.unit_diagram.image.mode, "custom", "osadzony PNG bez mode automatycznie włącza custom");
eq(nEmbeddedPngAuto.effective.unit_diagram.image.filename, "grafika.png", "domyślna nazwa dla osadzonego PNG");
const corruptedPng = new Uint8Array(PNG_FIXTURE);
corruptedPng[20] ^= 0xff;
const crcBad = I.validatePngBytes(corruptedPng);
eq(crcBad.ok, false, "walidator PNG odrzuca uszkodzoną sumę CRC");
includes(crcBad.error, "CRC", "komunikat błędu CRC PNG");
eq(I.validatePngBytes(pngBytes.subarray(0, 20)).ok, false, "walidator PNG odrzuca ucięty plik");
const embedBadCrc = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { mode: "custom", url: `data:image/png;base64,${Buffer.from(corruptedPng).toString("base64")}` } } });
eq(embedBadCrc.effective.unit_diagram.image.mode, "default", "osadzony PNG z błędnym CRC → grafika domyślna");
eq(embedBadCrc.effective.unit_diagram.image.url, "", "osadzony PNG z błędnym CRC → pusty URL");
check(embedBadCrc.warnings.some((w) => w.includes("unit_diagram.image.url")), "ostrzeżenie dla osadzonego PNG z błędnym CRC");
const embedBadMime = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { mode: "custom", url: `data:image/gif;base64,${PNG_FIXTURE.toString("base64")}` } } });
eq(embedBadMime.effective.unit_diagram.image.mode, "default", "osadzony data URI z nieobsługiwanym MIME odrzucony");
const embedBadBase64 = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { mode: "custom", url: "data:image/png;base64,@@@" } } });
eq(embedBadBase64.effective.unit_diagram.image.mode, "default", "osadzony data URI z błędnym base64 odrzucony");
const gifFile = I.validateGraphicBytes(pngBytes, "animacja.gif");
eq(gifFile.ok, false, "walidator pliku odrzuca nieobsługiwany typ");
includes(gifFile.error, "SVG lub PNG", "czytelny komunikat o nieobsługiwanym typie");
const oldLimitBytes = 128 * 1024;
const makePngChunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body) >>> 0, 0);
  return Buffer.concat([len, body, crc]);
};
const bigPng = Buffer.concat([
  Buffer.from(PNG_FIXTURE.subarray(0, 33)),
  makePngChunk("tEXt", Buffer.alloc(140000, 0x61)),
  Buffer.from(PNG_FIXTURE.subarray(33)),
]);
check(bigPng.length > oldLimitBytes, "duży poprawny PNG przekracza dawny limit 128 KiB");
const largePngFile = I.validateGraphicBytes(new Uint8Array(bigPng), "duza-centrala.png");
eq(largePngFile.ok, true, "walidator akceptuje poprawny plik ponad dawny limit rozmiaru");
eq(largePngFile.bytes, bigPng.length, "duży plik zachowuje rzeczywisty rozmiar");
check(largePngFile.dataUri.startsWith("data:image/png;base64,"), "duży plik generuje data URI");
const largeDataUri = `data:image/png;base64,${bigPng.toString("base64")}`;
const largeEmbedded = I.validateEmbeddedGraphicDataUri(largeDataUri);
eq(largeEmbedded.ok, true, "walidator Data URI akceptuje osadzoną grafikę ponad dawny limit");
eq(largeEmbedded.bytes, bigPng.length, "walidator Data URI zwraca rozmiar dużej grafiki");
const largeNormalized = I.normalizeConfig({ schema_version: 4, unit_diagram: { image: { mode: "custom", url: largeDataUri, filename: "duza-centrala.png" } } });
eq(largeNormalized.effective.unit_diagram.image.mode, "custom", "normalizacja zachowuje dużą osadzoną grafikę");
eq(largeNormalized.effective.unit_diagram.image.url, largeDataUri, "normalizacja nie odrzuca dużej grafiki z powodu rozmiaru");
check(!("DIAGRAM_EMBED_MAX_BYTES" in I) && !source.includes("DIAGRAM_EMBED_MAX"), "usunięto arbitralny limit rozmiaru grafiki z walidacji, Data URI i normalizacji");
check(I.validateEmbeddedGraphicDataUri("data:image/svg+xml;base64,@@@").ok === false, "usunięcie limitu nie usuwa walidacji base64");
check(I.validateGraphicBytes(new Uint8Array(bigPng), "duza-centrala.gif").ok === false, "usunięcie limitu nie usuwa walidacji typu pliku");
const emptyFile = I.validateGraphicBytes(new Uint8Array(0), "pusta.png");
eq(emptyFile.ok, false, "walidator pliku odrzuca pusty plik");
includes(emptyFile.error, "pusty", "czytelny komunikat o pustym pliku");
const wrongExt = I.validateGraphicBytes(pngBytes, "centrala.svg");
eq(wrongExt.ok, false, "walidator pliku odrzuca PNG z rozszerzeniem .svg");
check(wrongExt.error.includes("PNG") || wrongExt.error.includes("SVG"), "komunikat niezgodności typu pliku");
const sanitized = I.sanitizeGraphicFilename("../../etc/centrala<>:|?.png", "fallback.png");
eq(sanitized, "centrala.png", "nazwa pliku oczyszczona z ścieżki i znaków niedozwolonych");
eq(I.formatBytes(131072), "128,0 KiB", "formatowanie rozmiaru w KiB");
const okPngFile = I.validateGraphicBytes(pngBytes, "centrala.png");
eq(okPngFile.ok, true, "walidator pliku akceptuje PNG");
eq(okPngFile.dataUri, pngDataUri, "walidator pliku generuje kanoniczny data URI PNG");
eq(okPngFile.kindLabel, "PNG", "walidator pliku zwraca typ PNG");

for (const badUrl of ["https://example.com/unit.svg", "http://example.com/unit.png", "javascript:alert(1)", "data:image/svg+xml,abc", "//cdn.example.com/unit.svg", "/local/../secrets/unit.svg", "/local/unit.gif", "/local/unit.svg?x=<script>"]) {
  const bad = I.normalizeConfig({ schema_version: 3, unit_diagram: { image: { mode: "custom", url: badUrl } } });
  eq(bad.effective.unit_diagram.image.mode, "default", `odrzucony URL ${badUrl.slice(0, 28)} → grafika domyślna`);
  eq(bad.effective.unit_diagram.image.url, "", `odrzucony URL ${badUrl.slice(0, 28)} → pusty URL`);
  check(bad.warnings.some((w) => w.includes("unit_diagram.image.url")), `ostrzeżenie dla URL ${badUrl.slice(0, 28)}`);
}
const nDiagramBad = I.normalizeConfig({
  schema_version: 3,
  unit_diagram: {
    image: { mode: "weird", width: 10, max_height: 5000, aspect_ratio: "100 / 1", fit: "stretch" },
    elements: { supply_temp: { x: 150, y: -5, size: 500, show: "maybe", label: "yes" }, unknown_item: { x: 10 } },
    labels: { show: "tak", extra: true }, animations: { enabled: "nie" }, responsive: { watch: {}, mobile: { supply_temp: { x: 20, show: true, z: 4 }, nope: { x: 1 } } }, unknown_top: true,
  },
});
check(nDiagramBad.ok, "błędne wartości unit_diagram nie blokują karty");
eq(nDiagramBad.effective.unit_diagram.image.mode, "default", "nieznany mode → default");
eq(nDiagramBad.effective.unit_diagram.image.width, "20%", "width poniżej zakresu ograniczony do 20%");
eq(nDiagramBad.effective.unit_diagram.image.max_height, 800, "max_height ograniczony do 800");
eq(nDiagramBad.effective.unit_diagram.image.aspect_ratio, "3 / 2", "proporcja poza zakresem → domyślna");
eq(nDiagramBad.effective.unit_diagram.elements.supply_temp.x, 100, "x > 100 ograniczony");
eq(nDiagramBad.effective.unit_diagram.elements.supply_temp.y, 0, "y < 0 ograniczony");
eq(nDiagramBad.effective.unit_diagram.elements.supply_temp.size, 96, "size ograniczony do 96");
eq(nDiagramBad.effective.unit_diagram.elements.supply_temp.show, true, "nieprawidłowe show zignorowane");
eq(nDiagramBad.effective.unit_diagram.elements.supply_temp.label, true, "nieprawidłowe label zignorowane");
check(!("unknown_item" in nDiagramBad.effective.unit_diagram.elements), "nieznany element pominięty");
eq(nDiagramBad.effective.unit_diagram.labels.show, true, "nieprawidłowe labels.show zignorowane");
eq(nDiagramBad.effective.unit_diagram.animations.enabled, true, "nieprawidłowe animations.enabled zignorowane");
eq(nDiagramBad.effective.unit_diagram.responsive.mobile.supply_temp.x, 20, "poprawne pole responsive zachowane mimo błędnych");
check(!("watch" in nDiagramBad.effective.unit_diagram.responsive), "nieznany breakpoint pominięty");
check(!("nope" in nDiagramBad.effective.unit_diagram.responsive.mobile), "nieznany element responsive pominięty");
check(nDiagramBad.warnings.length >= 12, "błędna konfiguracja generuje czytelne ostrzeżenia");
const nDiagramExtras = I.normalizeConfig({
  schema_version: 4,
  unit_diagram: {
    elements: {
      supply_temp: { label_x: 12.5, label_y: "-8px" },
      extract_temp: { label_x: 99, label_y: "zły" },
    },
    animations: { enabled: true, supply_fan: { enabled: false, speed: 2 }, extract_fan: { enabled: true, speed: 0.1 } },
  },
});
check(nDiagramExtras.ok, "unit_diagram z label offset i animacjami poprawny");
eq(nDiagramExtras.effective.unit_diagram.elements.supply_temp.label_x, 12.5, "label_x zapisany");
eq(nDiagramExtras.effective.unit_diagram.elements.supply_temp.label_y, -8, "label_y z px zapisany");
eq(nDiagramExtras.effective.unit_diagram.elements.extract_temp.label_x, 50, "label_x poza zakresem ograniczony do 50");
eq(nDiagramExtras.effective.unit_diagram.elements.extract_temp.label_y, 0, "nieprawidłowy label_y → 0");
check(nDiagramExtras.warnings.some((w) => w.includes("label_x")) && nDiagramExtras.warnings.some((w) => w.includes("label_y")), "ostrzeżenia label offset");
eq(nDiagramExtras.effective.unit_diagram.animations.supply_fan.enabled, false, "niezależne wyłączenie animacji nawiewu");
eq(nDiagramExtras.effective.unit_diagram.animations.supply_fan.speed, 2, "prędkość animacji nawiewu");
eq(nDiagramExtras.effective.unit_diagram.animations.extract_fan.enabled, true, "animacja wywiewu pozostała włączona");
eq(nDiagramExtras.effective.unit_diagram.animations.extract_fan.speed, 0.25, "prędkość animacji wywiewu ograniczona do 0.25");
eq(I.scaleFanDuration("2.0s", 1), "2.0s", "domyślny czas animacji bez zmian");
eq(I.scaleFanDuration("2.0s", 2), "1s", "mnożnik prędkości 2 skraca czas");
eq(I.scaleFanDuration("1.2s", 0.5), "2.4s", "mnożnik prędkości 0.5 wydłuża czas");

const nTiles = I.normalizeConfig({
  schema_version: 4,
  function_tiles: {
    layout: { columns: 3, auto_fit: false, gap_x: 14, gap_y: 10, align: "center", min_width: 180, responsive: { mobile: { columns: 1 }, tablet: { columns: "auto" }, desktop: { columns: 4 }, wide: { columns: 5 } } },
    appearance: { height: 132, min_height: 90, padding_x: 12, padding_y: 14, border_radius: 18, icon_size: 26, icon_container_size: 46, icon_position: "start", label_size: 14, value_size: 13.5, helper_size: 10.5, content_align: "start" },
    items: {
      filter_wear_status: { visible: false, order: 9, icon: false, label: false, value: false, helper: true, helper_text: "Wkład filtra", variant: "accent" },
      cooler: { order: 1 },
    },
    future_field: true,
  },
});
check(nTiles.ok, "function_tiles poprawnie znormalizowane");
eq(nTiles.effective.function_tiles.layout.columns, 3, "liczba kolumn kafelków");
eq(nTiles.effective.function_tiles.layout.auto_fit, false, "auto_fit=false");
eq(nTiles.effective.function_tiles.layout.gap_x, 14, "odstęp poziomy kafelków");
eq(nTiles.effective.function_tiles.layout.gap_y, 10, "odstęp pionowy kafelków");
eq(nTiles.effective.function_tiles.layout.align, "center", "wyrównanie kafelków");
eq(nTiles.effective.function_tiles.layout.min_width, 180, "minimalna szerokość kafelka");
eq(nTiles.effective.function_tiles.layout.responsive.mobile.columns, 1, "responsywne kolumny mobile");
eq(nTiles.effective.function_tiles.layout.responsive.tablet.columns, "auto", "responsywne kolumny tablet auto");
eq(nTiles.effective.function_tiles.layout.responsive.desktop.columns, 4, "responsywne kolumny desktop");
eq(nTiles.effective.function_tiles.layout.responsive.wide.columns, 5, "responsywne kolumny wide");
eq(nTiles.effective.function_tiles.appearance.height, 132, "wysokość kafelka");
eq(nTiles.effective.function_tiles.appearance.min_height, 90, "minimalna wysokość kafelka");
eq(nTiles.effective.function_tiles.appearance.padding_x, 12, "padding poziomy");
eq(nTiles.effective.function_tiles.appearance.padding_y, 14, "padding pionowy");
eq(nTiles.effective.function_tiles.appearance.border_radius, 18, "promień narożników");
eq(nTiles.effective.function_tiles.appearance.icon_size, 26, "wielkość ikony");
eq(nTiles.effective.function_tiles.appearance.icon_container_size, 46, "wielkość kontenera ikony");
eq(nTiles.effective.function_tiles.appearance.icon_position, "start", "pozycja ikony");
eq(nTiles.effective.function_tiles.appearance.label_size, 14, "wielkość nazwy");
eq(nTiles.effective.function_tiles.appearance.value_size, 13.5, "wielkość wartości");
eq(nTiles.effective.function_tiles.appearance.helper_size, 10.5, "wielkość helpera");
eq(nTiles.effective.function_tiles.appearance.content_align, "start", "wyrównanie treści");
const ftFilter = nTiles.effective.function_tiles.items.filter_wear_status;
check(ftFilter.visible === false && ftFilter.order === 9 && ftFilter.icon === false && ftFilter.label === false && ftFilter.value === false && ftFilter.helper === true && ftFilter.helper_text === "Wkład filtra" && ftFilter.variant === "accent", "pełna customizacja kafelka filtra");
eq(nTiles.effective.function_tiles.items.cooler.order, 1, "kolejność kafelka chłodzenia");
check(nTiles.raw.function_tiles.future_field === true, "nieznane pola function_tiles zachowane w raw");
check(nTiles.warnings.some((w) => w.includes("function_tiles: nieznane pole future_field")), "ostrzeżenie o nieznanym polu function_tiles");
const nTilesDefault = I.normalizeConfig({ schema_version: 4 });
eq(nTilesDefault.effective.function_tiles.layout.responsive.mobile.columns, undefined, "brak nadpisania responsywnego = dziedziczenie");
const nTilesBad = I.normalizeConfig({
  schema_version: 4,
  function_tiles: {
    layout: { columns: 99, auto_fit: "nie", gap_x: -5, gap_y: 100, align: "justify", min_width: 5, responsive: { mobile: { columns: 0, gap_x: 2 }, watch: {} } },
    appearance: { height: -1, min_height: 2, padding_x: 99, padding_y: -2, border_radius: 99, icon_size: 1, icon_container_size: 500, icon_position: "middle", label_size: 1, value_size: 99, helper_size: 1, content_align: "justify" },
    items: { filter_wear_status: { visible: "tak", order: 0, icon: 1, label: 0, value: "no", helper: "yes", helper_text: 5, variant: "neon", extra: 1 }, unknown_tile: {} },
  },
});
check(nTilesBad.ok, "błędne function_tiles nie blokują karty");
eq(nTilesBad.effective.function_tiles.layout.columns, 6, "kolumny 99 ograniczone do 6");
eq(nTilesBad.effective.function_tiles.layout.auto_fit, true, "błędny auto_fit → domyślny");
eq(nTilesBad.effective.function_tiles.layout.gap_x, 0, "ujemny gap_x ograniczony do 0");
eq(nTilesBad.effective.function_tiles.layout.gap_y, 48, "gap_y ograniczony do 48");
eq(nTilesBad.effective.function_tiles.layout.align, "stretch", "błędny align → domyślny");
eq(nTilesBad.effective.function_tiles.layout.min_width, 60, "min_width ograniczony do 60");
eq(nTilesBad.effective.function_tiles.layout.responsive.mobile.columns, 1, "responsywne kolumny 0 ograniczone do 1");
eq(nTilesBad.effective.function_tiles.appearance.height, 60, "ujemna wysokość ograniczona do 60");
eq(nTilesBad.effective.function_tiles.appearance.min_height, 44, "min_height ograniczony do 44");
eq(nTilesBad.effective.function_tiles.appearance.padding_x, 40, "padding_x ograniczony do 40");
eq(nTilesBad.effective.function_tiles.appearance.padding_y, 0, "padding_y ograniczony do 0");
eq(nTilesBad.effective.function_tiles.appearance.border_radius, 48, "border_radius ograniczony do 48");
eq(nTilesBad.effective.function_tiles.appearance.icon_size, 12, "icon_size ograniczony do 12");
eq(nTilesBad.effective.function_tiles.appearance.icon_container_size, 96, "icon_container_size ograniczony do 96");
eq(nTilesBad.effective.function_tiles.appearance.icon_position, "start", "3.8.4: błędna pozycja ikony → natywny start");
eq(nTilesBad.effective.function_tiles.appearance.label_size, 9, "label_size ograniczony do 9");
eq(nTilesBad.effective.function_tiles.appearance.value_size, 28, "value_size ograniczony do 28");
eq(nTilesBad.effective.function_tiles.appearance.helper_size, 8, "helper_size ograniczony do 8");
eq(nTilesBad.effective.function_tiles.appearance.content_align, "start", "3.8.4: błędny content_align → natywny start");
const ftBadFilter = nTilesBad.effective.function_tiles.items.filter_wear_status;
check(ftBadFilter.visible === true && ftBadFilter.order === 1 && ftBadFilter.icon === true && ftBadFilter.label === true && ftBadFilter.value === true && ftBadFilter.helper === false && ftBadFilter.variant === "default" && typeof ftBadFilter.helper_text === "string", "błędne pola kafelka → bezpieczne wartości domyślne");
check(!("unknown_tile" in nTilesBad.effective.function_tiles.items), "nieznany kafelek pominięty");
check(nTilesBad.warnings.length >= 20, "błędne function_tiles generują ostrzeżenia");

// 3.8.4: rzeczywisty dashboard Dom ma pełny, stary blok appearance. Tylko dokładny zestaw domyślnych wartości
// przechodzi na nowy wygląd natywny w effective; raw pozostaje nietknięty, a każda własna wartość jest respektowana.
const legacyAppearance = { height: "auto", min_height: 104, padding_x: 8, padding_y: 12, border_radius: null, icon_size: 22, icon_container_size: 40, icon_position: "top", label_size: 12.5, value_size: 12, helper_size: 11, content_align: "center" };
const nLegacyTiles = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...legacyAppearance } } });
deepEq(nLegacyTiles.effective.function_tiles.appearance, nDefault.effective.function_tiles.appearance, "3.8.4: dokładny legacy blok appearance dostaje nowy wygląd natywny w effective");
deepEq(nLegacyTiles.raw.function_tiles.appearance, legacyAppearance, "3.8.4: migracja prezentacji nie przepisuje zapisanego raw appearance");
eq(nLegacyTiles.warnings.length, 0, "3.8.4: legacy blok domyślny nie tworzy fałszywych ostrzeżeń");
const nLegacyCustom = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...legacyAppearance, min_height: 120 } } });
eq(nLegacyCustom.effective.function_tiles.appearance.min_height, 120, "3.8.4: własna wysokość w bloku legacy jest zachowana");
eq(nLegacyCustom.effective.function_tiles.appearance.icon_position, "top", "3.8.4: częściowo własny blok nie jest migrowany");
eq(nLegacyCustom.effective.function_tiles.appearance.padding_y, 12, "3.8.4: własny padding legacy pozostaje");
eq(nLegacyCustom.effective.function_tiles.appearance.icon_size, 22, "3.8.4: własny rozmiar ikony legacy pozostaje");
eq(nLegacyCustom.effective.function_tiles.appearance.content_align, "center", "3.8.4: własne wyrównanie legacy pozostaje");
const nLegacyUnknown = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...legacyAppearance, future_style: "x" } } });
eq(nLegacyUnknown.effective.function_tiles.appearance.icon_position, "top", "3.8.4: blok z nieznanym polem nie jest uznawany za dokładny legacy default");
check(nLegacyUnknown.warnings.some((w) => w.includes("function_tiles.appearance: nieznane pole future_style")), "3.8.4: nieznane pole appearance nadal ostrzega");
const nTypeWarn = I.normalizeConfig({ schema_version: 3, type: "custom:inna-karta" });
check(nTypeWarn.warnings.some((w) => w.includes("custom:wanas-adaptive-v3-card")), "ostrzeżenie o niezgodnym typie karty");
const nLegacyType = I.normalizeConfig({ schema_version: 1, type: "custom:wanas-adaptive-card" });
check(!nLegacyType.warnings.some((w) => w.includes("Pole type")), "legacy schema 1 nie ostrzega o historycznym typie");

// --- 3. entities / resolver (display registry: platform + device_id + translation_key) ---
let hass = makeHass();
let cfg = I.normalizeConfig(defaultConfig());
let target = I.resolveTarget(hass, cfg.effective);
eq(target.error, "", "brak błędu resolvera");
eq(target.deviceRegistryId, "dev-wanas-1", "wykryte urządzenie");
eq(target.integrationDeviceId, "integration-device-0001", "identyfikator integracji z device registry");
eq(target.serviceDeviceId, "dev-wanas-1", "serviceDeviceId z rejestru urządzeń");
eq(target.entityMap.manual_fan_speed, fixtureId("manual_fan_speed"), "mapowanie roli po translation_key w hass.entities");
eq(Object.keys(target.entityMap).length, 69, "69 encji WANAS zmapowanych przez rejestr HA");
eq(target.entityMap.ghe, fixtureId("ghe"), "mapowanie opcjonalnej encji ghe");
deepEq(target.mapping, { registry: 69, overrides: 0, disabled: 0, missing: 0, total: 69 }, "podsumowanie mapowania: 69 wpisów rejestru, zero fallbacków");
check(Object.values(hass.entities).every((entry) => !Object.prototype.hasOwnProperty.call(entry, "unique_id")), "mock hass.entities odzwierciedla display registry bez unique_id");
const hassCustomRegistry = makeHass({ registryIds: { outdoor_temp: "sensor.moja_zewnetrzna" } });
target = I.resolveTarget(hassCustomRegistry, cfg.effective);
eq(target.entityMap.outdoor_temp, "sensor.moja_zewnetrzna", "mapowanie używa rzeczywistego entity_id z rejestru HA");
eq(target.mapping.registry, 69, "niestandardowy entity_id nadal pochodzi z rejestru");
const targetOverride = I.resolveTarget(hass, I.normalizeConfig({ schema_version: 3, entities: { outdoor_temp: "sensor.override", ghe: null, ext_humidity_livingroom: "sensor.extra" } }).effective);
eq(targetOverride.entityMap.outdoor_temp, "sensor.override", "config entities nadpisuje mapowanie rejestru");
eq(targetOverride.entityMap.ghe, null, "config null wyłącza rolę");
eq(targetOverride.entityMap.extsen_th_humidity_livingroom, "sensor.extra", "klucz legacy ext_* mapuje się na rolę extsen_*");
deepEq(targetOverride.mapping, { registry: 66, overrides: 2, disabled: 1, missing: 0, total: 69 }, "jawne nadpisania i null są liczone osobno");
const multiHass = makeHass({ extraDevices: { "dev-2": { id: "dev-2", identifiers: [["wanas", "999"]], name: "Drugi" } } });
eq(I.resolveTarget(multiHass, cfg.effective).error !== "", true, "wiele urządzeń bez wyboru = błąd");
eq(I.resolveTarget(multiHass, I.normalizeConfig({ device: "dev-2" }).effective).deviceRegistryId, "dev-2", "jawne device wybiera urządzenie");
eq(I.resolveTarget(multiHass, I.normalizeConfig({ device: "999" }).effective).deviceRegistryId, "dev-2", "jawne device po identyfikatorze integracji");
check(I.resolveTarget(hass, I.normalizeConfig({ device: "nie-ma" }).effective).error !== "", "nieznane urządzenie = błąd");
const noRegHass = makeHass({ deviceId: "" });
const noRegTarget = I.resolveTarget(noRegHass, cfg.effective);
eq(noRegTarget.error, "", "brak rejestru WANAS nie tworzy sztucznego błędu wyboru");
eq(noRegTarget.entityMap.outdoor_temp, undefined, "brak rejestru nie zgaduje identyfikatora z hass.states");
deepEq(noRegTarget.mapping, { registry: 0, overrides: 0, disabled: 0, missing: 69, total: 69 }, "brak rejestru oznacza 69 niezmapowanych ról");
eq(noRegTarget.deviceRegistryId, "", "brak device registry id");
const domainEntities = makeHass({ deviceId: "" });
domainEntities.entities = { [fixtureId("outdoor_temp")]: { entity_id: fixtureId("outdoor_temp"), device_id: "dev-x", platform: "wanas", translation_key: "outdoor_temp" } };
const domTarget = I.resolveTarget(domainEntities, cfg.effective);
eq(domTarget.deviceRegistryId, "dev-x", "device_id z rejestru encji gdy brak devices");
eq(domTarget.serviceDeviceId, "dev-x", "serviceDeviceId z rejestru encji");
eq(domTarget.entityMap.outdoor_temp, fixtureId("outdoor_temp"), "pojedyncze urządzenie WANAS wykryte z wpisu platform=wanas");
const partialRegHass = makeHass({ omitRegistryKeys: ["supply_temp"] });
const partialTarget = I.resolveTarget(partialRegHass, cfg.effective);
eq(partialTarget.entityMap.supply_temp, undefined, "brak wpisu rejestru nie uruchamia identyfikatora zastępczego");
eq(partialTarget.mapping.missing, 1, "brak wpisu rejestru jest liczony jako brakujące mapowanie");
eq(partialTarget.mapping.registry, 68, "pozostałe 68 ról nadal pochodzi z rejestru");
eq(I.readEntity(hass, null).exists, false, "readEntity null → missing");
eq(I.readEntity(hass, "sensor.nie_ma").status, "missing", "readEntity nieznana → missing");
const unRec = I.readEntity(hass, fixtureId("outdoor_temp"));
eq(unRec.status, "ok", "readEntity poprawny status");
eq(I.readEntity({ states: { "sensor.x": { state: "unavailable", attributes: {} } } }, "sensor.x").status, "unavailable", "status unavailable");
eq(I.readEntity({ states: { "sensor.x": { state: "unknown", attributes: {} } } }, "sensor.x").status, "unknown", "status unknown");
eq(I.entityDisplay({}, I.readEntity({}, null)), "Brak encji", "display brak encji");
eq(I.entityDisplay({}, { exists: true, status: "unavailable", state: "unavailable", attributes: {}, entityId: "sensor.x" }), "Niedostępny", "display unavailable");
eq(I.entityDisplay({}, { exists: true, status: "unknown", state: "unknown", attributes: {}, entityId: "sensor.x" }), "Nieznany", "display unknown");
eq(I.entityDisplay({ formatEntityState: () => "SFOR" }, { exists: true, status: "ok", state: "1", attributes: {}, entityId: "sensor.x" }), "SFOR", "display używa hass.formatEntityState");
eq(I.entityDisplay({}, { exists: true, status: "ok", state: "53", attributes: {}, entityId: "sensor.x" }, { kind: "filter" }), "53 d.", "format filtra");
eq(I.entityDisplay({}, { exists: true, status: "ok", state: "2", attributes: {}, entityId: "number.x" }, { kind: "speed" }), "2", "format biegu (liczba bez opisu)");
eq(I.formatNumber(1234.567, 2), "1234,57", "formatNumber pl-PL");

// --- 4. schedule primitives -----------------------------------------------------
eq(I.parseClockMinutes("00:00"), 0, "parseClock 00:00");
eq(I.parseClockMinutes("23:45"), 1425, "parseClock 23:45");
eq(I.parseClockMinutes("24:00"), 1440, "parseClock 24:00");
eq(I.parseClockMinutes("25:00"), null, "parseClock 25:00 null");
eq(I.parseClockMinutes("x"), null, "parseClock tekst null");
eq(I.minutesToClockDisplay(1440, "24"), "00:00", "1440 wyświetla 00:00");
eq(I.minutesToClockDisplay(0, "24"), "00:00", "0 wyświetla 00:00");
eq(I.minutesToClockDisplay(75, "24"), "01:15", "75 → 01:15");
eq(I.minutesToClockDisplay(75, "12"), "01:15 AM", "format 12h AM");
eq(I.minutesToClockDisplay(795, "12"), "01:15 PM", "format 12h PM");
const schedule = I.parseSchedule(hass, fixtureId("weekly_schedule"));
check(schedule.available && schedule.complete && schedule.editable, "harmonogram z fixture kompletny");
eq(schedule.days.length, 7, "7 dni harmonogramu");
eq(schedule.days[0].key, 1, "pierwszy dzień Pn=1");
eq(schedule.days[6].key, 0, "ostatni dzień Nd=0");
const day0 = schedule.days.find((d) => d.key === 0);
deepEq(day0.zones.map((z) => z.start), [0, 300, 600, 900, 1200], "godziny startów Nd");
eq(day0.zones[0].end, 300, "koniec strefy 1 = start strefy 2");
eq(day0.zones[4].end, 1440, "koniec strefy 5 = 1440");
const parsedKey = I.scheduleDayBaselineKey(day0);
includes(parsedKey, "1:0:2:18", "klucz bazowy dnia");
const parsedSummary = I.draftSummary(schedule, {});
eq(parsedSummary.hasChanges, false, "brak zmian na czystym harmonogramie");
eq(I.scheduleComparableKey(schedule), I.scheduleComparableKey(I.parseSchedule(hass, fixtureId("weekly_schedule"))), "porównywalny klucz harmonogramu deterministyczny");
const scheduleMissing = I.parseSchedule(hass, "sensor.nie_ma");
eq(scheduleMissing.available, false, "brak encji harmonogramu");
eq(scheduleMissing.reason, "missing", "powód missing");
eq(I.parseSchedule({ states: { "sensor.s": { state: "unavailable", attributes: {} } } }, "sensor.s").reason, "unavailable", "harmonogram unavailable");
eq(I.parseSchedule({ states: { "sensor.s": { state: "unknown", attributes: {} } } }, "sensor.s").reason, "unknown", "harmonogram unknown");
eq(I.parseSchedule({ states: { "sensor.s": { state: "ok", attributes: {} } } }, "sensor.s").available, false, "harmonogram bez atrybutów");
const badDay = I.parseScheduleDay({ key: 1, short: "Pn", label: "Poniedziałek" }, { "1": { start: "00:00", speed: "2", comfort_temp: "18" }, "2": { start: "xx", speed: "9", comfort_temp: "40" } });
eq(badDay.complete, false, "błędny dzień niekompletny");
check(badDay.problems.length >= 2, "błędny dzień ma problemy");
const sampleDraft = I.dayToDraft(day0);
check(sampleDraft !== null, "dayToDraft tworzy szkic");
eq(sampleDraft.starts[1], 0, "szkic wymusza start strefy 1 = 0");
const validRes = I.validateDraft(sampleDraft);
check(validRes.valid, "szkic bazowy poprawny");
const badStep = clone(sampleDraft); badStep.starts[2] = 307;
check(!I.validateDraft(badStep).valid, "walidacja odrzuca krok spoza 15 min");
const tooClose = clone(sampleDraft); tooClose.starts[3] = tooClose.starts[2];
check(!I.validateDraft(tooClose).valid, "walidacja odrzuca nakładanie stref");
const badSpeed = clone(sampleDraft); badSpeed.zones[1].speed = 5;
check(!I.validateDraft(badSpeed).valid, "walidacja odrzuca wydajność 5");
const badTemp = clone(sampleDraft); badTemp.zones[1].comfortTemp = 9;
check(!I.validateDraft(badTemp).valid, "walidacja odrzuca temperaturę 9");

// periodBounds / applyPeriodDraft
const b1 = I.periodBounds(sampleDraft, 1);
eq(b1.startEnabled, false, "strefa 1: początek zablokowany");
eq(b1.endEnabled, true, "strefa 1: koniec edytowalny");
eq(b1.start, 0, "strefa 1 start 0");
eq(b1.end, 300, "strefa 1 end 300");
eq(b1.axisMin, 0, "oś strefy 1 od 00:00");
eq(b1.axisMax, 1380, "oś strefy 1 do 23:00");
const b2 = I.periodBounds(sampleDraft, 2);
eq(b2.startMin, 15, "strefa 2 startMin = start strefy1 + 15");
eq(b2.startMax, 585, "strefa 2 startMax = start strefy3 - 15");
eq(b2.endMin, 315, "strefa 2 endMin = start strefy2 + 15");
eq(b2.endMax, 885, "strefa 2 endMax = start strefy4 - 15");
const b5 = I.periodBounds(sampleDraft, 5);
eq(b5.endEnabled, false, "strefa 5: koniec zablokowany");
eq(b5.startMin, 915, "strefa 5 startMin = start strefy4 + 15");
eq(b5.axisMax, 1440, "oś strefy 5 do 24:00");
eq(I.periodBounds(sampleDraft, 9), null, "periodBounds nieprawidłowa strefa");
const applyOk = I.applyPeriodDraft(sampleDraft, 2, 315, 585);
check(applyOk.ok, "applyPeriodDraft poprawny zakres");
eq(applyOk.draft.starts[2], 315, "apply zmienia start strefy 2");
eq(applyOk.draft.starts[3], 585, "apply zmienia start strefy 3 (koniec strefy 2)");
eq(applyOk.draft.starts[4], 900, "apply nie rusza strefy 4");
eq(applyOk.draft.zones[2].speed, sampleDraft.zones[2].speed, "apply nie zmienia wydajności");
const applyStep = I.applyPeriodDraft(sampleDraft, 2, 310, 585);
eq(applyStep.ok, false, "apply odrzuca krok 5 min");
const applyOverlap = I.applyPeriodDraft(sampleDraft, 2, 15, 316);
eq(applyOverlap.ok, false, "apply odrzuca koniec < start+15");
const applyNeighbor = I.applyPeriodDraft(sampleDraft, 2, 0, 600);
eq(applyNeighbor.ok, false, "apply odrzuca kolizję z sąsiadem (start=0)");
const applyNeighbor2 = I.applyPeriodDraft(sampleDraft, 2, 300, 900);
eq(applyNeighbor2.ok, false, "apply odrzuca kolizję końca z następnym sąsiadem (end=start strefy4)");
const applyZone1MoveEnd = I.applyPeriodDraft(sampleDraft, 1, 0, 15);
check(applyZone1MoveEnd.ok, "strefa 1 może skrócić się do 15 min");
eq(applyZone1MoveEnd.draft.starts[2], 15, "koniec strefy 1 aktualizuje start strefy 2");
const applyZone5MoveStart = I.applyPeriodDraft(sampleDraft, 5, 1425, 1440);
check(applyZone5MoveStart.ok, "strefa 5 może skrócić się do 15 min");
eq(applyZone5MoveStart.draft.starts[5], 1425, "start strefy 5 zaktualizowany");
const applyLastBoundary = I.applyPeriodDraft(sampleDraft, 4, 900, 1425);
check(applyLastBoundary.ok, "koniec strefy 4 może dojść do 23:45");
eq(applyLastBoundary.draft.starts[5], 1425, "strefa 4 end ustawia start strefy 5");
const applyInvalidZone = I.applyPeriodDraft(sampleDraft, 0, 0, 60);
eq(applyInvalidZone.ok, false, "apply nieprawidłowa strefa");
const applyInvalidDraft = I.applyPeriodDraft(null, 1, 0, 60);
eq(applyInvalidDraft.ok, false, "apply brak szkicu");

// diffDraft / computeServiceCalls
const baseDiff = I.diffDraft(day0, sampleDraft);
eq(baseDiff.any, false, "brak diff dla identycznego szkicu");
eq(baseDiff.fieldsCount, 0, "0 pól diff");
const dTime = clone(sampleDraft); dTime.starts[2] = 315; dTime.starts[3] = 630;
const diffTime = I.diffDraft(day0, dTime);
check(diffTime.any, "diff wykrywa zmianę granic");
deepEq(diffTime.changedBoundaries, [2, 3], "changedBoundaries dla 2 granic");
eq(diffTime.zoneDirty[1].endChanged, true, "strefa 1 endChanged gdy start strefy 2 zmieniony");
eq(diffTime.zoneDirty[2].startChanged, true, "strefa 2 startChanged");
eq(diffTime.zoneDirty[2].endChanged, true, "strefa 2 endChanged gdy start strefy 3 zmieniony");
eq(diffTime.zoneDirty[3].startChanged, true, "strefa 3 startChanged");
eq(diffTime.fieldsCount, 2, "2 zmienione granice = 2 pola");
const callsTime = I.computeServiceCalls(0, day0, dTime);
eq(callsTime.length, 1, "dwie sąsiednie granice (2 i 3) → 1 minimalne wywołanie strefy 2");
deepEq(callsTime.map((c) => c.zone), [2], "wywołanie strefy 2 pokrywa start strefy 2 i koniec strefy 2 (= start strefy 3)");
deepEq(callsTime[0].data, { day: 0, zone: 2, start: 315, end: 630 }, "payload strefy 2 zawiera oba przesunięte brzegi");
check(!("speed" in callsTime[0].data) && !("temp" in callsTime[0].data), "payload nie zawiera zbędnych pól speed/temp");
// symulacja integracji
const simulatedState = { attributes: clone(hass.states[fixtureId("weekly_schedule")].attributes) };
for (const c of callsTime) I.updateScheduleStateFromService(simulatedState, c.data);
const afterSim = I.parseSchedule({ states: { [fixtureId("weekly_schedule")]: { state: "ok", attributes: simulatedState.attributes } } }, fixtureId("weekly_schedule"));
const afterDay0 = afterSim.days.find((d) => d.key === 0);
deepEq(afterDay0.zones.map((z) => z.start), [0, 315, 630, 900, 1200], "symulacja usług daje oczekiwane granice");
eq(I.scheduleComparableKey(afterSim), I.expectedScheduleKey(schedule, { 0: dTime }), "expectedScheduleKey zgadza się z symulacją");
// boundary change at zone 5
const dLast = clone(sampleDraft); dLast.starts[5] = 1305;
const callsLast = I.computeServiceCalls(0, day0, dLast);
eq(callsLast.length, 1, "zmiana granicy strefy 5 → 1 wywołanie");
deepEq(callsLast[0].data, { day: 0, zone: 5, start: 1305, end: 1440 }, "payload strefy 5");
// non-adjacent boundaries: 2 and 4 require two calls, each with its own start/end
const dNonAdjacent = clone(sampleDraft); dNonAdjacent.starts[2] = 315; dNonAdjacent.starts[4] = 945;
const callsNonAdjacent = I.computeServiceCalls(0, day0, dNonAdjacent);
eq(callsNonAdjacent.length, 2, "nieprzyległe granice 2 i 4 → 2 wywołania");
deepEq(callsNonAdjacent[0].data, { day: 0, zone: 2, start: 315, end: 600 }, "call granicy 2");
deepEq(callsNonAdjacent[1].data, { day: 0, zone: 4, start: 945, end: 1200 }, "call granicy 4");
// adjacent boundaries + speed changes in both zones: zone2 call carries time+its speed; zone3 call only speed
const dAdjSpeed = clone(sampleDraft); dAdjSpeed.starts[2] = 315; dAdjSpeed.starts[3] = 630; dAdjSpeed.zones[2].speed = 1; dAdjSpeed.zones[3].comfortTemp = 20;
const callsAdjSpeed = I.computeServiceCalls(0, day0, dAdjSpeed);
eq(callsAdjSpeed.length, 2, "sąsiednie granice + zmiany wartości → 2 calls (zone2 czas+speed, zone3 temp)");
deepEq(callsAdjSpeed[0].data, { day: 0, zone: 2, start: 315, end: 630, speed: 1 }, "zone2 czas+speed");
deepEq(callsAdjSpeed[1].data, { day: 0, zone: 3, temp: 20 }, "zone3 tylko temp (bez ponownego start/end)");
const simStateAdj = { attributes: clone(hass.states[fixtureId("weekly_schedule")].attributes) };
for (const c of callsAdjSpeed) I.updateScheduleStateFromService(simStateAdj, c.data);
const afterAdj = I.parseSchedule({ states: { [fixtureId("weekly_schedule")]: { state: "ok", attributes: simStateAdj.attributes } } }, fixtureId("weekly_schedule"));
eq(I.scheduleComparableKey(afterAdj), I.expectedScheduleKey(schedule, { 0: dAdjSpeed }), "sekwencja sąsiednich calls z values daje dokładnie oczekiwany harmonogram");
// speed/temp only
const dSpeed = clone(sampleDraft); dSpeed.zones[3].speed = 3;
const callsSpeed = I.computeServiceCalls(1, day0, dSpeed);
eq(callsSpeed.length, 1, "tylko wydajność → 1 call");
deepEq(callsSpeed[0].data, { day: 1, zone: 3, speed: 3 }, "call tylko z polem speed");
const dTemp = clone(sampleDraft); dTemp.zones[4].comfortTemp = 21;
const callsTemp = I.computeServiceCalls(2, day0, dTemp);
eq(callsTemp.length, 1, "tylko temperatura → 1 call");
deepEq(callsTemp[0].data, { day: 2, zone: 4, temp: 21 }, "call tylko z polem temp");
const dSpeedTemp = clone(sampleDraft); dSpeedTemp.zones[2].speed = 1; dSpeedTemp.zones[2].comfortTemp = 20;
const callsST = I.computeServiceCalls(3, day0, dSpeedTemp);
eq(callsST.length, 1, "speed+temp w jednej strefie → 1 call");
deepEq(callsST[0].data, { day: 3, zone: 2, speed: 1, temp: 20 }, "call speed+temp");
// speed + boundary in same zone combined
const dMix = clone(sampleDraft); dMix.starts[4] = 930; dMix.zones[4].speed = 3;
const callsMix = I.computeServiceCalls(0, day0, dMix);
const callZone4 = callsMix.find((c) => c.zone === 4);
check(callZone4 && callZone4.data.start === 930 && callZone4.data.end === 1200 && callZone4.data.speed === 3, "zmiana granicy i wydajności strefy 4 w jednym callu");
// unchanged → no calls
eq(I.computeServiceCalls(0, day0, sampleDraft).length, 0, "brak zmian → 0 calli");
// invalid draft → no calls
const dInvalid = clone(sampleDraft); dInvalid.zones[1].speed = 99;
eq(I.computeServiceCalls(0, day0, dInvalid).length, 0, "nieprawidłowy szkic → 0 calli");
// simulateAdjustSchedule behavior matching integration
const zoneStateOf = (draft) => { const out = {}; for (const z of I.ZONE_IDS) out[z] = { start: draft.starts[z], speed: draft.zones[z].speed, comfortTemp: draft.zones[z].comfortTemp }; return out; };
const simStarts = I.simulateAdjustSchedule(zoneStateOf(sampleDraft), 2, 315, 630);
deepEq([simStarts[1], simStarts[2], simStarts[3], simStarts[4], simStarts[5]], [0, 315, 630, 900, 1200], "symulacja adjust schedule bez przesuwania innych");
const simCollision = I.simulateAdjustSchedule(zoneStateOf(sampleDraft), 2, 5, 599);
check(simCollision[1] === 0 && simCollision[2] === 5 && simCollision[3] === 599, "symulacja odwzorowuje adjust_schedule integracji także dla wejścia poza zakresem UI");
// summary with multiple days/conflict/invalid
const dDay1 = I.dayToDraft(schedule.days.find((d) => d.key === 1)); dDay1.zones[1].speed = 3;
const multiSummary = I.draftSummary(schedule, { 0: dTime, 1: { ...dDay1, baseKey: "stary" } });
check(multiSummary.anyConflict, "summary wykrywa konflikt baseKey");
const day1Conflict = multiSummary.days.find((d) => d.key === 1);
check(day1Conflict.conflict && !day1Conflict.dirty, "summary: przy konflikcie dzień nie jest dirty");
check(multiSummary.anyDirty, "summary: inny dzień nadal jest dirty");
check(multiSummary.dirtyDays.length === 1 && multiSummary.dirtyDays[0].key === 0, "summary: dirtyDays pomija dzień w konflikcie");
const invalidSummary = I.draftSummary(schedule, { 0: dInvalid });
check(invalidSummary.anyInvalid, "summary wykrywa invalid");
eq(invalidSummary.calls.length, 0, "invalid nie generuje calls");
const dDay2 = I.dayToDraft(schedule.days.find((d) => d.key === 2)); dDay2.zones[1].speed = 3;
const okSummary = I.draftSummary(schedule, { 0: dTime, 2: dDay2 });
check(okSummary.hasChanges && okSummary.dirtyDays.length === 2, "summary 2 dni zmian");
eq(okSummary.calls.length, 2, "summary łączny calls: 1 call granic dnia 0 + 1 speed dnia 2");
eq(okSummary.calls[0].data.day, 2, "pierwszy call summary należy do dnia 2 (kolejność Pn–Nd)");
eq(okSummary.calls[0].zone, 1, "pierwszy call summary to strefa 1");
eq(okSummary.calls[1].data.day, 0, "drugi call summary należy do dnia 0");
eq(okSummary.calls[1].zone, 2, "drugi call summary to strefa 2");
const zeroDraft = I.dayToDraft(day0);
const zeroSummary = I.draftSummary(schedule, { 0: zeroDraft });
eq(zeroSummary.hasChanges, false, "szkic bez różnic nie jest zmianą");
// 12h formatting expected key
eq(I.minutesToClockDisplay(1440, "12"), "12:00 AM", "1440 w 12h");
// missing days/incomplete schedule summary
const incompleteSchedule = { available: true, days: schedule.days.map((d) => d.key === 2 ? { ...d, complete: false, zones: d.zones.map((z) => ({ ...z, valid: false })) } : d), complete: false, editable: false, problems: ["Wt: błąd"], entityId: "sensor.x" };
eq(I.expectedScheduleKey(incompleteSchedule, {}).includes("2:incomplete"), true, "expected key dla niekompletnego dnia");
const sumIncomplete = I.draftSummary(incompleteSchedule, { 2: I.dayToDraft(day0) });
check(sumIncomplete.days.find((d) => d.key === 2).conflict, "szkic na niekompletnym dniu = konflikt");
eq(sumIncomplete.days.find((d) => d.key === 2).calls.length, 0, "brak calls przy konflikcie");
// draftSummary with no schedule days
eq(I.draftSummary(null, {}).hasChanges, false, "summary dla null");
eq(I.expectedScheduleKey(null, {}), "", "expected key dla null");

// --- 5. buildModel with fixture -------------------------------------------------
hass = makeHass();
let model = buildModel(hass);
eq(model.online, true, "model online");
eq(model.connectionText, "Połączono", "tekst połączenia");
eq(model.header.dateText, "20.12.2026", "3.8.3: data z encji jest liczbowa w locale HA");
eq(model.header.timeText, "10:15:00", "czas z encji");
eq(model.functionTiles.length, 6, "6 kafelków funkcji dla flag live");
deepEq(model.functionTiles.map((t) => t.key), ["filter_wear_status", "summer_bypass", "frost_protection", "primary_heater", "vacation", "cooler"], "kolejność kafelków funkcji");
eq(model.functionTiles[0].valueText, "53 d.", "filtr 53 d.");
eq(model.functionTiles[1].state, "off", "bypass off");
eq(model.functionTiles[0].entityId, fixtureId("filter_wear_status"), "entityId kafelka funkcji");
eq(model.settings.length, 10, "10 kafelków ustawień dla flag live");
deepEq(model.settings.map((s) => s.key), ["summer_bypass_mode", "party_mode", "fireplace_mode", "vacation_mode", "cooler_mode", "speed1_airflow", "speed2_airflow", "speed3_airflow", "manual_fan_speed", "manual_comfort_temp"], "kolejność ustawień");
const byKey = Object.fromEntries(model.settings.map((s) => [s.key, s]));
eq(byKey.summer_bypass_mode.type, "switch", "bypass ustawienie = switch");
eq(byKey.party_mode.type, "number", "impreza = number");
eq(byKey.party_mode.min, 0, "impreza min 0");
eq(byKey.party_mode.max, 720, "impreza max 720");
eq(byKey.party_mode.step, 15, "impreza step 15");
eq(byKey.party_mode.unit, "min", "impreza jednostka min");
eq(byKey.fireplace_mode.step, 180, "kominek step 180");
eq(byKey.vacation_mode.max, 30, "urlop max 30");
eq(byKey.cooler_mode.max, 180, "chłodzenie max 180");
eq(byKey.speed1_airflow.min, 10, "przepływ 1 min 10");
eq(byKey.speed1_airflow.max, 1600, "przepływ 1 max 1600");
eq(byKey.speed1_airflow.step, 10, "przepływ 1 step 10");
eq(byKey.speed2_airflow.unit, "m³/h", "przepływ 2 jednostka");
eq(byKey.manual_fan_speed.min, 0, "ręczny bieg min 0");
eq(byKey.manual_fan_speed.max, 3, "ręczny bieg max 3");
eq(byKey.manual_fan_speed.numeric, 2, "ręczny bieg wartość 2");
eq(byKey.manual_comfort_temp.min, 10, "ręczna temp min 10");
eq(byKey.manual_comfort_temp.max, 30, "ręczna temp max 30");
eq(byKey.manual_comfort_temp.numeric, 18, "ręczna temp 18");
eq(model.diagram.outdoor.valueText, "8.5 °C", "temp zewnętrzna");
eq(model.diagram.supply.valueText, "15.7 °C", "temp nawiewu");
eq(model.diagram.extract.valueText, "17.9 °C", "temp wywiewu");
eq(model.diagram.exhaust.valueText, "9.1 °C", "temp wyrzutu");
eq(model.diagram.xfOn, false, "XF wyłączone w fixture (brak encji xf flag?)");
eq(model.diagram.supplyMotion.spinning, true, "wirnik nawiewu kręci się przy biegu 2");
eq(model.diagram.supplyMotion.moving, false, "brak animacji przepływu gdy przepływ 0 (conflict)");
eq(model.diagram.supplyMotion.reason, "conflict", "stan konfliktu bieg>0 przepływ=0");
eq(model.diagram.supplyMotion.fan, 2, "fan speed nawiewu 2");
eq(model.diagram.supplyFlowText, "", "przepływ ukryty gdy XF wyłączone");
eq(model.errors.length, 0, "brak błędów w fixture");
eq(model.extraSensorsAvailable, false, "brak dodatkowych czujników w fixture");
eq(model.schedule.complete, true, "model schedule complete");
eq(model.diagnostics.missing.length, 0, "diagnostyka: 0 brakujących encji");
check(model.diagnostics.unsupported.length >= 3, "diagnostyka: lista ograniczeń");
// --- 3.8.10: Diagnostyka w układzie etykieta nad wartością, sekcje A-F ---
const diagProto = I.WanasAdaptiveV3Card.prototype;
check(Array.isArray(model.diagnostics.groups) && model.diagnostics.groups.length === 6, "3.8.10: model udostępnia sześć głównych sekcji diagnostyki");
deepEq(model.diagnostics.groups.map((g) => g.title), ["Informacje o urządzeniu", "Komunikacja i połączenie", "Wersje oprogramowania", "Walidacja i dostępność encji", "Ostrzeżenia i ograniczenia integracji", "Podsumowanie diagnostyki"], "3.8.10: sekcje A-F występują w wymaganej kolejności");
deepEq(model.diagnostics.groups.map((g) => g.tiles.length), [6, 8, 2, 10, 4, 4], "3.8.10: model danych zawiera 34 parametry w sześciu sekcjach");
deepEq(model.diagnostics.groups[1].tiles.map((t) => t.key), ["connection", "communication-status", "heartbeat", "last-error", "reconnect-attempts", "integration", "readouts", "stale-threshold"], "3.8.10: sekcja komunikacji ma osiem osobnych parametrów bez Szczegółów połączenia");
deepEq(model.diagnostics.groups[2].tiles.map((t) => t.label), ["Wersja karty", "Wersja integracji WANAS"], "3.8.10: sekcja wersji rozdziela kartę i integrację");
eq(model.diagnostics.software.cardVersion, "3.8.15", "3.8.10: wersja karty pochodzi z VERSION");
eq(model.diagnostics.software.integrationVersion, "Niedostępna", "3.8.10: wersja integracji bez wiarygodnego źródła HA to Niedostępna");
eq(model.diagnostics.software.integrationVersionSource, "unavailable", "3.8.10: źródło wersji integracji jest jawnie oznaczone jako unavailable");
check(Array.isArray(model.diagnostics.limitations) && model.diagnostics.limitations.length === 3 && model.diagnostics.limitations.every((item) => item.key && item.title && item.description), "3.8.10: ograniczenia integracji mają nazwę i opis");
deepEq(model.diagnostics.limitations.map((item) => item.title), ["Tryb automatyczny", "Harmonogram", "Zapis parametrów serwisowych"], "3.8.10: lista ograniczeń zachowuje trzy dotychczasowe znaczenia");
check(model.diagnostics.limitations[0].description.includes("0 oznacza postój, nie Auto") && model.diagnostics.limitations[1].description.includes("stałe 5 okresów") && model.diagnostics.limitations[2].description.includes("publicznych encji i usług Home Assistant"), "3.8.10: opisy ograniczeń zachowują pierwotne znaczenie");
eq(model.diagnostics.summary.total, Object.keys(I.ENTITY_META).length, "diagnostyka: łączna liczba encji w podsumowaniu");
deepEq(model.diagnostics.mapping, { registry: 69, overrides: 0, disabled: 0, missing: 0, total: 69 }, "diagnostyka 3.8.9: wszystkie 69 ról pochodzi z rejestru HA");
eq(model.diagnostics.summary.mappingRegistry, 69, "diagnostyka 3.8.9: summary raportuje 69 encji z rejestru");
eq(model.diagnostics.summary.mappingOverrides, 0, "diagnostyka 3.8.9: summary raportuje zero nadpisań YAML");
eq(model.diagnostics.summary.mappingMissing, 0, "diagnostyka 3.8.9: summary raportuje zero brakujących mapowań");
check(!model.diagnostics.notices.some((n) => n.key === "fallback" || /Mapowanie zastępcze/i.test(`${n.label} ${n.helper}`)), "diagnostyka 3.8.9: brak komunikatu o mapowaniu zastępczym");
eq(model.diagnostics.summary.requiredTotal, 57, "diagnostyka 3.8.8: 57 encji wymaganych");
eq(model.diagnostics.summary.optionalTotal, 12, "diagnostyka 3.8.8: 12 encji opcjonalnych");
eq(model.diagnostics.summary.readable, 57, "diagnostyka 3.8.8: 57 prawidłowych wartości wymaganych");
eq(model.diagnostics.summary.requiredReadable, 57, "diagnostyka 3.8.8: wszystkie wymagane encje mają wartość");
eq(model.diagnostics.summary.optionalReadable, 0, "diagnostyka 3.8.8: żadna opcjonalna encja nie ma wartości w fixture");
check(model.diagnostics.summary.unknown === 0 && model.diagnostics.summary.optional === 12 && model.diagnostics.optional.length === 12, "diagnostyka 3.8.8: 12 nieznanych encji opcjonalnych nie jest liczone jako wymagane UNKNOWN");
check(model.diagnostics.notices.filter((n) => n.key.startsWith("optional-") && n.severity === "info" && n.status === "OPTIONAL").length === 12, "diagnostyka 3.8.8: każda opcjonalna encja bez wartości ma informacyjny komunikat OPTIONAL");
check(model.diagnostics.notices.filter((n) => n.key.startsWith("unknown-") && n.severity === "warn").length === 0, "diagnostyka 3.8.8: opcjonalne unknown nie generują alertów wymaganych encji");
check(model.diagnostics.notices.filter((n) => n.severity === "info" && n.label === "Ograniczenie integracji").length === model.diagnostics.unsupported.length, "diagnostyka: ograniczenia integracji są komunikatami info");
const diagHealthySet = {};
for (const item of model.diagnostics.optional) diagHealthySet[fixtureId(item.key)] = item.key.includes("co2") ? "500" : "20";
const diagHealthyModel = buildModel(makeHass({ set: diagHealthySet }));
check(diagHealthyModel.diagnostics.summary.unknown === 0 && diagHealthyModel.diagnostics.summary.optional === 0 && diagHealthyModel.diagnostics.summary.readable === 69 && diagHealthyModel.diagnostics.summary.optionalReadable === 12 && diagHealthyModel.diagnostics.notices.some((n) => n.key === "no-issues" && n.severity === "ok" && n.label === "Brak błędów i ostrzeżeń"), "diagnostyka: przy pełnych odczytach pojawia się komunikat o braku błędów, a opcjonalne wartości są czytelne");
check(diagHealthyModel.diagnostics.overall.healthy && diagHealthyModel.diagnostics.overall.message === "Komunikacja działa poprawnie, a wymagane encje są dostępne.", "3.8.10: zdrowy model generuje wymagany komunikat podsumowania");
eq(I.fallbackIconKind("mdi:stethoscope"), "stethoscope", "diagnostyka: fallback ikony mdi:stethoscope");
eq(I.fallbackIconKind("mdi:chevron-down"), "chevron-down", "diagnostyka: fallback ikony chevron");
check(I.fallbackIconSvg("mdi:stethoscope").includes("<svg") && I.fallbackIconSvg("mdi:stethoscope").includes("<circle"), "diagnostyka: fallback stetoskopu renderuje SVG");
check(I.fallbackIconSvg("mdi:chevron-down").includes("m6 9 6 6 6-6"), "diagnostyka: fallback chevronu renderuje strzałkę");
const diagClosedHtml = diagProto._renderDiagnostics.call({ _ui: {} }, model);
check(diagClosedHtml.startsWith('<section class="wa3-section wa3-diagnostics-section" data-wa3-diagnostics><details class="wa3-diagnostics" data-wa3-diagnostics-details><summary class="wa3-diag-summary"'), "diagnostyka: natywny details jest domyślnie zwinięty i używa wzorca summary");
check(diagClosedHtml.includes('class="wa3-diag-summary-title">Diagnostyka</span>') && diagClosedHtml.includes('class="wa3-diag-chevron"'), "diagnostyka: nagłówek ma tytuł i chevron");
check(diagProto._renderDiagnostics.toString().includes('icoWrap("mdi:stethoscope")') && !diagProto._renderDiagnostics.toString().includes(">_"), "diagnostyka: nagłówek ma stetoskop zamiast terminala");
check(!diagClosedHtml.includes("wa3-section-head") && !diagClosedHtml.includes("data-wa3-section-switch"), "diagnostyka: brak starego nagłówka sekcji i przełącznika");
eq((diagClosedHtml.match(/data-wa3-diag-panel/g) || []).length, 1, "diagnostyka: jeden wspólny panel diagnostyczny");
check(diagClosedHtml.includes('role="group" aria-label="Diagnostyka" data-wa3-diag-panel'), "diagnostyka: panel ma semantykę grupy i etykietę");
eq((diagClosedHtml.match(/class="wa3-diag-group"/g) || []).length, 6, "3.8.10: panel zawiera sześć logicznych grup diagnostycznych");
eq(JSON.stringify((diagClosedHtml.match(/<h4 class="wa3-diag-group-title">([^<]+)<\/h4>/g) || []).map((s) => s.replace(/<[^>]+>/g, ""))), JSON.stringify(["Informacje o urządzeniu", "Komunikacja i połączenie", "Wersje oprogramowania", "Walidacja i dostępność encji", "Ostrzeżenia i ograniczenia integracji", "Podsumowanie diagnostyki"]), "3.8.10: hierarchia grup zgodna ze specyfikacją A-F");
eq((diagClosedHtml.match(/data-wa3-diag-tile=/g) || []).length, 0, "diagnostyka: brak starych kafelków diagnostycznych");
eq((diagClosedHtml.match(/wa3-diag-alert/g) || []).length, 0, "diagnostyka: brak starych kart alertów");
eq((diagClosedHtml.match(/class="wa3-diag-row"/g) || []).length, 49, "3.8.10: wszystkie parametry, 12 opcjonalnych encji i 3 ograniczenia są wierszami");
eq((diagClosedHtml.match(/class="wa3-diag-key" data-wa3-diag-key/g) || []).length, 49, "3.8.10: każdy wiersz ma etykietę na górze");
eq((diagClosedHtml.match(/class="wa3-diag-value" data-wa3-diag-value/g) || []).length, 49, "3.8.10: każdy wiersz ma wartość pod etykietą");
check(!diagClosedHtml.includes("connection-details") && !diagClosedHtml.includes("Szczegóły połączenia"), "3.8.10: usunięto zbiorczy wiersz Szczegóły połączenia");
check(diagClosedHtml.includes('data-wa3-diag-row="last-error"') && diagClosedHtml.includes('data-wa3-diag-row="reconnect-attempts"'), "3.8.10: błąd połączenia i liczba ponownych prób są osobnymi wierszami");
check(diagClosedHtml.includes('data-wa3-diag-row="mapping-registry" data-tone="ok"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Mapowanie z rejestru HA</span><span class="wa3-diag-value" data-wa3-diag-value>69</span>'), "diagnostyka 3.8.9: wiersz mapowania z rejestru pokazuje 69");
check(diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Jawne nadpisania YAML</span><span class="wa3-diag-value" data-wa3-diag-value>0</span>') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Brakujące mapowania</span><span class="wa3-diag-value" data-wa3-diag-value>0</span>'), "diagnostyka 3.8.9: wiersze nadpisań i brakujących mapowań pokazują rzeczywiste liczniki");
check(!/Mapowanie zastępcze/i.test(diagClosedHtml), "diagnostyka 3.8.9: usunięty komunikat i wiersz mapowania zastępczego");
eq((diagClosedHtml.match(/class="wa3-icon-circle/g) || []).length, 1, "diagnostyka: jedyna okrągła ikona jest w nagłówku, nie przy parametrach");
check(diagClosedHtml.includes('<div class="wa3-diag-row" data-wa3-diag-row="device-name" data-tone="neutral"><span class="wa3-diag-key" data-wa3-diag-key>Nazwa urządzenia</span><span class="wa3-diag-value" data-wa3-diag-value>Wanas 355V XF</span></div>'), "3.8.10: wiersz nazwy urządzenia używa układu etykieta nad wartością");
check(diagClosedHtml.includes('data-wa3-diag-row="model" data-tone="muted" data-empty="true"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Model</span><span class="wa3-diag-value" data-wa3-diag-value>—</span>'), "diagnostyka: brak metadanych modelu pokazuje kreskę i stan muted");
check(diagClosedHtml.includes('data-wa3-diag-row="stale-threshold"') && diagClosedHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>15 min</span>'), "3.8.10: próg świeżości heartbeat ma jednostkę min w wartości");
check(diagClosedHtml.includes('data-wa3-diag-row="last-error" data-tone="neutral" data-empty="true"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Ostatni błąd połączenia</span><span class="wa3-diag-value" data-wa3-diag-value>—</span>'), "3.8.10: pusty last_error jest prezentowany jako — bez nazwy atrybutu backendu");
check(diagClosedHtml.includes('data-wa3-diag-row="reconnect-attempts" data-tone="neutral"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Liczba ponownych prób połączenia</span><span class="wa3-diag-value" data-wa3-diag-value>0</span>'), "3.8.10: reconnect_attempts=0 jest czytelną liczbą całkowitą");
check(!diagClosedHtml.includes("last_error:") && !diagClosedHtml.includes("reconnect_attempts:"), "3.8.10: techniczne nazwy atrybutów nie są widoczne w panelu");
check(diagClosedHtml.includes('data-wa3-diag-row="card-version"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Wersja karty</span><span class="wa3-diag-value" data-wa3-diag-value>3.8.15</span>'), "3.8.10: panel prezentuje wersję karty z VERSION");
check(diagClosedHtml.includes('data-wa3-diag-row="integration-version" data-tone="muted"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Wersja integracji WANAS</span><span class="wa3-diag-value" data-wa3-diag-value>Niedostępna</span>'), "3.8.10: brak wiarygodnej wersji integracji pokazuje Niedostępna");
const optionalFixtureId = fixtureId("extsen_th_humidity_livingroom");
check(diagClosedHtml.includes(`data-wa3-diag-row="optional-extsen_th_humidity_livingroom" data-tone="info"`) && diagClosedHtml.includes(`<span class="wa3-diag-key" data-wa3-diag-key>Wilgotność salonu</span><span class="wa3-diag-value" data-wa3-diag-value>unknown · ${optionalFixtureId}</span>`), "3.8.10: opcjonalny czujnik ma nazwę jako etykietę i stan z entity_id jako wartość");
check(!diagClosedHtml.includes("Opcjonalna encja bez wartości:") && !diagClosedHtml.includes("Brakująca encja:") && !diagClosedHtml.includes("Nieznana wartość:") && !diagClosedHtml.includes("Nieaktualny odczyt:"), "3.8.10: etykiety szczegółów nie powtarzają prefiksów kategorii");
check(!diagClosedHtml.includes('data-wa3-diag-row="unknown-extsen_th_humidity_livingroom"') && diagClosedHtml.includes('data-wa3-diag-row="optional" data-tone="info"') && diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Opcjonalne encje bez wartości</span>'), "3.8.10: opcjonalne unknown zachowuje osobną kategorię i nagłówek listy");
check(diagClosedHtml.indexOf('data-wa3-diag-row="validation"') > diagClosedHtml.indexOf('data-wa3-diag-group="entity-diagnostics"') && diagClosedHtml.indexOf('data-wa3-diag-row="unsupported-auto-mode"') > diagClosedHtml.indexOf('data-wa3-diag-group="warnings-limitations"'), "3.8.10: parametry i listy są przypisane do właściwych grup");
check(diagClosedHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Tryb automatyczny</span><span class="wa3-diag-value" data-wa3-diag-value>') && !diagClosedHtml.includes("Ograniczenie integracji 1"), "3.8.10: ograniczenia mają nazwę i opis zamiast numerowanego prefiksu");
check(diagClosedHtml.indexOf('data-wa3-diag-group="summary"') > diagClosedHtml.indexOf('data-wa3-diag-group="warnings-limitations"') && diagClosedHtml.includes('data-wa3-diag-row="summary-message"'), "3.8.10: podsumowanie diagnostyki jest ostatnią sekcją panelu");
check(!diagClosedHtml.includes("wa3-diag-grid") && !diagClosedHtml.includes("wa3-diag-tile") && !diagClosedHtml.includes("wa3-diag-reading"), "diagnostyka: brak pozostałości układu kafelkowego w DOM");
const diagHealthyHtml = diagProto._renderDiagnostics.call({ _ui: {} }, diagHealthyModel);
check(diagHealthyHtml.includes('data-wa3-diag-row="summary-message" data-tone="ok"') && diagHealthyHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Podsumowanie</span><span class="wa3-diag-value" data-wa3-diag-value>Komunikacja działa poprawnie, a wymagane encje są dostępne.</span>'), "3.8.10: zdrowy model generuje wymagany dynamiczny komunikat podsumowania");
check(diagHealthyHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Błędy i ostrzeżenia</span><span class="wa3-diag-value" data-wa3-diag-value>Brak aktywnych błędów i ostrzeżeń</span>'), "3.8.10: zdrowy model nie raportuje aktywnych błędów ani ostrzeżeń");
check(!diagHealthyHtml.includes('data-wa3-diag-row="optional-extsen_th_humidity_livingroom"'), "diagnostyka: przy pełnych odczytach nie ma wierszy opcjonalnych bez wartości");
const diagOpenHtml = diagProto._renderDiagnostics.call({ _ui: { diagnosticsOpen: true } }, model);
check(diagOpenHtml.includes('<details class="wa3-diagnostics" data-wa3-diagnostics-details open>'), "diagnostyka: stan otwarty zachowuje atrybut open");
const diagMetaModel = buildModel(makeHass({ deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "0.2.1", hw_version: "revB", serial_number: "SN-123" } }));
deepEq(diagMetaModel.diagnostics.deviceInfo, { name: "Wanas 355V XF", manufacturer: "Wanas", model: "Display V2", firmware: "0.2.1", serial: "SN-123", deviceId: "dev-wanas-1" }, "diagnostyka: metadane urządzenia pochodzą z rejestru urządzeń HA");
eq(diagMetaModel.diagnostics.software.integrationVersion, "Niedostępna", "3.8.10: sw_version urządzenia nie jest mylone z wersją integracji");
eq(model.diagnostics.deviceInfo.serial, "", "3.8.9: bez serial_number w rejestrze pole numeru seryjnego pozostaje puste");
check(!JSON.stringify(model.diagnostics.deviceInfo).includes("integration-device-0001"), "3.8.9: znormalizowany identyfikator integracji nie jest prezentowany jako numer seryjny");
const diagMetaHtml = diagProto._renderDiagnostics.call({ _ui: {} }, diagMetaModel);
check(diagMetaHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>Display V2</span>') && diagMetaHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>SN-123</span>') && diagMetaHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>0.2.1</span>'), "diagnostyka: wiersze metadanych prezentują rzeczywiste dane urządzenia");
const diagMissingModel = buildModel(makeHass({ remove: [fixtureId("connection_status"), fixtureId("filter_wear_status")] }));
check(diagMissingModel.diagnostics.summary.missing >= 2 && diagMissingModel.diagnostics.communication.status === "MISSING" && diagMissingModel.diagnostics.summary.communicationError === 0, "diagnostyka 3.8.8: brak encji connection_status to MISSING, nie potwierdzony COMMUNICATION ERROR");
check(diagMissingModel.diagnostics.notices.some((n) => n.key === "missing-connection_status" && n.severity === "warn" && n.status === "MISSING") && !diagMissingModel.diagnostics.notices.some((n) => n.key === "connection" && n.severity === "danger"), "diagnostyka 3.8.8: brak wymaganej encji połączenia jest osobnym komunikatem MISSING");
check(diagMissingModel.diagnostics.overall.message !== "Komunikacja działa poprawnie, a wymagane encje są dostępne." && diagMissingModel.diagnostics.overall.issues === "Brak aktywnych błędów i ostrzeżeń", "3.8.10: podsumowanie odróżnia problem wymaganych encji od aktywnych błędów");
const diagMissingHtml = diagProto._renderDiagnostics.call({ _ui: {} }, diagMissingModel);
check(!diagMissingHtml.includes('data-wa3-diag-row="connection-warning"'), "diagnostyka 3.8.8: brakujący status połączenia nie jest fałszywym COMMUNICATION ERROR");
check(diagMissingHtml.includes('data-wa3-diag-row="missing-connection_status" data-tone="warn"') && diagMissingHtml.includes('<span class="wa3-diag-key" data-wa3-diag-key>Status połączenia</span>') && diagMissingHtml.includes('data-wa3-diag-row="missing-filter_wear_status" data-tone="warn"'), "3.8.10: szczegóły brakujących encji mają nazwy encji bez prefiksu kategorii");
check(diagMissingHtml.includes(`<span class="wa3-diag-value" data-wa3-diag-value>missing · ${fixtureId("connection_status")}</span>`), "3.8.10: szczegół MISSING zachowuje stan i entity_id");
check(diagMissingHtml.includes('data-wa3-diag-row="summary-message" data-tone="warn"') && !diagMissingHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>Komunikacja działa poprawnie, a wymagane encje są dostępne.</span>'), "3.8.10: przy problemach podsumowanie nie pokazuje komunikatu o braku błędów");
const diagErrorHass = makeHass({ set: { [fixtureId("extract_air_pressure_sensor_error")]: "on" } });
const diagErrorModel = buildModel(diagErrorHass);
check(diagErrorModel.errors.length === 1 && diagErrorModel.diagnostics.notices.some((n) => n.key === "device-error-extract_air_pressure_sensor_error" && n.severity === "danger"), "diagnostyka: model nadal wykrywa aktywny błąd urządzenia");
check(!diagErrorModel.diagnostics.overall.healthy && diagErrorModel.diagnostics.overall.message.includes("aktywne błędy lub ostrzeżenia") && diagErrorModel.diagnostics.summary.issues !== "Brak aktywnych błędów i ostrzeżeń", "3.8.10: aktywny błąd blokuje zdrowy komunikat podsumowania");
const diagErrorHtml = diagProto._renderDiagnostics.call({ _ui: {} }, diagErrorModel);
check(diagErrorHtml.includes('data-wa3-diag-row="device-error-extract_air_pressure_sensor_error" data-tone="danger"') && diagErrorHtml.includes(`błąd urządzenia · ${fixtureId("extract_air_pressure_sensor_error")}`) && !diagErrorHtml.includes("Błąd urządzenia:"), "3.8.10: aktywny błąd urządzenia ma etykietę encji i czytelną wartość");
const diagWarnModel = buildModel(makeHass(), { type: "custom:wanas-adaptive-v3-card", schema_version: 4, unknown_diagnostic_field: true });
check(diagWarnModel.diagnostics.warnings.length >= 1 && diagWarnModel.diagnostics.notices.some((n) => n.key === "config-warning-0" && n.severity === "warn") && diagWarnModel.diagnostics.groups[3].tiles.find((t) => t.key === "validation").value === "Ostrzeżenia", "diagnostyka: ostrzeżenia konfiguracji nadal trafiają do modelu walidacji");
check(!diagWarnModel.diagnostics.overall.healthy && diagWarnModel.diagnostics.overall.issues === "Błędy: 0 · Ostrzeżenia: 1" && diagWarnModel.diagnostics.overall.message.includes("aktywne błędy lub ostrzeżenia"), "3.8.10: ostrzeżenie konfiguracji aktualizuje dynamiczne podsumowanie i blokuje zdrowy komunikat");
const diagWarnHtml = diagProto._renderDiagnostics.call({ _ui: {} }, diagWarnModel);
check(diagWarnHtml.includes('data-wa3-diag-row="config-warning-0" data-tone="warn"') && diagWarnHtml.includes('data-wa3-diag-row="validation"') && diagWarnHtml.includes('<span class="wa3-diag-value" data-wa3-diag-value>Ostrzeżenia</span>') && diagWarnHtml.includes('data-wa3-diag-row="summary-message" data-tone="warn"'), "diagnostyka: ostrzeżenia konfiguracji są widoczne w walidacji, grupie ostrzeżeń i podsumowaniu");
const diagSig = diagProto._relevantSignatureData.call({ _normalized: { raw: {} }, _selectedDay: 0, _todayKey: () => "", _ui: { activeSection: null, diagnosticsOpen: true, extraSensorsOpen: true, busy: false, scheduleError: "", feedback: null, deviceKey: "d" }, _hass: makeHass() }, model);
check(diagSig.includes('"diagnosticsOpen":true'), "diagnostyka: sygnatura renderu zawiera niezależny stan rozwinięcia diagnostyki");

// --- 3.8.8: regresje klasyfikacji diagnostyki, świeżości i opcjonalnych encji ---
const diag388Cfg = { type: "custom:wanas-adaptive-v3-card", schema_version: 4, diagnostics: { stale_after_minutes: 15 } };
const agoIso = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
const markOld = (hass, key, minutes) => { const s = hass.states[fixtureId(key)]; if (s) { s.last_updated = agoIso(minutes); s.last_changed = s.last_updated; } };
const entityStatus = (m, key) => (m.diagnostics.entities.find((item) => item.key === key) || {}).status;
const optionalKeys388 = Object.keys(I.ENTITY_META).filter((key) => I.ENTITY_META[key].optional === true);
eq(optionalKeys388.length, 12, "3.8.8: dokładnie 12 ról encji jest jawnie oznaczonych jako opcjonalne");
check(optionalKeys388.every((key) => I.ENTITY_META[key].group === "extra" && key.startsWith("extsen_")), "3.8.8: opcjonalne są wyłącznie role czujników dodatkowych z extraGroupDefs");
check(!I.ENTITY_META.extra_temp.optional && !I.ENTITY_META.connection_status.optional && !I.ENTITY_META.device_time.optional, "3.8.8: encje wymagane (m.in. extra_temp, connection_status, device_time) nie są opcjonalne");

// 1. stabilna wartość od dawna + prawidłowa komunikacja i heartbeat → brak STALE
const stableHass388 = makeHass();
for (const key of ["outdoor_temp", "supply_temp", "extract_temp", "supply_airflow", "filter_wear_status", "vacation_mode", "connection_status"]) markOld(stableHass388, key, 240);
const stableModel388 = buildModel(stableHass388, diag388Cfg);
eq(stableModel388.diagnostics.communication.status, "OK", "3.8.8/1: stabilne encje z prawidłową komunikacją mają communication.status=OK");
eq(stableModel388.diagnostics.heartbeat.status, "OK", "3.8.8/1: prawidłowy heartbeat jest OK");
eq(stableModel388.diagnostics.summary.stale, 0, "3.8.8/1: stabilna stara wartość nie generuje STALE");
eq(stableModel388.diagnostics.stale.length, 0, "3.8.8/1: lista stale jest pusta");
eq(entityStatus(stableModel388, "outdoor_temp"), "OK", "3.8.8/1: stabilna wymagana encja pozostaje OK");
check(!stableModel388.diagnostics.notices.some((n) => n.status === "STALE" || n.severity === "danger"), "3.8.8/1: brak fałszywych alertów STALE lub danger przy stabilnych wartościach");
check(stableModel388.diagnostics.notices.some((n) => n.key === "no-issues" && n.severity === "ok"), "3.8.8/1: przy stabilnych wartościach i poprawnym heartbeat pojawia się no-issues");
check(stableHass388.calls.length === 0, "3.8.8/1: klasyfikacja nie wywołuje usług HA");

// 2. zmienna wartość aktualizowana prawidłowo → OK
const changedHass388 = makeHass({ set: { [fixtureId("outdoor_temp")]: "7.2" } });
const changedModel388 = buildModel(changedHass388, diag388Cfg);
eq(entityStatus(changedModel388, "outdoor_temp"), "OK", "3.8.8/2: aktualizowana wartość jest OK");
eq(changedModel388.diagnostics.summary.stale, 0, "3.8.8/2: aktualizowana wartość nie jest stale");
eq(changedModel388.diagnostics.heartbeat.status, "OK", "3.8.8/2: heartbeat pozostaje OK po aktualizacji danych");

// 3. opcjonalna encja unknown → OPTIONAL bez fałszywego alarmu
const optionalModel388 = buildModel(makeHass(), diag388Cfg);
eq(optionalModel388.diagnostics.summary.optional, 12, "3.8.8/3: 12 opcjonalnych encji unknown jest liczone jako OPTIONAL");
eq(optionalModel388.diagnostics.summary.unknown, 0, "3.8.8/3: opcjonalne unknown nie jest liczone jako wymagane UNKNOWN");
eq(entityStatus(optionalModel388, "extsen_th_humidity_livingroom"), "OPTIONAL", "3.8.8/3: opcjonalna encja unknown ma status OPTIONAL");
eq(optionalModel388.diagnostics.optional.find((item) => item.key === "extsen_th_humidity_livingroom").stateStatus, "unknown", "3.8.8/3: OPTIONAL zachowuje pierwotny stateStatus=unknown");
check(optionalModel388.diagnostics.notices.filter((n) => n.key.startsWith("optional-") && n.severity === "info" && n.status === "OPTIONAL").length === 12, "3.8.8/3: opcjonalne encje mają wyłącznie informacyjne komunikaty OPTIONAL");
check(!optionalModel388.diagnostics.notices.some((n) => n.key.startsWith("unknown-") || (n.key.startsWith("optional-") && n.severity !== "info")), "3.8.8/3: opcjonalne unknown nie generują ostrzeżeń awarii");
check(optionalModel388.diagnostics.notices.some((n) => n.key === "no-issues" && n.severity === "ok"), "3.8.8/3: same opcjonalne unknown nie blokują no-issues");

// 4. wymagana encja unknown → UNKNOWN z ostrzeżeniem
const requiredUnknownHass388 = makeHass({ set: { [fixtureId("outdoor_temp")]: "unknown" } });
const requiredUnknownModel388 = buildModel(requiredUnknownHass388, diag388Cfg);
eq(entityStatus(requiredUnknownModel388, "outdoor_temp"), "UNKNOWN", "3.8.8/4: wymagana encja unknown ma status UNKNOWN");
eq(requiredUnknownModel388.diagnostics.summary.unknown, 1, "3.8.8/4: wymagana unknown jest liczona w summary.unknown");
eq(requiredUnknownModel388.diagnostics.summary.optional, 12, "3.8.8/4: opcjonalne unknown pozostają osobną kategorią OPTIONAL");
check(requiredUnknownModel388.diagnostics.unknown.some((item) => item.key === "outdoor_temp") && requiredUnknownModel388.diagnostics.notices.some((n) => n.key === "unknown-outdoor_temp" && n.severity === "warn" && n.status === "UNKNOWN"), "3.8.8/4: wymagana unknown generuje alert UNKNOWN");
check(!requiredUnknownModel388.diagnostics.notices.some((n) => n.key === "no-issues"), "3.8.8/4: wymagana unknown blokuje no-issues");
check(!requiredUnknownModel388.diagnostics.optional.some((item) => item.key === "outdoor_temp"), "3.8.8/4: wymagana unknown nie trafia do OPTIONAL");

// 5. wymagana encja unavailable → UNAVAILABLE (odrębnie od UNKNOWN)
const requiredUnavailableHass388 = makeHass({ set: { [fixtureId("outdoor_temp")]: "unavailable" } });
const requiredUnavailableModel388 = buildModel(requiredUnavailableHass388, diag388Cfg);
eq(entityStatus(requiredUnavailableModel388, "outdoor_temp"), "UNAVAILABLE", "3.8.8/5: wymagana encja unavailable ma status UNAVAILABLE");
eq(requiredUnavailableModel388.diagnostics.summary.unavailable, 1, "3.8.8/5: unavailable jest liczone osobno");
eq(requiredUnavailableModel388.diagnostics.summary.unknown, 0, "3.8.8/5: unavailable nie jest liczone jako unknown");
check(requiredUnavailableModel388.diagnostics.unavailable.some((item) => item.key === "outdoor_temp") && requiredUnavailableModel388.diagnostics.notices.some((n) => n.key === "unavailable-outdoor_temp" && n.severity === "warn" && n.status === "UNAVAILABLE"), "3.8.8/5: unavailable ma osobny komunikat UNAVAILABLE");
check(requiredUnavailableModel388.diagnostics.communication.status === "OK", "3.8.8/5: pojedyncza encja unavailable nie zmienia statusu komunikacji na COMMUNICATION ERROR");

// 6. brak wymaganej encji → MISSING
const requiredMissingHass388 = makeHass({ remove: [fixtureId("outdoor_temp")] });
const requiredMissingModel388 = buildModel(requiredMissingHass388, diag388Cfg);
eq(entityStatus(requiredMissingModel388, "outdoor_temp"), "MISSING", "3.8.8/6: brak wymaganej encji ma status MISSING");
eq(requiredMissingModel388.diagnostics.summary.missing, 1, "3.8.8/6: MISSING jest liczone osobno");
check(requiredMissingModel388.diagnostics.missing.some((item) => item.key === "outdoor_temp") && requiredMissingModel388.diagnostics.notices.some((n) => n.key === "missing-outdoor_temp" && n.severity === "warn" && n.status === "MISSING"), "3.8.8/6: brak wymaganej encji generuje komunikat MISSING");
check(!requiredMissingModel388.diagnostics.notices.some((n) => n.key === "no-issues"), "3.8.8/6: MISSING wymaganej encji blokuje no-issues");

// 7. brak opcjonalnej encji / opcjonalna unavailable → OPTIONAL bez alarmu
const optionalMissingHass388 = makeHass({ remove: [fixtureId("extsen_th_temp_livingroom")] });
optionalMissingHass388.states[fixtureId("extsen_th_humidity_livingroom")].state = "unavailable";
const optionalMissingModel388 = buildModel(optionalMissingHass388, diag388Cfg);
const optionalMissingItem388 = optionalMissingModel388.diagnostics.optional.find((item) => item.key === "extsen_th_temp_livingroom");
check(!!optionalMissingItem388 && optionalMissingItem388.status === "OPTIONAL" && optionalMissingItem388.stateStatus === "missing", "3.8.8/7: brak opcjonalnej encji ma status OPTIONAL ze stateStatus=missing");
const optionalUnavailableItem388 = optionalMissingModel388.diagnostics.optional.find((item) => item.key === "extsen_th_humidity_livingroom");
check(!!optionalUnavailableItem388 && optionalUnavailableItem388.status === "OPTIONAL" && optionalUnavailableItem388.stateStatus === "unavailable", "3.8.8/7: opcjonalna unavailable pozostaje OPTIONAL z zachowanym stateStatus");
eq(optionalMissingModel388.diagnostics.summary.missing, 0, "3.8.8/7: brak opcjonalnej encji nie zwiększa MISSING wymaganych");
eq(optionalMissingModel388.diagnostics.summary.unavailable, 0, "3.8.8/7: opcjonalna unavailable nie zwiększa UNAVAILABLE wymaganych");
eq(optionalMissingModel388.diagnostics.summary.optional, 12, "3.8.8/7: wszystkie 12 opcjonalnych bez wartości są liczone jako OPTIONAL");
check(optionalMissingModel388.diagnostics.notices.some((n) => n.key === "optional-extsen_th_temp_livingroom" && n.severity === "info" && n.status === "OPTIONAL"), "3.8.8/7: brak opcjonalnej encji ma informacyjny komunikat OPTIONAL");
check(optionalMissingModel388.diagnostics.notices.some((n) => n.key === "no-issues" && n.severity === "ok"), "3.8.8/7: wyłącznie braki opcjonalne nie blokują no-issues");

// 8. potwierdzona utrata komunikacji → COMMUNICATION ERROR; brak/unknown/niedostępny status to nie COMMUNICATION ERROR
const commOffHass388 = makeHass({ set: { [fixtureId("connection_status")]: "off" } });
const commOffModel388 = buildModel(commOffHass388, diag388Cfg);
eq(commOffModel388.diagnostics.communication.status, "COMMUNICATION ERROR", "3.8.8/8: connection_status=off potwierdza COMMUNICATION ERROR");
eq(commOffModel388.diagnostics.summary.communicationError, 1, "3.8.8/8: summary.communicationError=1");
eq(commOffModel388.diagnostics.classifications["COMMUNICATION ERROR"], 1, "3.8.8/8: klasyfikacja COMMUNICATION ERROR jest obecna");
check(commOffModel388.diagnostics.notices.some((n) => n.key === "connection" && n.severity === "danger" && n.status === "COMMUNICATION ERROR"), "3.8.8/8: potwierdzona utrata komunikacji ma alert danger");
const commOffHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, commOffModel388);
check(!commOffHtml388.includes('data-wa3-diag-row="connection-warning"') && commOffHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Klasyfikacja komunikacji</span><span class="wa3-diag-value" data-wa3-diag-value>COMMUNICATION ERROR</span>') && commOffHtml388.includes('data-wa3-diag-row="summary-message" data-tone="danger"'), "3.8.10/8: COMMUNICATION ERROR jest widoczny w klasyfikacji i podsumowaniu, bez zbiorczego connection-warning");
const commAttrHass388 = makeHass({ attrs: { [fixtureId("connection_status")]: { last_error: "Modbus timeout", reconnect_attempts: 2 } } });
const commAttrModel388 = buildModel(commAttrHass388, diag388Cfg);
check(commAttrModel388.diagnostics.communication.status === "COMMUNICATION ERROR" && commAttrModel388.diagnostics.communication.lastError === "Modbus timeout" && commAttrModel388.diagnostics.communication.reconnectAttempts === 2 && commAttrModel388.diagnostics.communication.warningLabel === "Błąd komunikacji z urządzeniem", "3.8.8/8: jawne last_error/reconnect_attempts przy connection_status=on są COMMUNICATION ERROR z zachowanymi szczegółami");
const commAttrHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, commAttrModel388);
check(commAttrHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Ostatni błąd połączenia</span><span class="wa3-diag-value" data-wa3-diag-value>Modbus timeout</span>') && commAttrHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Liczba ponownych prób połączenia</span><span class="wa3-diag-value" data-wa3-diag-value>2</span>'), "3.8.10: kod błędu i liczba reconnect_attempts są osobnymi czytelnymi wierszami bez tłumaczenia kodu");
check(!commAttrHtml388.includes("last_error:") && !commAttrHtml388.includes("reconnect_attempts:") && commAttrHtml388.includes('data-wa3-diag-row="summary-message" data-tone="danger"'), "3.8.10: techniczne nazwy atrybutów nie trafiają do DOM, a błąd komunikacji trafia do podsumowania");
for (const [stateValue, expected] of [["unavailable", "UNAVAILABLE"], ["unknown", "UNKNOWN"]]) {
  const h = makeHass({ set: { [fixtureId("connection_status")]: stateValue } });
  markOld(h, "device_time", 240);
  const m = buildModel(h, diag388Cfg);
  eq(m.diagnostics.communication.status, expected, `3.8.8/8: connection_status=${stateValue} → ${expected}, nie COMMUNICATION ERROR`);
  eq(m.diagnostics.summary.communicationError, 0, `3.8.8/8: connection_status=${stateValue} nie zwiększa communicationError`);
  check(!m.diagnostics.notices.some((n) => n.key === "connection" && n.severity === "danger"), `3.8.8/8: connection_status=${stateValue} nie emituje danger COMMUNICATION ERROR`);
  eq(m.diagnostics.summary.stale, 0, `3.8.8/8: brak potwierdzonej komunikacji przy stanie ${stateValue} nie tworzy STALE`);
}
const connMissingModel388 = buildModel(makeHass({ remove: [fixtureId("connection_status")] }), diag388Cfg);
eq(connMissingModel388.diagnostics.communication.status, "MISSING", "3.8.8/8: brak connection_status jest klasyfikowany jako MISSING");
eq(connMissingModel388.diagnostics.summary.communicationError, 0, "3.8.8/8: brak connection_status nie jest COMMUNICATION ERROR");

// 9. prawidłowy heartbeat przy stabilnych wartościach → brak fałszywego alarmu
const heartbeatHass388 = makeHass();
for (const key of Object.keys(I.ENTITY_META)) if (key !== "device_time") markOld(heartbeatHass388, key, 600);
const heartbeatModel388 = buildModel(heartbeatHass388, diag388Cfg);
check(heartbeatModel388.diagnostics.heartbeat.status === "OK" && heartbeatModel388.diagnostics.heartbeat.reliable === true && heartbeatModel388.diagnostics.heartbeat.ageMinutes === 0, "3.8.8/9: prawidłowy heartbeat jest OK i wiarygodny");
eq(heartbeatModel388.diagnostics.summary.stale, 0, "3.8.8/9: prawidłowy heartbeat nie generuje STALE dla stabilnych wartości");
check(heartbeatModel388.diagnostics.entities.filter((item) => item.required && item.key !== "device_time").every((item) => item.status === "OK" || (I.ENTITY_META[item.key].optional && item.status === "OPTIONAL")), "3.8.8/9: wymagane stabilne encje pozostają OK");
const heartbeatHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, heartbeatModel388);
check(heartbeatHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Heartbeat</span><span class="wa3-diag-value" data-wa3-diag-value>OK · 0 min</span>') && !heartbeatHtml388.includes('data-wa3-diag-row="stale-device_time"'), "3.8.8/9: wiersz heartbeat jest OK, bez wiersza stale");

// 10. brak wiarygodnych danych o świeżości → brak automatycznego STALE
const hbMissingHass388 = makeHass({ remove: [fixtureId("device_time")] });
markOld(hbMissingHass388, "outdoor_temp", 300);
const hbMissingModel388 = buildModel(hbMissingHass388, diag388Cfg);
check(hbMissingModel388.diagnostics.heartbeat.status === "MISSING" && hbMissingModel388.diagnostics.heartbeat.reliable === false && hbMissingModel388.diagnostics.summary.stale === 0, "3.8.8/10: brak heartbeat oznacza brak oceny świeżości, nie STALE");
check(entityStatus(hbMissingModel388, "device_time") === "MISSING" && entityStatus(hbMissingModel388, "outdoor_temp") === "OK", "3.8.8/10: brak device_time jest MISSING, a stabilna inna encja pozostaje OK");
const hbInvalidHass388 = makeHass();
delete hbInvalidHass388.states[fixtureId("device_time")].last_updated;
delete hbInvalidHass388.states[fixtureId("device_time")].last_changed;
const hbInvalidModel388 = buildModel(hbInvalidHass388, diag388Cfg);
check(hbInvalidModel388.diagnostics.heartbeat.status === "UNKNOWN" && hbInvalidModel388.diagnostics.heartbeat.reliable === false && hbInvalidModel388.diagnostics.summary.stale === 0, "3.8.8/10: nieprawidłowy znacznik heartbeat daje UNKNOWN zamiast STALE");
const hbNoReliableHass388 = makeHass({ set: { [fixtureId("connection_status")]: "off" } });
markOld(hbNoReliableHass388, "device_time", 300);
const hbNoReliableModel388 = buildModel(hbNoReliableHass388, diag388Cfg);
check(hbNoReliableModel388.diagnostics.heartbeat.status === "UNKNOWN" && hbNoReliableModel388.diagnostics.heartbeat.reliable === false && hbNoReliableModel388.diagnostics.summary.stale === 0 && hbNoReliableModel388.diagnostics.communication.status === "COMMUNICATION ERROR", "3.8.8/10: przy COMMUNICATION ERROR wiek heartbeatu nie jest raportowany jako STALE");

// 11. aktualizacje danych nie powodują nieuzasadnionych zmian statusu
const updateHass388 = makeHass();
markOld(updateHass388, "outdoor_temp", 180);
const beforeStatuses388 = buildModel(updateHass388, diag388Cfg).diagnostics.entities.map((item) => `${item.key}:${item.status}`);
updateHass388.states[fixtureId("outdoor_temp")].last_reported = new Date().toISOString();
const afterReportModel388 = buildModel(updateHass388, diag388Cfg);
eq(JSON.stringify(afterReportModel388.diagnostics.entities.map((item) => `${item.key}:${item.status}`)), JSON.stringify(beforeStatuses388), "3.8.8/11: zmiana samego last_reported nie zmienia statusów diagnostycznych");
const optionalBecameValidHass388 = makeHass();
optionalBecameValidHass388.states[fixtureId("extsen_th_temp_livingroom")].state = "21.5";
optionalBecameValidHass388.states[fixtureId("extsen_th_temp_livingroom")].last_updated = new Date().toISOString();
const optionalBecameValidModel388 = buildModel(optionalBecameValidHass388, diag388Cfg);
eq(optionalBecameValidModel388.diagnostics.summary.optional, 11, "3.8.8/11: pojawienie się wartości opcjonalnej zmniejsza licznik OPTIONAL");
eq(optionalBecameValidModel388.diagnostics.summary.optionalReadable, 1, "3.8.8/11: opcjonalna encja z wartością jest czytelna");
check(optionalBecameValidModel388.diagnostics.entities.filter((item) => item.key !== "extsen_th_temp_livingroom").every((item) => item.status === beforeStatuses388.find((s) => s.startsWith(`${item.key}:`)).split(":")[1]), "3.8.8/11: aktualizacja opcjonalnej encji nie zmienia statusów pozostałych encji");
const heartbeatStaleHass388 = makeHass();
markOld(heartbeatStaleHass388, "device_time", 30);
markOld(heartbeatStaleHass388, "outdoor_temp", 240);
const heartbeatStaleModel388 = buildModel(heartbeatStaleHass388, diag388Cfg);
check(heartbeatStaleModel388.diagnostics.heartbeat.status === "STALE" && heartbeatStaleModel388.diagnostics.heartbeat.reliable === true && heartbeatStaleModel388.diagnostics.summary.stale === 1, "3.8.8/11: przeterminowany heartbeat przy potwierdzonej komunikacji daje potwierdzony STALE");
check(heartbeatStaleModel388.diagnostics.stale.length === 1 && heartbeatStaleModel388.diagnostics.stale[0].key === "device_time" && entityStatus(heartbeatStaleModel388, "device_time") === "STALE", "3.8.8/11: STALE dotyczy wyłącznie heartbeatu, nie wszystkich stabilnych encji");
check(entityStatus(heartbeatStaleModel388, "outdoor_temp") === "OK" && !heartbeatStaleModel388.diagnostics.stale.some((item) => item.key === "outdoor_temp"), "3.8.8/11: stabilna temperatura pozostaje OK mimo przeterminowanego heartbeatu");
check(heartbeatStaleModel388.diagnostics.notices.some((n) => n.key === "stale-device_time" && n.severity === "warn" && n.status === "STALE") && !heartbeatStaleModel388.diagnostics.notices.some((n) => n.key === "no-issues"), "3.8.8/11: potwierdzony STALE heartbeatu generuje alert STALE i blokuje no-issues");
const heartbeatStaleHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, heartbeatStaleModel388);
check(heartbeatStaleHtml388.includes('data-wa3-diag-row="stale-device_time" data-tone="warn"') && heartbeatStaleHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Czas urządzenia</span><span class="wa3-diag-value" data-wa3-diag-value>stale · 30 min · ') && !heartbeatStaleHtml388.includes('data-wa3-diag-row="stale-outdoor_temp"'), "3.8.10/11: DOM pokazuje wyłącznie potwierdzony wiersz stale heartbeatu z nazwą encji i czasem");
heartbeatStaleHass388.states[fixtureId("device_time")].last_updated = new Date().toISOString();
heartbeatStaleHass388.states[fixtureId("device_time")].last_changed = heartbeatStaleHass388.states[fixtureId("device_time")].last_updated;
const heartbeatRecoveredModel388 = buildModel(heartbeatStaleHass388, diag388Cfg);
check(heartbeatRecoveredModel388.diagnostics.heartbeat.status === "OK" && heartbeatRecoveredModel388.diagnostics.summary.stale === 0 && heartbeatRecoveredModel388.diagnostics.notices.some((n) => n.key === "no-issues"), "3.8.8/11: odświeżenie heartbeatu wraca do OK bez trwałego STALE");
// własny próg stale_after_minutes nadal jest respektowany dla heartbeatu
const staleThresholdHass388 = makeHass();
markOld(staleThresholdHass388, "device_time", 10);
const customThresholdModel388 = buildModel(staleThresholdHass388, { type: "custom:wanas-adaptive-v3-card", schema_version: 4, diagnostics: { stale_after_minutes: 5 } });
check(customThresholdModel388.diagnostics.staleMinutes === 5 && customThresholdModel388.diagnostics.heartbeat.status === "STALE" && customThresholdModel388.diagnostics.summary.stale === 1, "3.8.8: diagnostics.stale_after_minutes nadal konfiguruje próg świeżości heartbeatu");

// 12. dotychczasowe scenariusze diagnostyczne i kompletność taksonomii
deepEq(Object.keys(optionalModel388.diagnostics.classifications).sort(), ["COMMUNICATION ERROR", "MISSING", "OK", "OPTIONAL", "STALE", "UNAVAILABLE", "UNKNOWN", "UNSUPPORTED"].sort(), "3.8.8/12: model udostępnia wszystkie osiem statusów klasyfikacji");
const reqUnknownHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, requiredUnknownModel388);
check(reqUnknownHtml388.includes('data-wa3-diag-row="unknown-outdoor_temp" data-tone="warn"') && reqUnknownHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Temperatura zewnętrzna</span><span class="wa3-diag-value" data-wa3-diag-value>unknown · ') && reqUnknownHtml388.includes('data-wa3-diag-row="optional-extsen_th_humidity_livingroom" data-tone="info"'), "3.8.10/12: wymagane UNKNOWN ma ton warn i czystą etykietę encji, opcjonalne OPTIONAL ma ton info");
const reqUnavailableHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, requiredUnavailableModel388);
check(reqUnavailableHtml388.includes('data-wa3-diag-row="unavailable-outdoor_temp" data-tone="warn"') && reqUnavailableHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Temperatura zewnętrzna</span><span class="wa3-diag-value" data-wa3-diag-value>unavailable · '), "3.8.10/12: wymagane UNAVAILABLE ma własny wiersz warn z nazwą encji");
const reqMissingHtml388 = diagProto._renderDiagnostics.call({ _ui: {} }, requiredMissingModel388);
check(reqMissingHtml388.includes('data-wa3-diag-row="missing-outdoor_temp" data-tone="warn"') && reqMissingHtml388.includes('<span class="wa3-diag-key" data-wa3-diag-key>Temperatura zewnętrzna</span><span class="wa3-diag-value" data-wa3-diag-value>missing · '), "3.8.10/12: wymagane MISSING ma własny wiersz warn z nazwą encji");
check(requiredUnknownModel388.diagnostics.notices.some((n) => n.status === "UNSUPPORTED" && n.severity === "info") && requiredUnknownModel388.diagnostics.classifications.UNSUPPORTED === 3, "3.8.8/12: ograniczenia integracji zachowują klasyfikację UNSUPPORTED");
// flags + extra sensors + XF on
const flagAttrs = {
  [fixtureId("xf_func_enabled")]: { required: true },
};
const hassFlags = makeHass({
  set: {
    [fixtureId("xf_func_enabled")]: "on",
    [fixtureId("ghe_func_enabled")]: "on", [fixtureId("humidifier_func_enabled")]: "on", [fixtureId("heater_func_enabled")]: "on", [fixtureId("zone_damper_func_enabled")]: "on",
    [fixtureId("extra_supply_temp_enabled")]: "on", [fixtureId("extra_outdoor_temp_enabled")]: "on",
    [fixtureId("ghe")]: "on", [fixtureId("heater")]: "off", [fixtureId("humidifier")]: "on", [fixtureId("zone_damper")]: "off",
    [fixtureId("frost_protection")]: "on", [fixtureId("vacation")]: "on",
    [fixtureId("supply_airflow")]: "120", [fixtureId("extract_airflow")]: "118",
    [fixtureId("extsen_th_temp_livingroom")]: "21.5", [fixtureId("extsen_th_humidity_livingroom")]: "45",
    [fixtureId("extsen_th_temp_bathroom1")]: "unknown",
    [fixtureId("extract_air_pressure_sensor_error")]: "on",
  },
});
const modelFlags = buildModel(hassFlags);
eq(modelFlags.functionTiles.length, 10, "10 kafelków funkcji przy wszystkich flagach");
deepEq(modelFlags.functionTiles.map((t) => t.key), ["filter_wear_status", "summer_bypass", "frost_protection", "primary_heater", "vacation", "ghe", "humidifier", "heater", "cooler", "zone_damper"], "kolejność kafelków z opcjami");
eq(modelFlags.functionTiles.find((t) => t.key === "frost_protection").state, "on", "frost on");
eq(modelFlags.functionTiles.find((t) => t.key === "vacation").state, "on", "vacation on");
eq(modelFlags.functionTiles.find((t) => t.key === "ghe").state, "on", "ghe on");
eq(modelFlags.functionTiles.find((t) => t.key === "heater").state, "off", "heater off");
eq(modelFlags.settings.length, 14, "14 kafelków ustawień przy wszystkich flagach");
check(modelFlags.settings.some((s) => s.key === "heater_mode"), "heater_mode widoczny przy flag on");
check(modelFlags.settings.some((s) => s.key === "ghe_mode"), "ghe_mode widoczny przy flag on");
check(modelFlags.settings.some((s) => s.key === "zone_damper_mode"), "zone_damper_mode widoczny przy flag on");
eq(modelFlags.diagram.xfOn, true, "XF on z flagi");
eq(modelFlags.diagram.supplyFlowText, "120 m³/h", "przepływ nawiewu pokazany przy XF on");
eq(modelFlags.diagram.supplyMotion.moving, true, "animacja nawiewu przy fan>0 i flow>0");
eq(modelFlags.diagram.supplyMotion.reason, "fan+flow", "powód fan+flow");
eq(modelFlags.diagram.supplyMotion.fanDuration, "2.0s", "czas animacji dla biegu 2");
eq(modelFlags.diagram.extractMotion.moving, true, "animacja wywiewu przy fan>0 i flow>0");
eq(modelFlags.diagram.extraSupplyOn, true, "extra supply on");
eq(modelFlags.diagram.supply.valueText, "15.7 °C", "extra temp (15.7 °C w fixture) jako nawiew gdy extra_supply_temp_enabled on");
eq(modelFlags.diagram.extraOutdoorOn, true, "extra outdoor on");
eq(modelFlags.diagram.outdoor.valueText, "15.7 °C", "extra temp jako zewnętrzna gdy flaga on");
eq(modelFlags.diagram.extraSupply.valueText, "14.5 °C", "oryginalna temperatura nawiewu jako extra overlay");
eq(modelFlags.diagram.supplyFlow.valueText, "120 m³/h", "metryka przepływu nawiewu w modelu diagramu");
eq(modelFlags.diagram.extractFlow.valueText, "118 m³/h", "metryka przepływu wywiewu w modelu diagramu");
eq(modelFlags.diagram.supplyFlow.unavailable, false, "przepływ nawiewu dostępny");
eq(modelFlags.diagram.animationsEnabled, true, "model domyślnie zezwala na animacje");
eq(modelFlags.diagram.fanSupply.valueText, "2", "tekst biegu nawiewu do warstwy wartości");
const modelNoAnim = buildModel(hassFlags, { schema_version: 3, unit_diagram: { animations: { enabled: false } } });
eq(modelNoAnim.diagram.animationsEnabled, false, "model respektuje animations.enabled=false");
eq(modelNoAnim.diagram.supplyAnimation.enabled, false, "globalne wyłączenie animacji wyłącza nawiew");
eq(modelNoAnim.diagram.extractAnimation.enabled, false, "globalne wyłączenie animacji wyłącza wywiew");
const modelPartialAnim = buildModel(hassFlags, { schema_version: 4, unit_diagram: { animations: { enabled: true, supply_fan: { enabled: false, speed: 1.5 }, extract_fan: { enabled: true, speed: 0.5 } } } });
eq(modelPartialAnim.diagram.supplyAnimation.enabled, false, "niezależne wyłączenie animacji nawiewu w modelu");
eq(modelPartialAnim.diagram.extractAnimation.enabled, true, "animacja wywiewu pozostaje włączona");
eq(modelPartialAnim.diagram.extractAnimation.duration, "4s", "prędkość 0.5 wydłuża animację wywiewu (2.0s → 4s)");
eq(modelPartialAnim.diagram.supplyMotion.spinning, true, "telemetria biegu nawiewu nadal potwierdza obrót (animacja tylko wizualnie wyłączona)");
const modelTilesCustom = buildModel(hassFlags, {
  schema_version: 4,
  function_tiles: {
    items: {
      filter_wear_status: { visible: false },
      cooler: { order: 1, variant: "accent", helper: true, helper_text: "Chłodzenie aktywne", label: false, icon: false, value: true },
      summer_bypass: { order: 2, value: false },
    },
  },
});
deepEq(modelTilesCustom.functionTiles.slice(0, 2).map((t) => t.key), ["cooler", "summer_bypass"], "customowa kolejność kafelków funkcji");
check(!modelTilesCustom.functionTiles.some((t) => t.key === "filter_wear_status"), "ukryty kafelek filtra nie trafia do modelu");
const coolerTile = modelTilesCustom.functionTiles.find((t) => t.key === "cooler");
check(coolerTile.showIcon === false && coolerTile.showLabel === false && coolerTile.showValue === true && coolerTile.showHelper === true && coolerTile.helperText === "Chłodzenie aktywne" && coolerTile.variant === "accent", "model przenosi widoczność, helper i wariant kafelka");
eq(modelTilesCustom.functionTiles.find((t) => t.key === "summer_bypass").showValue, false, "ukrycie wartości kafelka w modelu");
eq(modelFlags.extraSensorsAvailable, true, "extra czujniki dostępne");
eq(modelFlags.extraGroups.length, 1, "tylko grupa Salon ma dostępne encje w fixture");
eq(modelFlags.extraGroups[0].items.length, 2, "Salon: 2 widoczne encje");
eq(modelFlags.errors.length, 1, "wykryty błąd z *_error=on");
eq(modelFlags.errors[0].key, "extract_air_pressure_sensor_error", "błąd extract_air_pressure_sensor_error");
const hassOff = makeHass({ set: { [fixtureId("connection_status")]: "off", [fixtureId("supply_airflow")]: "100", [fixtureId("extract_airflow")]: "100" } });
const modelOff = buildModel(hassOff);
eq(modelOff.online, false, "connection off → offline");
eq(modelOff.connectionText, "rozłączono", "tekst rozłączono");
eq(modelOff.diagram.supplyMotion.moving, false, "offline zatrzymuje animację przepływu");
eq(modelOff.diagram.supplyMotion.spinning, false, "offline zatrzymuje wirnik");
eq(modelOff.diagram.supplyMotion.reason, "offline", "powód offline");
const hassMissing = makeHass({ remove: [fixtureId("connection_status")] });
const modelMissing = buildModel(hassMissing);
eq(modelMissing.online, false, "brak połączenia → offline");
eq(modelMissing.connectionText, "brak połączenia", "tekst braku połączenia");
check(modelMissing.diagnostics.missing.some((m) => m.key === "connection_status"), "diagnostyka missing");
const hassFanStopped = makeHass({ set: { [fixtureId("supply_fan_speed")]: "0", [fixtureId("extract_fan_speed")]: "0", [fixtureId("supply_airflow")]: "0", [fixtureId("extract_airflow")]: "0" } });
const modelStopped = buildModel(hassFanStopped);
eq(modelStopped.diagram.supplyMotion.spinning, false, "bieg 0 zatrzymuje wirnik");
eq(modelStopped.diagram.supplyMotion.reason, "fan-stopped", "powód fan-stopped");
eq(modelStopped.diagram.supplyMotion.moving, false, "brak ruchu przy 0");
const hassFanOnly = makeHass({ set: { [fixtureId("connection_status")]: "on", [fixtureId("supply_fan_speed")]: "1", [fixtureId("supply_airflow")]: "0" } });
eq(buildModel(hassFanOnly).diagram.supplyMotion.fanDuration, "3.2s", "czas animacji wirnika dla biegu 1");
eq(buildModel(hassFanOnly).diagram.supplyMotion.reason, "conflict", "bieg 1 i przepływ 0 = conflict");
const hassSpeed3 = makeHass({ set: { [fixtureId("supply_fan_speed")]: "3", [fixtureId("supply_airflow")]: "40" } });
eq(buildModel(hassSpeed3).diagram.supplyMotion.fanDuration, "1.2s", "czas animacji biegu 3");
// unavailable / unknown entity handling in model
const hassUn = makeHass({ set: { [fixtureId("outdoor_temp")]: "unavailable", [fixtureId("extra_temp")]: "unknown", [fixtureId("supply_temp")]: "unknown", [fixtureId("filter_wear_status")]: "unknown", [fixtureId("vacation_mode")]: "unavailable", [fixtureId("weekly_schedule")]: "unavailable" } });
const modelUn = buildModel(hassUn);
eq(modelUn.diagram.outdoor.unavailable, true, "outdoor unavailable");
eq(modelUn.diagram.outdoor.valueText, "Niedostępny", "outdoor tekst Niedostępny");
eq(modelUn.diagram.supply.valueText, "Nieznany", "supply (extra temp przy włączonej flagie) tekst Nieznany");
eq(modelUn.diagram.extraSupply.valueText, "Nieznany", "oryginalny nawiew (overlay) unknown → Nieznany");
eq(modelUn.functionTiles.find((t) => t.key === "filter_wear_status").valueText, "Nieznany", "filtr unknown → Nieznany");
eq(modelUn.functionTiles.find((t) => t.key === "filter_wear_status").state, "unknown", "filtr state unknown");
eq(modelUn.settings.find((s) => s.key === "vacation_mode").unavailable, true, "vacation_mode unavailable");
eq(modelUn.settings.find((s) => s.key === "vacation_mode").stateAttr, "unavailable", "vacation_mode stateAttr unavailable");
eq(modelUn.schedule.available, false, "schedule unavailable w modelu");
eq(modelUn.schedule.reason, "unavailable", "powód schedule unavailable");
// missing entity tile
const hassMissTile = makeHass({ remove: [fixtureId("filter_wear_status"), fixtureId("party_mode")] });
const modelMissTile = buildModel(hassMissTile);
eq(modelMissTile.functionTiles.find((t) => t.key === "filter_wear_status").valueText, "Brak encji", "kafelek funkcji brak encji");
eq(modelMissTile.functionTiles.find((t) => t.key === "filter_wear_status").state, "missing", "state missing");
eq(modelMissTile.settings.find((s) => s.key === "party_mode").unavailable, true, "setting brak encji unavailable");
eq(modelMissTile.settings.find((s) => s.key === "party_mode").stateAttr, "missing", "setting stateAttr missing");
// custom tiles model
const customTiles = [
  { id: "c1", entity_key: "speed1_airflow", label: "Przepływ 1", icon: "mdi:fan", format: "auto", visible: true, order: 1, unit: "", variant: "default" },
  { id: "c2", entity_key: "filter_wear_status", label: "Filtr", icon: "mdi:air-filter", format: "decimal1", visible: true, order: 2, unit: "d", variant: "accent" },
  { id: "c3", entity_key: "summer_bypass", label: "Bypass", icon: "mdi:arrow-decision", format: "boolean", visible: true, order: 3, unit: "", variant: "default" },
  { id: "c4", entity_key: "vacation_mode", label: "Urlop", icon: "mdi:bag-suitcase", format: "integer", visible: true, order: 4, unit: "d", variant: "default" },
  { id: "c5", entity_key: "manual_comfort_temp", label: "Komfort", icon: "mdi:thermometer", format: "decimal1", visible: true, order: 5, unit: null, variant: "default" },
  { id: "c6", entity_key: "outdoor_temp", attribute: "unit_of_measurement", label: "Atrybut", icon: "mdi:thermometer", format: "text", visible: true, order: 6, unit: "", variant: "default" },
  { id: "c7", entity_key: "missing_key", label: "Brak", icon: "mdi:gauge", format: "auto", visible: true, order: 7, unit: "", variant: "default" },
];
const cfgCustom = I.normalizeConfig({ schema_version: 3, entities: {}, tiles: customTiles });
const modelCustom = I.buildModel(makeHass(), cfgCustom, false);
eq(modelCustom.customTiles.length, 7, "7 custom tiles w modelu");
const c1 = modelCustom.customTiles.find((t) => t.id === "c1");
eq(c1.valueText, "18 m³/h", "custom tile auto z jednostką");
const c2 = modelCustom.customTiles.find((t) => t.id === "c2");
eq(c2.valueText, "53 d", "custom tile decimal1 z jednostką");
const c3 = modelCustom.customTiles.find((t) => t.id === "c3");
eq(c3.valueText, "wyłączone", "custom tile boolean off");
eq(c3.stateAttr, "off", "custom tile stateAttr off");
const c4 = modelCustom.customTiles.find((t) => t.id === "c4");
eq(c4.valueText, "0 d", "custom tile integer z jednostką");
const c5 = modelCustom.customTiles.find((t) => t.id === "c5");
eq(c5.valueText, "18", "custom tile unit null bez jednostki");
const c6 = modelCustom.customTiles.find((t) => t.id === "c6");
eq(c6.valueText, "°C", "custom tile attribute text");
const c7 = modelCustom.customTiles.find((t) => t.id === "c7");
eq(c7.valueText, "Brak encji", "custom tile brak encji");
eq(c7.unavailable, true, "custom tile unavailable");
// brak wewnętrznego trybu podglądu edytora w modelu
check(!("preview" in buildModel(makeHass(), defaultConfig())), "model nie zawiera flagi preview");
// schema 1/2 model works and customTiles legacy default hidden
const modelLegacy = I.buildModel(hass, I.normalizeConfig({ type: "custom:wanas-adaptive-card", schema_version: 1, entities: {}, tiles: [] }), false);
eq(modelLegacy.online, true, "legacy config renderuje model");
// device error model
const errorTargetNorm = I.normalizeConfig({ schema_version: 3, device: "bad-device" });
const errorModel = I.buildModel(multiHass, errorTargetNorm, false);
eq(errorModel.target.error !== "", true, "model przenosi błąd urządzenia");


// --- 3.8.2 canonical UX: heat-recovery efficiency and active functions ---
eq(JSON.stringify(I.HEAT_RECOVERY_TEMP_KEYS), JSON.stringify(["outdoor_temp", "extract_temp", "supply_temp"]), "sprawność używa wyłącznie głównych czujników: zewnętrzny, wywiew z pomieszczeń, nawiew za wymiennikiem");
eq(JSON.stringify(I.HEAT_RECOVERY_GATE_KEYS), JSON.stringify(["summer_bypass", "heater", "primary_heater", "cooler", "frost_protection", "ghe", "humidifier"]), "bramki wiarygodności obejmują bypass i sześć funkcji dodatkowych");
check(!("HEAT_RECOVERY_MAX_AGE_MS" in I), "brak arbitralnego progu wieku: znaczniki HA nie są pulsem cyklicznego odczytu stałych wartości");
eq(I.HEAT_RECOVERY_MIN_DELTA_K, 3, "minimalna różnica temperatur do wiarygodnego wyniku: 3 K");
const modelFresh = buildModel(makeHass());
check(modelFresh.heatRecovery.available === true && modelFresh.heatRecovery.value === 63.8 && modelFresh.heatRecovery.deltaK === 9.4, "mock bazowy: (14,5−8,5)/(17,9−8,5)×100 = 63,8%");
eq(modelFresh.heatRecovery.temperatures.outdoor_temp, 8.5, "mapowanie outdoor_temp");
eq(modelFresh.heatRecovery.temperatures.extract_temp, 17.9, "mapowanie extract_temp");
eq(modelFresh.heatRecovery.temperatures.supply_temp, 14.5, "mapowanie supply_temp");
const effHtml = I.WanasAdaptiveV3Card.prototype._renderEfficiency(modelFresh);
includes(effHtml, 'data-state="ok"', "3.8.3: render sprawności przekazuje stan obliczony");
includes(effHtml, 'data-value="63.8"', "3.8.3: render sprawności przekazuje obliczoną wartość");
includes(effHtml, 'aria-label="Sprawność odzysku: 63,8% (wskaźnik temperaturowy)"', "3.8.3: dostępna etykieta zawiera polską wartość, procent i zastrzeżenie temperaturowe");
includes(effHtml, '<span class="wa3-telemetry-name">Sprawność odzysku</span>', "3.8.3: widoczna nazwa kafelka to Sprawność odzysku");
const countGaugeTicks = (html) => (html.match(/class="wa3-gauge-tick(?: is-on)?"/g) || []).length;
const countOnGaugeTicks = (html) => (html.match(/class="wa3-gauge-tick is-on"/g) || []).length;
check(effHtml.includes('<span class="wa3-efficiency-reading"><span class="wa3-efficiency-value">63,8</span><span class="wa3-efficiency-unit" aria-hidden="true">%</span></span>'), "3.8.4: wartość i % są osobnymi span w odczycie obok gauge");
check(effHtml.includes('data-wa3-efficiency-gauge') && effHtml.includes('viewBox="0 0 100 100"') && effHtml.includes('data-active-ticks="15"') && effHtml.includes('data-tick-count="24"'), "3.8.4: 63,8% daje round(0,638×24)=15 aktywnych znaczników z 24 w gauge 100×100");
eq(countGaugeTicks(effHtml), 24, "3.8.4: gauge renderuje dokładnie 24 znaczniki ART.ring");
eq(countOnGaugeTicks(effHtml), 15, "3.8.4: 63,8% zapala 15 znaczników");
check(effHtml.includes('class="wa3-gauge-tick is-on" data-wa3-gauge-tick="0" x1="28.08" y1="71.92" x2="21.01" y2="78.99"') && effHtml.includes('class="wa3-gauge-tick" data-wa3-gauge-tick="23" x1="71.92" y1="71.92" x2="78.99" y2="78.99"'), "3.8.4: znaczniki leżą na łuku 270° od kąta 135° (31→41 px), jak w Halcyon ART.ring");
for (const [percent, expectedOn] of [[0, 0], [25, 6], [50, 12], [75, 18], [100, 24], [12.5, 3], [63.8, 15], [87.2, 21]]) {
  const html = I.WanasAdaptiveV3Card.prototype._renderEfficiency({ ...modelFresh, heatRecovery: { ...modelFresh.heatRecovery, available: true, value: percent } });
  eq(countOnGaugeTicks(html), expectedOn, `3.8.4: ${percent}% → ${expectedOn} aktywnych znaczników gauge`);
  eq(countGaugeTicks(html), 24, `3.8.4: ${percent}% zachowuje pełną skalę 24 znaczników`);
  includes(html, `data-active-ticks="${expectedOn}"`, `3.8.4: ${percent}% raportuje liczbę aktywnych znaczników`);
}
function modelWithTemps(outdoor, extract, supply, extraHass = {}) {
  return buildModel(makeHass(Object.assign({ set: { [fixtureId("outdoor_temp")]: String(outdoor), [fixtureId("extract_temp")]: String(extract), [fixtureId("supply_temp")]: String(supply) } }, extraHass)));
}
const modelZeroOutdoor = modelWithTemps(0, 10, 8);
eq(modelZeroOutdoor.heatRecovery.value, 80, "formuła działa dla 0 °C na zewnątrz");
const modelNegativeOutdoor = modelWithTemps(-5, 20, 17);
eq(modelNegativeOutdoor.heatRecovery.value, 88, "formuła obsługuje ujemną temperaturę zewnętrzną");
const modelClampLow = modelWithTemps(10, 20, 9);
eq(modelClampLow.heatRecovery.value, 0, "ujemna sprawność z szumu jest ograniczona do 0%");
const modelClampHigh = modelWithTemps(10, 20, 22);
eq(modelClampHigh.heatRecovery.value, 100, "wynik powyżej 100% jest ograniczony do 100%");
const modelCooling = modelWithTemps(30, 26, 28);
eq(modelCooling.heatRecovery.value, 50, "formuła działa także dla ujemnego mianownika z zachowaniem znaku różnic");
let edge = modelWithTemps(10, 20, 15, { attrs: { [fixtureId("outdoor_temp")]: { unit_of_measurement: "°F" } } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-unit", "obca jednostka temperatury blokuje wynik");
edge = modelWithTemps(10, 20, 15, { attrs: { [fixtureId("supply_temp")]: { device_class: "power" } } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-unit", "niewłaściwy device_class blokuje wynik");
edge = modelWithTemps(10, 20, 15, { set: { [fixtureId("supply_temp")]: "unknown" } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-status", "unknown temperatury blokuje wynik");
edge = modelWithTemps(10, 20, 15, { set: { [fixtureId("extract_temp")]: "unavailable" } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-status", "unavailable temperatury blokuje wynik");
edge = modelWithTemps(10, 20, 15, { remove: [fixtureId("outdoor_temp")] });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-missing", "brak encji temperatury blokuje wynik");
edge = modelWithTemps(10, 20, 15, { set: { [fixtureId("supply_temp")]: "abc" } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "temperature-value", "nieliczbowa temperatura blokuje wynik");
edge = modelWithTemps(10, 10, 10);
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "delta" && edge.heatRecovery.value === null, "zerowy mianownik nie tworzy wyniku");
edge = modelWithTemps(10, 12.9, 11);
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "delta", "zbyt mały |ΔT|<3 K nie tworzy wyniku");
edge = modelWithTemps(10, 20, 15, { set: { [fixtureId("connection_status")]: "off" } });
check(!edge.heatRecovery.available && edge.heatRecovery.reason === "offline", "brak połączenia blokuje wynik");
for (const key of I.HEAT_RECOVERY_GATE_KEYS) {
  edge = modelWithTemps(10, 20, 15, { set: { [fixtureId(key)]: "on" } });
  eq(edge.heatRecovery.reason, key === "summer_bypass" ? "bypass" : "function", `bramka ${key}=on blokuje wynik właściwym powodem`);
  edge = modelWithTemps(10, 20, 15, { set: { [fixtureId(key)]: "unknown" } });
  check(!edge.heatRecovery.available && edge.heatRecovery.reason === "mode", `nieznany stan bramki ${key} blokuje wynik`);
}
for (const key of ["supply_fan_speed", "extract_fan_speed"]) {
  edge = modelWithTemps(10, 20, 15, { set: { [fixtureId(key)]: "0" } });
  check(!edge.heatRecovery.available && edge.heatRecovery.reason === "airflow", `zatrzymany wentylator ${key}=0 blokuje wynik (0 to postój)`);
  edge = modelWithTemps(10, 20, 15, { set: { [fixtureId(key)]: "unknown" } });
  check(!edge.heatRecovery.available && edge.heatRecovery.reason === "airflow-data", `nieznany bieg ${key} blokuje wynik`);
}
const stableHass = makeHass();
for (const key of I.HEAT_RECOVERY_TEMP_KEYS) { stableHass.states[fixtureId(key)].last_updated = new Date(Date.now() - 86400000).toISOString(); stableHass.states[fixtureId(key)].last_reported = new Date(Date.now() - 86400000).toISOString(); }
delete stableHass.states[fixtureId("outdoor_temp")].last_reported;
edge = buildModel(stableHass);
check(edge.heatRecovery.available && edge.heatRecovery.value === 63.8, "stałe wartości z dawnym timestampem pozostają aktualne, gdy encje są dostępne i połączenie on — timestamp zmienia się tylko przy zmianie raportu");
edge = I.computeHeatRecovery(modelFresh.records);
check(edge.available && edge.value === 63.8, "czysta funkcja oblicza wynik z bieżących rekordów HA");
edge = modelWithTemps(10, 20, 15);
const unavailableHtml = I.WanasAdaptiveV3Card.prototype._renderEfficiency({ ...edge, heatRecovery: { ...edge.heatRecovery, available: false, reason: "temperature-status", reasonLabel: "Brak odczytu temperatury" } });
check(unavailableHtml.includes('data-state="unavailable"') && unavailableHtml.includes('data-reason="temperature-status"') && unavailableHtml.includes('>—</span>') && !unavailableHtml.includes(">%</span>") && unavailableHtml.includes("brak wiarygodnego wyniku — Brak odczytu temperatury"), "3.8.4: brak wiarygodnego wyniku pokazuje —, bez procentu i z powodem w aria/title");
check(unavailableHtml.includes('data-active-ticks="0"') && countOnGaugeTicks(unavailableHtml) === 0 && countGaugeTicks(unavailableHtml) === 24, "3.8.4: niedostępna sprawność ma 24 przyciemnione znaczniki i zero aktywnych");

const capabilityKeys = ["ghe_func_enabled", "humidifier_func_enabled", "heater_func_enabled", "cooler_func_enabled", "zone_damper_func_enabled", "extra_supply_temp_enabled", "extra_outdoor_temp_enabled"];
const capabilityOn = Object.fromEntries(capabilityKeys.map((key) => [fixtureId(key), "on"]));
const functionStatusKeys = ["summer_bypass", "frost_protection", "primary_heater", "vacation", "ghe", "humidifier", "heater", "cooler", "zone_damper"];
let fnModel = buildModel(makeHass({ set: capabilityOn }));
eq(fnModel.functionTiles.length, 10, "z włączonymi flagami usługowymi dostępnych jest wszystkie 10 kafelków funkcji");
eq(fnModel.functionTiles.find((t) => t.key === "filter_wear_status").state, "ok", "zużycie filtra nie jest funkcją on/off i nie otrzymuje podświetlenia aktywnego");
for (const key of functionStatusKeys) {
  eq(fnModel.functionTiles.find((t) => t.key === key).state, "off", `funkcja ${key}: stan nieaktywny off z encji`);
  const onHass = makeHass({ set: { ...capabilityOn, [fixtureId(key)]: "on" } });
  fnModel = buildModel(onHass);
  eq(fnModel.functionTiles.find((t) => t.key === key).state, "on", `funkcja ${key}: OFF→ON daje data-state on z encji`);
  onHass.states[fixtureId(key)].state = "off";
  fnModel = buildModel(onHass);
  eq(fnModel.functionTiles.find((t) => t.key === key).state, "off", `funkcja ${key}: ON→OFF wraca do off bez reloadu`);
}
fnModel = buildModel(makeHass());
const coolerActiveTile = fnModel.functionTiles.find((t) => t.key === "cooler");
check(!!coolerActiveTile && coolerActiveTile.state === "off", "sama flaga usługowa cooler_func_enabled=on nie podświetla aktywnej funkcji — liczy się bezpośredni stan encji");
const numericFunctionKeys = ["heater_mode", "cooler_mode", "vacation_mode", "fireplace_mode", "party_mode"];
const nonFunctionNumericKeys = ["speed1_airflow", "speed2_airflow", "speed3_airflow", "manual_fan_speed", "manual_comfort_temp"];
let activeModel = buildModel(makeHass({ set: capabilityOn }));
for (const key of numericFunctionKeys) eq(activeModel.settings.find((t) => t.key === key).active, false, `funkcja liczbowa ${key}: wartość 0 = nieaktywna`);
for (const key of nonFunctionNumericKeys) eq(activeModel.settings.find((t) => t.key === key).active, false, `ustawienie ${key} nie jest funkcją i nie otrzymuje stanu aktywnego`);
for (const key of ["ghe_mode", "summer_bypass_mode", "humidifier_mode", "zone_damper_mode"]) eq(activeModel.settings.find((t) => t.key === key).active, false, `przełącznik funkcji ${key}: off nieaktywny`);
for (const key of numericFunctionKeys) {
  const activation = { ...capabilityOn, [fixtureId(key)]: "180" };
  const hass = makeHass({ set: activation });
  let m = buildModel(hass);
  eq(m.settings.find((t) => t.key === key).active, true, `funkcja liczbowa ${key}: OFF→ON (wartość>0) aktywna z encji`);
  hass.states[fixtureId(key)].state = "0";
  m = buildModel(hass);
  eq(m.settings.find((t) => t.key === key).active, false, `funkcja liczbowa ${key}: ON→OFF (0) nieaktywna bez reloadu`);
  hass.states[fixtureId(key)].state = "unavailable";
  m = buildModel(hass);
  eq(m.settings.find((t) => t.key === key).active, false, `funkcja liczbowa ${key}: unavailable nie jest aktywna`);
}
const allSwitchesOn = Object.fromEntries(["ghe_mode", "summer_bypass_mode", "humidifier_mode", "zone_damper_mode"].map((key) => [fixtureId(key), "on"]));
activeModel = buildModel(makeHass({ set: { ...capabilityOn, ...allSwitchesOn } }));
for (const key of ["ghe_mode", "summer_bypass_mode", "humidifier_mode", "zone_damper_mode"]) eq(activeModel.settings.find((t) => t.key === key).active, true, `przełącznik funkcji ${key}: on aktywny z encji`);
for (const key of numericFunctionKeys) {
  const hass = makeHass({ set: { ...capabilityOn, [fixtureId(key)]: "60" } });
  const m = buildModel(hass);
  const html = I.WanasAdaptiveV3Card.prototype._renderHeaderActions(m, true);
  const expectedShortcut = key === "cooler_mode" ? "cooler_mode" : key === "fireplace_mode" ? "fireplace_mode" : null;
  if (expectedShortcut) check(html.includes(`data-wa3-header-shortcut="${expectedShortcut}" data-state="on"`), `skrót nagłówka ${expectedShortcut} reaguje na aktywną encję`);
}
check(activeModel.settings.find((t) => t.key === "speed1_airflow").active === false && activeModel.settings.find((t) => t.key === "manual_fan_speed").active === false, "aktywne przełączniki funkcji nie oznaczają liczbowych ustawień technicznych jako funkcji");
const activeStatusRule = source.match(/\.wa3-status-tile\[data-state="on"\] \{ background:[^\n]+/);
const activeSettingRule = source.match(/\.wa3-setting-tile\[data-state="on"\], \.wa3-setting-tile\[data-active="true"\] \{[^\n]+/);
check(!!activeStatusRule && activeStatusRule[0].includes("background: var(--wa3-active-bg-role)") && activeStatusRule[0].includes("color: var(--wa3-active-ink-role)") && activeStatusRule[0].includes("box-shadow: var(--wa3-active-shadow-role)"), "aktywny kafelek funkcji używa wspólnej roli active-state (--hx-g + on/on-ink/on-shadow)");
check(!!activeSettingRule && activeSettingRule[0].includes("background: var(--wa3-active-bg-role)") && activeSettingRule[0].includes("color: var(--wa3-active-ink-role)") && activeSettingRule[0].includes("border-color: transparent") && activeSettingRule[0].includes("box-shadow: var(--wa3-active-shadow-role)"), "aktywny kafelek ustawień używa tej samej roli active-state co kafelek funkcji");
check(!activeSettingRule[0].includes("color-mix") && !activeSettingRule[0].includes("--wa3-setting-active-color"), "3.8.5: usunięto lokalny tint aktywnego ustawienia i zastąpiono go kolorami motywu");
const activeSettingHoverRule = source.match(/\.wa3-setting-number\[data-active="true"\]:hover:not\(:disabled\) \{[^\n]+/);
check(!!activeSettingHoverRule && activeSettingHoverRule[0].includes("background: var(--wa3-active-bg-role)") && !activeSettingHoverRule[0].includes("24%"), "hover aktywnego ustawienia używa wspólnej roli active-state zamiast lokalnego rozjaśnienia");
check(source.includes('.wa3-setting-tile[data-state="on"] .wa3-setting-name, .wa3-setting-tile[data-state="on"] .wa3-setting-value, .wa3-setting-tile[data-active="true"] .wa3-setting-name, .wa3-setting-tile[data-active="true"] .wa3-setting-value { color: inherit; }'), "3.8.5: nazwa i wartość aktywnego ustawienia dziedziczą on-ink");
check(source.includes('.wa3-setting-icon-btn[aria-pressed="true"], .wa3-setting-icon-btn[aria-checked="true"], .wa3-setting-tile[data-state="on"] .wa3-setting-icon-btn, .wa3-setting-tile[data-active="true"] .wa3-setting-icon-btn { background: color-mix(in srgb, currentColor 12%, transparent); color: inherit; }'), "3.8.5: aktywna bańka ikony ustawienia przejmuje currentColor z przezroczystością 12% jak natywny tog");
check(source.includes('.wa3-header-shortcut[data-state="on"], .wa3-header-shortcut[data-state="on"]:hover:not(:disabled) { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); box-shadow: var(--wa3-active-shadow-role); }') && source.includes("--wa3-active-shadow-role: var(--halcyon-on-shadow, none)"), "aktywny skrót nagłówka używa roli active-state wraz z opcjonalnym on-shadow");
check(!/#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(/.test((activeStatusRule || [""])[0] + (activeSettingRule || [""])[0] + (activeSettingHoverRule || [""])[0] + dayActiveCss), "3.8.5: podświetlenie aktywnych kafelków, ustawień i dnia nie używa hardcoded HEX/RGB");
check(source.includes('data-active="${tile.active ? "true" : "false"}"'), "kafelki liczbowe przekazują stan aktywny wyłącznie do atrybutu wizualnego");

// --- 3.8.3: numeric locale date, header row, telemetry tiles and setting labels ---
eq(modelFresh.header.dateText, "20.12.2026", "3.8.3: domyślny mock pl-PL renderuje datę liczbową bez nazwy miesiąca");
const dateRec20 = modelFresh.records.device_date;
function dateWithLocale(locale, language = "pl") { const h = makeHass(); h.language = language; h.locale = Object.assign({ language: "pl-PL", time_format: "24" }, locale); return I.formatNumericDate(dateRec20, h); }
eq(dateWithLocale({ language: "en-US" }, "en"), "12/20/2026", "3.8.3: locale en-US wybiera kolejność miesiąc/dzień/rok");
eq(dateWithLocale({ language: "de-DE" }, "de"), "20.12.2026", "3.8.3: locale de-DE używa kropek i dnia na początku");
eq(dateWithLocale({ language: "en-US", date_format: "DMY" }, "en"), "20/12/2026", "3.8.3: preferencja HA DMY działa niezależnie od locale języka");
eq(dateWithLocale({ language: "en-US", date_format: "MDY" }, "en"), "12/20/2026", "3.8.3: preferencja HA MDY zachowuje kolejność");
eq(dateWithLocale({ language: "en-US", date_format: "YMD" }, "en"), "2026/12/20", "3.8.3: preferencja HA YMD daje rok na początku");
check(/^\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4}$/.test(dateWithLocale({ language: "en-US", date_format: "system" }, "en")), "3.8.3: preferencja HA system używa systemowego formatera liczbowego");
check(!/\p{L}/u.test(dateWithLocale({ language: "pl-PL" }, "pl")) && !/\p{L}/u.test(dateWithLocale({ language: "en-US" }, "en")), "3.8.3: wynik daty nie zawiera nazw miesięcy");
eq(I.formatNumericDate({ exists: true, status: "unavailable", state: "unavailable" }, makeHass()), "Niedostępny", "3.8.3: data unavailable ma czytelny stan");
eq(I.formatNumericDate({ exists: true, status: "ok", state: "2026-02-30", attributes: {} }, makeHass()), "2026-02-30", "3.8.3: nieistniejąca data nie jest korygowana przez Date");
eq(I.formatNumericDate({ exists: false, status: "missing" }, makeHass()), "—", "3.8.3: brak encji daty daje kreskę");
const localeHass = makeHass(); localeHass.locale = { language: "en-US", date_format: "MDY", number_format: "language", time_format: "24" }; localeHass.language = "en";
const localeModel = buildModel(localeHass, I.normalizeConfig(defaultConfig()));
eq(localeModel.header.dateText, "12/20/2026", "3.8.3: buildModel stosuje locale HA do daty");
check(I.WanasAdaptiveV3Card.prototype._relevantSignatureData.call({ _normalized: { raw: {} }, _selectedDay: 0, _todayKey: () => "", _ui: {}, _hass: localeHass }, localeModel).includes('"date_format":"MDY"'), "3.8.3: zmiana locale HA wchodzi do sygnatury renderu");

eq(I.formatDeltaTemperature(22, "pl-PL"), "+22", "3.8.3: dodatnie ΔT ma jawny znak plus");
eq(I.formatDeltaTemperature(6.14, "pl-PL"), "+6,1", "3.8.3: ΔT formatuje dziesiętną część po polsku");
eq(I.formatDeltaTemperature(6.16, "en-US"), "+6.2", "3.8.3: ΔT formatuje część dziesiętną w locale en-US");
eq(I.formatDeltaTemperature(-13, "pl-PL"), "-13", "3.8.3: ujemne ΔT zachowuje znak minus");
eq(I.formatDeltaTemperature(-0.04, "pl-PL"), "0", "3.8.3: zaokrąglony minus zero nie tworzy -0");
eq(I.formatDeltaTemperature(NaN, "pl-PL"), "", "3.8.3: nieliczbowe ΔT nie udaje wartości");
eq(modelFresh.deltaT.available, true, "3.8.3: ΔT dostępne dla poprawnych temperatur");
eq(modelFresh.deltaT.value, 6, "3.8.3: ΔT = 14,5 − 8,5 = +6 °C");
eq(modelFresh.deltaT.temperatures.supply, 14.5, "3.8.3: źródło ΔT supply_temp");
eq(modelFresh.deltaT.temperatures.outdoor, 8.5, "3.8.3: źródło ΔT outdoor_temp");
eq(modelFresh.deltaT.unit, "°C", "3.8.3: jednostka prezentacji ΔT");
const deltaExample = modelWithTemps(-5, 10, 17);
eq(deltaExample.deltaT.value, 22, "3.8.3: przykład −5°C zewnątrz, 17°C nawiew → +22°C (22 K)");
check(deltaExample.heatRecovery.available && deltaExample.heatRecovery.value === 100 && deltaExample.deltaT.value === 22, "3.8.3: sprawność pozostaje ograniczona do 100%, a ΔT niezależnie pokazuje +22°C");
const deltaCooling = modelWithTemps(30, 20, 17);
eq(deltaCooling.deltaT.value, -13, "3.8.3: ΔT może być ujemne, gdy nawiew jest chłodniejszy od zewnętrza");
const deltaFraction = modelWithTemps(10.1, 20, 16.2);
eq(deltaFraction.deltaT.value, 6.1, "3.8.3: ΔT odejmuje dziesiętne bez błędu binarnego");
let deltaEdge = modelWithTemps(10, 20, 15, { set: { [fixtureId("supply_temp")]: "unavailable" } });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-status" && deltaEdge.deltaT.value === null, "3.8.3: unavailable nawiewu ukrywa wartość ΔT");
deltaEdge = modelWithTemps(10, 20, 15, { set: { [fixtureId("outdoor_temp")]: "unknown" } });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-status", "3.8.3: unknown zewnętrznej ukrywa wartość ΔT");
deltaEdge = modelWithTemps(10, 20, 15, { remove: [fixtureId("supply_temp")] });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-missing", "3.8.3: brak encji nawiewu ukrywa wartość ΔT");
check(deltaEdge.deltaT.sourceEntityIds[0] === null && deltaEdge.deltaT.sourceEntityIds[1] === fixtureId("outdoor_temp"), "3.8.4: nieistniejąca encja nawiewu nie jest źródłem akcji More Info ani historii; istniejąca zewnętrzna pozostaje");
deltaEdge = modelWithTemps(10, 20, 15, { set: { [fixtureId("outdoor_temp")]: "abc" } });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-value", "3.8.3: nieliczba ukrywa wartość ΔT");
deltaEdge = modelWithTemps(10, 20, 15, { attrs: { [fixtureId("outdoor_temp")]: { unit_of_measurement: "°F" } } });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-unit", "3.8.3: nieobsługiwana jednostka ukrywa wartość ΔT");
deltaEdge = modelWithTemps(10, 20, 15, { attrs: { [fixtureId("supply_temp")]: { device_class: "power" } } });
check(!deltaEdge.deltaT.available && deltaEdge.deltaT.reason === "temperature-unit", "3.8.3: niewłaściwy device_class ukrywa wartość ΔT");
deltaEdge = buildModel(makeHass({ set: { [fixtureId("outdoor_temp")]: "10", [fixtureId("extract_temp")]: "20", [fixtureId("supply_temp")]: "15", [fixtureId("supply_fan_speed")]: "0", [fixtureId("connection_status")]: "off" } }));
check(deltaEdge.deltaT.available && deltaEdge.deltaT.value === 5 && !deltaEdge.heatRecovery.available, "3.8.3: ΔT pozostaje prostą różnicą temperatur przy zatrzymanym nadmuchu (0=postój), gdy sprawność jest ukryta");
const deltaHtml = I.WanasAdaptiveV3Card.prototype._renderDeltaT({ ...modelFresh, deltaT: { ...modelFresh.deltaT, history: [] } });
check(deltaHtml.includes('class="wa3-telemetry-tile wa3-delta-tile"') && deltaHtml.includes('data-wa3-delta-tile') && deltaHtml.includes('data-state="ok"') && deltaHtml.includes('data-value="6"'), "3.8.3: kafelek ΔT jest kafelkiem telemetrycznym z bieżącą wartością");
check(deltaHtml.includes('<span class="wa3-delta-name">ΔT</span>') && deltaHtml.includes('<span data-wa3-delta-value>+6</span><small aria-hidden="true">°C</small>'), "3.8.3: render ΔT pokazuje nazwę, znak, wartość i °C");
check(deltaHtml.startsWith('<button type="button" class="wa3-telemetry-tile wa3-delta-tile"') && deltaHtml.trimEnd().endsWith("</button>"), "3.8.4: ΔT jest natywnym przyciskiem, nie role=img na artykule");
check(deltaHtml.includes('data-action="more-info" data-entity="' + fixtureId("supply_temp") + '" aria-haspopup="dialog"'), "3.8.4: ΔT używa istniejącej akcji more-info i wskazuje wyłącznie encję temperatury nawiewu");
check(deltaHtml.includes('aria-label="ΔT: +6°C. Nawiew 14,5°C, powietrze zewnętrzne 8,5°C. Różnica temperatur nawiewu i powietrza zewnętrznego. Otwórz szczegóły temperatury nawiewu."'), "3.8.4: aria-label podaje wartość, obie temperatury źródłowe i cel akcji");
check(deltaHtml.includes('title="ΔT = nawiew − zewnętrzna = 14,5°C − 8,5°C = +6°C. Otwórz szczegóły temperatury nawiewu."'), "3.8.4: tooltip pokazuje wzór z rzeczywistymi wartościami nawiewu i powietrza zewnętrznego");
check(deltaHtml.includes('class="wa3-delta-bubble"') && (deltaHtml.includes("wa3-fallback-icon") || deltaHtml.includes("ha-icon")), "3.8.4: ΔT zachowuje ikonę w okrągłej bańce");
check(!deltaHtml.includes('role="img"'), "3.8.4: przycisk ΔT nie deklaruje konkurencyjnej roli img — ma natywną rolę button");
check(!deltaHtml.includes("data-wa3-delta-graph-svg") && deltaHtml.includes("wa3-delta-tile"), "3.8.3: brak historii pokazuje wartość i strukturę kafelka bez fabrykowania wykresu");
const deltaUnavailableHtml = I.WanasAdaptiveV3Card.prototype._renderDeltaT({ ...modelFresh, deltaT: { ...deltaEdge.deltaT, available: false, value: null, temperatures: { supply: null, outdoor: null }, reason: "temperature-status", reasonLabel: "Brak odczytu temperatury", history: [] } });
check(deltaUnavailableHtml.includes('data-state="unavailable"') && deltaUnavailableHtml.includes('data-reason="temperature-status"') && deltaUnavailableHtml.includes('<span data-wa3-delta-value>—</span>') && !deltaUnavailableHtml.includes("<small") && deltaUnavailableHtml.includes("ΔT: brak danych — Brak odczytu temperatury"), "3.8.4: niedostępne ΔT pokazuje — bez jednostki i z powodem");
check(deltaUnavailableHtml.startsWith('<button type="button"') && deltaUnavailableHtml.includes('data-action="more-info"') && deltaUnavailableHtml.includes('data-entity="' + fixtureId("supply_temp") + '"'), "3.8.4: przy znanej encji nawiewu niedostępny pomiar nadal pozwala otworzyć jej szczegóły");
const deltaNoSupplyHtml = I.WanasAdaptiveV3Card.prototype._renderDeltaT({ ...modelFresh, deltaT: { available: false, value: null, unit: "°C", temperatures: { supply: null, outdoor: null }, reason: "temperature-missing", reasonLabel: "Brak danych temperatury", history: [], sourceEntityIds: [null, fixtureId("outdoor_temp")] } });
check(deltaNoSupplyHtml.startsWith('<button type="button"') && deltaNoSupplyHtml.includes(" disabled ") && !deltaNoSupplyHtml.includes('data-action="more-info"') && deltaNoSupplyHtml.includes('aria-label="ΔT: brak danych — Brak danych temperatury"') && !deltaNoSupplyHtml.includes("Otwórz szczegóły"), "3.8.4: brak encji nawiewu wyłącza przycisk ΔT i nie wskazuje żadnej zastępczej encji");
const deltaOutdoorBad = modelWithTemps(10, 20, 15, { set: { [fixtureId("outdoor_temp")]: "unavailable" } });
const deltaOutdoorBadHtml = I.WanasAdaptiveV3Card.prototype._renderDeltaT(deltaOutdoorBad);
check(deltaOutdoorBadHtml.includes('data-state="unavailable"') && deltaOutdoorBadHtml.includes('data-action="more-info" data-entity="' + fixtureId("supply_temp") + '"') && deltaOutdoorBadHtml.includes('<span data-wa3-delta-value>—</span>'), "3.8.4: niedostępna temperatura zewnętrzna ukrywa ΔT, ale nadal można otworzyć szczegóły znanego nawiewu");
const deltaKeyHandler = source.slice(source.indexOf("    _onKeyDown(event) {"), source.indexOf("    async _toggleSwitch(key)", source.indexOf("    _onKeyDown(event) {")));
check(deltaKeyHandler.includes('target.closest(".wa3-delta-tile[data-action=\'more-info\']")') && deltaKeyHandler.includes('event.key === "Enter" || event.key === " " || event.key === "Spacebar"') && deltaKeyHandler.includes("event.preventDefault();") && deltaKeyHandler.includes('if (!event.repeat) this._showMoreInfo(deltaBtn.dataset.entity || "");'), "3.8.4: Enter i Space aktywują dokładnie tę samą akcję more-info co kliknięcie, z blokadą auto-repeat");
check(deltaKeyHandler.indexOf("const deltaBtn") < deltaKeyHandler.indexOf("const dayBtn") && deltaKeyHandler.includes('event.key === "ArrowLeft"'), "3.8.4: obsługa klawiatury ΔT nie przejmuje strzałek nawigacji harmonogramu");

const graphPath = I.buildDeltaGraphPath([3, 4.5, 4.5, 6]);
eq(graphPath.path, "M0.00 33.00 L33.33 18.00 L66.67 18.00 L100.00 3.00", "3.8.3: ścieżka wykresu używa tego samego algorytmu normalizacji co Halcyon SensorCard");
eq(graphPath.area, `${graphPath.path} L100 40 L0 40 Z`, "3.8.3: obszar wykresu domyka ścieżkę do dolnej krawędzi viewBox 100×40");
eq(graphPath.points, 4, "3.8.3: wykres raportuje rzeczywistą liczbę punktów historii");
eq(I.buildDeltaGraphPath([6, 6, 6]).path, "M0.00 20.00 L50.00 20.00 L100.00 20.00", "3.8.3: stała historia jest spokojną linią pośrodku, nie na dolnej krawędzi");
eq(I.buildDeltaGraphPath([6]).path, "", "3.8.3: jeden punkt nie tworzy wykresu liniowego");
eq(I.buildDeltaGraphPath([NaN, Infinity]).points, 0, "3.8.3: punkty nieliczbowe nie są rysowane");
const deltaGraphHtml = I.WanasAdaptiveV3Card.prototype._renderDeltaT({ ...modelFresh, deltaT: { ...modelFresh.deltaT, history: [3, 4.5, 4.5, 6] } });
check(deltaGraphHtml.includes('data-wa3-delta-graph-svg') && deltaGraphHtml.includes('viewBox="0 0 100 40"') && deltaGraphHtml.includes('preserveAspectRatio="none"') && deltaGraphHtml.includes(`d="${graphPath.area}"`) && deltaGraphHtml.includes('vector-effect="non-scaling-stroke"'), "3.8.3: ΔT rysuje istniejącą historię w SVG 100×40 z warstwą obszaru i linią");
const deltaSamplesSupply = I.parseHistorySamples([{ s: "16.0", lu: 1000 }, { s: "17.0", lu: 2000.5 }, { state: "17.5", last_updated: "2026-12-21T13:00:00Z" }, { s: "unavailable", lu: 4000 }]);
eq(deltaSamplesSupply.length, 3, "3.8.3: parser historii obsługuje s/lu oraz state/last_updated i pomija stany nieliczbowe");
eq(deltaSamplesSupply[0].t, 1000000, "3.8.3: lu w sekundach jest zamieniane na milisekundy");
eq(deltaSamplesSupply[1].t, 2000500, "3.8.3: ułamkowe znaczniki lu zachowują kolejność");
eq(deltaSamplesSupply[2].t, Date.parse("2026-12-21T13:00:00Z"), "3.8.3: znacznik ISO jest parsowany");
const histIdS = "sensor.test_supply_delta"; const histIdO = "sensor.test_outdoor_delta";
const histData = { [histIdS]: [{ s: "16.0", lu: 1000 }, { s: "17.0", lu: 2000 }, { s: "17.5", lu: 4000 }, { s: "17.5", lu: 4500 }], [histIdO]: [{ s: "12.0", lu: 500 }, { s: "10.0", lu: 1000 }, { s: "12.0", lu: 3000 }] };
deepEq(I.buildDeltaHistory(histData, histIdS, histIdO), [6, 7, 5, 5.5], "3.8.3: ΔT historii łączy obserwacje po czasie i pomija powtarzalną wartość bez interpolacji");
const oneDelta = I.buildDeltaHistory({ [histIdS]: [{ s: "16.0", lu: 1000 }], [histIdO]: [{ s: "12.0", lu: 500 }, { s: "10.0", lu: 1000 }] }, histIdS, histIdO);
deepEq(oneDelta, [6], "3.8.3: pojedyncza zmiana po wspólnym starcie daje tylko jeden rzeczywisty punkt");
eq(I.buildDeltaGraphPath(oneDelta).path, "", "3.8.3: jeden rzeczywisty punkt historii nie tworzy wykresu");
deepEq(I.buildDeltaHistory({ [histIdS]: histData[histIdS] }, histIdS, histIdO), [], "3.8.3: brak historii jednej encji nie tworzy wykresu");
deepEq(I.buildDeltaHistory({ [histIdS]: [{ s: "bad" }], [histIdO]: [{ s: "10", lu: "not-a-time" }] }, histIdS, histIdO), [], "3.8.3: uszkodzona historia nie tworzy punktów");
const labelModel = buildModel(makeHass());
const labels = Object.fromEntries(labelModel.settings.map((tile) => [tile.key, tile.label]));
eq(labels.speed1_airflow, "Bieg 1", "3.8.3: widoczna etykieta speed1_airflow to Bieg 1");
eq(labels.speed2_airflow, "Bieg 2", "3.8.3: widoczna etykieta speed2_airflow to Bieg 2");
eq(labels.speed3_airflow, "Bieg 3", "3.8.3: widoczna etykieta speed3_airflow to Bieg 3");
for (const [key, fallback] of [["speed1_airflow", "przeplyw_biegu_1"], ["speed2_airflow", "przeplyw_biegu_2"], ["speed3_airflow", "przeplyw_biegu_3"]]) {
  const tile = labelModel.settings.find((t) => t.key === key);
  eq(tile.entityId, `number.homelab_wanas_355v_xf_${fallback}`, `3.8.3: ${key} zachowuje entity_id`);
  eq(tile.type, "number", `3.8.3: ${key} pozostaje ustawieniem liczbowym`);
}
eq(I.ENTITY_META.speed1_airflow.label, "Przepływ biegu 1", "3.8.3: techniczna nazwa rejestru/encji w ENTITY_META pozostaje nietknięta");
const settingsHtml383 = I.WanasAdaptiveV3Card.prototype._renderSettings.call({ _ui: { busy: false, settingsOpen: true }, _sectionSwitch: () => "" }, labelModel, false);
for (const n of [1, 2, 3]) {
  includes(settingsHtml383, `data-wa3-setting="speed${n}_airflow" data-setting-type="number"`, `3.8.3: kafelek Bieg ${n} zachowuje akcję i identyfikator konfiguracji`);
  includes(settingsHtml383, `><span class="wa3-setting-name">Bieg ${n}</span>`, `3.8.3: HTML Ustawień prezentuje wyłącznie nową nazwę Bieg ${n}`);
}
check(!settingsHtml383.includes("Przepływ biegu"), "3.8.3: sekcja Ustawień nie pokazuje już starych etykiet Przepływ biegu");

// --- 3.8.5: pastylki Ustawienia/Harmonogram i pojedynczy stan sekcji ---
check(Array.isArray(I.HEADER_NAV_PILLS) && I.HEADER_NAV_PILLS.length === 2, "3.8.5: karta definiuje dwie pastylki nawigacyjne Harmonogram i Ustawienia");
check(I.HEADER_NAV_PILLS[0].section === "schedule" && I.HEADER_NAV_PILLS[0].label === "Harmonogram" && I.HEADER_NAV_PILLS[0].icon.includes("calendar"), "3.8.5: pastylka Harmonogram jest pierwsza i ma ikonę kalendarza");
check(I.HEADER_NAV_PILLS[1].section === "settings" && I.HEADER_NAV_PILLS[1].label === "Ustawienia" && I.HEADER_NAV_PILLS[1].icon.includes("cog"), "3.8.5: pastylka Ustawienia jest skrajnie po prawej i ma ikonę koła zębatego");
const navHtml0 = I.WanasAdaptiveV3Card.prototype._renderHeaderActions.call({ _ui: { activeSection: null } }, modelFresh, true);
check(navHtml0.includes('<div class="wa3-header-actions" data-wa3-header-actions>') && (navHtml0.match(/class="wa3-header-shortcut"/g) || []).length === 4, "3.8.5: nagłówek renderuje cztery pastylki w jednej grupie akcji");
check(navHtml0.indexOf('data-wa3-header-nav="schedule"') < navHtml0.indexOf('data-wa3-header-nav="settings"') && navHtml0.indexOf('data-wa3-header-nav="schedule"') > navHtml0.lastIndexOf('data-wa3-header-shortcut'), "3.8.5: kolejność pastylek to Chłodzenie, Kominek, Harmonogram, Ustawienia");
check((navHtml0.match(/data-wa3-header-shortcut=/g) || []).length === 2 && (navHtml0.match(/data-wa3-header-nav=/g) || []).length === 2, "3.8.5: dwie istniejące pastylki funkcji i dwie nowe pastylki sekcji");
check(navHtml0.includes('data-action="toggle-section" data-section="settings" data-wa3-header-nav="settings" data-state="off"') && navHtml0.includes('data-action="toggle-section" data-section="schedule" data-wa3-header-nav="schedule" data-state="off"'), "3.8.5: pastylki sekcji startują nieaktywne i używają wspólnej akcji toggle-section");
check(navHtml0.includes('data-wa3-header-nav="settings" data-state="off" data-focus="header-nav-settings" aria-pressed="false" aria-label="Ustawienia"') && navHtml0.includes('data-wa3-header-nav="schedule" data-state="off" data-focus="header-nav-schedule" aria-pressed="false" aria-label="Harmonogram"'), "3.8.5: pastylki sekcji mają aria-pressed i etykiety dostępności");
const navHtmlSettings = I.WanasAdaptiveV3Card.prototype._renderHeaderActions.call({ _ui: { activeSection: "settings" } }, modelFresh, true);
check(navHtmlSettings.includes('data-wa3-header-nav="settings" data-state="on"') && navHtmlSettings.includes('data-wa3-header-nav="settings" data-state="on" data-focus="header-nav-settings" aria-pressed="true"'), "3.8.5: aktywna pastylka Ustawienia używa data-state=on i aria-pressed=true");
check(navHtmlSettings.includes('data-wa3-header-nav="schedule" data-state="off"'), "3.8.5: pastylka Harmonogram pozostaje off, gdy otwarte są Ustawienia");
const navHtmlSchedule = I.WanasAdaptiveV3Card.prototype._renderHeaderActions.call({ _ui: { activeSection: "schedule" } }, modelFresh, true);
check(navHtmlSchedule.includes('data-wa3-header-nav="schedule" data-state="on"') && navHtmlSchedule.includes('data-wa3-header-nav="settings" data-state="off"'), "3.8.5: aktywna pastylka Harmonogram używa data-state=on, a Ustawienia off");
const navModelNoSettings = buildModel(makeHass(), { type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "Test", sections: { settings: false } });
const navHtmlNoSettings = I.WanasAdaptiveV3Card.prototype._renderHeaderActions.call({ _ui: { activeSection: null } }, navModelNoSettings, true);
check(navHtmlNoSettings.includes('data-wa3-header-nav="schedule"') && !navHtmlNoSettings.includes('data-wa3-header-nav="settings"'), "3.8.5: sections.settings=false ukrywa pastylkę Ustawienia bez zmiany schematu");
check(navModelNoSettings.sections.settings === false && navModelNoSettings.sections.schedule === true, "3.8.5: konfiguracja sekcji pozostaje zgodna z wersją 3.8.5");

const scheduleSectionHtml = I.WanasAdaptiveV3Card.prototype._renderScheduleSection.call({ _selectedDay: 1, _todayKey: () => 1, _ui: { busy: false, scheduleError: "" } }, modelFresh, true);
const settingsSectionHtml = I.WanasAdaptiveV3Card.prototype._renderSettings.call({ _ui: { busy: false } }, modelFresh, true);
check(scheduleSectionHtml.startsWith('<section class="wa3-section" data-wa3-schedule-section><div class="wa3-section-head">') && scheduleSectionHtml.includes('<span class="wa3-section-title">Harmonogram tygodniowy</span>') && scheduleSectionHtml.includes('wa3-sec-ico') && I.WanasAdaptiveV3Card.prototype._renderScheduleSection.toString().includes('icoWrap("mdi:calendar-month", "", "wa3-sec-ico")') && !scheduleSectionHtml.includes("data-wa3-section-switch") && !scheduleSectionHtml.includes("wa3-section-collapsed"), "3.8.5: sekcja Harmonogram ma na początku nagłówek z ikoną kalendarza i tytułem, bez przełącznika");
check(settingsSectionHtml.startsWith('<section class="wa3-section" data-wa3-settings-section><div class="wa3-section-head">') && settingsSectionHtml.includes('<span class="wa3-section-title">Ustawienia</span>') && settingsSectionHtml.includes('wa3-sec-ico') && I.WanasAdaptiveV3Card.prototype._renderSettings.toString().includes('icoWrap("mdi:cog-outline", "", "wa3-sec-ico")') && !settingsSectionHtml.includes("data-wa3-section-switch") && !settingsSectionHtml.includes("wa3-section-collapsed"), "3.8.5: sekcja Ustawienia ma na początku nagłówek z ikoną koła zębatego i tytułem, bez przełącznika");
check(scheduleSectionHtml.indexOf('wa3-section-head') < scheduleSectionHtml.indexOf('wa3-section-body') && settingsSectionHtml.indexOf('wa3-section-head') < settingsSectionHtml.indexOf('wa3-section-body'), "3.8.5: nagłówki sekcji znajdują się nad ich zawartością");
check(source.includes(".wa3-section[data-wa3-schedule-section] > .wa3-section-head, .wa3-section[data-wa3-settings-section] > .wa3-section-head { padding-top: 0; margin: calc(16px * var(--halcyon-gap, 1)) 0; }") && source.includes(".wa3-section[data-wa3-schedule-section] > .wa3-section-body, .wa3-section[data-wa3-settings-section] > .wa3-section-body { padding-top: 0; }"), "3.8.5: margines nagłówków sekcji pochodzi z roli gap (16 px w Modern/HA)" );
check(scheduleSectionHtml.includes('data-wa3-schedule-board') && scheduleSectionHtml.includes('class="wa3-day') && scheduleSectionHtml.includes('data-wa3-schedule-table'), "3.8.5: sekcja Harmonogram zachowuje pełną dotychczasową treść");
check(settingsSectionHtml.includes('data-wa3-settings-grid') && (settingsSectionHtml.match(/data-wa3-setting=/g) || []).length >= 10, "3.8.5: sekcja Ustawienia zachowuje pełną dotychczasową treść");

const protoCard = I.WanasAdaptiveV3Card.prototype;
const htmlUi = { activeSection: null, extraSensorsOpen: true, busy: false, scheduleError: "", feedback: null };
const htmlCard = Object.create(protoCard); htmlCard._ui = htmlUi;
const htmlClosed = htmlCard._renderHtml(modelFresh);
check(!htmlClosed.includes("data-wa3-settings-section") && !htmlClosed.includes("data-wa3-schedule-section"), "3.8.5: przy braku aktywnej pastylki obie sekcje są ukryte");
htmlUi.activeSection = "settings";
const htmlSettingsOnly = htmlCard._renderHtml(modelFresh);
check(htmlSettingsOnly.includes("data-wa3-settings-section") && !htmlSettingsOnly.includes("data-wa3-schedule-section"), "3.8.5: otwarta pastylka Ustawienia renderuje wyłącznie sekcję Ustawienia");
htmlUi.activeSection = "schedule";
const htmlScheduleOnly = htmlCard._renderHtml(modelFresh);
check(htmlScheduleOnly.includes("data-wa3-schedule-section") && !htmlSettingsOnly.includes("data-wa3-schedule-section") && !htmlScheduleOnly.includes("data-wa3-settings-section"), "3.8.5: otwarta pastylka Harmonogram renderuje wyłącznie sekcję Harmonogram");
check(htmlSettingsOnly.includes('<div class="wa3-section-head">') && htmlSettingsOnly.includes('<span class="wa3-section-title">Ustawienia</span>') && !htmlSettingsOnly.includes('class="wa3-section-title">Harmonogram tygodniowy<'), "3.8.5: otwarta sekcja Ustawienia zawiera wyłącznie swój nagłówek z ikoną i tytułem");
check(htmlScheduleOnly.includes('<div class="wa3-section-head">') && htmlScheduleOnly.includes('<span class="wa3-section-title">Harmonogram tygodniowy</span>') && !htmlScheduleOnly.includes('class="wa3-section-title">Ustawienia<'), "3.8.5: otwarta sekcja Harmonogram zawiera wyłącznie swój nagłówek z ikoną i tytułem");
check(!htmlClosed.includes('class="wa3-section-title">Ustawienia<') && !htmlClosed.includes('class="wa3-section-title">Harmonogram tygodniowy<'), "3.8.5: przy zamkniętych sekcjach ich nagłówki są ukryte");
check(htmlScheduleOnly.includes('data-wa3-header-nav="schedule"') && htmlScheduleOnly.includes('data-wa3-header-nav="schedule" data-state="on"'), "3.8.5: HTML karty podświetla pastylkę zgodnie z widoczną sekcją");

const toggleUi = { activeSection: null }; const toggleWrites = []; const toggleRenders = [];
const toggleFake = { _ui: toggleUi, _model: { sections: { settings: true, schedule: true } }, _writePref: (name, value) => toggleWrites.push([name, value]), _render: (force) => toggleRenders.push(force) };
protoCard._toggleSection.call(toggleFake, "settings"); eq(toggleUi.activeSection, "settings", "3.8.5: kliknięcie nieaktywnej pastylki Ustawienia otwiera Ustawienia");
protoCard._toggleSection.call(toggleFake, "schedule"); eq(toggleUi.activeSection, "schedule", "3.8.5: kliknięcie Harmonogramu zamyka Ustawienia i otwiera Harmonogram");
protoCard._toggleSection.call(toggleFake, "settings"); eq(toggleUi.activeSection, "settings", "3.8.5: kliknięcie Ustawień zamyka Harmonogram i otwiera Ustawienia");
protoCard._toggleSection.call(toggleFake, "settings"); eq(toggleUi.activeSection, null, "3.8.5: ponowne kliknięcie aktywnej pastylki zamyka sekcję");
protoCard._toggleSection.call(toggleFake, "unknown"); eq(toggleUi.activeSection, null, "3.8.5: nieznana sekcja jest ignorowana");
check(toggleWrites.every(([name]) => name === "activeSection") && toggleRenders.length === 4 && toggleRenders.every((f) => f === true), "3.8.5: toggle-section zapisuje pojedynczy stan i wymusza render");
const disabledFake = { _ui: { activeSection: null }, _model: { sections: { settings: false, schedule: true } }, _writePref() { throw new Error("nie powinno zapisywać"); }, _render() { throw new Error("nie powinno renderować"); } };
protoCard._toggleSection.call(disabledFake, "settings"); eq(disabledFake._ui.activeSection, null, "3.8.5: wyłączona konfiguracyjnie sekcja nie otwiera się przez toggle-section");
const sigWithSection = protoCard._relevantSignatureData.call({ _normalized: { raw: {} }, _selectedDay: 0, _todayKey: () => "", _ui: { activeSection: "settings", extraSensorsOpen: true, busy: false, scheduleError: "", feedback: null, deviceKey: "d" }, _hass: makeHass() }, modelFresh);
check(sigWithSection.includes('"activeSection":"settings"'), "3.8.5: sygnatura renderu zawiera pojedynczy aktywny stan sekcji");
const oldLocalStorage = ctx.window.localStorage;
ctx.window.localStorage = { getItem: (key) => key.includes("_activeSection") ? "schedule" : null };
const uiReadFake = { _ui: { deviceKey: null, activeSection: "settings", extraSensorsOpen: true }, _prefsKey: protoCard._prefsKey };
protoCard._ensureUiState.call(uiReadFake, modelFresh);
eq(uiReadFake._ui.activeSection, "schedule", "3.8.5: _ensureUiState odczytuje zapisany pojedynczy stan aktywnej sekcji");
ctx.window.localStorage = { getItem: () => "nieznana" };
protoCard._ensureUiState.call(uiReadFake, Object.assign({}, modelFresh, { target: { deviceRegistryId: "other" } }));
eq(uiReadFake._ui.activeSection, null, "3.8.5: nieznana wartość zapisanej sekcji wraca bezpiecznie do zamkniętego stanu");
if (oldLocalStorage === undefined) delete ctx.window.localStorage; else ctx.window.localStorage = oldLocalStorage;
check(!protoCard._renderSettings.toString().includes("_sectionSwitch") && !protoCard._renderScheduleSection.toString().includes("_sectionSwitch"), "3.8.5: renderery Ustawień i Harmonogramu nie korzystają już z przełączników sekcji");
check(source.includes('if (sections.schedule && this._ui.activeSection === "schedule") parts.push(this._renderScheduleSection(model, writable));') && source.includes('if (sections.settings && this._ui.activeSection === "settings") parts.push(this._renderSettings(model, writable));'), "3.8.5: render główny pokazuje maksymalnie jedną aktywną sekcję na podstawie activeSection");
check(source.includes('data-action="toggle-section"') && source.includes("_toggleSection(section)") && source.includes('this._writePref("activeSection", next || "")'), "3.8.5: pastylki sekcji obsługiwane są przez pojedynczy mechanizm toggle-section");
check(source.includes(".wa3-header-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; flex: 0 1 auto; margin-left: auto; min-width: 0; max-width: 100%; }"), "3.8.5: grupa pastylek zachowuje odstęp 8 px i responsywnie zawija się bez overflow");

async function run383AsyncChecks() {
  const proto = I.WanasAdaptiveV3Card.prototype;
  const calls = []; const renders = [];
  const fake = {
    _connected: true, _telemetryHistory: null, _hass: { connected: true, callWS(message) { calls.push(JSON.parse(JSON.stringify(message))); return Promise.resolve(histData); } },
    _render(force) { renders.push(force); },
  };
  const deltaModel = { deltaT: { available: true, value: 5.5, sourceEntityIds: [histIdS, histIdO] } };
  const before = Date.now();
  proto._syncTelemetryHistory.call(fake, deltaModel);
  eq(calls.length, 1, "3.8.3: loader historii wykonuje jedno odczytowe wywołanie WS dla obu encji");
  eq(calls[0].type, "history/history_during_period", "3.8.3: loader używa natywnego odczytu historii HA");
  deepEq(calls[0].entity_ids, [histIdS, histIdO], "3.8.3: zapytanie historii zawiera dokładnie dwie istniejące encje temperatury");
  eq(calls[0].minimal_response, true, "3.8.3: historia jest pobierana w trybie minimal_response");
  eq(calls[0].no_attributes, true, "3.8.3: historia nie pobiera zbędnych atrybutów");
  const startMs = Date.parse(calls[0].start_time);
  check(Number.isFinite(startMs) && Math.abs((before - 24 * 3600 * 1000) - startMs) < 10000, "3.8.3: okno historii to 24 h od bieżącego czasu HA");
  await new Promise((resolve) => setImmediate(resolve));
  deepEq(fake._telemetryHistory.points, [6, 7, 5, 5.5], "3.8.3: odpowiedź historii zasila punkty ΔT");
  eq(renders.length, 1, "3.8.3: po odczycie historii karta wykonuje jeden render różnicowy");
  eq(renders[0], true, "3.8.3: aktualizacja wykresu jest wymuszonym patchem istniejącego DOM");
  deepEq(proto._deltaHistorySeries.call(fake, deltaModel), [6, 7, 5, 5.5], "3.8.3: bieżąca wartość równa ostatniej próbce nie duplikuje punktu");
  deepEq(proto._deltaHistorySeries.call(fake, { deltaT: { ...deltaModel.deltaT, value: 6.5 } }), [6, 7, 5, 5.5, 6.5], "3.8.3: nowa bieżąca wartość jest dołączana do wykresu bez zapisu historii");
  proto._syncTelemetryHistory.call(fake, deltaModel);
  eq(calls.length, 1, "3.8.3: kolejne aktualizacje hass w oknie 5 minut nie powtarzają odczytu historii");
  fake._telemetryHistory.at = Date.now() - I.TELEMETRY_HISTORY_REFRESH_MS - 1;
  proto._syncTelemetryHistory.call(fake, deltaModel);
  eq(calls.length, 2, "3.8.3: po oknie odświeżenia historia jest czytana ponownie bez timerów");
  await new Promise((resolve) => setImmediate(resolve));
  eq(renders.length, 2, "3.8.3: odświeżenie historii wykonuje jeden kolejny patch");
  for (const flag of [false, undefined]) {
    let touched = 0;
    proto._syncTelemetryHistory.call({ _connected: true, _telemetryHistory: null, _hass: { connected: flag, callWS() { touched += 1; return Promise.resolve({}); } }, _render() {} }, deltaModel);
    eq(touched, 0, `3.8.3: przy hass.connected=${String(flag)} karta nie próbuje czytać historii`);
  }
  let failedRenders = 0;
  const failing = { _connected: true, _telemetryHistory: null, _hass: { connected: true, callWS() { return Promise.reject(new Error("mock read failure")); } }, _render() { failedRenders += 1; } };
  proto._syncTelemetryHistory.call(failing, deltaModel);
  await new Promise((resolve) => setImmediate(resolve));
  check(failing._telemetryHistory.loading === false && failing._telemetryHistory.points.length === 0 && failedRenders === 0, "3.8.3: błąd odczytu historii pozostawia bieżącą wartość, pusty wykres i nie zgłasza błędu JS");
}

// --- 3.8.9: mapowanie z rzeczywistego display registry HA -----------------------
const meta389 = Object.values(I.ENTITY_META);
check(meta389.length === 69 && meta389.every((meta) => {
  const keys = Object.keys(meta).sort().join(",");
  return !("fallbackId" in meta) && !("entityId" in meta) && ["group,label", "group,label,optional", "group,label,legacyKey,optional"].includes(keys);
}), "3.8.9: ENTITY_META zawiera wyłącznie metadane prezentacyjne ról, bez identyfikatorów encji");
for (const token of ["DEVICE_PREFIX", "fallbackId", "fallbackUsed", "Mapowanie zastępcze", "summary.fallback", "unique_id"]) {
  check(!source.includes(token), `3.8.9: brak odwołania ${token} w źródle/dystrybucji karty`);
}
check(source.includes("entry.platform !== DOMAIN || entry.device_id !== effectiveDeviceId") && source.includes("const key = entry.translation_key"), "3.8.9: resolver dopasowuje platform, device_id i translation_key z hass.entities");

const modelA389 = buildModel(makeHass());
eq(modelA389.target.mapping.registry, 69, "3.8.9/A: wszystkie 69 ról zmapowane przez rzeczywisty rejestr");
eq(modelA389.target.mapping.missing, 0, "3.8.9/A: 0 brakujących mapowań");
eq(modelA389.diagnostics.mapping.missing, 0, "3.8.9/A: diagnostyka raportuje 0 brakujących mapowań");
check(modelA389.diagnostics.entities.every((item) => item.mappingSource === "registry"), "3.8.9/A: każda rola ma źródło registry");
check(modelA389.diagnostics.entities.every((item) => !item.missingFallback && modelA389.target.entityMap[item.key] === fixtureId(item.key)), "3.8.9/A: rzeczywiste entity_id pochodzą wyłącznie z rejestru");
check(Object.values(modelA389.records).every((record) => record.exists && record.entityId), "3.8.9/A: wszystkie 69 rekordów odczytano pod identyfikatorami z rejestru");
const htmlA389 = diagProto._renderDiagnostics.call({ _ui: {} }, modelA389);
check(htmlA389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Mapowanie z rejestru HA</span><span class="wa3-diag-value" data-wa3-diag-value>69</span>') && htmlA389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Brakujące mapowania</span><span class="wa3-diag-value" data-wa3-diag-value>0</span>'), "3.8.9/A: diagnostyka pokazuje 69 z rejestru i 0 brakujących mapowań");
check(!/Mapowanie zastępcze/i.test(htmlA389) && !htmlA389.includes('data-wa3-diag-row="fallback"') && !htmlA389.includes('data-wa3-diag-row="fallback-note"'), "3.8.9/A: brak wiersza i komunikatu mapowania zastępczego");

// B. wszystkie encje mają niestandardowe entity_id; karta używa wyłącznie ID z rejestru.
const customIds389 = {};
for (const key of Object.keys(I.ENTITY_META)) customIds389[key] = `${fixtureId(key).split(".")[0]}.x_custom_${key}`;
function renamedHass389(baseHass, idByKey) {
  const states = {}; const entities = {};
  for (const key of Object.keys(I.ENTITY_META)) {
    const oldId = fixtureId(key); const nextId = idByKey[key];
    if (baseHass.states[oldId]) { states[nextId] = clone(baseHass.states[oldId]); states[nextId].entity_id = nextId; }
    if (baseHass.entities[oldId]) entities[nextId] = Object.assign(clone(baseHass.entities[oldId]), { entity_id: nextId });
  }
  return Object.assign({}, baseHass, { states, entities, devices: clone(baseHass.devices) });
}
const hassB389 = renamedHass389(makeHass(), customIds389);
check(!Object.keys(hassB389.states).some((id) => Object.values(I.ENTITY_META).some((_, index) => id === fixtureId(Object.keys(I.ENTITY_META)[index]))) && Object.keys(hassB389.states).length === 69, "3.8.9/B: scenariusz używa wyłącznie nowych identyfikatorów stanów");
const modelB389 = buildModel(hassB389);
check(Object.keys(I.ENTITY_META).every((key) => modelB389.target.entityMap[key] === customIds389[key]), "3.8.9/B: wszystkie role wskazują niestandardowe entity_id z rejestru");
eq(modelB389.target.mapping.registry, 69, "3.8.9/B: mapowanie z rejestru nadal obejmuje 69 ról");
eq(modelB389.diagnostics.summary.requiredReadable, 57, "3.8.9/B: odczyty działają pod niestandardowymi ID");
eq(modelB389.diagnostics.summary.optional, 12, "3.8.9/B: opcjonalne encje zachowują klasyfikację OPTIONAL");
eq(modelB389.diagnostics.summary.stale, 0, "3.8.9/B: heartbeat przy niestandardowych ID nie generuje STALE");
eq(modelB389.functionTiles[0].entityId, customIds389.filter_wear_status, "3.8.9/B: kafelek funkcji używa ID z rejestru");
eq(modelB389.settings.find((item) => item.key === "cooler_mode").entityId, customIds389.cooler_mode, "3.8.9/B: ustawienia używają ID z rejestru");
eq(modelB389.header.timeEntity, customIds389.device_time, "3.8.9/B: czas urządzenia używa ID z rejestru");
eq(modelB389.schedule.entityId, customIds389.weekly_schedule, "3.8.9/B: harmonogram używa ID z rejestru");
const htmlB389 = diagProto._renderDiagnostics.call({ _ui: {} }, modelB389);
check(htmlB389.includes(`unknown · ${customIds389.extsen_th_humidity_livingroom}`) && !htmlB389.includes(fixtureId("extsen_th_humidity_livingroom")), "3.8.9/B: diagnostyka prezentuje wyłącznie niestandardowe ID");

// C. Brak wpisu w rejestrze mimo istniejącego stanu pod dawnym ID → MISSING, bez fallbacku.
const hassC389 = makeHass({ omitRegistryKeys: ["outdoor_temp"] });
check(!!hassC389.states[fixtureId("outdoor_temp")], "3.8.9/C: stan pod historycznym ID celowo pozostaje w hass.states");
const modelC389 = buildModel(hassC389);
eq(modelC389.target.entityMap.outdoor_temp, undefined, "3.8.9/C: brak wpisu nie tworzy mapowania z hass.states");
eq(modelC389.target.mapping.registry, 68, "3.8.9/C: 68 pozostałych ról pochodzi z rejestru");
eq(modelC389.target.mapping.missing, 1, "3.8.9/C: brak wpisu jest jednym brakującym mapowaniem");
const entityC389 = modelC389.diagnostics.entities.find((item) => item.key === "outdoor_temp");
check(!!entityC389 && entityC389.status === "MISSING" && entityC389.mappingSource === "unmapped" && entityC389.entityId === null && entityC389.reason.includes("brak mapowania"), "3.8.9/C: rola bez wpisu rejestru ma status MISSING i źródło unmapped");
check(modelC389.diagnostics.missing.some((item) => item.key === "outdoor_temp") && modelC389.diagnostics.summary.missing === 1 && modelC389.diagnostics.summary.mappingMissing === 1, "3.8.9/C: diagnostyka rozdziela brakujące mapowanie od pozostałych statusów");
check(modelC389.diagram.outdoor.entityId === null && modelC389.diagram.outdoor.unavailable === true, "3.8.9/C: diagram nie korzysta ze stanu pod historycznym ID");
const htmlC389 = diagProto._renderDiagnostics.call({ _ui: {} }, modelC389);
check(htmlC389.includes('data-wa3-diag-row="missing-outdoor_temp" data-tone="warn"') && htmlC389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Brakujące mapowania</span><span class="wa3-diag-value" data-wa3-diag-value>1</span>'), "3.8.9/C: panel pokazuje MISSING i licznik brakujących mapowań");
check(!/Mapowanie zastępcze/i.test(htmlC389), "3.8.9/C: przy braku wpisu nie pojawia się mapowanie zastępcze");

// D. Izolacja platformy, translation_key, device_id oraz dwóch urządzeń WANAS.
for (const [label, opts] of [
  ["platforma inna niż wanas", { platformByKey: { outdoor_temp: "inna_integracja" } }],
  ["inny translation_key", { translationByKey: { outdoor_temp: "inny_klucz" } }],
  ["wpis przypisany do innego device_id", { registryDeviceId: { outdoor_temp: "dev-inny" } }],
]) {
  const isolatedHass = makeHass(opts);
  const isolatedModel = buildModel(isolatedHass);
  check(isolatedModel.target.entityMap.outdoor_temp === undefined && isolatedModel.target.mapping.registry === 68 && isolatedModel.target.mapping.missing === 1, `3.8.9/D: ${label} nie jest mapowana`);
  check(isolatedModel.diagnostics.entities.find((item) => item.key === "outdoor_temp").status === "MISSING", `3.8.9/D: ${label} daje MISSING mimo istniejącego stanu`);
  check(!!isolatedModel.target.entityMap.supply_temp, `3.8.9/D: ${label} nie zakłóca pozostałych ról`);
}
const otherWanasDevice389 = { "dev-other": { id: "dev-other", identifiers: [["wanas", "other-integration-id"]], name: "Drugi WANAS" } };
const hassMulti389 = makeHass({ extraDevices: otherWanasDevice389 });
const targetMultiAuto389 = I.resolveTarget(hassMulti389, I.normalizeConfig(defaultConfig()).effective);
check(targetMultiAuto389.error.includes("wiele urządzeń") && Object.keys(targetMultiAuto389.entityMap).length === 0 && targetMultiAuto389.mapping.missing === 69, "3.8.9/D: dwa urządzenia WANAS bez jawnego wyboru nie mapują żadnej encji");
eq(I.resolveTarget(hassMulti389, I.normalizeConfig(defaultConfig({ device: "dev-wanas-1" })).effective).mapping.registry, 69, "3.8.9/D: jawne wskazanie pierwszego urządzenia mapuje jego 69 encji");
const targetMultiOther389 = I.resolveTarget(hassMulti389, I.normalizeConfig(defaultConfig({ device: "dev-other" })).effective);
check(targetMultiOther389.error === "" && Object.keys(targetMultiOther389.entityMap).length === 0 && targetMultiOther389.mapping.missing === 69 && targetMultiOther389.serviceDeviceId === "dev-other", "3.8.9/D: drugie urządzenie bez encji nie dziedziczy encji pierwszego");
const otherOutdoor389 = "sensor.other_unit_outdoor";
const hassOther389 = makeHass({ extraDevices: otherWanasDevice389, extraEntities: { [otherOutdoor389]: { entity_id: otherOutdoor389, device_id: "dev-other", platform: "wanas", translation_key: "outdoor_temp" } } });
hassOther389.states[otherOutdoor389] = { entity_id: otherOutdoor389, state: "-3.3", attributes: { unit_of_measurement: "°C", friendly_name: "Temperatura drugiego urządzenia" }, last_updated: new Date().toISOString(), last_changed: new Date().toISOString() };
const modelOther389 = buildModel(hassOther389, I.normalizeConfig(defaultConfig({ device: "dev-other" })).effective);
eq(modelOther389.target.entityMap.outdoor_temp, otherOutdoor389, "3.8.9/D: wybrane drugie urządzenie mapuje własną encję");
eq(modelOther389.target.entityMap.supply_temp, undefined, "3.8.9/D: drugie urządzenie nie otrzymuje encji pierwszego");
eq(modelOther389.records.outdoor_temp.state, "-3.3", "3.8.9/D: odczyt pochodzi z encji wybranego urządzenia");
eq(modelOther389.target.mapping.registry, 1, "3.8.9/D: rejestr drugiego urządzenia dostarczył jedną rolę");
eq(modelOther389.target.mapping.missing, 68, "3.8.9/D: pozostałe role drugiego urządzenia są niezmapowane");
eq(modelOther389.target.serviceDeviceId, "dev-other", "3.8.9/D: usługa harmonogramu celuje w wybrane urządzenie");

// E. Jawne nadpisania YAML mają pierwszeństwo, obsługują null, legacy i brakujące encje.
const hassE389 = makeHass();
for (const [newId, sourceKey, value] of [
  ["sensor.yaml_outdoor", "outdoor_temp", "12.3"],
  ["sensor.yaml_supply", "supply_temp", "21.4"],
  ["sensor.yaml_legacy_humidity", "extsen_th_humidity_livingroom", "47"],
]) {
  hassE389.states[newId] = clone(hassE389.states[fixtureId(sourceKey)]);
  hassE389.states[newId].entity_id = newId;
  hassE389.states[newId].state = value;
}
const yamlOverrides389 = {
  outdoor_temp: "sensor.yaml_outdoor",
  supply_temp: "sensor.yaml_supply",
  ghe: null,
  ext_humidity_livingroom: "sensor.yaml_legacy_humidity",
  manual_fan_speed: "number.yaml_missing",
  extsen_th_temp_livingroom: null,
};
const cfgE389 = I.normalizeConfig(Object.assign(defaultConfig(), { entities: yamlOverrides389 }));
check(cfgE389.ok, "3.8.9/E: konfiguracja YAML z nadpisaniami pozostaje poprawna");
const targetE389 = I.resolveTarget(hassE389, cfgE389.effective);
eq(targetE389.entityMap.outdoor_temp, "sensor.yaml_outdoor", "3.8.9/E: jawne nadpisanie ma pierwszeństwo przed rejestrem");
eq(targetE389.entityMap.extsen_th_humidity_livingroom, "sensor.yaml_legacy_humidity", "3.8.9/E: klucz legacy nadpisuje właściwą rolę");
eq(targetE389.entityMap.ghe, null, "3.8.9/E: null wyłącza rolę wymaganą");
eq(targetE389.entityMap.extsen_th_temp_livingroom, null, "3.8.9/E: null wyłącza rolę opcjonalną");
deepEq(targetE389.mapping, { registry: 63, overrides: 4, disabled: 2, missing: 0, total: 69 }, "3.8.9/E: liczniki rozdzielają rejestr, nadpisania, null i brak mapowań");
const modelE389 = buildModel(hassE389, cfgE389.effective);
eq(modelE389.records.outdoor_temp.state, "12.3", "3.8.9/E: odczyt używa encji wskazanej w YAML");
includes(modelE389.diagram.outdoor.valueText, "12.3", "3.8.9/E: prezentacja używa wartości z nadpisanej encji");
const gheE389 = modelE389.diagnostics.entities.find((item) => item.key === "ghe");
check(!!gheE389 && gheE389.status === "MISSING" && gheE389.mappingSource === "disabled" && gheE389.reason.includes("wyłączona"), "3.8.9/E: wyłączona wymagana rola ma status MISSING z powodem YAML");
const disabledOptionalE389 = modelE389.diagnostics.entities.find((item) => item.key === "extsen_th_temp_livingroom");
check(!!disabledOptionalE389 && disabledOptionalE389.status === "OPTIONAL" && disabledOptionalE389.mappingSource === "disabled", "3.8.9/E: wyłączona opcjonalna rola pozostaje OPTIONAL");
const missingOverrideE389 = modelE389.diagnostics.entities.find((item) => item.key === "manual_fan_speed");
check(!!missingOverrideE389 && missingOverrideE389.status === "MISSING" && missingOverrideE389.entityId === "number.yaml_missing" && missingOverrideE389.mappingSource === "override", "3.8.9/E: nadpisanie na nieistniejącą encję daje MISSING encji, nie brak mapowania");
eq(modelE389.diagnostics.summary.mappingMissing, 0, "3.8.9/E: wszystkie role są zmapowane mimo brakującego stanu encji");
eq(modelE389.diagnostics.summary.missing, 2, "3.8.9/E: MISSING obejmuje wyłączoną rolę wymaganą i nieistniejącą encję YAML");
const htmlE389 = diagProto._renderDiagnostics.call({ _ui: {} }, modelE389);
check(htmlE389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Jawne nadpisania YAML</span><span class="wa3-diag-value" data-wa3-diag-value>4</span>') && htmlE389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Wyłączone role (YAML null)</span><span class="wa3-diag-value" data-wa3-diag-value>2</span>') && htmlE389.includes('<span class="wa3-diag-key" data-wa3-diag-key>Mapowanie z rejestru HA</span><span class="wa3-diag-value" data-wa3-diag-value>63</span>'), "3.8.9/E: diagnostyka pokazuje rzeczywiste liczniki rejestru, YAML i null");
check(htmlE389.includes('data-wa3-diag-row="missing-manual_fan_speed"') && htmlE389.includes('data-wa3-diag-row="missing-ghe"') && htmlE389.includes('data-wa3-diag-row="optional-extsen_th_temp_livingroom"'), "3.8.9/E: wiersze diagnostyczne rozróżniają nadpisanie, null i status encji");
const hassE2 = makeHass({ omitRegistryKeys: ["outdoor_temp"] });
hassE2.states["sensor.yaml_outdoor"] = clone(hassE2.states[fixtureId("outdoor_temp")]);
const modelE2 = buildModel(hassE2, I.normalizeConfig(Object.assign(defaultConfig(), { entities: { outdoor_temp: "sensor.yaml_outdoor" } })).effective);
eq(modelE2.target.mapping.registry, 68, "3.8.9/E: nadpisanie uzupełnia rolę nieobecną w rejestrze");
eq(modelE2.target.mapping.overrides, 1, "3.8.9/E: rola uzupełniona YAML jest liczona jako nadpisanie");
eq(modelE2.target.mapping.missing, 0, "3.8.9/E: nadpisanie eliminuje brak mapowania");
eq(modelE2.diagnostics.summary.missing, 0, "3.8.9/E: poprawna encja YAML nie jest raportowana jako MISSING");

// F/G. Identyfikatory przekazywane do usług i nienaruszona diagnostyka 3.8.8.
check(modelB389.settings.find((item) => item.key === "summer_bypass_mode").entityId === customIds389.summer_bypass_mode && modelB389.settings.every((item) => item.entityId === customIds389[item.key]), "3.8.9/F: przełączniki kierują do rzeczywistych encji z rejestru");
check(modelB389.settings.find((item) => item.key === "manual_fan_speed").entityId === customIds389.manual_fan_speed && modelB389.header.timeEntity === customIds389.device_time && modelB389.target.serviceDeviceId === "dev-wanas-1" && modelB389.schedule.entityId === customIds389.weekly_schedule, "3.8.9/F: number, time i harmonogram otrzymują właściwe identyfikatory");
check(modelB389.diagnostics.summary.requiredReadable === 57 && modelB389.diagnostics.summary.optional === 12 && modelB389.diagnostics.summary.mappingRegistry === 69 && modelB389.diagnostics.summary.mappingOverrides === 0 && modelB389.diagnostics.summary.mappingMissing === 0 && modelB389.diagnostics.heartbeat.status === "OK" && modelB389.diagnostics.communication.status === "OK", "3.8.9/G: diagnostyka łączy nowe liczniki mapowania z zachowanymi statusami 3.8.8");
check(modelB389.diagnostics.notices.some((item) => item.key === "no-issues") && !modelB389.diagnostics.notices.some((item) => /Mapowanie zastępcze|fallback/i.test(`${item.key} ${item.label}`)), "3.8.9/G: pełne mapowanie nie tworzy fałszywych ostrzeżeń");
eq(modelA389.diagnostics.heartbeat.status, "OK", "3.8.9/G: prawidłowy heartbeat pozostaje OK");
eq(modelA389.diagnostics.summary.stale, 0, "3.8.9/G: brak fałszywych STALE po zmianie resolvera");

// --- 3.8.11: korekta wizualna kafelków pod diagramem ---------------------------
check(I.defaultFunctionTilesConfig().appearance.label_size === 14 && I.defaultFunctionTilesConfig().appearance.value_size === 19, "3.8.12: domyślna konfiguracja reprezentuje nazwę 14 px i bazę płynnej wartości UPS 19 px");
check(I.defaultFunctionTilesConfig().appearance.value_size >= I.defaultFunctionTilesConfig().appearance.label_size * 1.3, "3.8.12: wartość jest wyraźnie większa od nazwy (co najmniej 1,3×)");
const previousAppearance3811 = { height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null, icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 14, value_size: 12, helper_size: 11, content_align: "start" };
const nPrevious3811 = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...previousAppearance3811 } } });
deepEq(nPrevious3811.effective.function_tiles.appearance, I.defaultFunctionTilesConfig().appearance, "3.8.11: dokładny domyślny blok wyglądu z 3.8.10 dostaje nową hierarchię typografii bez zmiany surowego YAML");
deepEq(nPrevious3811.raw.function_tiles.appearance, previousAppearance3811, "3.8.11: migracja nie przepisuje zapisanego bloku appearance użytkownika");
eq(nPrevious3811.warnings.length, 0, "3.8.11: migracja poprzedniego domyślnego wyglądu nie tworzy ostrzeżeń");
const nPreviousCustom3811 = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...previousAppearance3811, value_size: 15 } } });
eq(nPreviousCustom3811.effective.function_tiles.appearance.label_size, 14, "3.8.11: częściowo własny blok appearance zachowuje jawny rozmiar nazwy");
eq(nPreviousCustom3811.effective.function_tiles.appearance.value_size, 15, "3.8.11: częściowo własny blok appearance zachowuje jawny rozmiar wartości");
const nNewExplicit3811 = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...I.defaultFunctionTilesConfig().appearance } } });
deepEq(nNewExplicit3811.effective.function_tiles.appearance, I.defaultFunctionTilesConfig().appearance, "3.8.11: jawny nowy domyślny blok appearance jest stabilny");
const previousAppearance3811Exact = { height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null, icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 12, value_size: 16, helper_size: 11, content_align: "start" };
const nPrevious3811Exact = I.normalizeConfig({ schema_version: 4, function_tiles: { appearance: { ...previousAppearance3811Exact } } });
deepEq(nPrevious3811Exact.effective.function_tiles.appearance, I.defaultFunctionTilesConfig().appearance, "3.8.12: dokładny domyślny blok appearance z 3.8.11 dostaje typografię UPS");
deepEq(nPrevious3811Exact.raw.function_tiles.appearance, previousAppearance3811Exact, "3.8.12: migracja 3.8.11 nie przepisuje surowego YAML");
eq(nPrevious3811Exact.warnings.length, 0, "3.8.12: migracja 3.8.11 nie tworzy ostrzeżeń");
check(source.includes("const defaults = defaultFunctionTilesConfig();") && source.includes("const valueSizeCss = app.value_size === defaults.appearance.value_size") && source.includes('? "19px" : themedFontSize(app.value_size)') && source.includes("--wa3-tile-value-narrow-size:17px;") && source.includes("const themedLength = (value, fallback, token) => value === fallback ? `calc(${fallback}px * var(${token}, 1))` : `${value}px`;"), "renderer emituje domyślne natywne 19 px i wąskie 17 px, zachowuje jawne nadpisania, a domyślne odstępy skaluje rolami theme");
check(source.includes('? "var(--ha-font-size-m, 14px)" : themedFontSize(app.label_size)'), "3.8.12: domyślny renderer emituje dokładny token HA dla nazwy");
check(source.includes('const numericUnit = /^([+-]?\\d+(?:[.,]\\d+)?)\\s+(\\S+)$/.exec(tile.valueText);'), "3.8.12: renderer rozdziela wartość liczbową i jednostkę bez zmiany formatowania tekstu");
check(source.includes('class="wa3-tile-value-number"') && source.includes('class="wa3-tile-unit"'), "3.8.12: wartość i jednostka mają osobne elementy jak .pw-metric-value i .pw-metric-unit");
check(I.defaultFunctionTilesConfig().appearance.icon_size === 18 && I.defaultFunctionTilesConfig().appearance.icon_container_size === 40 && I.defaultFunctionTilesConfig().appearance.icon_position === "start", "3.8.11: ikony i ich pozycja pozostają bez zmian");
check(I.defaultFunctionTilesConfig().appearance.min_height === 56 && I.defaultFunctionTilesConfig().appearance.padding_x === 8 && I.defaultFunctionTilesConfig().appearance.padding_y === 8 && I.defaultFunctionTilesConfig().appearance.border_radius === null, "3.8.11: wysokość, padding i promień małych kafelków pozostają bez zmian");
check(model.functionTiles.length === 6 && model.functionTiles[0].valueText === "53 d." && model.functionTiles[0].label === "Zużycie filtra", "3.8.11: wartości, jednostki i etykiety sześciu kafelków pozostają bez zmian");
deepEq(model.functionTiles.map((item) => item.key), ["filter_wear_status", "summer_bypass", "frost_protection", "primary_heater", "vacation", "cooler"], "3.8.11: kolejność sześciu kafelków funkcji pozostaje bez zmian");
check(model.functionTiles.every((item) => item.showIcon !== false && item.showLabel !== false && item.showValue !== false && item.variant === "default"), "3.8.11: widoczność części, warianty i mapowanie kafelków pozostają bez zmian");

// --- 3.8.13: struktura DOM i rozmieszczenie treści małych kafelków jak w UPS -----
const functionTilesHtml3813 = diagProto._renderFunctionTiles.call(diagProto, model);
const tileButtons3813 = functionTilesHtml3813.match(/<button[^>]*class="wa3-status-tile"[\s\S]*?<\/button>/g) || [];
eq(tileButtons3813.length, 6, "3.8.13: renderuje sześć przycisków małych kafelków");
const tileDomOk3813 = tileButtons3813.every((html) => {
  const headIdx = html.indexOf('<span class="wa3-tile-head">'); const copyIdx = html.indexOf('<span class="wa3-tile-copy">');
  if (headIdx < 0 || copyIdx <= headIdx) return false;
  const headHtml = html.slice(headIdx, copyIdx); const copyHtml = html.slice(copyIdx);
  const iconIdx = headHtml.indexOf('<span class="wa3-icon-circle"'); const nameIdx = headHtml.indexOf('<span class="wa3-tile-name">');
  return iconIdx >= 0 && nameIdx > iconIdx && (headHtml.match(/class="wa3-icon-circle"/g) || []).length === 1 && (headHtml.match(/class="wa3-tile-name"/g) || []).length === 1 && !headHtml.includes("wa3-tile-value") &&
    (copyHtml.match(/class="wa3-tile-copy"/g) || []).length === 1 && (copyHtml.match(/class="wa3-tile-value(?: unavailable)?"/g) || []).length === 1 && !copyHtml.includes("wa3-tile-name") && !copyHtml.includes("wa3-icon-circle");
});
check(tileDomOk3813, "3.8.13: każdy kafelek ma button > .wa3-tile-head(ikona+nazwa) + .wa3-tile-copy(tylko wartość/helper), a nazwa nie znajduje się w dolnym wierszu");
check(tileButtons3813[0].includes('<span class="wa3-tile-head"><span class="wa3-icon-circle"') && tileButtons3813[0].includes('</span><span class="wa3-tile-copy"><span class="wa3-tile-value"'), "3.8.13: kolejność DOM pierwszego kafelka to nagłówek ikona+nazwa, następnie dolny wiersz wartości");
check(!tileButtons3813.some((html) => /<span class="wa3-tile-copy">[\s\S]*<span class="wa3-tile-name">/.test(html)), "3.8.13: żaden kafelek nie pozostawia nazwy w kontenerze wartości");
const startTileCss3813 = (source.match(/\n    \.wa3-status-tile\[data-wa3-icon-position="start"\] \{([^}]*)\}/) || ["", ""])[1];
check(startTileCss3813.includes("flex-direction: column") && startTileCss3813.includes("align-items: flex-start") && startTileCss3813.includes("justify-content: space-between") && startTileCss3813.includes("gap: 8px"), "3.8.13: kafelek start ma pionowy flex UPS: column, flex-start, space-between, gap 8 px");
check(source.includes('.wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-head { display: flex; flex-wrap: wrap; align-items: center; column-gap: 7px; row-gap: 2px; width: 100%; min-width: 0; max-width: 100%; }'), "3.8.13: nagłówek .wa3-tile-head układa ikonę i nazwę poziomo z gap 7 px i naturalnym zawijaniem");
check(source.includes('.wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-copy { flex: 0 0 auto; justify-content: flex-start; width: 100%; padding-left: calc(3px * var(--halcyon-pad, 1)); }'), "dolny kontener wartości używa roli pad; w Modern/HA 1 px obramowania + 8 px paddingu + 3 px = 12 px od krawędzi");
check(source.includes('.wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-head .wa3-tile-name { flex: 1 1 0; width: auto; min-width: min-content; max-width: 100%; }'), "3.8.13: nazwa w nagłówku rośnie w dostępnej szerokości, ale nie kurczy się poniżej min-content najdłuższego słowa");
check(!source.includes("@container (max-width: 153px)") && !source.includes("154px - 100cqw") && !source.includes("@container (max-width: 137px)") && !source.includes("100cqw - 131px") && source.includes("min-width: min-content") && source.includes("flex-wrap: wrap"), "kafelki nie zawierają kompensacji szerokości ani liniowej formuły odstępu; naturalny flex wrap zachowuje całe wyrazy");
check(source.includes('overflow-wrap: normal; word-break: normal; hyphens: manual; text-overflow: clip;') && !source.includes('overflow-wrap: anywhere; text-overflow: clip'), "3.8.13: nazwa zawija się wyłącznie naturalnie między słowami — bez anywhere, word-break i automatycznych myślników");
check(source.includes('const headParts = [];\n          if (iconHtml) headParts.push(iconHtml);\n          if (labelHtml) headParts.push(labelHtml);\n          if (headParts.length) contentParts.push(`<span class="wa3-tile-head">${headParts.join("")}</span>`);'), "3.8.13: renderer grupuje istniejące komponenty ikony i nazwy w nagłówku tylko dla układu start");
const endModel3813 = buildModel(makeHass(), defaultConfig({ function_tiles: { appearance: { icon_position: "end", content_align: "end" } } }));
const endHtml3813 = diagProto._renderFunctionTiles.call(diagProto, endModel3813);
check(!endHtml3813.includes('class="wa3-tile-head"') && endHtml3813.includes('<span class="wa3-icon-circle"') && endHtml3813.includes('<span class="wa3-tile-copy"><span class="wa3-tile-name">'), "3.8.13: jawne legacy icon_position=end zachowuje poprzedni DOM i nie psuje kompatybilności konfiguracji");
eq(api.version, "3.8.15", "3.8.13: wersja publiczna karty");
check(!source.includes("0.5 * min(16px, max(0px, 154px - 100cqw))") && source.includes('.wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-copy { flex: 0 0 auto; justify-content: flex-start; width: 100%; padding-left: calc(3px * var(--halcyon-pad, 1)); }'), "padding wartości jest zwykłą rolą pad bez kompensacji ujemnym marginesem; w Modern/HA daje 12 px");
check(source.includes('.wa3-status-tile[data-wa3-icon-position="start"] { flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 8px; }') && source.includes(".wa3-status-tile[data-wa3-icon-position=\"start\"] .wa3-tile-head { display: flex;"), "układ start zachowuje pionowy flex, a stały gap 8 px jest transformowany przez wspólny mechanizm --halcyon-gap");
check(source.includes("min-height: var(--wa3-tile-min-height, 56px); padding: var(--wa3-tile-pad-y, calc(8px * var(--halcyon-pad, 1))) var(--wa3-tile-pad-x, calc(8px * var(--halcyon-pad, 1))); container-type: inline-size;") && source.includes("--wa3-tile-pad-y: calc(8px * var(--halcyon-pad, 1)); --wa3-tile-pad-x: calc(8px * var(--halcyon-pad, 1));"), "kafelek zachowuje bazowe wymiary i padding 8 px w Modern/HA, a w innych profilach skaluje padding przez --halcyon-pad");

(async () => {
  try { await run383AsyncChecks(); } catch (err) { failures.push(`wyjątek w testach async 3.8.3: ${err && err.stack ? err.stack : err}`); }
// --- summary -------------------------------------------------------------------
const uniqueFailures = Array.from(new Set(failures));
console.log(`WANAS Adaptive 3.8 Node: ${passed} asercji PASS, ${uniqueFailures.length} błędów`);
if (uniqueFailures.length) {
  for (const f of uniqueFailures) console.error("FAIL:", f);
  process.exit(1);
}
})();
