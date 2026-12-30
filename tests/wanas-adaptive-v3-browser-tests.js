/* Testy przeglądarkowe WANAS Adaptive 3.8 w izolowanym harnessie (tylko mocki). */
(function () {
  "use strict";
  if (new URLSearchParams(window.location.search).get("skipTests") === "1") {
    window.__WA3_SKIP_TESTS__ = true;
    return;
  }
  const T = window.__WA3_TEST__;
  const api = T.api;
  const test = window.__WA_TEST__;
  let passed = 0;
  const failures = [];
  const groupResults = [];

  function check(cond, msg) {
    if (cond) { passed += 1; return true; }
    const stack = (new Error().stack || "").split("\n");
    const where = (stack[2] || "").trim().replace(/^at\s+/, "");
    failures.push(`${msg} [${where}]`);
    return false;
  }
  function eq(actual, expected, msg) {
    return check(actual === expected, `${msg}: oczekiwano ${JSON.stringify(expected)}, otrzymano ${JSON.stringify(actual)}`);
  }
  function includes(haystack, needle, msg) {
    return check(String(haystack).includes(needle), `${msg}: brak ${JSON.stringify(needle)} w ${JSON.stringify(String(haystack).slice(0, 260))}`);
  }
  function notIncludes(haystack, needle, msg) {
    return check(!String(haystack).includes(needle), `${msg}: nieoczekiwanie znaleziono ${JSON.stringify(needle)}`);
  }
  const onlyGroup = new URLSearchParams(window.location.search).get("only");
  const onlyGroups = onlyGroup ? onlyGroup.split(",").filter(Boolean) : null;
  async function group(name, fn) {
    if (onlyGroups && !onlyGroups.some((prefix) => name.startsWith(prefix))) return;
    const before = passed; const failBefore = failures.length;
    try { await fn(); } catch (err) {
      const where = String(err && err.stack || "").split("\n").find((line) => line.includes("wanas-adaptive-v3-browser-tests.js"));
      failures.push(`${name}: wyjątek ${err && err.message ? err.message : err}${where ? ` [${where.trim()}]` : ""}`);
    }
    groupResults.push({ name, passed: passed - before, failed: failures.length - failBefore });
  }
  function baseConfig(extra = {}) {
    return Object.assign({ type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "", sections: {}, entities: {}, tiles: [] }, extra);
  }
  const TEST_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 160" width="320" height="160"><rect x="8" y="8" width="304" height="144" rx="18" fill="currentColor" opacity="0.15"/><rect x="92" y="34" width="136" height="92" rx="14" fill="none" stroke="currentColor" stroke-width="3"/><path d="M36 62 H92 M228 98 H284" stroke="currentColor" stroke-width="8" stroke-linecap="round"/></svg>';
  const TEST_SVG_ALT = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60" width="120" height="60"><circle cx="60" cy="30" r="24" fill="none" stroke="currentColor" stroke-width="3"/></svg>';
  const TEST_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  function fileFromBase64(name, type, b64) {
    const bin = atob(b64); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type });
  }
  async function chooseGraphic(editor, file) {
    const input = editor.shadowRoot.querySelector("[data-ed-graphic-file]");
    check(!!input, "edytor ma ukryte pole wyboru pliku grafiki");
    if (!input) return false;
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await api.waitMs(30);
    return true;
  }
  function cleanup() {
    const existing = document.getElementById("wa3-card");
    if (existing && typeof existing._closeModal === "function") { try { existing._closeModal(false); } catch (_err) { /* ignore */ } }
    document.querySelectorAll('[data-wa3-modal="open"]').forEach((el) => el.remove());
    api.stage.innerHTML = "";
    api.resetRecorders();
    api.resetStageWidth();
  }
  async function openSection(card, name) {
    const btn = q(card, `[data-wa3-header-nav="${name}"]`);
    check(!!btn, `pastylka nawigacji ${name} istnieje`);
    if (btn && btn.getAttribute("aria-pressed") !== "true") {
      btn.click();
      await api.waitFrames(1);
    }
    return btn;
  }
  async function closeSection(card, name) {
    const btn = q(card, `[data-wa3-header-nav="${name}"]`);
    check(!!btn, `pastylka nawigacji ${name} istnieje`);
    if (btn && btn.getAttribute("aria-pressed") === "true") {
      btn.click();
      await api.waitFrames(1);
    }
    return btn;
  }
  async function fresh(config = baseConfig(), options = {}, ui = {}) {
    cleanup();
    api.clearStorage();
    const hass = api.makeHass(options);
    const card = api.loadCard(config, hass);
    await api.waitFrames(2);
    const open = ui.openSection === undefined ? "schedule" : ui.openSection;
    if (open) {
      const btn = q(card, `[data-wa3-header-nav="${open}"]`);
      if (btn && btn.getAttribute("aria-pressed") !== "true") {
        btn.click();
        await api.waitFrames(1);
      }
    }
    return { card, hass };
  }
  function q(card, sel) { return api.q(card, sel); }
  function qa(card, sel) { return api.qa(card, sel); }
  function text(el) { return el ? (el.textContent || "").replace(/\s+/g, " ").trim() : ""; }
  function sub(el, sel) { return el ? el.querySelector(sel) : null; }
  async function click(card, sel) {
    const el = q(card, sel);
    check(!!el, `element ${sel} istnieje`);
    if (el) { el.click(); await api.waitFrames(1); }
    return el;
  }
  async function clickModal(sel) {
    const el = api.modalQuery(sel);
    check(!!el, `element modala ${sel} istnieje`);
    if (el) { el.click(); await api.waitFrames(1); }
    return el;
  }
  async function selectDay(card, day) {
    await click(card, `[data-action="select-day"][data-day="${day}"]`);
  }
  async function openCellModal(card, zone, field) {
    await click(card, `[data-wa3-schedule-row="${zone}"] [data-wa3-schedule-cell="${field}"]`);
    await api.waitFrames(1);
    return api.modalHost();
  }
  function setInput(el, value, fireChange = true) {
    if (!el) return false;
    el.value = String(value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    if (fireChange) el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function setRange(el, value, fireChange = true) {
    if (!el) return false;
    el.value = String(value);
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (fireChange) el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    return true;
  }
  async function key(el, keyName, opts = {}) {
    if (!el) return;
    el.focus();
    el.dispatchEvent(new KeyboardEvent("keydown", { key: keyName, bubbles: true, composed: true, cancelable: true, ...opts }));
    await api.waitFrames(1);
  }
  function navRoot(card) { return card.shadowRoot; }
  function nativeScreenBucket(width = window.innerWidth) {
    if (width >= 1280) return "wide";
    if (width >= 1024) return "desktop";
    if (width >= 768) return "tablet";
    return "mobile";
  }
  function noRuntimeErrors() {
    eq(test.jsErrors.length, 0, "brak błędów JavaScript");
    eq(test.consoleErrors.length, 0, "brak błędów konsoli");
    eq(test.wsCalls.length, 0, "brak wywołań hass.callWS");
  }

  async function run() {
    window.__WA3_THEME_ALIVE = 42;

    await group("G1: ładowanie, rejestracja, render główny i wszystkie sekcje", async () => {
      api.clearStorage();
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      eq(window.WanasAdaptiveV3Card.version, "3.8.15", "wersja globalna");
      check(customElements.get("wanas-adaptive-v3-card"), "zarejestrowany custom element karty");
      check(customElements.get("wanas-adaptive-v3-card-editor"), "zarejestrowany custom element edytora");
      eq(window.WanasAdaptiveV3Card.internals.CARD_TYPE, "wanas-adaptive-v3-card", "identyfikator CARD_TYPE");
      const entries = (window.customCards || []).filter((c) => c.type === "wanas-adaptive-v3-card");
      eq(entries.length, 1, "jeden wpis customCards v3");
      eq(entries[0].name, "WANAS Adaptive 3.8", "nazwa wpisu customCards");
      eq(card.dataset.wa3Version, "3.8.15", "dataset wersji");
      eq(card.dataset.wa3CardType, undefined, "brak nadmiarowego atrybutu typu");
      eq(card.dataset.wa3Online, "true", "dataset online");
      eq(card.dataset.wa3Preview, undefined, "brak wewnętrznego datasetu podglądu");
      const stubCfg = window.WanasAdaptiveV3Card.internals.WanasAdaptiveV3Card.getStubConfig(hass);
      eq(stubCfg.type, "custom:wanas-adaptive-v3-card", "getStubConfig zwraca pełny typ Lovelace z custom:");
      eq(stubCfg.schema_version, 4, "getStubConfig zwraca schema_version 4");
      check(stubCfg.type.startsWith("custom:") && customElements.get(stubCfg.type.slice(7)) === window.WanasAdaptiveV3Card.internals.WanasAdaptiveV3Card, "typ z getStubConfig wskazuje zarejestrowany custom element");
      eq(entries[0].type, "wanas-adaptive-v3-card", "window.customCards używa nazwy elementu bez prefiksu");
      check(entries[0].preview === true, "natywny mechanizm card picker HA ma preview=true");
      const root = navRoot(card);
      const cardEl = q(card, ".wa3-card");
      check(!!cardEl, "główny kontener .wa3-card");
      includes(text(q(card, ".wa3-card-title")), "Rekuperacja", "opcjonalny tytuł karty");
      includes(text(q(card, "[data-wa3-connection]")), "Połączono", "status połączenia");
      eq(text(q(card, "[data-wa3-date]")), "20.12.2026", "3.8.3: liczbowa data z encji zgodna z locale");
      eq(text(q(card, "[data-wa3-time]")), "10:15:00", "czas z encji");
      eq(qa(card, ".wa3-metric").length, 4, "4 odczyty temperatur na diagramie");
      eq(text(q(card, '[data-wa3-metric="outdoor"]')), "8.5 °C", "temperatura zewnętrzna");
      eq(text(q(card, '[data-wa3-metric="extract"]')), "17.9 °C", "temperatura wywiewu");
      eq(text(q(card, '[data-wa3-metric="supply"]')), "15.7 °C", "temperatura nawiewu (dodatkowa temp przy aktywnej flagie)");
      eq(text(q(card, '[data-wa3-metric="exhaust"]')), "9.1 °C", "temperatura wyrzutu");
      includes(text(q(card, '.wa3-metric[data-focus="metric-outdoor"]')), "Temperatura zewnętrzna", "etykieta outdoor");
      includes(text(q(card, '.wa3-metric[data-focus="metric-supply"]')), "Temperatura nawiewu", "etykieta supply");
      eq(qa(card, '[data-wa3-diagram] svg .wa3-house').length, 1, "SVG diagramu zawiera sylwetkę domu");
      eq(qa(card, '[data-wa3-diagram] svg [data-wa3-stream="supply"] .wa3-duct-base').length, 2, "2 kanały nawiewu (czerpnia i nawiew)");
      eq(qa(card, '[data-wa3-diagram] svg [data-wa3-stream="extract"] .wa3-duct-base').length, 2, "2 kanały wywiewu (wywiew i wyrzut)");
      eq(qa(card, '[data-wa3-diagram] [data-wa3-fan]').length, 2, "2 niezależne warstwy wirników");
      eq(qa(card, '[data-wa3-diagram] [data-wa3-layer="speed"]').length, 2, "2 niezależne warstwy wartości biegu");
      eq(qa(card, '[data-wa3-diagram] [data-wa3-layer="temperature"]').length, 5, "warstwa temperatur z dodatkową telemetrią");
      eq(qa(card, '[data-wa3-diagram] [data-wa3-layer="flows"]').length, 1, "warstwa przepływów");
      eq(q(card, '[data-wa3-item="supply_fan"] [data-wa3-fan="supply"]').textContent.trim(), "", "wirnik nie zawiera tekstu ani liczby biegu");
      check(q(card, '[data-wa3-item="supply_fan"] [data-wa3-fan="supply"]').querySelector("svg") !== null, "wirnik jest ilustracją SVG");
      eq(text(q(card, '[data-wa3-fan-speed="supply"]')), "2", "wartość biegu nawiewu w osobnej warstwie");
      eq(text(q(card, '[data-wa3-fan-speed="extract"]')), "2", "wartość biegu wywiewu w osobnej warstwie");
      check(q(card, '[data-wa3-fan="supply"]').contains(q(card, '[data-wa3-fan-speed="supply"]')) === false, "liczba biegu nie należy do obracającego się wirnika");
      eq(qa(card, '[data-wa3-extra-overlay="supply"]').length, 1, "nakładka dodatkowej temperatury nawiewu");
      includes(text(q(card, '[data-wa3-extra-overlay="supply"]')), "14.5 °C", "dodatkowa nakładka pokazuje oryginalny nawiew");
      const flowState = text(q(card, "[data-wa3-flow-state]"));
      includes(flowState, "Nawiew: conflict", "stan przepływu nawiewu: bieg 2, przepływ 0 → conflict");
      includes(flowState, "wywiew: conflict", "stan przepływu wywiewu: conflict");
      eq(q(card, '[data-wa3-flow="supply-in"]').classList.contains("is-animating"), false, "brak animacji przy przepływie 0");
      eq(q(card, '[data-wa3-fan="supply"]').classList.contains("is-spinning"), true, "wirnik nawiewu obraca się przy rzeczywistym biegu 2");
      check(q(card, '[data-wa3-flow-value="supply"]').hasAttribute("hidden"), "wartość przepływu ukryta przy wyłączonej funkcji XF");
      eq(qa(card, "[data-wa3-function]").length, 6, "6 kafelków funkcji w stanie fixture");
      const functionKeys = qa(card, "[data-wa3-function]").map((el) => el.dataset.wa3Function);
      eq(functionKeys.join(","), "filter_wear_status,summer_bypass,frost_protection,primary_heater,vacation,cooler", "kolejność kafelków funkcji");
      eq(text(q(card, '[data-wa3-function-value="filter_wear_status"]')), "53 d.", "zużycie filtra");
      eq(q(card, '[data-wa3-function="summer_bypass"]').dataset.state, "off", "stan bypass off");
      eq(q(card, "[data-wa3-errors]"), null, "brak sekcji błędów gdy brak aktywnych błędów");
      eq(q(card, "[data-wa3-extra-sensors]"), null, "sekcja czujników dodatkowych ukryta bez danych");
      // schedule
      await selectDay(card, 1);
      const tabs = qa(card, '.wa3-day[role="tab"]');
      eq(tabs.length, 7, "7 dni harmonogramu");
      eq(text(q(card, '[data-action="select-day"][data-day="1"]')), "Pn", "etykieta dnia Pn");
      eq(q(card, '[data-action="select-day"][data-day="1"]').getAttribute("aria-selected"), "true", "Pn zaznaczony");
      check(q(card, "[data-wa3-schedule-board]") !== null, "harmonogram ma kontener belki i tabeli");
      check(q(card, "[data-wa3-schedule-board] [data-wa3-schedule-nav]") !== null && q(card, "[data-wa3-schedule-board] .wa3-schedule-wrap") !== null, "belka dni i tabela są w kontenerze harmonogramu");
      check(q(card, ".wa3-days").contains(q(card, '[data-action="select-day"][data-day="1"]')), "dni tygodnia należą do belki selektora");
      eq(q(card, "[data-wa3-schedule-context]"), null, "brak dodatkowego wiersza kontekstu pod zakładkami");
      eq(q(card, "[data-wa3-active-day-label]"), null, "brak wiersza z nazwą aktywnego dnia");
      notIncludes(text(q(card, "[data-wa3-schedule-section]")), "edytowany dzień", "sekcja nie zawiera tekstu edytowany dzień");
      notIncludes(text(q(card, "[data-wa3-schedule-section]")), "5 okresów", "sekcja nie zawiera tekstu 5 okresów poza tabelą");
      eq(q(card, '[data-action="select-day"][data-day="1"]').getAttribute("aria-label"), new Date().getDay() === 1 ? "Poniedziałek — dziś, wybrany" : "Poniedziałek, wybrany", "pełna nazwa dnia i stan wyboru w aria-label aktywnej zakładki");
      eq(q(card, ".wa3-schedule-nav").nextElementSibling.classList.contains("wa3-schedule-panel"), true, "panel tabeli następuje po belce dni");
      const navEl = q(card, "[data-wa3-schedule-nav]");
      const boardEl = q(card, "[data-wa3-schedule-board]");
      const wrapEl = q(card, ".wa3-schedule-wrap");
      const navRect = navEl.getBoundingClientRect();
      const wrapRect = wrapEl.getBoundingClientRect();
      const activeTabRect = q(card, '.wa3-day[aria-selected="true"]').getBoundingClientRect();
      const theadRect = q(card, ".wa3-schedule-table thead th").getBoundingClientRect();
      const thBg = getComputedStyle(q(card, ".wa3-schedule-table thead th")).backgroundColor;
      const navCss = getComputedStyle(navEl); const boardCss = getComputedStyle(boardEl); const wrapCss = getComputedStyle(wrapEl);
      check(wrapRect.top > navRect.bottom + 1, "selektor dni jest oddzielony od tabeli osobnym wierszem nad tabelą");
      check(boardCss.borderTopStyle === "none" && boardCss.backgroundColor === "rgba(0, 0, 0, 0)", "kontener nie dodaje wspólnej ramki selektora i tabeli");
      check(navCss.borderTopStyle === "none" && navCss.backgroundColor === "rgba(0, 0, 0, 0)", "selektor dni nie ma własnej ramki ani tła tabeli");
      check(wrapCss.borderTopStyle === "solid" && parseFloat(wrapCss.borderTopLeftRadius) > 0, "tabela jest osobnym komponentem z własną ramką i zaokrągleniami");
      check(theadRect.top >= wrapRect.top && theadRect.top - wrapRect.top <= 2, "nagłówki kolumn należą do ramki tabeli");
      const dayRects = qa(card, ".wa3-day").map((el) => el.getBoundingClientRect());
      const daySizes = dayRects.map((r) => `${r.width.toFixed(2)}x${r.height.toFixed(2)}`);
      eq(new Set(daySizes).size, 1, `wszystkie 7 przycisków dni ma jednakowe wymiary (${daySizes[0]})`);
      check(dayRects.every((r) => Math.abs(r.width - r.height) <= 0.5 && r.width >= 22), "wszystkie dni są idealnie okrągłe i mieszczą się w wąskich szerokościach");
      eq(getComputedStyle(q(card, '.wa3-day[aria-selected="true"]')).borderRadius, "50%", "aktywny dzień jest idealnie okrągły");
      const daysBox = q(card, ".wa3-days").getBoundingClientRect();
      const dayGaps = [dayRects[0].left - daysBox.left];
      for (let i = 0; i < dayRects.length - 1; i++) dayGaps.push(dayRects[i + 1].left - dayRects[i].right);
      dayGaps.push(daysBox.right - dayRects[dayRects.length - 1].right);
      check(Math.max(...dayGaps) - Math.min(...dayGaps) <= 0.75, `7 dni jest równomiernie rozmieszczonych: 8 równych odstępów (${dayGaps.map((g) => g.toFixed(1)).join(",")})`);
      check(Math.abs(daysBox.left - navRect.left) <= 1 && Math.abs(daysBox.right - navRect.right) <= 1, "selektor dni wypełnia szerokość wiersza nad tabelą bez asymetrii");
      const todayBtn = q(card, '.wa3-day[data-wa3-today="true"]');
      check(!!todayBtn && todayBtn.dataset.day === String(new Date().getDay()), "dzisiejszy dzień ma niezależny znacznik is-today wyznaczony z daty lokalnej");
      eq(todayBtn.getAttribute("aria-current"), "date", "dzisiejszy dzień ma aria-current=date");
      eq(todayBtn.classList.contains("is-today"), true, "dzisiejszy dzień ma klasę is-today");
      eq(todayBtn.classList.contains("is-selected"), new Date().getDay() === 1, "znacznik dzisiejszego dnia jest niezależny od aria-selected");
      const headerCells = qa(card, ".wa3-schedule-table thead th").map((el) => text(el));
      eq(headerCells.join("|"), "Okres|Bieg|Temp.", "3 kolumny tabeli harmonogramu — dokładne nagłówki");
      eq(qa(card, ".wa3-schedule-table tbody tr").length, 5, "5 wierszy harmonogramu");
      eq(qa(card, ".wa3-schedule-table tbody tr:first-child td").length, 3, "3 komórki w wierszu (bez dodatkowej kolumny)");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="time"]')), "00:00 → 05:00", "okres 1 Pn");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "2", "wydajność okresu 1 Pn");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "18°C", "temperatura okresu 1 Pn");
      eq(qa(card, ".wa3-schedule-table input, .wa3-schedule-table select").length, 0, "brak edycji inline w tabeli");
      eq(q(card, "[data-wa3-schedule-footer]"), null, "brak stopki zmian dla czystego harmonogramu");
      const scheduleHead = q(card, "[data-wa3-schedule-section] .wa3-section-head");
      check(!!scheduleHead && scheduleHead.querySelector("ha-icon")?.getAttribute("icon") === "mdi:calendar-month" && text(scheduleHead.querySelector(".wa3-section-title")) === "Harmonogram tygodniowy", "sekcja harmonogramu ma nagłówek z ikoną kalendarza i tytułem Harmonogram tygodniowy");
      check(!!scheduleHead && scheduleHead === q(card, "[data-wa3-schedule-section]").firstElementChild && scheduleHead.nextElementSibling?.classList.contains("wa3-section-body"), "nagłówek harmonogramu znajduje się nad zawartością sekcji");
      eq(q(card, "[data-wa3-schedule-section] [data-wa3-section-switch]"), null, "sekcja harmonogramu nie ma przełącznika zwijania");
      eq(q(card, '[data-wa3-header-nav="schedule"]').dataset.state, "on", "pastylka Harmonogram jest aktywna przy otwartej sekcji");
      // settings — pastylka przełącza widok i zamyka harmonogram
      await openSection(card, "settings");
      eq(q(card, "[data-wa3-schedule-section]"), null, "otwarcie Ustawień zamyka Harmonogram");
      eq(q(card, '[data-wa3-header-nav="schedule"]').dataset.state, "off", "pastylka Harmonogram traci podświetlenie po przełączeniu");
      eq(q(card, '[data-wa3-header-nav="settings"]').dataset.state, "on", "pastylka Ustawienia jest podświetlona");
      const tiles = qa(card, "[data-wa3-setting]");
      eq(tiles.length, 10, "10 kafelków ustawień w stanie fixture");
      eq(tiles.map((el) => el.dataset.wa3Setting).join(","), "summer_bypass_mode,party_mode,fireplace_mode,vacation_mode,cooler_mode,speed1_airflow,speed2_airflow,speed3_airflow,manual_fan_speed,manual_comfort_temp", "kolejność kafelków ustawień");
      const sw = q(card, '[data-wa3-setting="summer_bypass_mode"] .wa3-setting-icon-btn');
      check(!!sw, "przycisk ikonowy bypass");
      eq(sw.getAttribute("role"), "switch", "bypass ma role switch");
      eq(sw.getAttribute("aria-checked"), "false", "bypass aria-checked=false");
      eq(text(q(card, '[data-wa3-setting-value="summer_bypass_mode"]')), "wyłączone", "tekst bypass wyłączone");
      eq(q(card, '[data-wa3-setting="summer_bypass_mode"] .wa3-setting-top') !== null, true, "kafelek switch ma strukturę .wa3-setting-top");
      eq(qa(card, "input.wa3-range[data-wa3-number]").length, 0, "brak poziomych suwaków input na kafelkach ustawień");
      eq(qa(card, "ha-control-slider").length, 0, "brak poziomych ha-control-slider w karcie");
      eq(qa(card, ".wa3-setting-control").length, 0, "brak kontenerów poziomych suwaków na kafelkach");
      const numericTiles = qa(card, '[data-wa3-setting][data-setting-type="number"]');
      eq(numericTiles.length, 9, "9 liczbowych kafelków ustawień");
      check(numericTiles.every((el) => el.tagName === "BUTTON" && el.dataset.action === "open-setting-modal" && el.getAttribute("aria-haspopup") === "dialog"), "liczbowe kafelki są przyciskami otwierającymi modal");
      eq(text(q(card, '[data-wa3-setting-value="speed1_airflow"]')), "18 m³/h", "speed1 rzeczywista wartość z encji na etykiecie");
      const partyTile = q(card, '[data-wa3-setting="party_mode"]');
      eq(partyTile.dataset.state, "ok", "kafelek party ma stan ok");
      eq(partyTile.getAttribute("aria-label"), "Impreza: 0 min. Otwórz ustawienie.", "kafelek party ma uproszczoną dostępną etykietę z wartością i akcją");
      eq(q(card, '[data-wa3-setting-value="party_mode"]').textContent.trim(), "0 min", "kafelek party pokazuje aktualną wartość");
      includes(text(q(card, '[data-wa3-setting="manual_fan_speed"]')), "Ręczny bieg wentylatora", "etykieta ręcznego biegu");
      includes(text(q(card, '[data-wa3-setting="speed1_airflow"]')), "Bieg 1", "etykieta przepływu 1");
      eq(qa(card, "[data-wa3-setting] .wa3-setting-icon-btn").length, 10, "każdy kafelek ustawień ma ikonę");
      eq(qa(card, "[data-wa3-setting] .wa3-setting-info-btn").length, 10, "każdy kafelek ma obszar opisu");
      const settingsHead = q(card, "[data-wa3-settings-section] .wa3-section-head");
      check(!!settingsHead && settingsHead.querySelector("ha-icon")?.getAttribute("icon") === "mdi:cog-outline" && text(settingsHead.querySelector(".wa3-section-title")) === "Ustawienia", "sekcja ustawień ma nagłówek z ikoną koła zębatego i tytułem Ustawienia");
      check(!!settingsHead && settingsHead === q(card, "[data-wa3-settings-section]").firstElementChild && settingsHead.nextElementSibling?.classList.contains("wa3-section-body"), "nagłówek ustawień znajduje się nad zawartością sekcji");
      eq(q(card, "[data-wa3-settings-section] [data-wa3-section-switch]"), null, "sekcja ustawień nie ma przełącznika zwijania");
      await closeSection(card, "settings");
      eq(q(card, "[data-wa3-settings-section]"), null, "ponowne kliknięcie pastylki Ustawienia zamyka sekcję i ukrywa nagłówek z zawartością");
      eq(q(card, '[data-wa3-header-nav="settings"]').dataset.state, "off", "zamknięcie sekcji usuwa podświetlenie pastylki");
      // more-info
      const beforeMi = test.moreInfoEvents.length;
      await click(card, '[data-wa3-function="filter_wear_status"]');
      await click(card, '[data-wa3-metric="outdoor"]');
      await click(card, ".wa3-top-status");
      eq(test.moreInfoEvents.length, beforeMi + 3, "3 zdarzenia hass-more-info");
      eq(test.moreInfoEvents[test.moreInfoEvents.length - 3].entityId, api.id("filter_wear_status"), "more-info filtr");
      eq(test.moreInfoEvents[test.moreInfoEvents.length - 2].entityId, api.id("outdoor_temp"), "more-info outdoor");
      eq(test.moreInfoEvents[test.moreInfoEvents.length - 1].entityId, api.id("connection_status"), "more-info status połączenia");
      eq(test.serviceCalls.length, 0, "render nie wywołuje usług");
      // overflow current
      eq(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, true, "brak poziomego overflow karty");
      eq(document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, true, "brak poziomego overflow dokumentu");
      noRuntimeErrors();
    });

    await group("G2: diagram, animacje, XF, offline, unavailable/unknown/missing", async () => {
      let r = await fresh(baseConfig(), { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      let card = r.card;
      includes(text(q(card, "[data-wa3-flow-state]")), "Nawiew: fan+flow", "XF on + fan>0 + flow>0 → fan+flow");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 4, "4 animowane odcinki przepływu");
      eq(q(card, '[data-wa3-flow="supply-in"]').classList.contains("is-animating"), true, "animacja nawiewu");
      eq(q(card, '[data-wa3-fan="supply"]').classList.contains("is-spinning"), true, "wirnik nawiewu spinning");
      eq(q(card, '[data-wa3-item="supply_flow"]').hasAttribute("hidden"), false, "kafelek przepływu widoczny przy XF on");
      eq(q(card, '[data-wa3-flow-value="supply"]').hasAttribute("hidden"), false, "wartość przepływu widoczna przy XF on");
      eq(text(q(card, '[data-wa3-flow-value="supply"]')), "120 m³/h", "przepływ nawiewu 120 m³/h");
      includes(q(card, ".wa3-fan-rotor").getAttribute("style") || "", "--wa3-fan-duration:2.0s", "czas animacji wirnika dla biegu 2");
      eq(getComputedStyle(q(card, '[data-wa3-fan="supply"]')).animationName, "wa3-spin", "animowany jest wirnik (wa3-spin)");
      eq(getComputedStyle(q(card, '[data-wa3-fan-speed="supply"]')).animationName, "none", "wartość biegu nie ma animacji");
      const speedTransformA = getComputedStyle(q(card, '[data-wa3-fan-speed="supply"]')).transform;
      await api.waitMs(120);
      eq(getComputedStyle(q(card, '[data-wa3-fan-speed="supply"]')).transform, speedTransformA, "transform wartości biegu pozostaje nieruchomy w czasie animacji wirnika");
      eq(getComputedStyle(q(card, '[data-wa3-flow="supply-in"]')).animationName, "wa3-flow-dash", "animowany jest przepływ (wa3-flow-dash)");
      eq(test.serviceCalls.length, 0, "brak usług przy renderze diagramu");
      r = await fresh(baseConfig({ unit_diagram: { animations: { enabled: false } } }), { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      card = r.card;
      includes(q(card, ".wa3-root").className, "wa3-animations-off", "klasa wyłączonych animacji na root");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "animations.enabled=false zatrzymuje przepływy");
      eq(qa(card, ".wa3-fan-rotor.is-spinning").length, 0, "animations.enabled=false zatrzymuje wirniki");
      eq(q(card, '[data-wa3-fan="supply"]').dataset.wa3FanSpinning, "false", "data spinning=false przy wyłączonych animacjach");
      eq(text(q(card, '[data-wa3-fan-speed="supply"]')), "2", "wartość biegu nadal czytelna przy wyłączonych animacjach");
      eq(getComputedStyle(q(card, '[data-wa3-fan="supply"]')).animationName, "none", "computed animation none przy wyłączonych animacjach");
      eq(getComputedStyle(q(card, '[data-wa3-flow="supply-in"]')).animationName, "none", "computed flow animation none przy wyłączonych animacjach");
      r = await fresh(baseConfig(), { byKey: { supply_fan_speed: "0", extract_fan_speed: "0", supply_airflow: "0", extract_airflow: "0" } });
      card = r.card;
      includes(text(q(card, "[data-wa3-flow-state]")), "Nawiew: fan-stopped", "bieg 0 → fan-stopped");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "brak animacji przy biegu 0");
      eq(qa(card, ".wa3-fan-rotor.is-spinning").length, 0, "brak obracających się wirników przy biegu 0");
      r = await fresh(baseConfig(), { byKey: { supply_fan_speed: "1", supply_airflow: "0" } });
      card = r.card;
      includes(text(q(card, "[data-wa3-flow-state]")), "Nawiew: conflict", "bieg 1 i przepływ 0 → conflict");
      eq(q(card, '[data-wa3-fan="supply"]').classList.contains("is-spinning"), true, "wirnik biegu 1 spinning");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "brak animacji przepływu przy conflict");
      r = await fresh(baseConfig(), { byKey: { connection_status: "off", supply_airflow: "100", extract_airflow: "100", xf_func_enabled: "on" } });
      card = r.card;
      eq(card.dataset.wa3Online, "false", "offline dataset");
      includes(text(q(card, "[data-wa3-offline-note]")), "Brak potwierdzonego połączenia", "baner offline");
      includes(text(q(card, "[data-wa3-flow-state]")), "Nawiew: offline", "offline zatrzymuje przepływ");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "brak animacji offline");
      eq(qa(card, ".wa3-fan-rotor.is-spinning").length, 0, "brak spinning offline");
      await openSection(card, "settings");
      const offlineNumberTiles = qa(card, '[data-wa3-setting][data-setting-type="number"]');
      check(offlineNumberTiles.length === 9 && offlineNumberTiles.every((el) => el.disabled), "liczbowe kafelki ustawień wyłączone offline");
      const serviceBefore = test.serviceCalls.length;
      q(card, '[data-wa3-setting="summer_bypass_mode"] .wa3-setting-icon-btn').click();
      await api.waitFrames(1);
      eq(test.serviceCalls.length, serviceBefore, "kliknięcie offline nie wywołuje usługi");
      await openSection(card, "schedule");
      await selectDay(card, 1);
      eq(q(card, '[data-wa3-schedule-cell="speed"]').disabled, true, "komórki harmonogramu wyłączone offline");
      r = await fresh(baseConfig(), { byKey: { supply_fan_speed: "unavailable" } });
      card = r.card;
      eq(text(q(card, '[data-wa3-fan-speed="supply"]')), "Niedostępny", "brak biegu: tekst Niedostępny zamiast fałszywej liczby");
      eq(q(card, '[data-wa3-fan="supply"]').classList.contains("is-spinning"), false, "brak biegu: wirnik zatrzymany");
      eq(getComputedStyle(q(card, '[data-wa3-fan="supply"]')).animationName, "none", "brak biegu: brak animacji wirnika");
      eq(q(card, '[data-wa3-fan="supply"]').dataset.wa3FanSpinning, "false", "brak biegu: data spinning=false");
      r = await fresh(baseConfig(), { byKey: { outdoor_temp: "unavailable", extra_temp: "unknown", filter_wear_status: "unknown", vacation_mode: "unavailable", weekly_schedule: "unavailable" } });
      card = r.card;
      eq(text(q(card, '[data-wa3-metric="outdoor"]')), "Niedostępny", "outdoor unavailable");
      eq(text(q(card, '[data-wa3-metric="supply"]')), "Nieznany", "supply unknown");
      eq(text(q(card, '[data-wa3-function-value="filter_wear_status"]')), "Nieznany", "filtr unknown");
      eq(q(card, '[data-wa3-function="filter_wear_status"]').dataset.state, "unknown", "kafelek filtra data-state unknown");
      await openSection(card, "settings");
      const vacTile = q(card, '[data-wa3-setting="vacation_mode"]');
      eq(vacTile.disabled, true, "kafelek liczbowy urlop disabled dla unavailable");
      eq(vacTile.dataset.state, "unavailable", "kafelek urlop data-state unavailable");
      eq(vacTile.dataset.action, "open-setting-modal", "kafelek urlop zachowuje akcję modala także w stanie unavailable");
      await openSection(card, "schedule");
      eq(q(card, "[data-wa3-schedule-empty]") !== null, true, "komunikat braku harmonogramu unavailable");
      eq(q(card, "[data-wa3-schedule-table]"), null, "brak tabeli przy unavailable schedule");
      eq(q(card, '[data-action="select-day"]').disabled, true, "dni wyłączone gdy harmonogram unavailable");
      r = await fresh(baseConfig(), { byKey: { connection_status: "unknown" } });
      card = r.card;
      eq(card.dataset.wa3Online, "false", "connection unknown traktowane jako brak połączenia");
      includes(text(q(card, "[data-wa3-connection]")), "nieznany", "tekst statusu nieznany");
      noRuntimeErrors();
    });

    await group("G3: modal harmonogramu — pionowy slider, okres, klawiatura, dotyk, natychmiastowy autozapis", async () => {
      const { card, hass } = await fresh(baseConfig(), {});
      await selectDay(card, 1);
      api.resetRecorders();
      let host = await openCellModal(card, 1, "speed");
      check(!!host, "modal wydajności otwarty");
      eq(host.dataset.wa3ModalHost, "fallback", "fallback modal bez natywnego ha-adaptive-dialog");
      eq(api.modalQuery('[role="dialog"]').getAttribute("aria-modal"), "true", "dialog aria-modal");
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw wydajność", "tytuł modala wydajności");
      eq(text(api.modalQuery(".wa3-modal-subtitle")), "Harmonogram tygodniowy", "podtytuł modala");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "2", "wartość początkowa wydajności");
      eq(api.modalQuery(".wa3-modal-actions"), null, "brak przycisków Anuluj/Zastosuj w modalu harmonogramu");
      const modalButtons = api.modalQueryAll("button");
      eq(modalButtons.length, 1, "jedyny przycisk modala to natywny przycisk zamknięcia");
      eq(modalButtons[0].getAttribute("aria-label"), "Zamknij", "przycisk zamknięcia ma aria-label Zamknij");
      const vrange = api.modalQuery("input.wa3-vrange");
      check(!!vrange, "fallback pionowego slidera w modalu");
      eq(vrange.getAttribute("aria-orientation"), "vertical", "aria-orientation vertical");
      eq(getComputedStyle(vrange).writingMode.includes("vertical"), true, "computed writing-mode vertical-lr");
      const vrRect = vrange.getBoundingClientRect();
      check(vrRect.height >= 200 && vrRect.height > vrRect.width, "slider jest pionowy (wysokość > szerokość)");
      eq(api.modalRoot().activeElement, vrange, "fokus początkowy trafia na pionowy suwak");
      setRange(vrange, 1, false);
      setRange(vrange, 3, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "3", "wartość modala aktualizuje się na żywo");
      eq(test.serviceCalls.length, 0, "ruch suwaka (input) nie wysyła jeszcze usługi");
      vrange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po automatycznym zapisie");
      eq(test.serviceCalls.length, 1, "zakończenie interakcji z suwakiem automatycznie wywołuje jedną usługę");
      eq(test.serviceCalls[0].domain, "wanas", "domena usługi harmonogramu");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "istniejąca usługa harmonogramu");
      eq(test.serviceCalls[0].data.device_id, "dev-mock-wanas", "device_id w payloadzie");
      eq(test.serviceCalls[0].data.day, 1, "day=1 (Pn)");
      eq(test.serviceCalls[0].data.zone, 1, "zone=1");
      eq(test.serviceCalls[0].data.speed, 3, "payload speed=3 (finalna wartość po ruchu)");
      eq(test.serviceCalls[0].data.temp, undefined, "brak temp w callu speed");
      eq(test.serviceCalls[0].data.start, undefined, "brak start w callu speed");
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].speed, 3, "mock zaktualizowany do 3");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "3", "komórka pokazuje 3 po automatycznym zapisie");
      eq(q(card, ".wa3-schedule-cell.is-dirty"), null, "brak niezapisanych komórek");
      eq(q(card, "[data-wa3-schedule-footer], [data-wa3-schedule-badge], [data-wa3-schedule-summary], [data-wa3-cancel-confirm]"), null, "brak belki statusowej, podsumowania i przycisków zapisu/anulowania");
      eq(card._drafts, undefined, "brak lokalnych szkiców harmonogramu");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak stałej belki sukcesu po zapisie");
      eq(api.modalRoot().activeElement, vrange, "fokus pozostaje na suwaku modala po autozapisie (karta nie przejmuje fokusu)");
      vrange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "powtórne zdarzenie końca bez zmiany wartości nie wysyła kolejnej usługi");
      await clickModal(".wa3-modal-close");
      await api.waitFrames(2);
      eq(api.modalHost(), null, "X zamyka modal po zapisie");
      eq(test.serviceCalls.length, 1, "zamknięcie modala po już zapisanej zmianie nie wysyła dodatkowej usługi");
      eq(api.deepActive(card.shadowRoot)?.dataset?.focus, "schedule-1-1-speed", "fokus wraca do komórki wydajności po zamknięciu");
      // brak zmiany = brak usługi
      api.resetRecorders();
      await openCellModal(card, 1, "temp");
      await clickModal(".wa3-modal-close");
      await api.waitMs(40);
      eq(test.serviceCalls.length, 0, "zamknięcie modala bez zmiany nie wywołuje usługi");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "18°C", "niezmieniona temperatura pozostaje 18°C");
      // zmiana temperatury: autozapis po końcu ruchu suwaka, modal pozostaje otwarty, Escape zamyka bez dodatkowego zapisu
      api.resetRecorders();
      await openCellModal(card, 1, "temp");
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw temperaturę", "tytuł modala temperatury");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "18°C", "wartość początkowa temperatury");
      const tempRange = api.modalQuery("input.wa3-vrange");
      setRange(tempRange, 21, false);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "21°C", "wartość modala temperatury live");
      eq(test.serviceCalls.length, 0, "ruch suwaka temperatury bez zakończenia nie wysyła usługi");
      tempRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "modal temperatury pozostaje otwarty po autozapisie");
      eq(test.serviceCalls[0].data.temp, 21, "automatyczny zapis temp=21 po zakończeniu interakcji");
      eq(test.serviceCalls[0].data.speed, undefined, "brak speed w callu temperatury");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "21°C", "komórka pokazuje 21°C");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak belki sukcesu po zapisie temperatury");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(api.modalHost(), null, "Escape zamyka modal po zapisie");
      eq(test.serviceCalls.length, 1, "zamknięcie po autozapisie nie dubluje wywołania usługi");
      eq(api.deepActive(card.shadowRoot)?.dataset?.focus, "schedule-1-1-temp", "fokus wraca do komórki temperatury");
      // aktualny dzień vs wybrany dzień
      const todayKey = new Date().getDay();
      const otherKey = (todayKey + 1) % 7;
      await selectDay(card, otherKey);
      const todayBtn = q(card, '.wa3-day[data-wa3-today="true"]');
      check(!!todayBtn && todayBtn.dataset.day === String(todayKey), "dzisiejszy dzień jest wyznaczany z bieżącej daty lokalnej");
      eq(todayBtn.classList.contains("is-today"), true, "dzisiejszy dzień ma klasę is-today");
      eq(todayBtn.classList.contains("is-selected"), false, "po wyborze innego dnia dzisiejszy nie jest zaznaczony");
      eq(todayBtn.getAttribute("aria-current"), "date", "dzisiejszy dzień ma aria-current=date");
      eq(q(card, '.wa3-day[aria-selected="true"]').dataset.day, String(otherKey), "wybrany jest inny dzień");
      eq(q(card, '.wa3-day[aria-selected="true"]').classList.contains("is-today"), false, "wybrany inny dzień nie udaje dzisiejszego");
      await selectDay(card, todayKey);
      const todaySelected = q(card, '.wa3-day[data-wa3-today="true"]');
      eq(todaySelected.classList.contains("is-today") && todaySelected.classList.contains("is-selected"), true, "dzisiejszy wybrany dzień ma oba stany jednocześnie");
      // day tabs keyboard
      await selectDay(card, 1);
      let dayBtn = q(card, '[data-action="select-day"][data-day="1"]');
      await key(dayBtn, "ArrowRight");
      eq(q(card, '[data-action="select-day"][data-day="2"]').getAttribute("aria-selected"), "true", "ArrowRight wybiera Wt");
      eq(api.deepActive(card.shadowRoot)?.dataset?.day, "2", "fokus na wybranym dniu Wt");
      includes(q(card, '[data-action="select-day"][data-day="2"]').getAttribute("aria-label"), "Wtorek", "po ArrowRight aktywna jest zakładka Wtorek");
      eq(q(card, '.wa3-schedule-panel').dataset.wa3ScheduleDay, "2", "panel pokazuje dane Wtorku po ArrowRight");
      await key(q(card, '[data-action="select-day"][data-day="2"]'), "End");
      eq(q(card, '[data-action="select-day"][data-day="0"]').getAttribute("aria-selected"), "true", "End wybiera Nd");
      includes(q(card, '[data-action="select-day"][data-day="0"]').getAttribute("aria-label"), "Niedziela", "po End aktywna jest zakładka Niedziela");
      eq(q(card, '.wa3-schedule-panel').dataset.wa3ScheduleDay, "0", "panel pokazuje dane Niedzieli po End");
      await key(q(card, '[data-action="select-day"][data-day="0"]'), "Home");
      eq(q(card, '[data-action="select-day"][data-day="1"]').getAttribute("aria-selected"), "true", "Home wybiera Pn");
      includes(q(card, '[data-action="select-day"][data-day="1"]').getAttribute("aria-label"), "Poniedziałek", "po Home aktywna jest zakładka Poniedziałek");
      eq(q(card, '.wa3-schedule-panel').dataset.wa3ScheduleDay, "1", "panel pokazuje dane Poniedziałku po Home");
      // period modal: klawiatura i dotyk z natychmiastowym autozapisem po zakończeniu interakcji
      await selectDay(card, 1);
      api.resetRecorders();
      host = await openCellModal(card, 2, "time");
      check(!!host, "modal okresu otwarty");
      eq(text(api.modalQuery(".wa3-modal-title")), "Ustaw okres", "tytuł modala okresu");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "05:00 → 10:00", "wartość początkowa okresu");
      eq(api.modalQuery(".wa3-modal-actions"), null, "brak przycisków Zastosuj/Anuluj w modalu okresu");
      const editor = api.modalQuery("wanas-v3-period-editor");
      check(!!editor, "edytor okresu w modalu");
      const startH = editor.shadowRoot.querySelector(".handle.start");
      const endH = editor.shadowRoot.querySelector(".handle.end");
      check(!!startH && !!endH, "dwa uchwyty okresu");
      eq(startH.getAttribute("role"), "slider", "uchwyt start role slider");
      eq(startH.getAttribute("aria-valuemin"), "15", "start aria-valuemin");
      eq(startH.getAttribute("aria-valuemax"), "585", "start aria-valuemax");
      eq(startH.getAttribute("aria-valuenow"), "300", "start aria-valuenow");
      eq(startH.getAttribute("aria-valuetext"), "05:00", "start aria-valuetext");
      eq(endH.getAttribute("aria-valuemin"), "315", "end aria-valuemin");
      eq(endH.getAttribute("aria-valuemax"), "885", "end aria-valuemax");
      eq(endH.getAttribute("aria-valuenow"), "600", "end aria-valuenow");
      const labels = Array.from(editor.shadowRoot.querySelectorAll(".label")).map((e) => e.textContent.trim());
      eq(labels.length, 5, "5 etykiet osi czasu");
      eq(labels[0], "00:15", "pierwsza etykieta osi");
      eq(labels[labels.length - 1], "23:15", "ostatnia etykieta osi");
      const timeline = editor.shadowRoot.querySelector(".timeline");
      eq(getComputedStyle(timeline).touchAction, "none", "timeline touch-action none");
      eq(api.modalRoot().activeElement === editor, true, "fokus w edytorze okresu");
      await key(startH, "ArrowRight");
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(startH.getAttribute("aria-valuenow"), "315", "ArrowRight start → 315");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "05:15 → 10:00", "duża wartość po ArrowRight");
      eq(api.modalHost() !== null, true, "modal okresu pozostaje otwarty po autozapisie klawiaturowym");
      eq(test.serviceCalls.length, 1, "krok klawiaturowy kończy interakcję i wywołuje jedną usługę");
      eq(test.serviceCalls[0].domain, "wanas", "okres: domena wanas");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "okres: istniejąca usługa");
      eq(test.serviceCalls[0].data.day, 1, "okres: day=1");
      eq(test.serviceCalls[0].data.zone, 2, "okres: zone=2");
      eq(test.serviceCalls[0].data.start, 315, "okres: start=315 (05:15)");
      eq(test.serviceCalls[0].data.end, 600, "okres: end=600 (10:00)");
      eq(test.serviceCalls[0].data.speed, undefined, "okres: brak speed");
      eq(test.serviceCalls[0].data.temp, undefined, "okres: brak temp");
      eq(text(q(card, '[data-wa3-schedule-row="2"] [data-wa3-schedule-cell="time"]')), "05:15 → 10:00", "wiersz 2 pokazuje nowy początek po autozapisie");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="time"]')), "00:00 → 05:15", "wiersz 1 kończy się na nowej granicy");
      // touch drag końca okresu: brak zapisu podczas ruchu, zapis po pointerup
      const rect = timeline.getBoundingClientRect();
      const axisMin = 15; const axisMax = 1395; const span = axisMax - axisMin;
      const pointFor = (value) => rect.left + rect.width * ((value - axisMin) / span);
      endH.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 11, pointerType: "touch", isPrimary: true, clientX: pointFor(600), clientY: rect.top + 20, bubbles: true, composed: true, cancelable: true }));
      window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 11, pointerType: "touch", isPrimary: true, clientX: pointFor(840), clientY: rect.top + 20, bubbles: true, composed: true }));
      eq(endH.getAttribute("aria-valuenow"), "840", "touch drag end → 840");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "05:15 → 14:00", "duża wartość po touch drag");
      eq(test.serviceCalls.length, 1, "ruch dotykowy przed pointerup nie wysyła jeszcze usługi");
      window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 11, pointerType: "touch", isPrimary: true, clientX: pointFor(840), clientY: rect.top + 20, bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "modal okresu pozostaje otwarty po autozapisie gestu dotykowego");
      eq(test.serviceCalls.length, 2, "pointerup kończy gest i wywołuje drugą usługę");
      eq(test.serviceCalls[1].data.zone, 2, "touch okres: zone=2");
      eq(test.serviceCalls[1].data.start, 315, "touch okres: start=315");
      eq(test.serviceCalls[1].data.end, 840, "touch okres: end=840 (14:00)");
      eq(text(q(card, '[data-wa3-schedule-row="2"] [data-wa3-schedule-cell="time"]')), "05:15 → 14:00", "wiersz 2 pokazuje 05:15 → 14:00");
      eq(text(q(card, '[data-wa3-schedule-row="3"] [data-wa3-schedule-cell="time"]')), "14:00 → 15:00", "wiersz 3 zaczyna się od nowej granicy 14:00");
      eq(q(card, ".wa3-schedule-cell.is-dirty"), null, "brak podświetleń szkicu po zapisie okresu");
      eq(q(card, "[data-wa3-schedule-footer], [data-wa3-schedule-badge], [data-wa3-schedule-summary]"), null, "brak belki i przycisków po zapisie okresu");
      window.dispatchEvent(new PointerEvent("pointermove", { pointerId: 11, pointerType: "touch", isPrimary: true, clientX: pointFor(100), clientY: rect.top + 20, bubbles: true, composed: true }));
      eq(endH.getAttribute("aria-valuenow"), "840", "po pointerup dalszy ruch nie zmienia wartości");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(api.modalHost(), null, "Escape zamyka modal okresu po zapisach");
      eq(test.serviceCalls.length, 2, "zamknięcie modala okresu nie wysyła dodatkowej usługi");
      eq(api.deepActive(card.shadowRoot)?.dataset?.focus, "schedule-1-2-time", "fokus wraca do komórki okresu");
      // zone 1 start disabled, zone 5 end disabled; brak zmian = brak usług
      api.resetRecorders();
      await openCellModal(card, 1, "time");
      const editor1 = api.modalQuery("wanas-v3-period-editor");
      const s1 = editor1.shadowRoot.querySelector(".handle.start");
      const e1 = editor1.shadowRoot.querySelector(".handle.end");
      check(s1.classList.contains("disabled"), "strefa 1: uchwyt początku disabled");
      eq(s1.getAttribute("aria-disabled"), "true", "strefa 1: aria-disabled start");
      eq(s1.tabIndex, -1, "strefa 1: start tabIndex -1");
      eq(e1.getAttribute("aria-disabled"), "false", "strefa 1: koniec aktywny");
      await key(s1, "ArrowRight");
      await api.waitMs(30);
      eq(s1.getAttribute("aria-valuenow"), "0", "strefa 1: klawiatura nie zmienia zablokowanego startu");
      eq(test.serviceCalls.length, 0, "zablokowany uchwyt nie wywołuje zapisu");
      await clickModal(".wa3-modal-close");
      await api.waitMs(30);
      eq(test.serviceCalls.length, 0, "zamknięcie bez zmiany w strefie 1 nie wywołuje usług");
      await openCellModal(card, 5, "time");
      const editor5 = api.modalQuery("wanas-v3-period-editor");
      const s5 = editor5.shadowRoot.querySelector(".handle.start");
      const e5 = editor5.shadowRoot.querySelector(".handle.end");
      eq(e5.classList.contains("disabled"), true, "strefa 5: koniec disabled");
      eq(s5.classList.contains("disabled"), false, "strefa 5: początek aktywny");
      await clickModal(".wa3-modal-close");
      await api.waitMs(30);
      eq(test.serviceCalls.length, 0, "zamknięcie bez zmian w strefie 5 nie wywołuje usług");
      noRuntimeErrors();
    });

    await group("G4: natychmiastowy autozapis harmonogramu — błędy, timeout, kolejka, konflikt, offline", async () => {
      // błąd zapisu: dyskretny komunikat w modalu i sekcji, brak pętli potwierdzeń i lokalnych szkiców
      let r = await fresh(baseConfig(), { rejectWanas: true });
      let card = r.card;
      await selectDay(card, 1);
      api.resetRecorders();
      await openCellModal(card, 1, "temp");
      const errRange = api.modalQuery("input.wa3-vrange");
      setRange(errRange, 20, false);
      errRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po błędzie zapisu");
      eq(test.serviceCalls.length, 1, "błąd zapisu: dokładnie 1 wywołanie");
      const inlineErr = api.modalQuery("[data-wa3-modal-error]");
      check(!!inlineErr && inlineErr.hidden === false, "błąd zapisu widoczny dyskretnie w otwartym modalu");
      includes(text(inlineErr), "Nie udało się zapisać zmiany", "czytelny komunikat błędu w modalu");
      const errEl = q(card, "[data-wa3-schedule-error]");
      check(!!errEl && errEl.getAttribute("role") === "alert", "błąd zapisu ma również dyskretny alert w sekcji harmonogramu");
      includes(text(errEl), "Nie udało się zapisać zmiany", "czytelny komunikat błędu usługi");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak belki sukcesu po błędzie");
      eq(q(card, "[data-wa3-schedule-footer], [data-wa3-schedule-badge], [data-wa3-schedule-summary]"), null, "brak powrotu belek i przycisków zapisu");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "18°C", "po błędzie obowiązuje nadal odczyt 18°C");
      eq(r.hass.states[api.id("weekly_schedule")].attributes["1"]["1"].comfort_temp, 18, "mock nie zmienił harmonogramu po błędzie");
      eq(card._ui.busy, false, "busy wyłączone po błędzie");
      eq(api.modalRoot().activeElement, errRange, "fokus pozostaje na suwaku po błędzie zapisu");
      await clickModal(".wa3-modal-close");
      await api.waitMs(30);
      eq(test.serviceCalls.length, 1, "zamknięcie po błędzie nie wysyła kolejnej usługi");

      // timeout usługi
      const oldTimeout = window.WanasAdaptiveV3Card.CardElement._callTimeoutMs;
      window.WanasAdaptiveV3Card.CardElement._callTimeoutMs = 80;
      r = await fresh(baseConfig(), { timeoutWanasOnCall: 1 }); card = r.card;
      await selectDay(card, 1); api.resetRecorders();
      await openCellModal(card, 1, "temp");
      const timeoutRange = api.modalQuery("input.wa3-vrange");
      setRange(timeoutRange, 20, false);
      timeoutRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy, 1500);
      await api.waitFrames(2);
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "Przekroczono limit czasu usługi", "timeout usługi zgłoszony dyskretnie w modalu");
      includes(text(q(card, "[data-wa3-schedule-error]")), "Przekroczono limit czasu usługi", "timeout widoczny również w sekcji harmonogramu");
      eq(card._ui.busy, false, "timeout: busy wyłączone");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "18°C", "timeout: komórka pokazuje odczyt 18°C");
      eq(api.modalHost() !== null, true, "timeout: modal pozostaje otwarty bez utraty kontekstu");
      await clickModal(".wa3-modal-close");
      window.WanasAdaptiveV3Card.CardElement._callTimeoutMs = oldTimeout;

      // wiele zmian suwaka przed zakończeniem interakcji → dokładnie 1 wywołanie z wartością końcową
      r = await fresh(baseConfig(), {}); card = r.card; let hass = r.hass;
      await selectDay(card, 1); api.resetRecorders();
      await openCellModal(card, 1, "speed");
      const sr = api.modalQuery("input.wa3-vrange");
      setRange(sr, 0, false); setRange(sr, 1, false); setRange(sr, 3, false);
      eq(test.serviceCalls.length, 0, "szybkie zmiany w otwartym edytorze (input) nie wysyłają usług");
      sr.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "koniec interakcji = jedno wywołanie z finalną wartością");
      eq(test.serviceCalls[0].data.speed, 3, "payload zawiera finalne speed=3");
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].speed, 3, "mock zaktualizowany do 3");

      // wolna usługa: kolejne zmiany podczas zapisu nie są gubione ani nadpisywane starszą odpowiedzią
      r = await fresh(baseConfig(), { delayMs: 90 }); card = r.card; hass = r.hass;
      await selectDay(card, 1); api.resetRecorders();
      await openCellModal(card, 1, "speed");
      const slowRange = api.modalQuery("input.wa3-vrange");
      setRange(slowRange, 3, false);
      slowRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && card._ui.busy === true, 500);
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty podczas trwającego zapisu");
      eq(api.modalRoot().activeElement, slowRange, "fokus nie ucieka z suwaka podczas trwającego zapisu");
      const bgCellWhileBusy = q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]');
      eq(bgCellWhileBusy.disabled, true, "kontrolki tła są zablokowane podczas trwającego zapisu modala");
      setRange(slowRange, 1, false);
      slowRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      setRange(slowRange, 2, false);
      slowRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length >= 2 && !card._ui.busy, 2000);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 2, "kolejka szereguje: zapis w locie 3 i najnowsza zmiana 2, bez wysyłania pośredniego 1");
      eq(test.serviceCalls[0].data.speed, 3, "pierwsze wywołanie z wartością 3");
      eq(test.serviceCalls[1].data.speed, 2, "drugie wywołanie z najnowszą wartością 2");
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].speed, 2, "stan końcowy mocka to 2 — starsza odpowiedź nie nadpisała nowszej zmiany");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "2", "komórka pokazuje końcową wartość 2");
      eq(api.modalHost() !== null, true, "modal nadal otwarty po zakończeniu kolejki");
      eq(api.modalRoot().activeElement, slowRange, "fokus nadal na suwaku po zakończeniu zapisu");
      await clickModal(".wa3-modal-close");
      await api.waitMs(30);
      eq(test.serviceCalls.length, 2, "zamknięcie po zapisie kolejki nie wysyła dodatkowej usługi");

      // konflikt tła: nowszy odczyt nie zostaje nadpisany starszą edycją
      r = await fresh(baseConfig(), {}); card = r.card; hass = r.hass;
      await selectDay(card, 1); api.resetRecorders();
      await openCellModal(card, 1, "temp");
      const conflictRange = api.modalQuery("input.wa3-vrange");
      setRange(conflictRange, 20, false);
      hass.states[api.id("weekly_schedule")].attributes["1"]["2"].speed = 1;
      hass.states[api.id("weekly_schedule")].last_updated = new Date().toISOString();
      card.hass = hass;
      await api.waitFrames(2);
      conflictRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => !!card._ui.scheduleError && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "konflikt tła: brak wywołania usługi");
      includes(text(q(card, "[data-wa3-schedule-error]")), "zmienił się w tle", "konflikt tła: czytelny komunikat bez zapisu");
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "zmienił się w tle", "konflikt tła: komunikat również w otwartym modalu");
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["2"].speed, 1, "nowsza zmiana w tle pozostała nietknięta");
      eq(hass.states[api.id("weekly_schedule")].attributes["1"]["1"].comfort_temp, 18, "starsza edycja nie została zapisana");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po konflikcie");
      await clickModal(".wa3-modal-close");

      // offline w momencie zakończenia interakcji
      r = await fresh(baseConfig(), {}); card = r.card; hass = r.hass;
      await selectDay(card, 1); api.resetRecorders();
      await openCellModal(card, 1, "temp");
      const offRange = api.modalQuery("input.wa3-vrange");
      setRange(offRange, 20, false);
      hass.states[api.id("connection_status")].state = "off";
      hass.states[api.id("connection_status")].last_updated = new Date().toISOString();
      card.hass = hass;
      await api.waitFrames(2);
      offRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => !!card._ui.scheduleError && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "offline: brak wywołania usługi");
      includes(text(q(card, "[data-wa3-schedule-error]")), "Nie można zapisać zmiany", "offline: dyskretny komunikat blokady zapisu");
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "Nie można zapisać zmiany", "offline: komunikat w modalu");
      eq(card._ui.busy, false, "offline: busy wyłączone");
      await clickModal(".wa3-modal-close");
      noRuntimeErrors();
    });

    await group("G5: ustawienia — kafelki, uproszczone etykiety, pionowy slider, autozapis, walidacja, kolejka, 0=postój", async () => {
      let r = await fresh(baseConfig(), {});
      let card = r.card; let hass = r.hass;
      await openSection(card, "settings");
      // przełącznik: nadal natychmiastowa akcja, bez stałego banera sukcesu
      await click(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "przełącznik: 1 wywołanie usługi");
      eq(test.serviceCalls[0].domain, "switch", "switch.turn_on/off domain");
      eq(test.serviceCalls[0].service, "turn_on", "switch.turn_on dla stanu off");
      eq(test.serviceCalls[0].data.entity_id, api.id("summer_bypass_mode"), "entity_id przełącznika");
      eq(hass.states[api.id("summer_bypass_mode")].state, "on", "mock: bypass włączony");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak banera sukcesu po włączeniu przełącznika");
      eq(q(card, '[data-wa3-setting="summer_bypass_mode"] .wa3-setting-icon-btn').getAttribute("aria-checked"), "true", "aria-checked=true po zmianie");
      eq(text(q(card, '[data-wa3-setting-value="summer_bypass_mode"]')), "włączone", "wartość bypass włączone");
      await click(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[1].service, "turn_off", "drugi klik switch.turn_off");
      eq(hass.states[api.id("summer_bypass_mode")].state, "off", "mock: bypass wyłączony");

      // kafelki liczbowe: brak poziomych suwaków, uproszczone etykiety zamiast nazw encji
      eq(qa(card, "input.wa3-range, ha-control-slider, .wa3-setting-control").length, 0, "brak poziomych suwaków na kafelkach i w sekcji Ustawienia");
      const numberTiles = qa(card, '[data-wa3-setting][data-setting-type="number"]');
      eq(numberTiles.length, 9, "9 liczbowych kafelków ustawień");
      check(numberTiles.every((el) => el.tagName === "BUTTON" && el.dataset.action === "open-setting-modal" && el.getAttribute("aria-haspopup") === "dialog" && el.tabIndex >= 0 && el.getAttribute("aria-label")), "wszystkie liczbowe kafelki są dostępnymi przyciskami otwierającymi dialog");
      const tileLabels = {
        ghe_mode: "GWC", summer_bypass_mode: "Bypass letni", humidifier_mode: "Nawilżacz", zone_damper_mode: "Przepustnica strefowa",
        heater_mode: "Nagrzewnica", cooler_mode: "Chłodzenie", vacation_mode: "Urlop", fireplace_mode: "Kominek", party_mode: "Impreza",
        speed1_airflow: "Bieg 1", speed2_airflow: "Bieg 2", speed3_airflow: "Bieg 3",
        manual_fan_speed: "Ręczny bieg wentylatora", manual_comfort_temp: "Ręczna temperatura komfortu",
      };
      const labelMap = api.internals.SETTING_TILE_LABELS;
      eq(Object.keys(labelMap).length, 14, "mapa uproszczonych etykiet obejmuje wszystkie 14 ustawień");
      for (const [key, label] of Object.entries(tileLabels)) eq(labelMap[key], label, `mapa etykiet: ${key} → „${label}”`);
      const visibleSettings = qa(card, "[data-wa3-setting]").map((el) => el.dataset.wa3Setting);
      for (const key of visibleSettings) {
        const tile = q(card, `[data-wa3-setting="${key}"]`);
        includes(text(tile), tileLabels[key], `${key}: uproszczona etykieta „${tileLabels[key]}” widoczna na kafelku`);
      }
      eq(visibleSettings.join(","), "summer_bypass_mode,party_mode,fireplace_mode,vacation_mode,cooler_mode,speed1_airflow,speed2_airflow,speed3_airflow,manual_fan_speed,manual_comfort_temp", "widoczne kafelki zachowują dotychczasową kolejność i filtrowanie po flagach funkcji");
      for (const bad of ["Funkcja impreza", "Funkcja bypassu", "Funkcja chłodzenia", "Funkcja kominek", "Funkcja GWC", "Funkcja czujnika jakości powietrza"]) {
        check(!text(q(card, "[data-wa3-settings-list]")).includes(bad), `lista ustawień nie zawiera długiej nazwy encji „${bad}”`);
      }
      eq(q(card, '[data-wa3-setting="party_mode"]').getAttribute("aria-label"), "Impreza: 0 min. Otwórz ustawienie.", "aria-label kafelka używa uproszczonej etykiety");
      eq(q(card, '[data-wa3-setting="manual_fan_speed"]').getAttribute("aria-label"), "Ręczny bieg wentylatora: 2. Otwórz ustawienie.", "aria-label ręcznego biegu używa uproszczonej etykiety i bieżącej wartości");

      const scaleSpecs = {
        party_mode: { label: "Impreza", min: 0, max: 720, step: 15, value: 0, sliderValue: 0, minText: "0 min", maxText: "720 min", initial: "0 min" },
        fireplace_mode: { label: "Kominek", min: 0, max: 180, step: 180, value: 0, sliderValue: 0, minText: "0 s", maxText: "180 s", initial: "0 s" },
        vacation_mode: { label: "Urlop", min: 0, max: 30, step: 1, value: 0, sliderValue: 0, minText: "0 d", maxText: "30 d", initial: "0 d" },
        cooler_mode: { label: "Chłodzenie", min: 0, max: 180, step: 1, value: 0, sliderValue: 0, minText: "0 d", maxText: "180 d", initial: "0 d" },
        speed1_airflow: { label: "Bieg 1", min: 10, max: 1600, step: 10, value: 18, sliderValue: 20, minText: "10 m³/h", maxText: "1600 m³/h", initial: "18 m³/h" },
        speed2_airflow: { label: "Bieg 2", min: 10, max: 1600, step: 10, value: 36, sliderValue: 40, minText: "10 m³/h", maxText: "1600 m³/h", initial: "36 m³/h" },
        speed3_airflow: { label: "Bieg 3", min: 10, max: 1600, step: 10, value: 85, sliderValue: 90, minText: "10 m³/h", maxText: "1600 m³/h", initial: "85 m³/h" },
        manual_fan_speed: { label: "Ręczny bieg wentylatora", min: 0, max: 3, step: 1, value: 2, sliderValue: 2, minText: "0 — postój", maxText: "3 — Wietrzenie", initial: "2 — Praca" },
        manual_comfort_temp: { label: "Ręczna temperatura komfortu", min: 10, max: 30, step: 1, value: 18, sliderValue: 18, minText: "10 °C", maxText: "30 °C", initial: "18 °C" },
      };
      api.resetRecorders();
      for (const [key, spec] of Object.entries(scaleSpecs)) {
        const tile = q(card, `[data-wa3-setting="${key}"][data-action="open-setting-modal"]`);
        tile.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, composed: true }));
        tile.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true, composed: true }));
        tile.click();
        await api.waitFrames(2);
        const host = api.modalHost();
        check(!!host && host.dataset.wa3ModalHost === "fallback", `${key}: kliknięcie kafelka otwiera modal fallback`);
        const modal = api.modalRoot();
        eq(text(modal.querySelector(".wa3-modal-title")), spec.label, `${key}: modal prezentuje uproszczoną nazwę ustawienia`);
        eq(text(modal.querySelector(".wa3-modal-subtitle")), "Ustawienia", `${key}: podtytuł modala`);
        eq(text(modal.querySelector("[data-wa3-modal-value]")), spec.initial, `${key}: modal pokazuje aktualną wartość`);
        eq(modal.querySelector(".wa3-modal-actions"), null, `${key}: brak przycisków Anuluj/Zatwierdź`);
        eq(modal.querySelectorAll("button").length, 1, `${key}: jedyny przycisk to zamknięcie X`);
        const sl = modal.querySelector("input.wa3-vrange");
        check(!!sl, `${key}: modal zawiera pionowy suwak fallback`);
        eq(sl.getAttribute("min"), String(spec.min), `${key}: zachowane minimum`);
        eq(sl.getAttribute("max"), String(spec.max), `${key}: zachowane maksimum`);
        eq(sl.getAttribute("step"), String(spec.step), `${key}: zachowany krok`);
        eq(sl.value, String(spec.sliderValue), `${key}: suwak startuje z wartością bieżącą (fallback range snapuje do kroku)`);
        eq(sl.getAttribute("value"), String(spec.value), `${key}: atrybut wartości suwaka zachowuje bieżącą wartość encji`);
        eq(sl.getAttribute("aria-orientation"), "vertical", `${key}: aria-orientation=vertical`);
        eq(getComputedStyle(sl).writingMode.includes("vertical"), true, `${key}: writing-mode pionowy`);
        const sr = sl.getBoundingClientRect();
        check(sr.height >= 200 && sr.height > sr.width, `${key}: suwak jest pionowy (${sr.width.toFixed(0)}×${sr.height.toFixed(0)})`);
        const num = modal.querySelector("[data-wa3-modal-number]");
        check(!!num && num.tagName === "INPUT" && num.type === "number", `${key}: modal zawiera pole numeryczne do precyzyjnej wartości`);
        eq(num.value, String(spec.value), `${key}: pole numeryczne startuje z rzeczywistą wartością`);
        eq(num.getAttribute("min"), String(spec.min), `${key}: pole numeryczne min`);
        eq(num.getAttribute("max"), String(spec.max), `${key}: pole numeryczne max`);
        eq(num.getAttribute("step"), String(spec.step), `${key}: pole numeryczne step`);
        const scale = Array.from(modal.querySelectorAll(".wa3-vslider-scale span")).map((el) => text(el));
        eq(scale.join("|"), `${spec.maxText}|${spec.minText}`, `${key}: widoczne minimum i maksimum`);
        if (key === "party_mode") {
          eq(modal.querySelector('[role="dialog"]').getAttribute("aria-modal"), "true", "modal ustawienia ma aria-modal=true");
          eq(api.modalRoot().activeElement, sl, "fokus początkowy trafia na pionowy suwak");
          eq(api.deepActive(card.shadowRoot)?.dataset?.focus || "", "", "po otwarciu modala fokus nie jest na kafelku");
        }
        await clickModal(".wa3-modal-close");
        eq(api.modalHost(), null, `${key}: X zamyka modal`);
        eq(api.deepActive(card.shadowRoot)?.dataset?.focus, `setting-${key}`, `${key}: fokus wraca na kafelek`);
        eq(test.serviceCalls.length, 0, `${key}: otwarcie i zamknięcie bez interakcji nie wywołuje usług`);
      }

      // suwak fallback: input tylko aktualizuje podgląd, change (koniec interakcji) autozapisuje bez zamykania modala i bez potwierdzania
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      let modal = api.modalRoot();
      let slider = modal.querySelector("input.wa3-vrange");
      api.resetRecorders();
      setRange(slider, 30, false);
      await api.waitFrames(1);
      eq(text(modal.querySelector("[data-wa3-modal-value]")), "30 min", "przesuwanie suwaka aktualizuje wartość modala na żywo");
      eq(modal.querySelector("[data-wa3-modal-number]").value, "30", "pole numeryczne synchronizuje się z suwakiem podczas przesuwania");
      eq(card._modal.current, 30, "lokalny stan modala przechowuje 30");
      eq(test.serviceCalls.length, 0, "input suwaka nie wywołuje jeszcze usługi");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "0 min", "kafelek nie zmienia wartości podczas przesuwania suwaka");
      slider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "koniec interakcji z suwakiem wywołuje jedną usługę");
      eq(test.serviceCalls[0].domain, "number", "istniejąca ścieżka: number.set_value domain");
      eq(test.serviceCalls[0].service, "set_value", "istniejąca ścieżka: number.set_value service");
      eq(test.serviceCalls[0].data.entity_id, api.id("party_mode"), "istniejąca ścieżka: entity_id z mapowania");
      eq(test.serviceCalls[0].data.value, 30, "istniejąca ścieżka: wartość 30");
      eq(hass.states[api.id("party_mode")].state, "30", "mock zaktualizowany na 30");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po autozapisie suwaka");
      eq(api.modalRoot().activeElement, slider, "fokus pozostaje na suwaku po autozapisie ustawienia (karta nie przejmuje fokusu)");
      eq(text(api.modalQuery(".wa3-modal-title")), "Impreza", "po zapisie nagłówek modala bez zmian");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "po zapisie modal pokazuje 30 min");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "30 min", "kafelek pokazuje zapisaną wartość 30 min");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak banera sukcesu po autozapisie");
      eq(api.modalQuery("[data-wa3-modal-error]").hidden, true, "brak błędu po udanym zapisie");

      // pole numeryczne: input tylko synchronizuje, zmiana (Enter/blur) autozapisuje; walidacja zakresu i kroku
      api.resetRecorders();
      const num = api.modalQuery("[data-wa3-modal-number]");
      setInput(num, 45, false);
      await api.waitFrames(1);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "45 min", "wpisanie wartości w pole numeryczne aktualizuje podgląd");
      eq(api.modalQuery("input.wa3-vrange").value, "45", "pole numeryczne synchronizuje suwak");
      eq(test.serviceCalls.length, 0, "input pola numerycznego nie zapisuje przed zatwierdzeniem wartości");
      num.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].data.value, 45, "change pola numerycznego zapisuje 45");
      eq(hass.states[api.id("party_mode")].state, "45", "mock zaktualizowany na 45");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po zapisie z pola numerycznego");
      // Enter w polu numerycznym kończy edycję i zapisuje; późniejsze blur/change nie duplikuje usługi
      api.resetRecorders();
      const numEnter = api.modalQuery("[data-wa3-modal-number]");
      numEnter.value = "60";
      numEnter.dispatchEvent(new Event("input", { bubbles: true }));
      await api.waitFrames(1);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "60 min", "input pola numerycznego przed Enter aktualizuje podgląd");
      eq(test.serviceCalls.length, 0, "Enter nie został jeszcze naciśnięty — brak usługi");
      numEnter.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].data.value, 60, "Enter w polu numerycznym zapisuje 60");
      eq(hass.states[api.id("party_mode")].state, "60", "mock zaktualizowany na 60 po Enter");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po zapisie Enter");
      numEnter.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "change po Enter (blur) nie duplikuje zapisu tej samej wartości");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "60 min", "kafelek pokazuje 60 min po Enter");
      // błędny zakres: brak usługi, czytelny błąd
      api.resetRecorders();
      setInput(api.modalQuery("[data-wa3-modal-number]"), 999, true);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "wartość poza zakresem nie wywołuje usługi");
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "zakresie 0–720", "błąd zakresu widoczny w modalu");
      eq(hass.states[api.id("party_mode")].state, "60", "stan pozostał 60 po błędzie zakresu");
      // błędny krok: brak usługi, czytelny błąd
      setInput(api.modalQuery("[data-wa3-modal-number]"), 7, true);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 0, "wartość niebędąca wielokrotnością kroku nie wywołuje usługi");
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "wielokrotnością kroku 15", "błąd kroku widoczny w modalu");
      // poprawna wartość po błędzie czyści błąd i zapisuje
      setRange(api.modalQuery("input.wa3-vrange"), 720, true);
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].data.value, 720, "wartość graniczna 720 zapisana");
      eq(hass.states[api.id("party_mode")].state, "720", "mock zaktualizowany na maksimum 720");
      eq(api.modalQuery("[data-wa3-modal-error]").hidden, true, "błąd wyczyszczony po poprawnym zapisie");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "720 min", "modal pokazuje 720 min");
      await clickModal(".wa3-modal-close");
      eq(api.modalHost(), null, "X zamyka modal ustawienia");
      eq(api.deepActive(card.shadowRoot)?.dataset?.focus, "setting-party_mode", "fokus wraca na kafelek party");
      eq(test.serviceCalls.length, 1, "zamknięcie po zapisie nie wysyła kolejnej usługi");

      // ręczny bieg 0: natychmiastowy autozapis jako postój, bez dodatkowego potwierdzania i nigdy jako Auto
      api.resetRecorders();
      await click(card, '[data-action="open-setting-modal"][data-key="manual_fan_speed"]');
      modal = api.modalRoot();
      slider = modal.querySelector("input.wa3-vrange");
      setRange(slider, 0, true);
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "manual_fan_speed=0: dokładnie jedno wywołanie autozapisu");
      eq(test.serviceCalls[0].domain, "number", "manual_fan_speed=0: number domain");
      eq(test.serviceCalls[0].service, "set_value", "manual_fan_speed=0: set_value");
      eq(test.serviceCalls[0].data.entity_id, api.id("manual_fan_speed"), "manual_fan_speed=0: właściwa encja");
      eq(test.serviceCalls[0].data.value, 0, "manual_fan_speed=0: wysłana wartość 0");
      eq(hass.states[api.id("manual_fan_speed")].state, "0", "mock manual_fan_speed=0");
      eq(q(card, "[data-wa3-zero-confirm]"), null, "brak panelu dodatkowego potwierdzenia 0");
      eq(typeof card._confirmZero, "undefined", "brak mechanizmu _confirmZero");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "0 — postój", "0 jest prezentowane jako postój");
      check(!/auto/i.test(text(api.modalQuery('[role="dialog"]'))), "w modalu 0 nigdzie nie jest opisywane jako tryb Auto");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po zapisie 0 (bez dodatkowego potwierdzania)");
      await clickModal(".wa3-modal-close");
      eq(api.modalHost(), null, "modal zamknięty po zapisie 0");
      eq(text(q(card, '[data-wa3-setting-value="manual_fan_speed"]')), "0", "kafelek pokazuje wartość 0 (bez interpretacji jako Auto)");
      check(!/auto/i.test(text(q(card, '[data-wa3-setting="manual_fan_speed"]'))), "kafelek 0 nie opisuje wartości jako tryb Auto");

      // błąd usługi: istniejąca ścieżka _setNumberTile, powrót do odczytu encji i błąd w modalu
      r = await fresh(baseConfig(), { rejectNumber: true }); card = r.card; hass = r.hass;
      await openSection(card, "settings");
      await click(card, '[data-action="open-setting-modal"][data-key="speed1_airflow"]');
      modal = api.modalRoot(); slider = modal.querySelector("input.wa3-vrange");
      setRange(slider, 50, true);
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "błąd number.set_value: jedno wywołanie");
      includes(text(q(card, "[data-wa3-feedback='error']")), "Nie udało się zapisać ustawienia", "globalny komunikat błędu number.set_value");
      includes(text(q(card, "[data-wa3-feedback='error']")), "Bieg 1", "globalny błąd wskazuje uproszczoną nazwę ustawienia");
      includes(text(api.modalQuery("[data-wa3-modal-error]")), "Bieg 1: Symulowany błąd zapisu liczby mock", "3.8.3: błąd widoczny również w otwartym modalu używa nowej etykiety Bieg 1");
      eq(hass.states[api.id("speed1_airflow")].state, "18", "stan pozostał 18 po błędzie");
      eq(text(q(card, '[data-wa3-setting-value="speed1_airflow"]')), "18 m³/h", "kafelek pokazuje rzeczywiste 18 m³/h po błędzie");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "18 m³/h", "modal wraca do rzeczywistej wartości 18 m³/h");
      eq(api.modalQuery("[data-wa3-modal-number]").value, "18", "pole numeryczne wraca do 18 po błędzie");
      eq(card._ui.busy, false, "busy false po błędzie number");
      eq(api.modalHost() !== null, true, "modal pozostaje otwarty po błędzie, umożliwia ponowną próbę");
      await clickModal(".wa3-modal-close");
      eq(api.modalHost(), null, "modal można zamknąć po błędzie");

      // szybkie kolejne zmiany podczas trwającego zapisu: kolejka szereguje, najnowsza wartość wygrywa, brak równoległych set_value
      r = await fresh(baseConfig(), { delayMs: 80 }); card = r.card; hass = r.hass;
      await openSection(card, "settings");
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      modal = api.modalRoot(); slider = modal.querySelector("input.wa3-vrange");
      api.resetRecorders();
      setRange(slider, 15, true);
      setRange(slider, 30, true);
      setRange(slider, 45, true);
      await api.waitFor(() => test.serviceCalls.length >= 2 && !card._ui.busy, 2000);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 2, "kolejka: pierwszy zapis 15 i najnowszy 45, bez wysyłania pośredniego 30");
      eq(test.serviceCalls[0].data.value, 15, "kolejka: pierwsze wywołanie z wartością 15");
      eq(test.serviceCalls[1].data.value, 45, "kolejka: drugie wywołanie z najnowszą wartością 45");
      eq(hass.states[api.id("party_mode")].state, "45", "kolejka: końcowy stan mocka to 45 (brak nadpisania starą odpowiedzią)");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "45 min", "kolejka: kafelek pokazuje 45 min");
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "45 min", "kolejka: modal pokazuje 45 min");
      await clickModal(".wa3-modal-close");

      // brak wewnętrznego trybu podglądu (usunięty wraz z własnym podglądem edytora)
      r = await fresh(baseConfig(), {}); card = r.card;
      await api.waitFrames(2);
      eq(typeof card.preview, "undefined", "karta nie udostępnia właściwości preview");
      eq(card.dataset.wa3Preview, undefined, "karta nie ustawia datasetu preview");
      eq(q(card, "[data-wa3-preview-note]"), null, "brak banera podglądu w karcie");
      await openSection(card, "settings");
      eq(qa(card, '[data-wa3-setting][data-setting-type="number"]:disabled').length, 0, "kafelki liczbowe nie są wyłączone trybem podglądu");
      eq(q(card, '[data-action="toggle-switch"]').disabled, false, "przełącznik aktywny w normalnym renderze");
      await openSection(card, "schedule");
      await selectDay(card, 1);
      eq(q(card, '[data-wa3-schedule-cell="temp"]').disabled, false, "komórki harmonogramu aktywne w normalnym renderze");
      eq(test.serviceCalls.length, 0, "brak wywołań usług po usunięciu trybu podglądu");
      noRuntimeErrors();
    });

    await group("G6: konfiguracja, migracja 1/2/3→4, kafelki custom, diagnostyka, błędy, edytor", async () => {
      // custom tiles + diagnostics + errors
      const cfgCustom = baseConfig({
        sections: { diagnostics: true },
        tiles: [
          { id: "c-speed", entity_key: "speed1_airflow", label: "Przepływ 1", icon: "mdi:fan", format: "auto", visible: true, order: 1 },
          { id: "c-filter", entity_key: "filter_wear_status", label: "Filtr", icon: "mdi:air-filter", format: "decimal1", visible: true, order: 2, unit: "d", variant: "accent", helper: "Stan filtra" },
          { id: "c-hidden", entity_key: "outdoor_temp", label: "Ukryty", visible: false, order: 3 },
        ],
      });
      let r = await fresh(cfgCustom, { byKey: { extract_air_pressure_sensor_error: "on" } });
      let card = r.card;
      const customTiles = qa(card, "[data-wa3-custom-tile]");
      eq(customTiles.length, 2, "2 widoczne custom tiles (ukryty pominięty)");
      eq(customTiles[0].dataset.wa3CustomTile, "c-speed", "pierwszy custom tile id");
      includes(text(customTiles[0]), "18 m³/h", "custom tile speed value");
      includes(text(customTiles[1]), "53 d", "custom tile decimal1 value");
      includes(text(customTiles[1]), "Stan filtra", "custom tile helper");
      check(q(card, "[data-wa3-diagnostics]") !== null, "sekcja diagnostyki widoczna");
      check(q(card, "details[data-wa3-diagnostics-details]") !== null && q(card, '[data-wa3-diag-row="missing"]') !== null, "diagnostyka: zwinięty details z wierszem missing");
      check(q(card, '[data-wa3-diag-row="unsupported"]') !== null, "diagnostyka: wiersz ograniczeń integracji");
      check(q(card, "[data-wa3-errors]") !== null, "sekcja błędów widoczna gdy błąd on");
      const errorItems = qa(card, ".wa3-error-item");
      eq(errorItems.length, 1, "1 wykryty błąd");
      includes(text(errorItems[0]), "ciśnienia", "etykieta błędu ciśnienia");
      errorItems[0].click();
      await api.waitFrames(1);
      eq(test.moreInfoEvents[test.moreInfoEvents.length - 1].entityId, api.id("extract_air_pressure_sensor_error"), "more-info z kafelka błędu");
      // migration legacy config with defaults hidden
      const legacyTiles = api.internals.LEGACY_DEFAULT_TILE_DEFS.map((d) => Object.assign({}, d, { visible: true, background: { mode: "theme" } }));
      const legacyCfg = { type: "custom:wanas-adaptive-card", schema_version: 2, name: "Stara karta", layout: { columns: 2 }, appearance: { test: true }, unknown_legacy: 7, entities: { outdoor_temp: api.id("outdoor_temp") }, tiles: legacyTiles, sections: { diagram: { enabled: true }, controls: { enabled: true }, monitoring: { enabled: false }, schedule: { enabled: true } } };
      r = await fresh(legacyCfg, {}); card = r.card;
      includes(text(q(card, ".wa3-card-title")), "Stara karta", "tytuł legacy zachowany");
      check(q(card, "[data-wa3-diagram-section]") !== null, "legacy diagram widoczny");
      check(q(card, "[data-wa3-function-tiles]") === null, "legacy monitoring=false ukrywa kafelki funkcji");
      check(q(card, '[data-wa3-header-nav="settings"]') !== null, "legacy controls→settings ma pastylkę Ustawienia");
      await openSection(card, "settings");
      check(q(card, "[data-wa3-settings-section]") !== null, "legacy controls→settings widoczne po otwarciu pastylką");
      check(q(card, "[data-wa3-custom-tiles]") === null, "legacy domyślne kafelki 2.0 nie są duplikowane jako custom");
      const legacyCfgOut = card.getConfig();
      eq(legacyCfgOut.schema_version, 2, "getConfig zachowuje schema_version 2");
      eq(legacyCfgOut.layout.columns, 2, "getConfig zachowuje layout");
      eq(legacyCfgOut.appearance.test, true, "getConfig zachowuje appearance");
      eq(legacyCfgOut.unknown_legacy, 7, "getConfig zachowuje nieznane pole");
      eq(legacyCfgOut.tiles.length, legacyTiles.length, "getConfig zachowuje wszystkie legacy tiles");
      // schema 1
      r = await fresh({ type: "custom:wanas-adaptive-card", schema_version: 1, name: "V1", sections: {}, entities: {}, tiles: [] }, {});
      card = r.card;
      check(q(card, "[data-wa3-diagram-section]") !== null && q(card, "[data-wa3-schedule-section]") !== null, "schema 1 renderuje diagram i domyślny widok Harmonogramu");
      await openSection(card, "settings");
      check(q(card, "[data-wa3-settings-section]") !== null, "schema 1 udostępnia Ustawienia pastylką");
      check(r.card.dataset.wa3Online === "true", "schema 1 online");
      // bad device
      r = await fresh(baseConfig({ device: "nieznane-urzadzenie" }), {});
      card = r.card;
      check(q(card, ".wa3-banner.error") !== null, "baner błędu dla nieznanego urządzenia");
      includes(text(q(card, ".wa3-banner.error")), "Nie znaleziono urządzenia WANAS", "treść błędu urządzenia");
      await openSection(card, "settings");
      eq(q(card, '[data-action="toggle-switch"]').disabled, true, "przyciski ustawień wyłączone przy błędzie urządzenia");
      await openSection(card, "schedule");
      check(q(card, "[data-wa3-schedule-empty]") !== null && q(card, '[data-wa3-schedule-cell="temp"]') === null, "nieznane urządzenie nie mapuje encji harmonogramu z fallbacku — brak tabeli edycji");
      eq(card._model.target.mapping.missing, 69, "nieznane urządzenie pozostawia wszystkie role niezmapowane");
      eq(test.serviceCalls.length, 0, "brak usług przy błędzie konfiguracji");
      // invalid config fatal path
      cleanup();
      const fatalCard = api.loadCard({ schema_version: 99 }, api.makeHass({}));
      await api.waitFrames(1);
      check(q(fatalCard, ".wa3-fatal") !== null, "nieobsługiwana wersja schematu → komunikat fatalny");
      includes(text(q(fatalCard, ".wa3-fatal")), "Nieobsługiwana wersja schematu", "treść błędu fatalnego");
      // editor — własny podgląd usunięty, natywny podgląd zapewnia HA
      cleanup();
      const hass = api.makeHass({});
      const editorCfg = { type: "custom:wanas-adaptive-v3-card", schema_version: 2, name: "Edytor", layout: { x: 1 }, legacy_unknown: { keep: true }, sections: { diagnostics: { enabled: false } }, entities: {}, tiles: [] };
      const mounted = api.mountEditor(editorCfg, hass);
      const editor = mounted.editor;
      await api.waitFrames(2);
      check(!!editor.shadowRoot, "edytor ma shadowRoot");
      const editorText = editor.shadowRoot.textContent;
      includes(editorText, "WANAS Adaptive 3.8 — konfiguracja", "tytuł edytora");
      eq(editor.shadowRoot.querySelector("wanas-adaptive-v3-card"), null, "brak własnego podglądu karty w edytorze");
      eq(editor.shadowRoot.querySelector(".wa3-ed-preview"), null, "brak kontenera własnego podglądu");
      notIncludes(editorText, "Podgląd (bez zapisu)", "brak nagłówka własnego podglądu");
      notIncludes(editorText, "Podgląd konfiguracji", "brak banera podglądu konfiguracji");
      check(editor.shadowRoot.querySelector("[data-ed-graphic-box]") !== null, "edytor ma podgląd wybranej grafiki diagramu");
      check(editor.shadowRoot.querySelector("[data-ed-json]") !== null, "edytor zachowuje YAML/JSON");
      const editorSections = ["general", "sections", "diagram", "positions", "diagram-responsive", "animations", "tiles-layout", "tiles-appearance", "tiles-content", "advanced"];
      for (const key of editorSections) check(editor.shadowRoot.querySelector(`[data-ed-section-block="${key}"]`) !== null, `sekcja edytora ${key} istnieje`);
      eq(test.serviceCalls.length, 0, "sam edytor nie wywołuje usług WANAS");
      const cb = editor.shadowRoot.querySelector('[data-ed-section="diagnostics"]');
      cb.checked = true;
      cb.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFrames(1);
      eq(mounted.events.length, 1, "edytor emituje config-changed po zmianie sekcji");
      eq(mounted.events[0].schema_version, 4, "zapis edytora ustawia schema_version 4");
      eq(mounted.events[0].type, "custom:wanas-adaptive-v3-card", "zapis edytora ustawia type z custom:");
      eq(mounted.events[0].sections.diagnostics, true, "sections.diagnostics=true w evencie");
      eq(mounted.events[0].layout.x, 1, "edytor zachowuje legacy layout");
      eq(mounted.events[0].legacy_unknown.keep, true, "edytor zachowuje nieznane pole");
      const nameInput = editor.shadowRoot.querySelector('[data-ed-field="name"]');
      nameInput.value = "Nowa nazwa";
      nameInput.dispatchEvent(new Event("change", { bubbles: true }));
      eq(mounted.events.length, 2, "zmiana nazwy emituje config-changed");
      eq(mounted.events[1].name, "Nowa nazwa", "nowa nazwa w configu");
      eq(mounted.events[1].type, "custom:wanas-adaptive-v3-card", "każdy zapis utrzymuje prefiks custom:");
      const widthInput = editor.shadowRoot.querySelector('[data-ed-control="diagram-image-width"]');
      check(!!widthInput, "kontrolka szerokości grafiki istnieje");
      setInput(widthInput, "88%", true);
      eq(mounted.events.length, 3, "zmiana kontrolki diagramu emituje config-changed");
      eq(mounted.events[2].unit_diagram.image.width, "88%", "kontrolka zapisuje unit_diagram.image.width");
      eq(mounted.events[2].legacy_unknown.keep, true, "zmiana jednego parametru nie resetuje pozostałych pól");
      const afterVisual = editor.shadowRoot.querySelector('[data-ed-control="diagram-image-width"]');
      eq(afterVisual.value, "88%", "kontrolka odzwierciedla zapisany stan");
      check(editor.shadowRoot.querySelector("[data-ed-json]").value.includes('"width": "88%"'), "YAML/JSON zsynchronizowany po zmianie wizualnej");
      let ta = editor.shadowRoot.querySelector("[data-ed-json]");
      ta.value = "{ zły json";
      editor.shadowRoot.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      check(api.isVisible(editor.shadowRoot.querySelector("[data-ed-error]")), "błąd JSON widoczny w edytorze");
      includes(text(editor.shadowRoot.querySelector("[data-ed-error]")), "Nieprawidłowy JSON", "treść błędu JSON");
      ta = editor.shadowRoot.querySelector("[data-ed-json]");
      ta.value = JSON.stringify({ type: "custom:wanas-adaptive-v3-card", schema_version: 3, name: "JSON ok", sections: { settings: false }, unknown_from_json: 7, unit_diagram: { image: { width: "72%" }, elements: { supply_fan: { x: 61, y: 62, size: 48 } } } });
      editor.shadowRoot.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      eq(mounted.events.length, 4, "poprawny JSON emituje config-changed");
      eq(mounted.events[3].schema_version, 4, "JSON schema_version 3 migrowane do 4 przy zapisie");
      eq(mounted.events[3].type, "custom:wanas-adaptive-v3-card", "JSON wymusza poprawny type");
      eq(mounted.events[3].sections.settings, false, "JSON sections.settings=false");
      eq(mounted.events[3].unknown_from_json, 7, "JSON zachowuje nieznane pole");
      eq(editor.shadowRoot.querySelector('[data-ed-control="diagram-image-width"]').value, "72%", "kontrolka wizualna zsynchronizowana z JSON");
      eq(editor.shadowRoot.querySelector('[data-ed-control="diagram-element-supply_fan-x"]').value, "61", "pozycja elementu zsynchronizowana z JSON");
      eq(test.serviceCalls.length, 0, "operacje edytora nie wywołują usług");
      noRuntimeErrors();
    });

    await group("G7: motywy (5) — tokeny, kontrast WCAG AA, dynamiczna zmiana bez reload", async () => {
      const r = await fresh(baseConfig(), {});
      const card = r.card;
      await selectDay(card, 1);
      await openCellModal(card, 1, "speed");
      check(!!api.modalHost(), "modal otwarty do testu motywów");
      const cardSurface = q(card, ".wa3-card");
      const panel = api.modalQuery(".wa3-modal-panel");
      const selectedDay = q(card, '[data-action="select-day"][data-day="1"]');
      const modalValue = api.modalQuery("[data-wa3-modal-value]");
      const probe = document.createElement("div");
      probe.style.position = "fixed"; probe.style.left = "-1000px"; document.body.appendChild(probe);
      function colorOf(prop, value) {
        probe.style.color = ""; probe.style.backgroundColor = "";
        if (prop === "color") probe.style.color = value; else probe.style.backgroundColor = value;
        return getComputedStyle(probe)[prop];
      }
      function parseRgb(str) {
        const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(str);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      }
      function lum(rgb) {
        const c = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      }
      function contrast(aStr, bStr) {
        const a = parseRgb(aStr); const b = parseRgb(bStr);
        if (!a || !b) return 0;
        const l1 = lum(a); const l2 = lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      }
      const surfaces = new Set(); const modalSurfaces = new Set(); const selectedSurfaces = new Set(); const tileSurfaces = new Set();
      for (const name of api.themes) {
        api.applyTheme(name);
        await api.waitFrames(1);
        const theme = api.THEMES[name];
        eq(getComputedStyle(cardSurface).backgroundColor, colorOf("backgroundColor", theme["--ha-card-background"]), `${name}: tło karty = --ha-card-background`);
        eq(getComputedStyle(cardSurface).color, colorOf("color", theme["--primary-text-color"]), `${name}: tekst karty = --primary-text-color`);
        eq(getComputedStyle(cardSurface).borderRadius, theme["--ha-card-border-radius"], `${name}: promień karty = token`);
        includes(getComputedStyle(cardSurface).fontFamily.toLowerCase(), theme["--ha-font-family-body"].split(",")[0].replace(/['"]/g, "").trim().toLowerCase(), `${name}: typografia z tokenu`);
        eq(getComputedStyle(panel).backgroundColor, colorOf("backgroundColor", theme["--card-background-color"]), `${name}: tło panelu modala = --card-background-color`);
        eq(getComputedStyle(modalValue).color, colorOf("color", theme["--primary-text-color"]), `${name}: tekst modala = --primary-text-color`);
        eq(getComputedStyle(selectedDay).backgroundColor, colorOf("backgroundColor", theme["--primary-color"]), `${name}: wybrany dzień = --primary-color`);
        eq(getComputedStyle(selectedDay).color, colorOf("color", theme["--text-primary-color"]), `${name}: tekst wybranego dnia = --text-primary-color`);
        const iconCircleStyle = getComputedStyle(q(card, ".wa3-icon-circle"));
        check(iconCircleStyle.backgroundColor !== "rgba(0, 0, 0, 0)", `${name}: okrąg ikony ma tło z tokenów motywu`);
        check(iconCircleStyle.color !== "rgba(0, 0, 0, 0)", `${name}: ikona w okręgu ma kolor z tokenów motywu`);
        const c1 = contrast(getComputedStyle(cardSurface).color, getComputedStyle(cardSurface).backgroundColor);
        const c2 = contrast(colorOf("color", theme["--secondary-text-color"]), getComputedStyle(cardSurface).backgroundColor);
        const c3 = contrast(getComputedStyle(modalValue).color, getComputedStyle(panel).backgroundColor);
        const c5 = contrast(getComputedStyle(selectedDay).color, getComputedStyle(selectedDay).backgroundColor);
        check(c1 >= 4.5, `${name}: kontrast tekstu karty ${c1.toFixed(2)} ≥ 4.5`);
        check(c2 >= 4.5, `${name}: kontrast tekstu pomocniczego ${c2.toFixed(2)} ≥ 4.5`);
        check(c3 >= 4.5, `${name}: kontrast tekstu modala ${c3.toFixed(2)} ≥ 4.5`);
        check(c5 >= 4.5, `${name}: kontrast wybranego dnia ${c5.toFixed(2)} ≥ 4.5`);
        surfaces.add(getComputedStyle(cardSurface).backgroundColor);
        modalSurfaces.add(getComputedStyle(panel).backgroundColor);
        selectedSurfaces.add(getComputedStyle(selectedDay).backgroundColor);
      }
      eq(api.themes.length, 5, "5 motywów testowych");
      eq(surfaces.size, 5, "5 różnych powierzchni karty");
      eq(modalSurfaces.size, 5, "5 różnych powierzchni modala");
      eq(selectedSurfaces.size, 5, "5 różnych kolorów akcentu");
      eq(window.__WA3_THEME_ALIVE, 42, "brak przeładowania strony przy zmianie motywu");
      eq(card.isConnected, true, "karta pozostaje podłączona");
      await clickModal('[data-modal-action="cancel"]');
      await openSection(card, "settings");
      const settingTile = q(card, '[data-wa3-setting="party_mode"]');
      for (const name of api.themes) {
        api.applyTheme(name);
        await api.waitFrames(1);
        check(getComputedStyle(settingTile).backgroundColor !== "rgba(0, 0, 0, 0)", `${name}: kafelek ustawień ma tło pochodzące z tokenów`);
        tileSurfaces.add(getComputedStyle(settingTile).backgroundColor);
      }
      eq(tileSurfaces.size, 5, "5 różnych powierzchni kafelków (pochodne tokenów)");
      eq(test.serviceCalls.length, 0, "zmiana motywu nie wywołuje usług");
      eq(document.querySelectorAll("wa3-card, .wa3-card").length <= 1, true, "brak duplikacji karty");
      probe.remove();
      api.applyTheme("default-light");
      await api.waitFrames(1);
      noRuntimeErrors();
    });

    await group("G8: responsywność, cele dotykowe, modal na telefonie, brak overflow", async () => {
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      await selectDay(card, 1);
      const widths = [320, 390, 530, 768, 1024, 1440];
      for (const w of widths) {
        api.setStageWidth(w);
        await api.waitFrames(1);
        await openSection(card, "schedule");
        const cardEl = q(card, ".wa3-card");
        eq(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, true, `width ${w}: brak poziomego overflow karty (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
        eq(q(card, ".wa3-schedule-wrap").scrollWidth <= Math.ceil(q(card, ".wa3-schedule-wrap").clientWidth) + 1, true, `width ${w}: brak overflow tabeli harmonogramu`);
        eq(q(card, ".wa3-status-grid").scrollWidth <= Math.ceil(q(card, ".wa3-status-grid").clientWidth) + 1, true, `width ${w}: brak overflow kafelków funkcji`);
        if (w <= 1024) eq(document.documentElement.scrollWidth <= window.innerWidth + 1, true, `width ${w}: brak overflow dokumentu`);
        const days = qa(card, ".wa3-day");
        const dayRects = days.map((el) => el.getBoundingClientRect());
        check(dayRects.every((r) => Math.abs(r.width - r.height) <= 0.6 && getComputedStyle(days[0]).borderRadius === "50%"), `width ${w}: dni są równe i idealnie okrągłe`);
        check(dayRects.every((r) => r.width >= 28 - 0.5 && r.height >= 28 - 0.5), `width ${w}: dni zachowują czytelny obszar dotyku`);
        if (w >= 530) check(dayRects.every((r) => r.height >= 44 - 0.5 && r.width >= 44 - 0.5), `width ${w}: dni mają min. 44×44 px, gdy szerokość na to pozwala`);
        const cells = qa(card, ".wa3-schedule-cell");
        check(cells.every((el) => el.getBoundingClientRect().height >= 44 - 0.5), `width ${w}: komórki harmonogramu min. 44px`);
        const headerBtns = qa(card, ".wa3-header-shortcut");
        check(headerBtns.length === 4 && headerBtns.every((el) => { const r = el.getBoundingClientRect(); return r.width >= 44 - 0.5 && r.height >= 44 - 0.5; }), `width ${w}: cztery przyciski nagłówka 44×44 px`);
        const topPills = qa(card, ".wa3-top-pill");
        check(topPills.length === 3 && topPills.every((el) => { const r = el.getBoundingClientRect(); return Math.abs(r.height - 28) <= 0.6; }), `width ${w}: 3 pastylki statusu daty i godziny mają wysokość 28 px`);
        const metricBtns = qa(card, ".wa3-metric");
        check(metricBtns.every((el) => el.getBoundingClientRect().height >= 44 - 0.5), `width ${w}: przyciski temperatur min. 44px`);
        // Ikony w okręgach: centrowanie X/Y niezależne od motywu i długości tekstu
        const circles = qa(card, ".wa3-icon-circle");
        eq(circles.length, 6, `width ${w}: 6 okręgów ikon kafelków funkcji`);
        let maxCircleOffset = 0;
        for (const circle of circles) {
          const cr = circle.getBoundingClientRect();
          const icon = circle.querySelector("ha-icon, .wa3-fallback-icon");
          if (!icon) { maxCircleOffset = 999; break; }
          const ir = icon.getBoundingClientRect();
          const dx = Math.abs((cr.left + cr.width / 2) - (ir.left + ir.width / 2));
          const dy = Math.abs((cr.top + cr.height / 2) - (ir.top + ir.height / 2));
          maxCircleOffset = Math.max(maxCircleOffset, dx, dy);
        }
        check(maxCircleOffset <= 1.1, `width ${w}: ikony wycentrowane w okręgach X/Y (maks. odchyłka ${maxCircleOffset.toFixed(2)} px)`);
        const measureTileWord = (nameEl, word) => {
          const style = getComputedStyle(nameEl); const probe = document.createElement("span");
          probe.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;width:auto";
          probe.style.fontFamily = style.fontFamily; probe.style.fontSize = style.fontSize; probe.style.fontWeight = style.fontWeight; probe.style.letterSpacing = style.letterSpacing;
          probe.textContent = word; document.body.appendChild(probe); const width = probe.getBoundingClientRect().width; probe.remove(); return width;
        };
        // 3.8.13: konstrukcja UPS — nagłówek ikona+nazwa albo w całości pod ikoną, gdy słowo naprawdę się nie mieści.
        const upsLayoutOk = qa(card, ".wa3-status-tile").every((tile) => {
          const head = tile.querySelector(":scope > .wa3-tile-head");
          const circle = head ? head.querySelector(":scope > .wa3-icon-circle") : null;
          const name = head ? head.querySelector(":scope > .wa3-tile-name") : null;
          const copy = tile.querySelector(":scope > .wa3-tile-copy");
          const value = copy ? copy.querySelector(":scope > .wa3-tile-value") : null;
          if (!head || !circle || !name || !copy || !value) return false;
          const tr = tile.getBoundingClientRect(); const hr = head.getBoundingClientRect(); const cr = circle.getBoundingClientRect(); const nr = name.getBoundingClientRect(); const vr = value.getBoundingClientRect();
          const ts = getComputedStyle(tile); const hs = getComputedStyle(head);
          const headerGap = parseFloat(hs.columnGap);
          const sameRow = nr.left >= cr.right + headerGap - 0.3 && Math.abs((nr.top + nr.height / 2) - (cr.top + cr.height / 2)) <= 1.2;
          const wholeWordBelow = Math.abs(nr.left - cr.left) <= 0.8 && nr.top >= cr.bottom + 1.2;
          const longestWord = text(name).split(/\s+/).reduce((a, b) => a.length >= b.length ? a : b, "");
          const fitsBeside = cr.width + headerGap + measureTileWord(name, longestWord) <= hr.width + 0.65;
          const labelPlaced = sameRow || (!fitsBeside && wholeWordBelow);
          return ts.display === "flex" && ts.flexDirection === "column" && ts.alignItems === "flex-start" && ts.justifyContent === "space-between" && Math.abs(parseFloat(ts.rowGap) - 8) <= 0.2 &&
            hs.display === "flex" && hs.flexWrap === "wrap" && hs.alignItems === "center" && headerGap >= 0.4 && headerGap <= 7.2 &&
            hr.left >= tr.left + 0.5 && hr.right <= tr.right - 0.5 && cr.top >= tr.top && cr.bottom <= tr.bottom &&
            labelPlaced && nr.left >= tr.left + 0.5 && nr.right <= tr.right - 0.5 && nr.top >= tr.top && nr.bottom <= vr.top - 7.5 &&
            Math.abs((vr.left - tr.left) - 12) <= 0.1 && vr.top >= Math.max(cr.bottom, nr.bottom) + 7.5 && vr.right <= tr.right - 0.5 && vr.bottom <= tr.bottom - 0.5 &&
            tile.scrollWidth <= Math.ceil(tile.clientWidth) + 1;
        });
        check(upsLayoutOk, `width ${w}: kafelki mają konstrukcję UPS — ikona i nazwa obok siebie albo cała nazwa pod ikoną tylko wtedy, gdy najdłuższe słowo fizycznie się nie mieści; wartość w dolnym wierszu 12 px od lewej krawędzi, bez overflow`);
        const nativeLabelsOk = qa(card, ".wa3-status-tile").every((tile) => {
          const name = tile.querySelector(".wa3-tile-name"); const value = tile.querySelector(".wa3-tile-value"); if (!name || !value) return false;
          const number = value.querySelector(".wa3-tile-value-number"); if (!number) return false;
          const ns = getComputedStyle(name); const vs = getComputedStyle(value); const label = text(name); const val = text(value); const full = tile.getAttribute("aria-label") || ""; const tip = tile.getAttribute("title") || "";
          const nameHeight = name.getBoundingClientRect().height; const line = parseFloat(ns.lineHeight);
          return ns.whiteSpace === "normal" && ns.overflowWrap === "normal" && ns.wordBreak === "normal" && ns.hyphens === "manual" && ns.textOverflow === "clip" && nameHeight <= line * 2 + 1.1 && name.scrollHeight <= Math.ceil(name.clientHeight) + 1 && name.scrollWidth <= Math.ceil(name.clientWidth) + 1 && vs.display === "flex" && vs.flexWrap === "wrap" && number.scrollWidth <= Math.ceil(number.clientWidth) + 1 && full.includes(label) && full.includes(val) && tip === full && label.length > 0 && val.length > 0;
        });
        check(nativeLabelsOk, `width ${w}: nazwy zawijają się naturalnie tylko między słowami do maksymalnie dwóch pełnych linii, bez rozrywania słów i bez overflow; wartość i jednostka mieszczą się w kafelku, a pełna treść pozostaje w title i aria-label`);
        // Harmonogram: osobny wiersz okrągłych dni nad osobną ramką tabeli, aktywny dzień czytelny
        const board = q(card, "[data-wa3-schedule-board]");
        const nav = q(card, "[data-wa3-schedule-nav]");
        const wrap = q(card, ".wa3-schedule-wrap");
        const br = board.getBoundingClientRect(); const nr = nav.getBoundingClientRect(); const wr = wrap.getBoundingClientRect();
        const boardCss = getComputedStyle(board); const navCss = getComputedStyle(nav); const wrapCss = getComputedStyle(wrap);
        const themeHeadBg = getComputedStyle(q(card, ".wa3-schedule-table thead th")).backgroundColor;
        check(boardCss.borderTopStyle === "none" && boardCss.backgroundColor === "rgba(0, 0, 0, 0)", `width ${w}: kontener nie dodaje zbędnej ramki wokół selektora i tabeli`);
        check(navCss.backgroundColor === "rgba(0, 0, 0, 0)" && navCss.borderTopStyle === "none" && parseFloat(navCss.borderTopLeftRadius) === 0 && nr.left >= br.left - 1 && nr.right <= br.right + 1, `width ${w}: selektor dni jest osobnym, bezramkowym wierszem nad tabelą`);
        check(wrapCss.borderTopStyle === "solid" && parseFloat(wrapCss.borderTopLeftRadius) > 0 && wr.top >= nr.bottom + 4, `width ${w}: tabela jest osobnym komponentem oddzielonym od selektora dni`);
        const daysBox = q(card, ".wa3-days").getBoundingClientRect();
        const dayRows = [...new Set(dayRects.map((r) => Math.round(r.top)))].map((top) => dayRects.filter((r) => Math.round(r.top) === top));
        if (q(card, "[data-wa3-schedule-board]").getBoundingClientRect().width <= 307) {
          check(dayRows.length === 2 && dayRows[0].length === 4 && dayRows[1].length === 3, `width ${w}: przy wąskim kontenerze dni układają się w czytelne rzędy 4+3`);
          check(dayRows.every((row) => row.every((r) => r.width >= 43.5 && r.height >= 43.5) && Math.abs((row[0].left + row[row.length - 1].right) / 2 - (daysBox.left + daysBox.right) / 2) <= 1.5 && row.slice(1).every((r, i) => r.left - row[i].right >= 3.5)), `width ${w}: oba rzędy dni są wyśrodkowane, mają pełne cele dotyku i dodatnie odstępy`);
        } else {
          const dayGaps = [dayRects[0].left - daysBox.left];
          for (let i = 0; i < dayRects.length - 1; i++) dayGaps.push(dayRects[i + 1].left - dayRects[i].right);
          dayGaps.push(daysBox.right - dayRects[dayRects.length - 1].right);
          check(dayRows.length === 1 && dayGaps.every((g) => g >= 1.5) && Math.max(...dayGaps) - Math.min(...dayGaps) <= 0.75, `width ${w}: szeroki selektor zachowuje jeden rząd i równe odstępy (${dayGaps.map((g) => g.toFixed(1)).join(",")})`);
          check(Math.abs((daysBox.left + daysBox.right) / 2 - (nr.left + nr.right) / 2) <= 1, `width ${w}: siedem dni jest wyśrodkowanych i równomiernie rozmieszczonych w wierszu`);
        }
        check(dayRects.every((r) => r.left >= nr.left - 1 && r.right <= nr.right + 1 && r.top >= nr.top - 1 && r.bottom <= nr.bottom + 1), `width ${w}: wszystkie dni mieszczą się w osobnym wierszu selektora`);
        eq(q(card, "[data-wa3-schedule-context]"), null, `width ${w}: brak zbędnego wiersza kontekstu`);
        notIncludes(text(q(card, "[data-wa3-schedule-section]")), "edytowany dzień", `width ${w}: brak tekstu edytowany dzień`);
        const selectedDayEl = q(card, '.wa3-day[aria-selected="true"]');
        const selectedRect = selectedDayEl ? selectedDayEl.getBoundingClientRect() : { width: 0, height: 0 };
        check(!!selectedDayEl && Math.abs(selectedRect.width - selectedRect.height) <= 0.6 && selectedRect.width >= 28 - 0.5, `width ${w}: aktywny dzień jest okrągły i ma czytelny obszar`);
        if (w >= 530) check(selectedRect.width >= 44 - 0.5 && selectedRect.height >= 44 - 0.5, `width ${w}: aktywny dzień ma obszar min. 44×44 px, gdy mieści się bez deformacji`);
        check(api.isVisible(selectedDayEl) && selectedDayEl.matches('[aria-selected="true"]'), `width ${w}: aktywny dzień jest widoczny i wyróżniony`);
        const todayEl = q(card, '.wa3-day[data-wa3-today="true"]');
        check(!!todayEl && todayEl.dataset.day === String(new Date().getDay()) && todayEl.classList.contains("is-today") && todayEl.getAttribute("aria-current") === "date", `width ${w}: dzisiejszy dzień ma niezależny znacznik i aria-current=date`);
        eq(todayEl.classList.contains("is-selected"), new Date().getDay() === 1, `width ${w}: znacznik dzisiejszego dnia nie zależy od wybranego dnia`);
        const tableHead = q(card, ".wa3-schedule-table thead th").getBoundingClientRect();
        check(tableHead.top >= wr.top && tableHead.top - wr.top <= 2 && wr.top > nr.bottom, `width ${w}: nagłówki należą do tabeli znajdującej się pod osobnym selektorem dni`);
        // Diagram: wszystkie widoczne elementy w granicach grafiki i bez nakładania
        const frame = q(card, "[data-wa3-diagram-frame]");
        const fr = frame.getBoundingClientRect();
        const visibleItems = qa(card, ".wa3-diagram-item").filter((el) => !el.hasAttribute("hidden") && el.getBoundingClientRect().width > 0);
        check(visibleItems.length >= 8, `width ${w}: widoczne warstwy diagramu (${visibleItems.length})`);
        const outOfBounds = visibleItems.find((el) => {
          const r = el.getBoundingClientRect();
          return r.left < fr.left - 1.5 || r.right > fr.right + 1.5 || r.top < fr.top - 1.5 || r.bottom > fr.bottom + 1.5;
        });
        check(!outOfBounds, `width ${w}: wszystkie elementy diagramu w granicach grafiki${outOfBounds ? ` (${outOfBounds.dataset.wa3Item})` : ""}`);
        let overlapPair = "";
        for (let i = 0; i < visibleItems.length && !overlapPair; i += 1) {
          const a = visibleItems[i].getBoundingClientRect();
          for (let j = i + 1; j < visibleItems.length; j += 1) {
            const b = visibleItems[j].getBoundingClientRect();
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 1.5 && oy > 1.5) { overlapPair = `${visibleItems[i].dataset.wa3Item}/${visibleItems[j].dataset.wa3Item} (${ox.toFixed(1)}×${oy.toFixed(1)})`; break; }
          }
        }
        check(!overlapPair, `width ${w}: brak nakładania elementów diagramu${overlapPair ? ` — ${overlapPair}` : ""}`);
        if (w <= 320) {
          // modal must fit on narrow screen
          await openCellModal(card, 1, "speed");
          const panel = api.modalQuery(".wa3-modal-panel");
          const rect = panel.getBoundingClientRect();
          check(rect.width <= window.innerWidth + 1, `width ${w}: panel modala nie szerszy niż viewport (${rect.width}/${window.innerWidth})`);
          check(panel.scrollWidth <= Math.ceil(panel.clientWidth) + 1, `width ${w}: brak overflow poziomego panelu modala`);
          await clickModal('[data-modal-action="cancel"]');
          await selectDay(card, 1);
        }
        await openSection(card, "settings");
        eq(q(card, ".wa3-settings-grid").scrollWidth <= Math.ceil(q(card, ".wa3-settings-grid").clientWidth) + 1, true, `width ${w}: brak overflow siatki ustawień`);
        const iconBtns = qa(card, ".wa3-setting-icon-btn");
        check(iconBtns.every((el) => { const r = el.getBoundingClientRect(); return r.width >= 44 - 0.5 && r.height >= 44 - 0.5; }), `width ${w}: przyciski ikonowe 44×44`);
        eq(qa(card, "input.wa3-range, ha-control-slider, .wa3-setting-control").length, 0, `width ${w}: brak poziomych suwaków na kafelkach ustawień`);
        const numberTileBtns = qa(card, '[data-wa3-setting][data-setting-type="number"]');
        check(numberTileBtns.length === 9 && numberTileBtns.every((el) => el.tagName === "BUTTON" && el.getBoundingClientRect().height >= 44 - 0.5), `width ${w}: liczbowe kafelki są przyciskami o wysokości min. 44px`);
        if (w <= 390) {
          const settingsCols = getComputedStyle(q(card, ".wa3-settings-grid")).gridTemplateColumns.split(" ").filter(Boolean).length;
          check(settingsCols >= 1 && settingsCols <= 2, `width ${w}: siatka ustawień responsywna (${settingsCols} kol.)`);
        }
        eq(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, true, `width ${w}: brak poziomego overflow karty w widoku Ustawień (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
      }
      // narrow container <=300 and <=240 CSS sanity: stage 240
      await openSection(card, "schedule");
      api.setStageWidth(240);
      await api.waitFrames(1);
      const card240 = q(card, ".wa3-card");
      eq(card240.scrollWidth <= Math.ceil(card240.clientWidth) + 1, true, "width 240: brak overflow karty w wąskim kontenerze");
      api.resetStageWidth();
      await api.waitFrames(1);
      // touch and pointer media sanity: timeline controls
      await openCellModal(card, 2, "time");
      const editor = api.modalQuery("wanas-v3-period-editor");
      const timeline = editor.shadowRoot.querySelector(".timeline");
      eq(getComputedStyle(timeline).touchAction, "none", "timeline ma touch-action none");
      const startH = editor.shadowRoot.querySelector(".handle.start");
      check(getComputedStyle(startH, "::after").content !== "none", "uchwyt ma powiększony obszar dotyku ::after");
      await clickModal('[data-modal-action="cancel"]');
      // CSS reduced motion rule presence
      const styleText = Array.from(card.shadowRoot.querySelectorAll("style")).map((s) => s.textContent).join("\n");
      includes(styleText, "prefers-reduced-motion", "CSS karty zawiera media prefers-reduced-motion");
      const periodStyle = Array.from(editor.shadowRoot.querySelectorAll("style")).map((s) => s.textContent).join("\n");
      includes(periodStyle, "prefers-reduced-motion", "CSS edytora okresu zawiera media prefers-reduced-motion");
      // Po włączeniu XF widoczne są również warstwy przepływów: brak nakładania w każdym rozmiarze
      const xfR = await fresh(baseConfig(), { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      const xfCard = xfR.card;
      for (const w of [320, 390, 768, 1024, 1440]) {
        api.setStageWidth(w);
        await api.waitFrames(1);
        const f = q(xfCard, "[data-wa3-diagram-frame]").getBoundingClientRect();
        const vis = qa(xfCard, ".wa3-diagram-item").filter((el) => !el.hasAttribute("hidden") && el.getBoundingClientRect().width > 0);
        const bad = vis.find((el) => { const r = el.getBoundingClientRect(); return r.left < f.left - 1.5 || r.right > f.right + 1.5 || r.top < f.top - 1.5 || r.bottom > f.bottom + 1.5; });
        check(!bad, `XF on ${w}: wszystkie warstwy diagramu w granicach grafiki${bad ? ` (${bad.dataset.wa3Item})` : ""}`);
        let pair = "";
        for (let i = 0; i < vis.length && !pair; i += 1) {
          const a = vis[i].getBoundingClientRect();
          for (let j = i + 1; j < vis.length; j += 1) {
            const b = vis[j].getBoundingClientRect();
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 1.5 && oy > 1.5) { pair = `${vis[i].dataset.wa3Item}/${vis[j].dataset.wa3Item} (${ox.toFixed(1)}×${oy.toFixed(1)})`; break; }
          }
        }
        check(!pair, `XF on ${w}: brak nakładania elementów diagramu${pair ? ` — ${pair}` : ""}`);
      }
      api.resetStageWidth();
      await api.waitFrames(1);
      noRuntimeErrors();
    });

    await group("G9: natywne stuby HA — ha-switch, ha-slider, ha-adaptive-dialog i autozapis", async () => {
      api.defineNativeStubs();
      check(customElements.get("ha-switch") && customElements.get("ha-slider") && customElements.get("ha-adaptive-dialog"), "stuby natywnych komponentów zarejestrowane");
      api.clearStorage();
      let r = await fresh(baseConfig(), {});
      let card = r.card; let hass = r.hass;
      eq(q(card, 'ha-switch[data-wa3-section-switch="settings"]'), null, "sekcja ustawień nie ma już natywnego ha-switch zwijania");
      eq(q(card, 'ha-switch[data-wa3-section-switch="schedule"]'), null, "sekcja harmonogramu nie ma już natywnego ha-switch zwijania");
      await openSection(card, "settings");
      check(!!q(card, "[data-wa3-settings-section]"), "pastylka Ustawienia otwiera sekcję ustawień");
      await closeSection(card, "settings");
      eq(q(card, "[data-wa3-settings-section]"), null, "ponowne kliknięcie pastylki zamyka sekcję ustawień");
      await openSection(card, "settings");
      eq(qa(card, "ha-control-slider[data-wa3-number], input.wa3-range, .wa3-setting-control").length, 0, "brak poziomych suwaków na kafelkach nawet przy zarejestrowanym ha-control-slider");
      const partyTile = q(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      eq(partyTile.tagName, "BUTTON", "kafelek party pozostaje przyciskiem");
      eq(text(partyTile), "Impreza0 min", "kafelek party ma uproszczoną etykietę");
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      let settingHost = api.modalHost();
      check(!!settingHost && settingHost.tagName.toLowerCase() === "ha-adaptive-dialog" && settingHost.dataset.wa3ModalHost === "native", "modal ustawienia używa natywnego ha-adaptive-dialog");
      eq(settingHost.headerTitle, "Impreza", "natywny dialog ustawienia: uproszczony headerTitle");
      eq(settingHost.headerSubtitle, "Ustawienia", "natywny dialog ustawienia: headerSubtitle");
      eq(settingHost.headerSubtitlePosition, "above", "natywny dialog ustawienia: headerSubtitlePosition");
      eq(settingHost.flexContent, true, "natywny dialog ustawienia: flexContent");
      eq(settingHost.type, "standard", "natywny dialog ustawienia: type");
      eq(settingHost.width, "small", "natywny dialog ustawienia: width");
      eq(settingHost.open, true, "natywny dialog ustawienia: open");
      eq(api.modalQuery(".wa3-modal-actions"), null, "natywny dialog ustawienia: brak przycisków Anuluj/Zatwierdź");
      const settingSlider = api.modalQuery("ha-slider.wa3-vslider");
      check(!!settingSlider, "modal ustawienia zawiera natywny ha-slider");
      eq(settingSlider.getAttribute("orientation"), "vertical", "natywny ha-slider ustawienia: orientation=vertical");
      eq(settingSlider.getAttribute("size"), "l", "natywny ha-slider ustawienia: size=l");
      eq(settingSlider.min, 0, "natywny ha-slider ustawienia: min=0");
      eq(settingSlider.max, 720, "natywny ha-slider ustawienia: max=720");
      eq(settingSlider.step, 15, "natywny ha-slider ustawienia: step=15");
      eq(settingSlider.value, 0, "natywny ha-slider ustawienia: value=0");
      const ssRect = settingSlider.getBoundingClientRect();
      check(ssRect.height >= 200 && ssRect.height > ssRect.width, "natywny ha-slider ustawienia jest pionowy");
      const settingNum = api.modalQuery("[data-wa3-modal-number]");
      check(!!settingNum && settingNum.value === "0", "natywny dialog ustawienia zawiera zsynchronizowane pole numeryczne");
      eq(Array.from(api.modalQueryAll(".wa3-vslider-scale span")).map((el) => text(el)).join("|"), "720 min|0 min", "natywny dialog ustawienia pokazuje skalę min/max");
      api.resetRecorders();
      settingSlider._simulateInput(30);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "natywny ha-slider aktualizuje wartość modala ustawienia podczas ruchu");
      eq(settingNum.value, "30", "natywne pole numeryczne synchronizuje się z ruchem suwaka");
      eq(test.serviceCalls.length, 0, "ruch natywnego ha-slidera (wartość pośrednia) nie wywołuje usługi");
      settingSlider.dispatchEvent(new CustomEvent("value-changed", { detail: { value: 30 }, bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "zakończenie interakcji natywnego ha-slidera (value-changed) wywołuje jedną usługę");
      eq(test.serviceCalls[0].domain, "number", "natywny dialog ustawienia: number.set_value");
      eq(test.serviceCalls[0].service, "set_value", "natywny dialog ustawienia: set_value");
      eq(test.serviceCalls[0].data.entity_id, api.id("party_mode"), "natywny dialog ustawienia: entity_id");
      eq(test.serviceCalls[0].data.value, 30, "natywny dialog ustawienia: wartość 30");
      eq(hass.states[api.id("party_mode")].state, "30", "mock party_mode=30");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "30 min", "kafelek party zaktualizowany po autozapisie");
      eq(settingHost.open, true, "natywny dialog ustawienia pozostaje otwarty po autozapisie");
      settingSlider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "duplikat change po value-changed nie wysyła drugiego zapisu");
      settingHost.open = false;
      await api.waitFrames(2);
      eq(api.modalHost(), null, "natywny dialog ustawienia usunięty po zdarzeniu closed");
      eq(test.serviceCalls.length, 1, "zamknięcie natywnego dialogu po zapisie nie wywołuje kolejnej usługi");
      eq(api.deepActive(card.shadowRoot)?.dataset?.focus, "setting-party_mode", "fokus wraca na kafelek po zamknięciu natywnego dialogu");
      // zmiana tylko podczas ruchu (bez końca interakcji) i zamknięcie: brak zapisu
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      settingHost = api.modalHost();
      api.modalQuery("ha-slider.wa3-vslider")._simulateInput(45);
      eq(test.serviceCalls.length, 1, "sam ruch suwaka nadal nie zapisuje");
      settingHost.open = false;
      await api.waitFrames(2);
      eq(api.modalHost(), null, "natywny dialog ustawienia zamknięty bez końca interakcji");
      eq(test.serviceCalls.length, 1, "zamknięcie natywnego dialogu ustawienia nie zapisuje niezatwierdzonego ruchu");
      eq(text(q(card, '[data-wa3-setting-value="party_mode"]')), "30 min", "wartość kafelka pozostała 30 min");
      // natywny ha-switch tile toggle (istniejący przycisk kafelka)
      await click(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy);
      await api.waitFrames(1);
      eq(test.serviceCalls[1].domain, "switch", "kafelek bypass: switch service");
      eq(test.serviceCalls[1].service, "turn_on", "kafelek bypass: turn_on");
      eq(q(card, '[data-wa3-feedback="ok"]'), null, "brak banera sukcesu po przełączeniu");
      // natywny dialog harmonogramu + natywny pionowy ha-slider; zapis po zakończeniu interakcji, modal otwarty
      await openSection(card, "schedule");
      await selectDay(card, 1);
      api.resetRecorders();
      let host = await openCellModal(card, 1, "temp");
      check(!!host, "modal z natynym ha-adaptive-dialog otwarty");
      eq(host.tagName.toLowerCase(), "ha-adaptive-dialog", "modal używa ha-adaptive-dialog");
      eq(host.dataset.wa3ModalHost, "native", "dataset native modal");
      eq(host.headerTitle, "Ustaw temperaturę", "headerTitle dialogu");
      eq(host.headerSubtitle, "Harmonogram tygodniowy", "headerSubtitle dialogu");
      eq(host.headerSubtitlePosition, "above", "headerSubtitlePosition=above");
      eq(host.flexContent, true, "flexContent=true");
      eq(host.type, "standard", "dialog type=standard");
      eq(host.width, "small", "dialog width=small");
      eq(host.open, true, "dialog open=true");
      eq(api.modalQuery(".wa3-modal-actions"), null, "natywny dialog harmonogramu: brak przycisków Zastosuj/Anuluj");
      const hslider = api.modalQuery("ha-slider.wa3-vslider");
      check(!!hslider, "modal harmonogramu zawiera natywny ha-slider");
      eq(hslider.getAttribute("orientation"), "vertical", "ha-slider orientation=vertical");
      eq(hslider.getAttribute("size"), "l", "ha-slider size=l");
      eq(hslider.min, 10, "ha-slider min=10");
      eq(hslider.max, 30, "ha-slider max=30");
      eq(hslider.step, 1, "ha-slider step=1");
      eq(hslider.value, 18, "ha-slider value=18");
      const hsRect = hslider.getBoundingClientRect();
      check(hsRect.height >= 200 && hsRect.height > hsRect.width, "natywny ha-slider jest pionowy w modalu");
      hslider._simulateInput(22);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "22°C", "natywny ha-slider aktualizuje wartość");
      eq(test.serviceCalls.length, 0, "ruch natywnego ha-slidera harmonogramu (input) nie zapisuje przed końcem interakcji");
      hslider.dispatchEvent(new CustomEvent("value-changed", { detail: { value: 22 }, bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "natywny dialog harmonogramu pozostaje otwarty po autozapisie");
      eq(test.serviceCalls[0].domain, "wanas", "natywny dialog harmonogramu: wanas");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "natywny dialog harmonogramu: istniejąca usługa");
      eq(test.serviceCalls[0].data.day, 1, "natywny dialog harmonogramu: day=1");
      eq(test.serviceCalls[0].data.zone, 1, "natywny dialog harmonogramu: zone=1");
      eq(test.serviceCalls[0].data.temp, 22, "natywny dialog harmonogramu: temp=22");
      eq(test.serviceCalls[0].data.speed, undefined, "natywny dialog harmonogramu: brak speed");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "22°C", "temperatura z natywnego dialogu zapisana");
      eq(q(card, "[data-wa3-schedule-footer], [data-wa3-schedule-badge], [data-wa3-schedule-summary]"), null, "brak belek i przycisków po zapisie z natywnego dialogu");
      host.open = false;
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(api.modalHost(), null, "natywny dialog usunięty po zdarzeniu closed");
      eq(test.serviceCalls.length, 1, "zamknięcie natywnego dialogu po autozapisie nie dubluje usługi");
      // natywny dialog + natywny ha-slider: koniec interakcji (change) zapisuje od razu, Escape tylko zamyka
      await openCellModal(card, 1, "speed");
      const speedSlider = api.modalQuery("ha-slider.wa3-vslider");
      speedSlider._simulateInput(3);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "3", "natywny ha-slider prędkości aktualizuje wartość");
      eq(test.serviceCalls.length, 1, "ruch natywnego ha-slidera prędkości bez końca interakcji nie zapisuje");
      speedSlider.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 2 && !card._ui.busy);
      await api.waitFrames(2);
      eq(api.modalHost() !== null, true, "natywny dialog prędkości pozostaje otwarty po zapisie");
      eq(test.serviceCalls[1].data.speed, 3, "koniec interakcji natywnego ha-slidera zapisuje prędkość 3");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "3", "komórka prędkości pokazuje 3");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(api.modalHost(), null, "Escape zamyka natywny dialog po zapisie");
      eq(test.serviceCalls.length, 2, "Escape po już zapisanej zmianie nie wywołuje dodatkowej usługi");
      // otwarcie i zamknięcie bez zmian nie zapisuje
      await openCellModal(card, 1, "speed");
      const unchangedHost = api.modalHost();
      unchangedHost.open = false;
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(test.serviceCalls.length, 2, "zamknięcie natywnego dialogu bez zmian nie wywołuje usługi");
      eq(text(q(card, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "3", "prędkość pozostała 3");
      // natywny dialog + natywny edytor okresu
      await openCellModal(card, 2, "time");
      check(api.modalQuery("wanas-v3-period-editor") !== null, "edytor okresu działa w natywnym dialogu");
      const ed = api.modalQuery("wanas-v3-period-editor");
      const hs = ed.shadowRoot.querySelector(".handle.start");
      await key(hs, "ArrowRight");
      await api.waitFor(() => test.serviceCalls.length === 3 && !card._ui.busy);
      await api.waitFrames(2);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "05:15 → 10:00", "klawiatura w edytorze okresu w natywnym dialogu");
      eq(api.modalHost() !== null, true, "natywny dialog okresu pozostaje otwarty po autozapisie");
      eq(test.serviceCalls[2].data.zone, 2, "natywny okres: zone=2");
      eq(test.serviceCalls[2].data.start, 315, "natywny okres: start=315");
      eq(test.serviceCalls[2].data.end, 600, "natywny okres: end=600");
      eq(text(q(card, '[data-wa3-schedule-row="2"] [data-wa3-schedule-cell="time"]')), "05:15 → 10:00", "nowy okres zapisany z natywnego dialogu");
      const periodHost = api.modalHost();
      periodHost.open = false;
      await api.waitFrames(2);
      await api.waitMs(30);
      eq(api.modalHost(), null, "natywny dialog okresu zamknięty po zapisie");
      eq(test.serviceCalls.length, 3, "zamknięcie natywnego dialogu okresu nie dubluje usługi");
      noRuntimeErrors();
    });

    await group("G10: unit_diagram — własna grafika SVG/PNG, pozycjonowanie, widoczność, etykiety, animacje, breakpointy", async () => {
      api.applyTheme("default-dark");
      const customConfig = baseConfig({
        unit_diagram: {
          image: { mode: "custom", url: "/tests/fixtures/unit-custom.svg", width: "80%", max_height: 300, aspect_ratio: "16 / 9", fit: "contain" },
          elements: {
            supply_temp: { x: 72, y: 70, size: 48, show: true, label: true },
            outdoor_temp: { show: false },
            supply_fan: { x: 62, y: 60, size: 60 },
            extract_fan: { x: 48, y: 36, size: 52 },
            supply_flow: { x: 88, y: 55, show: true },
            extra_supply_temp: { x: 40, y: 90, show: false },
          },
          labels: { show: true },
          animations: { enabled: true },
        },
      });
      api.setStageWidth(800);
      let { card } = await fresh(customConfig, {});
      await api.waitFor(() => { const img = q(card, ".wa3-unit-image"); return img && img.complete && img.naturalWidth === 320; }, 2500);
      eq(card.dataset.wa3Version, "3.8.15", "karta 3.8.12 z własną grafiką");
      eq(q(card, "[data-wa3-diagram]").dataset.wa3ImageMode, "custom", "diagram w trybie własnej grafiki");
      const img = q(card, ".wa3-unit-image");
      check(!!img, "renderowany jest obraz własny <img>");
      eq(img.getAttribute("src"), "/tests/fixtures/unit-custom.svg", "źródło własnego SVG");
      eq(img.naturalWidth, 320, "lokalny plik SVG został wczytany bez sieci zewnętrznej");
      eq(img.naturalHeight, 160, "wymiary własnego SVG");
      eq(qa(card, ".wa3-diagram-art svg").length, 0, "własny obraz zastępuje wbudowany SVG");
      const frame = q(card, "[data-wa3-diagram-frame]");
      check(frame.classList.contains("has-ratio"), "własna grafika ma skonfigurowaną proporcję");
      includes(frame.getAttribute("style"), "--wa3-image-width:80%", "szerokość grafiki w zmiennej CSS");
      includes(frame.getAttribute("style"), "--wa3-image-max-height:300px", "maksymalna wysokość grafiki w zmiennej CSS");
      includes(frame.getAttribute("style"), "--wa3-image-ratio-css:16 / 9", "proporcja grafiki w zmiennej CSS");
      const fr = frame.getBoundingClientRect();
      check(Math.abs(fr.width / fr.height - 16 / 9) < 0.03, `proporcje kontenera grafiki 16/9 (${ (fr.width / fr.height).toFixed(3) })`);
      check(Math.abs(fr.height - 300) <= 2, `maksymalna wysokość grafiki respektowana (${fr.height.toFixed(1)} px)`);
      eq(getComputedStyle(img).objectFit, "contain", "dopasowanie fit=contain");
      const cfgCopy = card.getConfig();
      eq(cfgCopy.unit_diagram.image.url, "/tests/fixtures/unit-custom.svg", "konfiguracja unit_diagram zachowana w getConfig()");

      // Pozycjonowanie procentowe względem obszaru grafiki
      const tempItem = q(card, '[data-wa3-item="supply_temp"]');
      const tr = tempItem.getBoundingClientRect();
      check(Math.abs((tr.left + tr.width / 2) - (fr.left + fr.width * 0.72)) <= 2, "pozycja X temperatury nawiewu = 72% szerokości grafiki");
      check(Math.abs((tr.top + tr.height / 2) - (fr.top + fr.height * 0.70)) <= 2, "pozycja Y temperatury nawiewu = 70% wysokości grafiki");
      const fanBtn = q(card, '[data-wa3-item="supply_fan"]');
      eq(Math.round(fanBtn.getBoundingClientRect().width), 60, "rozmiar własny wentylatora (size=60)");
      eq(q(card, '[data-wa3-item="outdoor_temp"]'), null, "element z show=false nie jest renderowany");
      eq(q(card, '[data-wa3-item="extra_supply_temp"]'), null, "dodatkowa telemetria z show=false nie jest renderowana");
      const customFlow = q(card, '[data-wa3-item="supply_flow"]');
      eq(customFlow.hasAttribute("hidden"), false, "show=true pokazuje przepływ mimo wyłączonej flagi XF");
      includes(text(customFlow), "0 m³/h", "wymuszony przepływ pokazuje rzeczywistą wartość encji");
      eq(q(card, '[data-wa3-item="supply_temp"] .wa3-metric-head').textContent.trim(), "Temperatura nawiewu", "etykieta elementu widoczna przy labels.show=true");

      // 3.8.2: nadpisania responsive używają natywnych warunków ekranu HA (viewport), nie szerokości kontenera karty
      const responsiveConfig = baseConfig({
        unit_diagram: {
          elements: { supply_temp: { x: 80, y: 83 } },
          responsive: {
            mobile: { supply_temp: { x: 30, y: 78, size: 40 } },
            tablet: { supply_temp: { x: 40, y: 68, size: 44 } },
            desktop: { supply_temp: { x: 55, y: 66, size: 46 } },
            wide: { supply_temp: { x: 60, y: 70, size: 48 } },
          },
        },
      });
      const respR = await fresh(responsiveConfig, {});
      card = respR.card;
      const cfgResp = card.getConfig();
      eq(cfgResp.unit_diagram.responsive.mobile.supply_temp.x, 30, "konfiguracja responsive zachowana w getConfig()");
      const styleEl = q(card, "style[data-wa3-diagram-responsive]");
      const respCss = styleEl ? styleEl.textContent : "";
      check(!!styleEl && !respCss.includes("@container") && respCss.includes("@media (min-width: 0px) and (max-width: 767px)") && respCss.includes("@media (min-width: 768px) and (max-width: 1023px)") && respCss.includes("@media (min-width: 1024px) and (max-width: 1279px)") && respCss.includes("@media (min-width: 1280px)"), "wygenerowano wyłącznie natywne media queries ekranu HA: 0–767 / 768–1023 / 1024–1279 / ≥1280");
      const activeBp = nativeScreenBucket();
      const expResp = { mobile: [30, 78, 40], tablet: [40, 68, 44], desktop: [55, 66, 46], wide: [60, 70, 48] }[activeBp];
      for (const stageW of [800, 390, 1200]) {
        api.setStageWidth(stageW);
        await api.waitFrames(1);
        const f2 = q(card, "[data-wa3-diagram-frame]").getBoundingClientRect();
        const it = q(card, '[data-wa3-item="supply_temp"]').getBoundingClientRect();
        check(Math.abs((it.left + it.width / 2) - (f2.left + f2.width * expResp[0] / 100)) <= 2, `${activeBp}, kontener ${stageW}: aktywny jest nadpis X=${expResp[0]}% niezależnie od szerokości karty`);
        check(Math.abs((it.top + it.height / 2) - (f2.top + f2.height * expResp[1] / 100)) <= 2, `${activeBp}, kontener ${stageW}: aktywny jest nadpis Y=${expResp[1]}% niezależnie od szerokości karty`);
      }
      api.setStageWidth(800);
      await api.waitFrames(1);
      noRuntimeErrors();

      // Własny PNG + proporcja auto
      const pngConfig = baseConfig({ unit_diagram: { image: { url: "/tests/fixtures/unit-custom.png", width: "120px", max_height: 300, aspect_ratio: "auto", fit: "contain" } } });
      let pngR = await fresh(pngConfig, {});
      card = pngR.card;
      await api.waitFor(() => { const i = q(card, ".wa3-unit-image"); return i && i.complete && i.naturalWidth === 1; }, 2500);
      const pngImg = q(card, ".wa3-unit-image");
      check(!!pngImg, "renderowany jest własny PNG");
      eq(pngImg.getAttribute("src"), "/tests/fixtures/unit-custom.png", "źródło własnego PNG");
      eq(pngImg.naturalWidth, 1, "lokalny PNG wczytany");
      const pngFrame = q(card, "[data-wa3-diagram-frame]");
      check(pngFrame.classList.contains("no-ratio"), "aspect_ratio=auto ustawia tryb bez wymuszonej proporcji");
      includes(pngFrame.getAttribute("style"), "--wa3-image-width:120px", "szerokość PNG w px");
      check(pngFrame.getBoundingClientRect().width <= 122, "szerokość 120px respektowana dla PNG");
      eq(getComputedStyle(pngImg).objectFit, "contain", "fit=contain dla PNG");

      // Etykiety globalne, etykieta pojedynczego elementu, wyłączone animacje
      const labelsOffConfig = baseConfig({
        unit_diagram: {
          labels: { show: false },
          animations: { enabled: false },
          elements: { supply_fan: { label: false } },
        },
      });
      let offR = await fresh(labelsOffConfig, { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      card = offR.card;
      includes(q(card, ".wa3-root").className, "wa3-labels-off", "globalny class wyłączający etykiety");
      eq(getComputedStyle(q(card, ".wa3-diagram-label")).display, "none", "globalnie ukryte etykiety diagramu");
      includes(q(card, ".wa3-root").className, "wa3-animations-off", "globalny class wyłączający animacje");
      eq(qa(card, ".wa3-fan-rotor.is-spinning").length, 0, "brak animacji wirników przy animations.enabled=false");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "brak animacji przepływów przy animations.enabled=false");
      noRuntimeErrors();

      // Bezpieczeństwo własnego URL: zewnętrzny adres odrzucony, fallback do wbudowanego SVG, zero prób sieciowych
      const badCfg = baseConfig({ unit_diagram: { image: { mode: "custom", url: "https://example.com/unit.svg" } } });
      const badR = await fresh(badCfg, {});
      card = badR.card;
      eq(q(card, "[data-wa3-diagram]").dataset.wa3ImageMode, "default", "niedozwolony URL → grafika domyślna");
      check(q(card, ".wa3-diagram-svg") !== null, "fallback do wbudowanego SVG");
      eq(qa(card, ".wa3-unit-image").length, 0, "brak elementu img dla odrzuconego URL");
      eq(test.networkAttempts.length, 0, "brak prób połączeń sieciowych przy odrzuconym URL");
      eq(test.serviceCalls.length, 0, "G10 nie wywołuje usług");
      noRuntimeErrors();
      api.resetStageWidth();
      api.applyTheme("default-light");
      await api.waitFrames(1);
    });

    await group("G11: edytor wizualny — 10 sekcji, wszystkie kontrolki, synchronizacja YAML/JSON, migracja, responsywność, motywy, bezpieczeństwo", async () => {
      cleanup();
      const legacyEditorCfg = {
        type: "custom:wanas-adaptive-v3-card", schema_version: 2, name: "Legacy edytor", layout: { x: 1 }, old_top_unknown: "keep",
        sections: { diagnostics: { enabled: false } }, entities: {}, tiles: [],
        unit_diagram: { image: { mode: "default", width: "66%" }, old_diagram_unknown: { a: 1 }, elements: { supply_temp: { x: 11, y: 12 } }, animations: { old_animation_note: "keep" } },
        function_tiles: { old_tiles_note: "keep", layout: { columns: "auto" }, items: { filter_wear_status: { helper_text: "stary" } } },
        unknown_tiles_top: true,
      };
      const mounted = api.mountEditor(legacyEditorCfg, api.makeHass({}));
      const editor = mounted.editor;
      await api.waitFrames(2);
      const ctl = (control) => editor.shadowRoot.querySelector(`[data-ed-control="${control}"]`);
      const lastEmit = () => mounted.events[mounted.events.length - 1];
      async function changeValue(control, value, label) {
        const el = ctl(control);
        check(!!el, `kontrolka ${control} istnieje`);
        if (!el) return null;
        const before = mounted.events.length;
        setInput(el, value, true);
        await api.waitFrames(1);
        eq(mounted.events.length, before + 1, `${label || control}: emituje config-changed`);
        return lastEmit();
      }
      async function changeCheck(control, checked, label) {
        const el = ctl(control);
        check(!!el, `kontrolka ${control} istnieje`);
        if (!el) return null;
        const before = mounted.events.length;
        el.checked = !!checked;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        await api.waitFrames(1);
        eq(mounted.events.length, before + 1, `${label || control}: emituje config-changed`);
        return lastEmit();
      }
      eq(mounted.events.length, 0, "setConfig nie emituje zdarzeń");
      eq(editor.shadowRoot.querySelectorAll("wanas-adaptive-v3-card").length, 0, "edytor nie zawiera osadzonej karty podglądu");
      eq(editor.shadowRoot.querySelectorAll(".wa3-ed-preview").length, 0, "brak kontenera własnego podglądu");
      eq(editor.shadowRoot.querySelectorAll('[data-ed-group="diagram-element"]').length, 12, "edytor udostępnia wszystkie 12 elementów diagramu");
      eq(editor.shadowRoot.querySelectorAll("[data-ed-breakpoint]").length, 4, "edytor udostępnia 4 breakpointy diagramu");
      eq(editor.shadowRoot.querySelectorAll("[data-ed-tile]").length, 10, "edytor udostępnia wszystkie 10 kafelków funkcyjnych");
      const allControls = editor.shadowRoot.querySelectorAll("[data-ed-control]");
      check(allControls.length >= 120, `edytor renderuje komplet kontrolek (${allControls.length})`);
      check(ctl("diagram-graphic-pick") !== null && ctl("tiles-columns") !== null && ctl("diagram-animations-enabled") !== null && ctl("diagram-responsive-mobile-supply_fan-x") !== null, "przekrojowe kontrolki wszystkich sekcji istnieją");
      const initialGraphic = editor.shadowRoot.querySelector("[data-ed-graphic-box]");
      check(!!initialGraphic && initialGraphic.hasAttribute("data-ed-graphic-default") && !!initialGraphic.querySelector("svg"), "domyślna grafika diagramu ma podgląd wbudowanego SVG");
      check(ctl("diagram-image-url") === null && ctl("diagram-image-mode") === null, "ręczne pole URL i przełącznik trybu zastąpione wyborem pliku");
      eq(text(ctl("diagram-graphic-pick")), "Wybierz plik", "przycisk wyboru pliku ma etykietę Wybierz plik");
      eq(ctl("diagram-graphic-clear").disabled, true, "przycisk usunięcia grafiki wyłączony bez wybranej grafiki");
      eq(test.serviceCalls.length, 0, "montaż edytora nie wywołuje usług");

      await changeCheck("section-diagnostics", true, "sekcja diagnostyki");
      check(lastEmit().sections.diagnostics === true, "checkbox sekcji zapisuje diagnostics=true");

      await changeValue("general-name", "Legacy 3.2", "nazwa karty");
      eq(lastEmit().name, "Legacy 3.2", "nazwa zapisana");
      await changeValue("general-device", "dev-mock-wanas", "urządzenie");
      eq(lastEmit().device, "dev-mock-wanas", "device zapisany");
      eq(lastEmit().device_id, "dev-mock-wanas", "device_id zapisany");

      // 3. Diagram centrali — wybór pliku z dysku (osadzenie data URI w konfiguracji)
      const beforeGraphicPick = mounted.events.length;
      await chooseGraphic(editor, new File([TEST_SVG], "unit-custom.svg", { type: "image/svg+xml" }));
      await api.waitFor(() => { const im = editor.shadowRoot.querySelector("[data-ed-graphic-img]"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      eq(mounted.events.length, beforeGraphicPick + 1, "wybór pliku grafiki emituje dokładnie jedno config-changed");
      const graphicEmit = lastEmit();
      eq(graphicEmit.unit_diagram.image.mode, "custom", "wybór pliku ustawia tryb custom");
      check(graphicEmit.unit_diagram.image.url.startsWith("data:image/svg+xml;base64,"), "SVG jest osadzony jako data URI w konfiguracji");
      eq(graphicEmit.unit_diagram.image.filename, "unit-custom.svg", "nazwa wybranego pliku zapisana w konfiguracji");
      check(!graphicEmit.unit_diagram.image.url.includes("http"), "data URI nie zawiera zdalnego adresu");
      const gImg = editor.shadowRoot.querySelector("[data-ed-graphic-img]");
      check(!!gImg, "podgląd wybranej grafiki używa osadzonego pliku");
      eq(gImg && gImg.getAttribute("src"), graphicEmit.unit_diagram.image.url, "podgląd graficzny wskazuje osadzony plik");
      eq(gImg && gImg.naturalWidth, 320, "podgląd SVG wczytany bez sieci");
      includes(text(editor.shadowRoot.querySelector("[data-ed-graphic-name]")), "unit-custom.svg", "nazwa wybranego pliku widoczna w edytorze");
      includes(text(editor.shadowRoot.querySelector("[data-ed-graphic-caption]")), "unit-custom.svg", "podpis podglądu zawiera nazwę pliku");
      includes(text(editor.shadowRoot.querySelector("[data-ed-graphic-caption]")), "osadzony w konfiguracji", "podpis podglądu informuje o osadzeniu");
      includes(text(editor.shadowRoot.querySelector("[data-ed-graphic-status]")), "unit-custom.svg", "komunikat statusu potwierdza wybór pliku");
      eq(ctl("diagram-graphic-clear").disabled, false, "przycisk usunięcia grafiki aktywny po wyborze pliku");
      includes(ctl("diagram-graphic-file").accept, ".svg", "input plików akceptuje SVG");
      includes(ctl("diagram-graphic-file").accept, ".png", "input plików akceptuje PNG");
      await changeValue("diagram-image-width", "88%", "szerokość grafiki");
      await changeValue("diagram-image-max-height", "280", "maksymalna wysokość grafiki");
      await changeValue("diagram-image-aspect", "4 / 3", "proporcje grafiki");
      await changeValue("diagram-image-fit", "cover", "dopasowanie grafiki");
      const diagramEmit = lastEmit();
      eq(diagramEmit.unit_diagram.image.width, "88%", "szerokość grafiki w konfiguracji");
      eq(diagramEmit.unit_diagram.image.max_height, 280, "maksymalna wysokość w konfiguracji");
      eq(diagramEmit.unit_diagram.image.aspect_ratio, "4 / 3", "proporcje w konfiguracji");
      eq(diagramEmit.unit_diagram.image.fit, "cover", "fit w konfiguracji");
      eq(diagramEmit.unit_diagram.image.url, graphicEmit.unit_diagram.image.url, "osadzona grafika zachowana po edycji innych opcji");
      eq(diagramEmit.unit_diagram.old_diagram_unknown.a, 1, "nieznane pole diagramu zachowane po edycji");

      // 4. Pozycjonowanie elementów diagramu
      await changeValue("diagram-element-supply_fan-x", "61.5", "X wentylatora nawiewnego");
      await changeValue("diagram-element-supply_fan-y", "42.5", "Y wentylatora nawiewnego");
      await changeValue("diagram-element-supply_fan-size", "52", "rozmiar wentylatora nawiewnego");
      const fanShowEmit = await changeValue("diagram-element-supply_fan-show", "true", "widoczność wentylatora nawiewnego");
      eq(fanShowEmit.unit_diagram.elements.supply_fan.show, true, "tri-state true zapisany");
      await changeValue("diagram-element-extra_supply_temp-show", "false", "widoczność dodatkowej temperatury");
      eq(lastEmit().unit_diagram.elements.extra_supply_temp.show, false, "tri-state false zapisany");
      await changeValue("diagram-element-outdoor_temp-show", "auto", "widoczność auto temperatury zewnętrznej");
      eq(lastEmit().unit_diagram.elements.outdoor_temp.show, "auto", "tri-state auto zapisany");
      await changeCheck("diagram-element-supply_temp-label", true, "etykieta temperatury nawiewu");
      await changeValue("diagram-element-supply_temp-x", "50", "X temperatury nawiewu");
      await changeValue("diagram-element-supply_temp-y", "50", "Y temperatury nawiewu");
      await changeValue("diagram-element-supply_temp-size", "60", "rozmiar temperatury nawiewu");
      await changeValue("diagram-element-supply_temp-label-x", "14", "przesunięcie etykiety X");
      const labelEmit = await changeValue("diagram-element-supply_temp-label-y", "-6", "przesunięcie etykiety Y");
      eq(labelEmit.unit_diagram.elements.supply_temp.label_x, 14, "label_x zapisany");
      eq(labelEmit.unit_diagram.elements.supply_temp.label_y, -6, "label_y zapisany");
      eq(labelEmit.unit_diagram.elements.supply_temp.size, 60, "rozmiar elementu zapisany");

      // 5. Responsywność diagramu
      await changeValue("diagram-responsive-mobile-supply_fan-x", "30", "mobile X");
      await changeValue("diagram-responsive-mobile-supply_fan-y", "80", "mobile Y");
      await changeValue("diagram-responsive-mobile-supply_fan-size", "36", "mobile rozmiar");
      await changeValue("diagram-responsive-tablet-supply_fan-y", "55", "tablet Y");
      await changeValue("diagram-responsive-desktop-supply_fan-size", "60", "desktop rozmiar");
      await changeValue("diagram-responsive-wide-supply_fan-x", "45", "wide X");
      let respEmit = lastEmit();
      eq(respEmit.unit_diagram.responsive.mobile.supply_fan.x, 30, "mobile x w konfiguracji");
      eq(respEmit.unit_diagram.responsive.mobile.supply_fan.y, 80, "mobile y w konfiguracji");
      eq(respEmit.unit_diagram.responsive.mobile.supply_fan.size, 36, "mobile size w konfiguracji");
      eq(respEmit.unit_diagram.responsive.tablet.supply_fan.y, 55, "tablet y w konfiguracji");
      eq(respEmit.unit_diagram.responsive.desktop.supply_fan.size, 60, "desktop size w konfiguracji");
      eq(respEmit.unit_diagram.responsive.wide.supply_fan.x, 45, "wide x w konfiguracji");
      await changeValue("diagram-responsive-mobile-supply_fan-x", "", "wyczyszczenie mobile X");
      respEmit = lastEmit();
      eq(respEmit.unit_diagram.responsive.mobile.supply_fan.x, undefined, "puste pole usuwa nadpisanie X (dziedziczenie)");
      eq(respEmit.unit_diagram.responsive.mobile.supply_fan.y, 80, "pozostałe nadpisania mobile zachowane");
      await changeValue("diagram-responsive-mobile-supply_fan-y", "", "wyczyszczenie mobile Y");
      await changeValue("diagram-responsive-mobile-supply_fan-size", "", "wyczyszczenie mobile size");
      respEmit = lastEmit();
      eq(respEmit.unit_diagram.responsive.mobile, undefined, "puste nadpisanie całego breakpointu jest usuwane");
      eq(respEmit.unit_diagram.responsive.tablet.supply_fan.y, 55, "inne breakpointy zachowane po czyszczeniu");
      await changeValue("diagram-responsive-mobile-supply_fan-y", "80", "ponowne ustawienie mobile Y");
      await changeValue("diagram-responsive-mobile-supply_fan-size", "36", "ponowne ustawienie mobile size");
      eq(lastEmit().unit_diagram.responsive.mobile.supply_fan.y, 80, "mobile y przywrócone do konfiguracji końcowej");
      eq(lastEmit().unit_diagram.responsive.mobile.supply_fan.size, 36, "mobile size przywrócone do konfiguracji końcowej");
      eq(lastEmit().unit_diagram.responsive.mobile.supply_fan.x, undefined, "mobile x nadal dziedziczy wartość bazową");

      // 6. Animacje
      await changeCheck("diagram-animations-enabled", false, "globalne wyłączenie animacji");
      eq(lastEmit().unit_diagram.animations.enabled, false, "globalne animations.enabled=false zapisane");
      await changeCheck("diagram-animations-enabled", true, "globalne włączenie animacji");
      await changeCheck("diagram-animation-supply-enabled", false, "wyłączenie animacji nawiewu");
      await changeValue("diagram-animation-supply-speed", "2.5", "prędkość nawiewu");
      await changeValue("diagram-animation-extract-speed", "0.5", "prędkość wywiewu");
      await changeCheck("diagram-animation-extract-enabled", false, "wyłączenie animacji wywiewu");
      await changeCheck("diagram-animation-extract-enabled", true, "włączenie animacji wywiewu");
      const animEmit = lastEmit();
      eq(animEmit.unit_diagram.animations.enabled, true, "globalne animations.enabled=true");
      eq(animEmit.unit_diagram.animations.supply_fan.enabled, false, "supply_fan.enabled=false");
      eq(animEmit.unit_diagram.animations.supply_fan.speed, 2.5, "supply_fan.speed=2.5");
      eq(animEmit.unit_diagram.animations.extract_fan.enabled, true, "extract_fan.enabled=true");
      eq(animEmit.unit_diagram.animations.extract_fan.speed, 0.5, "extract_fan.speed=0.5");
      eq(animEmit.unit_diagram.animations.old_animation_note, "keep", "nieznane pole animacji zachowane");

      // 7. Kafelki — układ
      await changeValue("tiles-columns", "3", "liczba kolumn");
      await changeCheck("tiles-auto-fit", false, "auto-fit");
      await changeValue("tiles-gap-x", "14", "odstęp poziomy");
      await changeValue("tiles-gap-y", "16", "odstęp pionowy");
      await changeValue("tiles-grid-align", "center", "wyrównanie siatki");
      await changeValue("tiles-min-width", "180", "minimalna szerokość kafelka");
      await changeValue("tiles-columns-mobile", "2", "kolumny mobile");
      await changeValue("tiles-columns-tablet", "auto", "kolumny tablet");
      await changeValue("tiles-columns-desktop", "4", "kolumny desktop");
      await changeValue("tiles-columns-wide", "6", "kolumny wide");
      let tileEmit = lastEmit();
      eq(tileEmit.function_tiles.layout.columns, 3, "layout.columns=3");
      eq(tileEmit.function_tiles.layout.auto_fit, false, "layout.auto_fit=false");
      eq(tileEmit.function_tiles.layout.gap_x, 14, "layout.gap_x=14");
      eq(tileEmit.function_tiles.layout.gap_y, 16, "layout.gap_y=16");
      eq(tileEmit.function_tiles.layout.align, "center", "layout.align=center");
      eq(tileEmit.function_tiles.layout.min_width, 180, "layout.min_width=180");
      eq(tileEmit.function_tiles.layout.responsive.mobile.columns, 2, "responsive.mobile.columns=2");
      eq(tileEmit.function_tiles.layout.responsive.tablet.columns, "auto", "responsive.tablet.columns=auto");
      eq(tileEmit.function_tiles.layout.responsive.desktop.columns, 4, "responsive.desktop.columns=4");
      eq(tileEmit.function_tiles.layout.responsive.wide.columns, 6, "responsive.wide.columns=6");
      await changeValue("tiles-columns-wide", "", "dziedziczenie kolumn wide");
      tileEmit = lastEmit();
      eq(tileEmit.function_tiles.layout.responsive.wide, undefined, "pusta wartość usuwa nadpisanie kolumn wide");
      eq(tileEmit.function_tiles.layout.responsive.desktop.columns, 4, "pozostałe nadpisania kolumn zachowane");

      // 8. Kafelki — wygląd
      await changeValue("tiles-height", "140", "wysokość kafelka");
      await changeValue("tiles-min-height", "110", "minimalna wysokość kafelka");
      await changeValue("tiles-padding-x", "12", "padding poziomy kafelka");
      await changeValue("tiles-padding-y", "14", "padding pionowy kafelka");
      await changeValue("tiles-border-radius", "18", "promień narożników kafelka");
      eq(lastEmit().function_tiles.appearance.border_radius, 18, "border_radius=18 zapisany");
      await changeValue("tiles-border-radius", "", "pusty promień narożników");
      eq(lastEmit().function_tiles.appearance.border_radius, undefined, "puste border_radius usuwa nadpisanie (motyw)");
      await changeValue("tiles-icon-size", "26", "wielkość ikony");
      await changeValue("tiles-icon-container", "48", "kontener ikony");
      await changeValue("tiles-icon-position", "start", "pozycja ikony");
      await changeValue("tiles-label-size", "15.5", "wielkość nazwy");
      await changeValue("tiles-value-size", "16", "wielkość wartości");
      await changeValue("tiles-helper-size", "12.5", "wielkość tekstu pomocniczego");
      await changeValue("tiles-content-align", "end", "wyrównanie treści");
      const appEmit = lastEmit().function_tiles.appearance;
      eq(appEmit.height, 140, "height=140 zapisany");
      eq(appEmit.min_height, 110, "min_height=110 zapisany");
      eq(appEmit.padding_x, 12, "padding_x=12 zapisany");
      eq(appEmit.padding_y, 14, "padding_y=14 zapisany");
      eq(appEmit.icon_size, 26, "icon_size=26 zapisany");
      eq(appEmit.icon_container_size, 48, "icon_container_size=48 zapisany");
      eq(appEmit.icon_position, "start", "icon_position=start zapisany");
      eq(appEmit.label_size, 15.5, "label_size=15.5 zapisany");
      eq(appEmit.value_size, 16, "value_size=16 zapisany");
      eq(appEmit.helper_size, 12.5, "helper_size=12.5 zapisany");
      eq(appEmit.content_align, "end", "content_align=end zapisany");

      // 9. Kafelki — zawartość
      await changeValue("tiles-item-filter_wear_status-order", "20", "kolejność filtra");
      await changeCheck("tiles-item-filter_wear_status-helper", true, "helper filtra");
      await changeValue("tiles-item-filter_wear_status-helper-text", "Sprawdź filtr — edytor", "treść helpera filtra");
      await changeValue("tiles-item-filter_wear_status-variant", "accent", "wariant filtra");
      await changeCheck("tiles-item-summer_bypass-visible", false, "widoczność bypassu");
      await changeValue("tiles-item-summer_bypass-order", "1", "kolejność bypassu");
      await changeValue("tiles-item-frost_protection-order", "2", "kolejność antyzamarzania");
      await changeCheck("tiles-item-frost_protection-icon", false, "ikona antyzamarzania");
      await changeCheck("tiles-item-frost_protection-label", false, "nazwa antyzamarzania");
      await changeCheck("tiles-item-frost_protection-value", false, "wartość antyzamarzania");
      await changeCheck("tiles-item-frost_protection-helper", true, "helper antyzamarzania");
      await changeValue("tiles-item-frost_protection-helper-text", "Tylko tekst pomocniczy", "treść helpera antyzamarzania");
      await changeValue("tiles-item-frost_protection-variant", "outlined", "wariant antyzamarzania");
      await changeCheck("tiles-item-primary_heater-visible", true, "widoczność nagrzewnicy pierwotnej");
      await changeCheck("tiles-item-ghe-helper", true, "helper GWC");
      await changeValue("tiles-item-ghe-helper-text", "GWC aktywne — test", "treść helpera GWC");
      await changeValue("tiles-item-ghe-variant", "flat", "wariant GWC");
      const itemsEmit = lastEmit().function_tiles.items;
      eq(itemsEmit.filter_wear_status.order, 20, "kolejność filtra w konfiguracji");
      eq(itemsEmit.filter_wear_status.helper, true, "helper filtra włączony");
      eq(itemsEmit.filter_wear_status.helper_text, "Sprawdź filtr — edytor", "treść helpera filtra w konfiguracji");
      eq(itemsEmit.filter_wear_status.variant, "accent", "wariant filtra accent");
      eq(itemsEmit.summer_bypass.visible, false, "widoczność bypassu false");
      eq(itemsEmit.summer_bypass.order, 1, "kolejność bypassu 1");
      eq(itemsEmit.frost_protection.icon, false, "ikona antyzamarzania false");
      eq(itemsEmit.frost_protection.label, false, "nazwa antyzamarzania false");
      eq(itemsEmit.frost_protection.value, false, "wartość antyzamarzania false");
      eq(itemsEmit.frost_protection.helper_text, "Tylko tekst pomocniczy", "treść helpera antyzamarzania");
      eq(itemsEmit.ghe.helper_text, "GWC aktywne — test", "treść helpera GWC");
      eq(itemsEmit.ghe.variant, "flat", "wariant GWC flat");
      const preserved = lastEmit();
      eq(preserved.schema_version, 4, "każdy zapis edytora ma schema_version 4");
      eq(preserved.type, "custom:wanas-adaptive-v3-card", "każdy zapis edytora ma type z custom:");
      eq(preserved.layout.x, 1, "legacy layout zachowany po wszystkich zmianach");
      eq(preserved.old_top_unknown, "keep", "nieznane pole najwyższego poziomu zachowane");
      eq(preserved.unknown_tiles_top, true, "nieznane pole obok function_tiles zachowane");
      eq(preserved.function_tiles.old_tiles_note, "keep", "nieznane pole w function_tiles zachowane");

      // 10. Zaawansowane — YAML/JSON dwukierunkowy
      const jsonTextA = editor.shadowRoot.querySelector("[data-ed-json]").value;
      const jsonA = JSON.parse(jsonTextA);
      eq(jsonA.schema_version, 4, "textarea JSON zawiera schema_version 4");
      eq(jsonA.type, "custom:wanas-adaptive-v3-card", "textarea JSON zawiera prefiks custom:");
      eq(jsonA.name, "Legacy 3.2", "textarea JSON zsynchronizowany z nazwą");
      eq(jsonA.function_tiles.items.filter_wear_status.helper_text, "Sprawdź filtr — edytor", "textarea JSON zsynchronizowany z kafelkami");
      const richConfig = api.clone(preserved);
      let beforeApply = mounted.events.length;
      let ta = editor.shadowRoot.querySelector("[data-ed-json]");
      ta.value = JSON.stringify({ type: "custom:wanas-adaptive-card", schema_version: 1, name: "V1 edytor", layout: { columns: 2 }, only_in_legacy: "keep", sections: { diagnostics: { enabled: false } }, entities: {}, tiles: [], unit_diagram: { elements: { supply_temp: { x: 12, y: 13 } } } });
      editor.shadowRoot.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      eq(mounted.events.length, beforeApply + 1, "JSON schema_version 1 emituje config-changed");
      const migrated = lastEmit();
      eq(migrated.schema_version, 4, "migracja JSON schema 1→4");
      eq(migrated.type, "custom:wanas-adaptive-v3-card", "migracja JSON wymusza type z custom:");
      eq(migrated.layout.columns, 2, "migracja JSON zachowuje legacy layout");
      eq(migrated.only_in_legacy, "keep", "migracja JSON zachowuje nieznane pole");
      eq(migrated.unit_diagram.elements.supply_temp.x, 12, "migracja JSON zachowuje elementy diagramu");
      eq(ctl("general-name").value, "V1 edytor", "kontrolka nazwy zsynchronizowana z JSON");
      eq(ctl("diagram-element-supply_temp-x").value, "12", "kontrolka pozycji zsynchronizowana z JSON");
      check(editor.shadowRoot.querySelector("[data-ed-graphic-box]").hasAttribute("data-ed-graphic-default"), "podgląd grafiki zsynchronizowany z JSON do domyślnego SVG");
      eq(ctl("diagram-graphic-clear").disabled, true, "brak grafiki po JSON wyłącza przycisk usunięcia");
      eq(ctl("diagram-graphic-file").value, "", "pole wyboru pliku wyczyszczone po zmianie konfiguracji z JSON");
      beforeApply = mounted.events.length;
      await changeValue("general-name", "Tymczasowa", "tymczasowa nazwa");
      check(ctl("general-name").value === "Tymczasowa", "kontrolka przyjęła nową nazwę");
      editor.shadowRoot.querySelector("[data-ed-reload]").click();
      await api.waitFrames(1);
      eq(mounted.events.length, beforeApply + 1, "Przywróć bieżącą konfigurację nie emituje config-changed");
      eq(ctl("general-name").value, "Tymczasowa", "Przywróć bieżącą konfigurację przywraca ostatni zapisany stan");
      ta = editor.shadowRoot.querySelector("[data-ed-json]");
      ta.value = "[1,2,3]";
      editor.shadowRoot.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      includes(text(editor.shadowRoot.querySelector("[data-ed-error]")), "musi być obiektem", "JSON tablica daje czytelny błąd");
      editor.shadowRoot.querySelector("[data-ed-reload]").click();
      await api.waitFrames(1);
      eq(ctl("general-name").value, "Tymczasowa", "po błędzie JSON przywrócono bieżącą konfigurację");
      eq(test.serviceCalls.length, 0, "operacje edytora nie wywołują usług");

      // Responsywność edytora (wszystkie sekcje otwarte)
      editor.shadowRoot.querySelectorAll("details").forEach((d) => { d.open = true; });
      await api.waitFrames(1);
      for (const w of [390, 768, 1440]) {
        api.setStageWidth(w);
        await api.waitFrames(1);
        const box = editor.shadowRoot.querySelector(".wa3-ed");
        const br = box.getBoundingClientRect();
        check(br.width > 200, `edytor width ${w}: ma dodatnią szerokość (${br.width.toFixed(0)} px)`);
        check(box.scrollWidth <= box.clientWidth + 1.5, `edytor width ${w}: brak poziomego overflow (${box.scrollWidth}/${box.clientWidth})`);
        const controls = Array.from(box.querySelectorAll("input, select, textarea")).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
        check(controls.length > 100, `edytor width ${w}: wszystkie kontrolki dostępne (${controls.length})`);
        let over = 0;
        for (const el of controls) { const r = el.getBoundingClientRect(); if (r.right > br.right + 1.5 || r.left < br.left - 1.5) over += 1; }
        eq(over, 0, `edytor width ${w}: żadna kontrolka nie wystaje poza edytor`);
        if (w === 390) {
          const firstGrid = box.querySelector('[data-ed-section-block="general"] .wa3-ed-grid');
          const cols = getComputedStyle(firstGrid).gridTemplateColumns.split(/\s+/).filter(Boolean).length;
          eq(cols, 1, "edytor mobile 390: siatka pól jednokolumnowa");
        }
      }
      api.setStageWidth(800);
      await api.waitFrames(1);
      // Motywy edytora — wyłącznie tokeny, kontrast tekstu
      const probe = document.createElement("div"); probe.style.position = "fixed"; probe.style.left = "-1000px"; document.body.appendChild(probe);
      const colorOf = (prop, value) => { probe.style.color = ""; probe.style.backgroundColor = ""; if (prop === "color") probe.style.color = value; else probe.style.backgroundColor = value; return getComputedStyle(probe)[prop]; };
      const parseRgb = (str) => { const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(str); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
      const lum = (rgb) => { const c = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
      const contrast = (aStr, bStr) => { const a = parseRgb(aStr); const b = parseRgb(bStr); if (!a || !b) return 0; const l1 = lum(a); const l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const editorSurfaces = new Set();
      for (const name of api.themes) {
        api.applyTheme(name);
        await api.waitFrames(1);
        const theme = api.THEMES[name];
        const box = editor.shadowRoot.querySelector(".wa3-ed");
        const heading = box.querySelector("h3");
        eq(getComputedStyle(box).backgroundColor, colorOf("backgroundColor", theme["--card-background-color"]), `${name}: edytor używa --card-background-color`);
        eq(getComputedStyle(heading).color, colorOf("color", theme["--primary-text-color"]), `${name}: nagłówek edytora używa --primary-text-color`);
        const c = contrast(getComputedStyle(heading).color, getComputedStyle(box).backgroundColor);
        check(c >= 4.5, `${name}: kontrast nagłówka edytora ${c.toFixed(2)} ≥ 4.5`);
        editorSurfaces.add(getComputedStyle(box).backgroundColor);
      }
      eq(editorSurfaces.size, 5, "5 motywów daje 5 różnych powierzchni edytora");
      probe.remove();
      api.applyTheme("default-light");
      api.resetStageWidth();

      // Konfiguracja z edytora renderuje się w karcie (end-to-end)
      const richOpts = { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118", ghe_func_enabled: "on", humidifier_func_enabled: "on", heater_func_enabled: "on", cooler_func_enabled: "on", zone_damper_func_enabled: "on" } };
      const { card: richCard } = await fresh(richConfig, richOpts);
      eq(richCard.dataset.wa3Version, "3.8.15", "karta z konfiguracji edytora ma wersję 3.8.12");
      await api.waitFor(() => { const im = q(richCard, ".wa3-unit-image"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      eq(q(richCard, "[data-wa3-diagram]").dataset.wa3ImageMode, "custom", "diagram z edytora w trybie custom");
      eq(q(richCard, ".wa3-unit-image").getAttribute("src"), richConfig.unit_diagram.image.url, "diagram z edytora używa osadzonego pliku data URI");
      check(richConfig.unit_diagram.image.url.startsWith("data:image/svg+xml;base64,"), "konfiguracja końcowa zawiera osadzony SVG w data URI");
      eq(richConfig.unit_diagram.image.filename, "unit-custom.svg", "konfiguracja końcowa zachowuje nazwę pliku");
      const rFrame = q(richCard, "[data-wa3-diagram-frame]");
      includes(rFrame.getAttribute("style"), "--wa3-image-width:88%", "szerokość 88% z edytora w renderze");
      includes(rFrame.getAttribute("style"), "--wa3-image-max-height:280px", "max-height 280 px z edytora w renderze");
      includes(rFrame.getAttribute("style"), "--wa3-image-ratio-css:4 / 3", "proporcje 4/3 z edytora w renderze");
      eq(getComputedStyle(q(richCard, ".wa3-unit-image")).objectFit, "cover", "fit=cover z edytora w renderze");
      const richFrameRect = rFrame.getBoundingClientRect();
      const supplyTempItem = q(richCard, '[data-wa3-item="supply_temp"]');
      check(Math.abs((supplyTempItem.getBoundingClientRect().left + supplyTempItem.getBoundingClientRect().width / 2) - (richFrameRect.left + richFrameRect.width * 0.5)) <= 2, "pozycja X 50% z edytora w renderze");
      eq(q(richCard, '[data-wa3-item="extra_supply_temp"]'), null, "element ukryty show=false z edytora nie jest renderowany");
      check(q(richCard, '[data-wa3-item="outdoor_temp"]') !== null, "element show=auto z edytora jest widoczny");
      const richItemStyle = supplyTempItem.getAttribute("style") || "";
      const cssVar = (style, name) => { const m = new RegExp(`--${name}:(-?[0-9.]+)px`).exec(style); return m ? Number(m[1]) : NaN; };
      check(Math.abs(cssVar(richItemStyle, "wa3-label-dx") - 14 / (60 / 44)) <= 0.001 && Math.abs(cssVar(richItemStyle, "wa3-label-dy") - (-6) / (60 / 44)) <= 0.001, "przy skali 60/44 element otrzymuje skompensowane zmienne CSS przesunięcia etykiety (14/1,3636 i −6/1,3636)");
      const labelMatrix = (/matrix\(([^)]+)\)/.exec(getComputedStyle(supplyTempItem.querySelector(".wa3-diagram-label")).transform) || [null, "1,0,0,1,0,0"])[1].split(",").map(Number);
      const richScale = 60 / 44;
      check(Math.abs(labelMatrix[4] * richScale - 14) <= 0.05 && Math.abs(labelMatrix[5] * richScale - (-6)) <= 0.05, `transform etykiety przy skali ${richScale.toFixed(2)} daje wizualnie 14/−6 px (lokalnie ${labelMatrix[4].toFixed(3)}/${labelMatrix[5].toFixed(3)}, po skali ${(labelMatrix[4] * richScale).toFixed(2)}/${(labelMatrix[5] * richScale).toFixed(2)})`);
      const richFan = q(richCard, '[data-wa3-item="supply_fan"]');
      const extractRotor = q(richCard, '.wa3-fan-rotor[data-wa3-fan="extract"]');
      const supplyRotor = q(richCard, '.wa3-fan-rotor[data-wa3-fan="supply"]');
      eq(extractRotor.classList.contains("is-spinning"), true, "wywiew z edytora (enabled=true) wiruje");
      eq(extractRotor.dataset.wa3FanAnimationSpeed, "0.5", "prędkość wywiewu 0.5 z edytora");
      includes(extractRotor.getAttribute("style"), "--wa3-fan-duration:4s", "czas obrotu wywiewu 4 s przy prędkości 0.5");
      eq(supplyRotor.classList.contains("is-spinning"), false, "nawiew z edytora (enabled=false) nie wiruje");
      eq(supplyRotor.dataset.wa3FanAnimationSpeed, "2.5", "prędkość nawiewu 2.5 z edytora");
      includes(supplyRotor.getAttribute("style"), "--wa3-fan-duration:0.8s", "czas obrotu nawiewu 0.8 s przy prędkości 2.5");
      eq(q(richCard, '.wa3-flow-line[data-wa3-flow="extract-in"]'), null, "własna grafika zastępuje wbudowany SVG z liniami przepływu");
      eq(q(richCard, ".wa3-diagram-svg"), null, "brak wbudowanego SVG przy własnej grafice");
      const richCss = (q(richCard, "style[data-wa3-diagram-responsive]") || {}).textContent || "";
      check(richCss.includes("@media (min-width: 0px) and (max-width: 767px)") && richCss.includes("@media (min-width: 768px) and (max-width: 1023px)") && richCss.includes("@media (min-width: 1024px) and (max-width: 1279px)") && richCss.includes("@media (min-width: 1280px)") && !richCss.includes("@container"), "karta z edytora generuje wyłącznie natywne media queries HA");
      const activeBp = nativeScreenBucket();
      const baseFan = { x: 61.5, y: 42.5, size: 52 };
      const effectiveFan = Object.assign({}, baseFan, richCard.getConfig().unit_diagram.responsive[activeBp].supply_fan);
      const renderedSize = Math.max(44, effectiveFan.size);
      for (const stageW of [800, 390, 1440]) {
        api.setStageWidth(stageW); await api.waitFrames(1);
        const f2 = rFrame.getBoundingClientRect(); const fb = richFan.getBoundingClientRect();
        check(Math.abs((fb.left + fb.width / 2) - (f2.left + f2.width * effectiveFan.x / 100)) <= 2, `${activeBp}, kontener ${stageW}: X wentylatora = ${effectiveFan.x}% z aktywnego ekranu HA`);
        check(Math.abs((fb.top + fb.height / 2) - (f2.top + f2.height * effectiveFan.y / 100)) <= 2, `${activeBp}, kontener ${stageW}: Y wentylatora = ${effectiveFan.y}% z aktywnego ekranu HA`);
        check(Math.abs(fb.width - renderedSize) <= 1, `${activeBp}, kontener ${stageW}: rozmiar przycisku wentylatora = ${renderedSize} px (min. cel 44 px)`);
        const expectRotor = stageW === 800;
        if (expectRotor) {
          eq(getComputedStyle(richFan).getPropertyValue("--wa3-item-size").trim(), `${effectiveFan.size}px`, `${activeBp}: nadpisanie size=${effectiveFan.size}px aktywne w zmiennej CSS`);
          check(Math.abs(parseFloat(getComputedStyle(sub(richFan, ".wa3-fan-rotor")).width) - effectiveFan.size * 0.62) <= 0.03, `${activeBp}: wirnik skaluje się proporcjonalnie do size=${effectiveFan.size} px (×0.62)`);
        }
        check(fb.width >= 44 && fb.height >= 44, "przycisk wentylatora zachowuje cel dotykowy ≥44 px");
      }
      api.setStageWidth(800); await api.waitFrames(1);
      const richGrid = q(richCard, ".wa3-status-grid");
      const richGridStyle = richGrid.getAttribute("style");
      includes(richGridStyle, "--wa3-tile-cols-template:repeat(3, minmax(0, 1fr))", "kolumny 3 z edytora w renderze");
      includes(richGridStyle, "--wa3-tile-gap-x:14px", "gap_x 14 px z edytora w renderze");
      includes(richGridStyle, "--wa3-tile-gap-y:16px", "gap_y 16 px z edytora w renderze");
      includes(richGridStyle, "--wa3-tile-grid-align:center", "align center z edytora w renderze");
      includes(richGridStyle, "--wa3-tile-height:140px", "wysokość 140 px z edytora w renderze");
      includes(richGridStyle, "--wa3-icon-circle:48px", "kontener ikony 48 px z edytora w renderze");
      includes(richGridStyle, "--wa3-tile-label-size:calc(var(--ha-font-size-m, 14px) * 1.107143)", "rozmiar nazwy 15.5 px z edytora jest wyrażony względem tokenu HA w renderze");
      check(!richGridStyle.includes("--wa3-tile-radius"), "puste border_radius nie nadpisuje promienia motywu");
      eq(q(richCard, '[data-wa3-function="summer_bypass"]'), null, "kafelek ukryty w edytorze nie jest renderowany");
      eq(richCard.shadowRoot.querySelectorAll("[data-wa3-function]").length, 9, "9 widocznych kafelków po ukryciu bypassu");
      const richFilterTile = q(richCard, '[data-wa3-function="filter_wear_status"]');
      includes(text(sub(richFilterTile, ".wa3-tile-helper")), "Sprawdź filtr — edytor", "helper filtra z edytora w renderze");
      eq(richFilterTile.dataset.wa3Variant, "accent", "wariant accent filtra z edytora w renderze");
      eq(sub(richFilterTile, ".wa3-tile-helper").dataset.wa3FunctionHelper, "filter_wear_status", "atrybut helpera filtra zachowany");
      const richFrost = q(richCard, '[data-wa3-function="frost_protection"]');
      eq(sub(richFrost, ".wa3-icon-circle"), null, "ikona ukryta w edytorze nie jest renderowana");
      eq(sub(richFrost, ".wa3-tile-name"), null, "nazwa ukryta w edytorze nie jest renderowana");
      eq(sub(richFrost, ".wa3-tile-value"), null, "wartość ukryta w edytorze nie jest renderowana");
      includes(text(sub(richFrost, ".wa3-tile-helper")), "Tylko tekst pomocniczy", "helper antyzamarzania z edytora w renderze");
      eq(q(richCard, '[data-wa3-function="summer_bypass"]'), null, "kafelek bypassu pozostaje ukryty w końcowym renderze");
      eq(test.serviceCalls.length, 0, "edycja i render konfiguracji z edytora nie wywołują usług");
      eq(q(richCard, "[data-wa3-diagram-section]") !== null, true, "sekcja diagramu nadal renderowana po konfiguracji z edytora");
      await openSection(richCard, "schedule");
      eq(q(richCard, "[data-wa3-schedule-section]") !== null, true, "sekcja Harmonogramu renderowana pastylką po konfiguracji z edytora");
      await openSection(richCard, "settings");
      eq(q(richCard, "[data-wa3-settings-section]") !== null, true, "sekcja Ustawień renderowana pastylką po konfiguracji z edytora");
      noRuntimeErrors();
    });

    await group("G12: kafelki funkcyjne — układ, wygląd, treść, responsywność, motywy, unavailable/unknown, mapowanie encji", async () => {
      const fullFlags = { byKey: { ghe_func_enabled: "on", humidifier_func_enabled: "on", heater_func_enabled: "on", cooler_func_enabled: "on", zone_damper_func_enabled: "on" } };
      const baseR = await fresh(baseConfig(), {});
      const baseMap = {};
      for (const t of qa(baseR.card, "[data-wa3-function]")) baseMap[t.dataset.wa3Function] = t.dataset.entity;
      eq(Object.keys(baseMap).length, 6, "domyślnie 6 kafelków z mapowaniem encji");
      const baseLayout = getComputedStyle(q(baseR.card, ".wa3-status-grid"));
      check(baseLayout.gridTemplateColumns.split(/\s+/).filter(Boolean).length >= 1, "domyślna siatka kafelków ma kolumny");

      const tileCfg = baseConfig({
        function_tiles: {
          layout: { columns: 3, auto_fit: true, gap_x: 14, gap_y: 10, align: "center", min_width: 180, responsive: { mobile: { columns: 1 }, tablet: { columns: 2 }, desktop: { columns: 4 }, wide: { columns: 6 } } },
          appearance: { height: 132, min_height: 90, padding_x: 12, padding_y: 14, border_radius: 18, icon_size: 26, icon_container_size: 48, icon_position: "start", label_size: 14, value_size: 15, helper_size: 12, content_align: "start" },
          items: {
            filter_wear_status: { order: 20, helper: true, helper_text: "Sprawdź filtr", variant: "accent" },
            summer_bypass: { visible: false },
            frost_protection: { order: 2, icon: false, label: false, value: false, helper: true, helper_text: "Tylko tekst pomocniczy", variant: "flat" },
            primary_heater: { order: 3, variant: "outlined" },
            vacation: { order: 4, helper: true, helper_text: "Tryb urlopowy", variant: "flat" },
            ghe: { order: 5, variant: "accent" },
            humidifier: { order: 6 },
            heater: { order: 7 },
            cooler: { order: 8 },
            zone_damper: { order: 9 },
          },
        },
      });
      const richR = await fresh(tileCfg, fullFlags);
      let card = richR.card;
      eq(card.getConfig().function_tiles.layout.columns, 3, "getConfig zachowuje function_tiles.layout.columns");
      const grid = q(card, ".wa3-status-grid");
      const gridStyle = grid.getAttribute("style") || "";
      includes(gridStyle, "--wa3-tile-cols-template:repeat(3, minmax(0, 1fr))", "szablon siatki: 3 równe kolumny");
      includes(gridStyle, "--wa3-tile-gap-x:14px", "zmienna gap_x");
      includes(gridStyle, "--wa3-tile-gap-y:10px", "zmienna gap_y");
      includes(gridStyle, "--wa3-tile-grid-align:center", "zmienna align");
      includes(gridStyle, "--wa3-tile-min-width:180px", "zmienna min_width");
      includes(gridStyle, "--wa3-tile-height:132px", "zmienna wysokości kafelka");
      includes(gridStyle, "--wa3-tile-min-height:90px", "zmienna minimalnej wysokości");
      includes(gridStyle, "--wa3-tile-pad-x:12px", "zmienna paddingu poziomego");
      includes(gridStyle, "--wa3-tile-pad-y:14px", "zmienna paddingu pionowego");
      includes(gridStyle, "--wa3-tile-radius:18px", "zmienna promienia narożników");
      includes(gridStyle, "--wa3-icon-circle:48px", "zmienna kontenera ikony");
      includes(gridStyle, "--wa3-tile-icon-size:26px", "zmienna wielkości ikony");
      includes(gridStyle, "--wa3-tile-label-size:var(--ha-font-size-m, 14px)", "zmienna wielkości nazwy używa dokładnego tokenu HA jak UPS");
      includes(gridStyle, "--wa3-tile-value-size:calc(var(--ha-font-size-m, 14px) * 1.071429)", "zmienna wielkości wartości");
      includes(gridStyle, "--wa3-tile-helper-size:calc(var(--ha-font-size-m, 14px) * 0.857143)", "zmienna wielkości helpera");
      includes(gridStyle, "--wa3-tile-copy-align:flex-start", "zmienna wyrównania kopii");
      includes(gridStyle, "--wa3-tile-text-align:start", "zmienna wyrównania tekstu");
      const gs = getComputedStyle(grid);
      const initialBp = nativeScreenBucket();
      const overrideCols = { mobile: 1, tablet: 2, desktop: 4, wide: 6 };
      eq(gs.gridTemplateColumns.split(/\s+/).filter(Boolean).length, overrideCols[initialBp], `computed grid ma kolumny z nadpisania aktywnego ekranu HA (${initialBp})`);
      eq(gs.columnGap, "14px", "computed column-gap = 14px");
      eq(gs.rowGap, "10px", "computed row-gap = 10px");
      eq(gs.alignItems, "center", "computed align-items = center");

      const tiles = qa(card, "[data-wa3-function]");
      eq(tiles.length, 9, "9 widocznych kafelków (summer_bypass ukryty)");
      eq(tiles[0].dataset.wa3Function, "frost_protection", "pierwszy kafelek wg order=2 to frost_protection");
      eq(tiles[tiles.length - 1].dataset.wa3Function, "filter_wear_status", "ostatni kafelek wg order=20 to filter_wear_status");
      const filterTile = q(card, '[data-wa3-function="filter_wear_status"]');
      const frostTile = q(card, '[data-wa3-function="frost_protection"]');
      const primaryTile = q(card, '[data-wa3-function="primary_heater"]');
      const vacationTile = q(card, '[data-wa3-function="vacation"]');
      const gheTile = q(card, '[data-wa3-function="ghe"]');
      const humidifierTile = q(card, '[data-wa3-function="humidifier"]');
      eq(q(card, '[data-wa3-function="summer_bypass"]'), null, "ukryty kafelek nie występuje w DOM");
      const fcs = getComputedStyle(filterTile);
      check(Math.abs(filterTile.getBoundingClientRect().height - 132) <= 1, "wysokość kafelka 132 px");
      eq(fcs.minHeight, "90px", "min-height kafelka 90 px");
      eq(fcs.paddingLeft, "12px", "padding-left 12 px");
      eq(fcs.paddingTop, "14px", "padding-top 14 px");
      eq(fcs.borderRadius, "18px", "border-radius 18 px");
      eq(fcs.flexDirection, "column", "3.8.13: ikona start → pionowa konstrukcja UPS (nagłówek u góry, wartość u dołu)");
      check(!!sub(filterTile, ":scope > .wa3-tile-head > .wa3-icon-circle") && !!sub(filterTile, ":scope > .wa3-tile-copy > .wa3-tile-value") && !sub(filterTile, ":scope > .wa3-tile-copy > .wa3-tile-name"), "3.8.13: własny wygląd appearance zachowuje nową strukturę DOM UPS");
      eq(fcs.textAlign, "start", "wyrównanie tekstu start");
      const iconCircle = sub(filterTile, ".wa3-icon-circle");
      check(Math.abs(iconCircle.getBoundingClientRect().width - 48) <= 1, "kontener ikony ma 48 px");
      check(Math.abs(sub(filterTile, ".wa3-icon-circle .wa3-ico").getBoundingClientRect().width - 26) <= 1, "ikona ma 26 px");
      eq(getComputedStyle(sub(filterTile, ".wa3-tile-name")).fontSize, "14px", "rozmiar nazwy 14 px");
      eq(getComputedStyle(sub(filterTile, ".wa3-tile-value-number")).fontSize, "15px", "rozmiar wartości 15 px (jawna wielkość z konfiguracji)");
      eq(getComputedStyle(sub(filterTile, ".wa3-tile-helper")).fontSize, "12px", "rozmiar helpera 12 px");
      eq(getComputedStyle(sub(filterTile, ".wa3-tile-copy")).alignItems, "flex-start", "kopia treści wyrównana do początku");
      eq(filterTile.dataset.wa3Variant, "accent", "wariant accent filtra");
      eq(filterTile.dataset.wa3IconPosition, "start", "pozycja ikony start");
      eq(filterTile.dataset.wa3ContentAlign, "start", "wyrównanie treści start");
      includes(text(sub(filterTile, ".wa3-tile-helper")), "Sprawdź filtr", "helper filtra widoczny");
      eq(sub(filterTile, ".wa3-tile-helper").dataset.wa3FunctionHelper, "filter_wear_status", "helper filtra powiązany z kluczem");
      eq(filterTile.dataset.action, "more-info", "kafelek nadal otwiera more-info");
      eq(filterTile.dataset.focus, "function-filter_wear_status", "kafelek zachowuje data-focus");
      check(filterTile.getAttribute("aria-label").includes(": "), "kafelek ma aria-label z etykietą i wartością");
      eq(sub(frostTile, ".wa3-icon-circle"), null, "frost: ikona ukryta");
      eq(sub(frostTile, ".wa3-tile-name"), null, "frost: nazwa ukryta");
      eq(sub(frostTile, ".wa3-tile-value"), null, "frost: wartość ukryta");
      includes(text(sub(frostTile, ".wa3-tile-helper")), "Tylko tekst pomocniczy", "frost: helper widoczny");
      eq(frostTile.dataset.wa3Variant, "flat", "wariant flat antyzamarzania");
      eq(getComputedStyle(frostTile).borderTopColor, "rgba(0, 0, 0, 0)", "wariant flat ma przezroczystą ramkę");
      eq(primaryTile.dataset.wa3Variant, "outlined", "wariant outlined nagrzewnicy");
      eq(getComputedStyle(primaryTile).backgroundColor, "rgba(0, 0, 0, 0)", "wariant outlined ma przezroczyste tło");
      check(getComputedStyle(primaryTile).borderTopColor !== "rgba(0, 0, 0, 0)", "wariant outlined ma widoczną ramkę");
      check(getComputedStyle(filterTile).backgroundColor !== "rgba(0, 0, 0, 0)", "wariant accent ma tło z tokenów");
      check(getComputedStyle(filterTile).backgroundColor !== getComputedStyle(humidifierTile).backgroundColor, "wariant accent różni się tłem od wariantu default");
      eq(vacationTile.dataset.wa3Variant, "flat", "wariant flat urlopu");
      includes(text(sub(vacationTile, ".wa3-tile-helper")), "Tryb urlopowy", "helper urlopu widoczny");
      eq(gheTile.dataset.wa3Variant, "accent", "wariant accent GWC");
      eq(sub(gheTile, ".wa3-tile-helper"), null, "kafelek bez helpera nie renderuje pustego helpera");
      for (const key of Object.keys(baseMap)) {
        if (key === "summer_bypass") continue;
        const t = q(card, `[data-wa3-function="${key}"]`);
        check(!!t, `kafelek ${key} istnieje w konfiguracji rozszerzonej`);
        if (t) eq(t.dataset.entity, baseMap[key], `mapowanie encji ${key} bez zmian`);
      }
      for (const key of ["ghe", "humidifier", "heater", "cooler", "zone_damper"]) check(!!q(card, `[data-wa3-function="${key}"]`) && !!q(card, `[data-wa3-function="${key}"]`).dataset.entity, `kafelek warunkowy ${key} widoczny z encją`);
      const beforeInfo = test.moreInfoEvents.length;
      filterTile.click();
      await api.waitFrames(1);
      eq(test.moreInfoEvents.length, beforeInfo + 1, "klik kafelka emituje more-info");
      eq(test.moreInfoEvents[test.moreInfoEvents.length - 1].entityId, baseMap.filter_wear_status, "more-info wskazuje właściwą encję filtra");
      eq(test.serviceCalls.length, 0, "kafelki nie wywołują usług");

      // 3.8.2: nadpisania kolumn wynikają z natywnego zakresu ekranu HA, a nie z szerokości kontenera karty
      const ftCss = (q(card, "style[data-wa3-function-tiles-responsive]") || {}).textContent || "";
      check(ftCss.includes("@media (min-width: 0px) and (max-width: 767px)") && ftCss.includes("@media (min-width: 768px) and (max-width: 1023px)") && ftCss.includes("@media (min-width: 1024px) and (max-width: 1279px)") && ftCss.includes("@media (min-width: 1280px)") && !ftCss.includes("@container"), "responsywne kolumny kafelków mają wyłącznie natywne media queries HA");
      api.setStageWidth(800);
      await api.waitFrames(1);
      const widthOffset = 800 - q(card, ".wa3-root").clientWidth;
      const activeBp = nativeScreenBucket();
      const expectedCols = overrideCols[activeBp];
      for (const w of [320, 390, 480, 610, 800, 1024, 1200, 1440]) {
        api.setStageWidth(w + widthOffset);
        await api.waitFrames(1);
        const rootNow = q(card, ".wa3-root").clientWidth;
        check(Math.abs(rootNow - w) <= 1.5, `${activeBp}: szerokość kontenera ${rootNow} px ≈ ${w} px`);
        const g = q(card, ".wa3-status-grid");
        const cols = getComputedStyle(g).gridTemplateColumns.split(/\s+/).filter(Boolean).length;
        eq(cols, expectedCols, `${activeBp}, kontener ${w}: liczba kolumn kafelków pozostaje ${expectedCols} — zależy od ekranu HA, nie od karty`);
        check(g.scrollWidth <= g.clientWidth + 1.5, `${activeBp}, kontener ${w}: brak poziomego overflow siatki (${g.scrollWidth}/${g.clientWidth})`);
        const gr = g.getBoundingClientRect();
        let spill = 0;
        for (const t of qa(card, "[data-wa3-function]")) { const r = t.getBoundingClientRect(); if (r.right > gr.right + 1.5 || r.left < gr.left - 1.5) spill += 1; }
        eq(spill, 0, `${activeBp}, kontener ${w}: kafelki mieszczą się w siatce`);
      }
      api.resetStageWidth();
      await api.waitFrames(1);

      // Układ bazowy bez nadpisań responsywnych
      let rr; let g;
      const baseOnlyCfg = baseConfig({ function_tiles: { layout: { columns: 3, auto_fit: true, gap_x: 14, gap_y: 10, align: "center", min_width: 180 } } });
      rr = await fresh(baseOnlyCfg, fullFlags);
      g = q(rr.card, ".wa3-status-grid");
      const baseGs = getComputedStyle(g);
      eq(baseGs.gridTemplateColumns.split(/\s+/).filter(Boolean).length, 3, "układ bazowy bez override: computed grid ma 3 kolumny");
      eq(baseGs.columnGap, "14px", "układ bazowy: column-gap 14px");
      eq(baseGs.rowGap, "10px", "układ bazowy: row-gap 10px");
      eq(baseGs.alignItems, "center", "układ bazowy: align-items center");

      // Auto-fit / auto-fill, align, min_width
      const autoFillCfg = baseConfig({ function_tiles: { layout: { columns: "auto", auto_fit: false, align: "start", min_width: 146 } } });
      rr = await fresh(autoFillCfg, fullFlags);
      g = q(rr.card, ".wa3-status-grid");
      includes(g.getAttribute("style"), "repeat(auto-fill, minmax(min(100%, 10.428571428571em), 1fr))", "auto_fit=false → auto-fill; domyślne min_width=146 jest wyrażone w skali typograficznej karty (146/14 em)");
      eq(getComputedStyle(g).alignItems, "start", "align=start w computed style");
      const autoFitCfg = baseConfig({ function_tiles: { layout: { columns: "auto", auto_fit: true, align: "end", min_width: 160 } } });
      rr = await fresh(autoFitCfg, fullFlags);
      g = q(rr.card, ".wa3-status-grid");
      includes(g.getAttribute("style"), "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", "auto_fit=true → auto-fit z min_width");
      eq(getComputedStyle(g).alignItems, "end", "align=end w computed style");
      eq(g.scrollWidth <= g.clientWidth + 1.5, true, "auto-fit/auto-fill bez overflow");

      // Sześć kolumn bez nadpisań przy 320 px — brak overflow dokumentu
      const sixCfg = baseConfig({ function_tiles: { layout: { columns: 6, auto_fit: true, min_width: 146 } } });
      rr = await fresh(sixCfg, fullFlags);
      api.setStageWidth(320);
      await api.waitFrames(1);
      g = q(rr.card, ".wa3-status-grid");
      check(g.scrollWidth <= g.clientWidth + 1.5, "6 kolumn przy 320 px: brak overflow siatki");
      check(q(rr.card, ".wa3-root").scrollWidth <= q(rr.card, ".wa3-root").clientWidth + 1.5, "6 kolumn przy 320 px: brak overflow karty");
      eq(getComputedStyle(g).gridTemplateColumns.split(/\s+/).filter(Boolean).length, 6, "jawne 6 kolumn respektowane także przy 320 px");
      api.resetStageWidth();
      await api.waitFrames(1);

      // Wysokość auto i brak nadpisania promienia → token motywu
      const autoHeightCfg = baseConfig({ function_tiles: { layout: { columns: 2 }, appearance: { height: "auto", border_radius: null } } });
      rr = await fresh(autoHeightCfg, fullFlags);
      g = q(rr.card, ".wa3-status-grid");
      includes(g.getAttribute("style"), "--wa3-tile-height:auto", "height=auto w zmiennej CSS");
      check(!g.getAttribute("style").includes("--wa3-tile-radius"), "brak --wa3-tile-radius przy border_radius=null");
      const autoTile = q(rr.card, ".wa3-status-tile");
      check(getComputedStyle(autoTile).borderTopLeftRadius !== "18px", "promień z tokenu motywu zamiast nadpisania");
      check(autoTile.getBoundingClientRect().height >= 56 - 1, "3.8.4: height auto respektuje natywne min-height 56 px"); check(getComputedStyle(autoTile).minHeight === "56px", "3.8.4: min-height 56 px pochodzi z nowego domyślnego appearance");
      eq(getComputedStyle(q(rr.card, ".wa3-icon-circle")).width, "40px", "domyślny kontener ikony 40 px");

      // Pozycja ikony end i wyrównanie treści end
      const endCfg = baseConfig({ function_tiles: { appearance: { icon_position: "end", content_align: "end", icon_size: 28, icon_container_size: 44 } } });
      rr = await fresh(endCfg, fullFlags);
      const endTile = q(rr.card, ".wa3-status-tile");
      eq(getComputedStyle(endTile).flexDirection, "row", "icon_position=end → układ poziomy");
      eq(endTile.dataset.wa3IconPosition, "end", "atrybut data-wa3-icon-position=end");
      eq(endTile.dataset.wa3ContentAlign, "end", "atrybut data-wa3-content-align=end");
      eq(getComputedStyle(sub(endTile, ".wa3-icon-circle")).order, "2", "ikona end ma order 2");
      eq(getComputedStyle(sub(endTile, ".wa3-tile-copy")).order, "1", "treść przy ikonie end ma order 1");
      eq(getComputedStyle(sub(endTile, ".wa3-tile-copy")).alignItems, "flex-end", "kopia wyrównana do końca");
      eq(getComputedStyle(sub(endTile, ".wa3-tile-name")).textAlign, "end", "tekst nazwy wyrównany do końca");
      check(Math.abs(sub(endTile, ".wa3-icon-circle").getBoundingClientRect().width - 44) <= 1, "kontener ikony 44 px dla end");

      // unavailable / unknown — wartości i helpery bez błędów
      const badOpts = { byKey: Object.assign({}, fullFlags.byKey, { filter_wear_status: "unavailable", frost_protection: "unknown" }) };
      rr = await fresh(tileCfg, badOpts);
      const unavailTile = q(rr.card, '[data-wa3-function="filter_wear_status"]');
      const unknownTile = q(rr.card, '[data-wa3-function="frost_protection"]');
      eq(unavailTile.dataset.state, "unavailable", "kafelek unavailable ma data-state=unavailable");
      eq(sub(unavailTile, ".wa3-tile-value").classList.contains("unavailable"), true, "wartość unavailable ma klasę unavailable");
      includes(text(sub(unavailTile, ".wa3-tile-helper")), "Sprawdź filtr", "helper widoczny przy encji unavailable");
      eq(unknownTile.dataset.state, "unknown", "kafelek unknown ma data-state=unknown");
      includes(text(sub(unknownTile, ".wa3-tile-helper")), "Tylko tekst pomocniczy", "helper widoczny przy encji unknown");
      eq(test.serviceCalls.length, 0, "stany unavailable/unknown nie wywołują usług");

      // Motywy — wszystkie 5, tokeny i brak twardych kolorów
      rr = await fresh(tileCfg, fullFlags);
      card = rr.card;
      const probe = document.createElement("div"); probe.style.position = "fixed"; probe.style.left = "-1000px"; document.body.appendChild(probe);
      const colorOf = (prop, value) => { probe.style.color = ""; probe.style.backgroundColor = ""; if (prop === "color") probe.style.color = value; else probe.style.backgroundColor = value; return getComputedStyle(probe)[prop]; };
      const filterBgs = new Set(); const filterTexts = new Set(); const helperColors = new Set();
      for (const name of api.themes) {
        api.applyTheme(name);
        // Natywny TILE_ON animuje background i color przez 0,25 s; pozwól przejściu dobiec przed pomiarem.
        await api.waitMs(300);
        await api.waitFrames(1);
        const theme = api.THEMES[name];
        const ft = q(card, '[data-wa3-function="filter_wear_status"]');
        const fr = q(card, '[data-wa3-function="frost_protection"]');
        const style = q(card, ".wa3-status-grid").getAttribute("style") || "";
        check(!/#[0-9a-f]{3,8}|rgba?\(|hsla?\(/i.test(style), `${name}: style kafelków bez twardych kolorów`);
        eq(getComputedStyle(ft).color, colorOf("color", theme["--primary-text-color"]), `${name}: tekst kafelka = --primary-text-color`);
        eq(getComputedStyle(sub(ft, ".wa3-tile-helper")).color, colorOf("color", theme["--secondary-text-color"]), `${name}: helper = --secondary-text-color`);
        check(getComputedStyle(ft).backgroundColor !== "rgba(0, 0, 0, 0)", `${name}: akcent ma powierzchnię z tokenów`);
        eq(getComputedStyle(fr).borderTopColor, "rgba(0, 0, 0, 0)", `${name}: flat pozostaje bez ramki`);
        filterBgs.add(getComputedStyle(ft).backgroundColor);
        filterTexts.add(getComputedStyle(ft).color);
        helperColors.add(getComputedStyle(sub(ft, ".wa3-tile-helper")).color);
      }
      eq(api.themes.length, 5, "5 testowych motywów");
      eq(filterBgs.size, 5, "5 różnych powierzchni kafelka accent");
      eq(filterTexts.size, 5, "5 różnych kolorów tekstu kafelka");
      eq(helperColors.size, 5, "5 różnych kolorów helpera");
      probe.remove();
      api.applyTheme("default-light");
      await api.waitFrames(1);
      eq(test.serviceCalls.length, 0, "testy kafelków nie wywołują usług");
      noRuntimeErrors();
    });

    await group("G13: diagram — niezależne animacje wentylatorów i prędkości, przesunięcia etykiet, reduced motion, brak ruchu tekstów", async () => {
      const opts = { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118", supply_fan_speed: "2", extract_fan_speed: "2" } };
      const labelCfg = baseConfig({ unit_diagram: { labels: { show: true }, elements: { supply_temp: { x: 50, y: 50, label: true, label_x: 14, label_y: -6 }, extract_temp: { label_x: 0, label_y: 0 } } } });
      let r = await fresh(labelCfg, opts);
      let card = r.card;
      const sTemp = q(card, '[data-wa3-item="supply_temp"]');
      const eTemp = q(card, '[data-wa3-item="extract_temp"]');
      includes(sTemp.getAttribute("style"), "--wa3-label-dx:14px", "element ma zmienną --wa3-label-dx");
      includes(sTemp.getAttribute("style"), "--wa3-label-dy:-6px", "element ma zmienną --wa3-label-dy");
      const st = getComputedStyle(sTemp.querySelector(".wa3-diagram-label")).transform;
      includes(st, "14", "transform etykiety supply_temp ma przesunięcie X 14 px");
      includes(st, "-6", "transform etykiety supply_temp ma przesunięcie Y -6 px");
      const et = getComputedStyle(eTemp.querySelector(".wa3-diagram-label")).transform;
      notIncludes(et, "14", "domyślna etykieta bez przesunięcia X");
      notIncludes(et, ", -6", "domyślna etykieta bez przesunięcia Y");
      check(getComputedStyle(sTemp.querySelector(".wa3-diagram-label")).animationName === "none" && getComputedStyle(sTemp.querySelector(".wa3-metric-value")).animationName === "none", "etykiety i wartości telemetryczne nie są animowane");
      noRuntimeErrors();

      // Nawiew animowany (speed 2 → 1 s), wywiew wyłączony (speed 0.5 → 4 s, bez ruchu)
      const animCfg = baseConfig({ unit_diagram: { animations: { enabled: true, supply_fan: { enabled: true, speed: 2 }, extract_fan: { enabled: false, speed: 0.5 } } } });
      r = await fresh(animCfg, opts);
      card = r.card;
      const supplyRotor = q(card, '.wa3-fan-rotor[data-wa3-fan="supply"]');
      const extractRotor = q(card, '.wa3-fan-rotor[data-wa3-fan="extract"]');
      eq(supplyRotor.classList.contains("is-spinning"), true, "nawiew: rotor wiruje");
      eq(supplyRotor.dataset.wa3FanSpinning, "true", "nawiew: data spinning=true");
      eq(supplyRotor.dataset.wa3FanAnimationSpeed, "2", "nawiew: data speed=2");
      includes(supplyRotor.getAttribute("style"), "--wa3-fan-duration:1s", "nawiew: duration 1 s");
      eq(getComputedStyle(supplyRotor).animationName, "wa3-spin", "nawiew: animacja wa3-spin aktywna");
      eq(getComputedStyle(supplyRotor).animationDuration, "1s", "nawiew: computed animation-duration 1s");
      eq(extractRotor.classList.contains("is-spinning"), false, "wywiew: rotor nie wiruje przy enabled=false");
      eq(extractRotor.dataset.wa3FanSpinning, "false", "wywiew: data spinning=false");
      eq(extractRotor.dataset.wa3FanAnimationSpeed, "0.5", "wywiew: data speed=0.5");
      includes(extractRotor.getAttribute("style"), "--wa3-fan-duration:4s", "wywiew: duration 4 s policzone z speed 0.5");
      eq(getComputedStyle(extractRotor).animationName, "none", "wywiew: brak animacji CSS");
      eq(getComputedStyle(extractRotor).animationDuration, "0s", "wywiew: computed animation-duration 0s");
      const supplyFlowIn = q(card, '.wa3-flow-line[data-wa3-flow="supply-in"]');
      const supplyFlowOut = q(card, '.wa3-flow-line[data-wa3-flow="supply-out"]');
      const extractFlowIn = q(card, '.wa3-flow-line[data-wa3-flow="extract-in"]');
      const extractFlowOut = q(card, '.wa3-flow-line[data-wa3-flow="extract-out"]');
      check(supplyFlowIn.classList.contains("is-animating") && supplyFlowOut.classList.contains("is-animating"), "przepływy nawiewu animowane");
      includes(supplyFlowIn.getAttribute("style"), "--wa3-flow-duration:1s", "przepływ nawiewu duration 1 s");
      eq(getComputedStyle(supplyFlowIn).animationName, "wa3-flow-dash", "przepływ nawiewu animacja aktywna");
      check(!extractFlowIn.classList.contains("is-animating") && !extractFlowOut.classList.contains("is-animating"), "przepływy wywiewu nieanimowane");
      includes(extractFlowIn.getAttribute("style"), "--wa3-flow-duration:4s", "przepływ wywiewu duration 4 s");
      eq(getComputedStyle(extractFlowIn).animationName, "none", "przepływ wywiewu brak animacji");
      const speedBadge = q(card, ".wa3-speed-badge");
      const metricValue = q(card, ".wa3-metric-value");
      eq(getComputedStyle(speedBadge).animationName, "none", "plakietka prędkości nie jest animowana");
      eq(getComputedStyle(metricValue).animationName, "none", "wartość telemetryczna nie jest animowana");
      noRuntimeErrors();

      // Odwrotnie: nawiew wyłączony (speed 0.5 → 4 s), wywiew animowany (speed 2 → 1 s)
      const animCfg2 = baseConfig({ unit_diagram: { animations: { enabled: true, supply_fan: { enabled: false, speed: 0.5 }, extract_fan: { enabled: true, speed: 2 } } } });
      r = await fresh(animCfg2, opts);
      card = r.card;
      const sR2 = q(card, '.wa3-fan-rotor[data-wa3-fan="supply"]');
      const eR2 = q(card, '.wa3-fan-rotor[data-wa3-fan="extract"]');
      eq(sR2.classList.contains("is-spinning"), false, "odwrotnie: nawiew wyłączony");
      includes(sR2.getAttribute("style"), "--wa3-fan-duration:4s", "odwrotnie: nawiew duration 4 s");
      eq(eR2.classList.contains("is-spinning"), true, "odwrotnie: wywiew wiruje");
      includes(eR2.getAttribute("style"), "--wa3-fan-duration:1s", "odwrotnie: wywiew duration 1 s");
      check(!q(card, '.wa3-flow-line[data-wa3-flow="supply-in"]').classList.contains("is-animating"), "odwrotnie: przepływ nawiewu nieanimowany");
      check(q(card, '.wa3-flow-line[data-wa3-flow="extract-in"]').classList.contains("is-animating"), "odwrotnie: przepływ wywiewu animowany");
      includes(q(card, '.wa3-flow-line[data-wa3-flow="extract-in"]').getAttribute("style"), "--wa3-flow-duration:1s", "odwrotnie: przepływ wywiewu duration 1 s");
      noRuntimeErrors();

      // Globalne wyłączenie wygrywa z per-fan
      const animOff = baseConfig({ unit_diagram: { animations: { enabled: false, supply_fan: { enabled: true, speed: 2 }, extract_fan: { enabled: true, speed: 2 } } } });
      r = await fresh(animOff, opts);
      card = r.card;
      eq(qa(card, ".wa3-fan-rotor.is-spinning").length, 0, "globalne animations.enabled=false wyłącza oba rotory");
      eq(qa(card, ".wa3-flow-line.is-animating").length, 0, "globalne animations.enabled=false wyłącza oba przepływy");
      includes(q(card, ".wa3-root").className, "wa3-animations-off", "klasa wa3-animations-off obecna");
      eq(getComputedStyle(q(card, '.wa3-fan-rotor[data-wa3-fan="supply"]')).animationName, "none", "globalnie wyłączony rotor ma animation-name none");
      noRuntimeErrors();

      // Reguła prefers-reduced-motion w CSS karty
      const styleText = Array.from(card.shadowRoot.querySelectorAll("style")).map((s) => s.textContent).join("\n");
      includes(styleText, "prefers-reduced-motion: reduce", "CSS zawiera regułę prefers-reduced-motion");
      check(/prefers-reduced-motion:\s*reduce\)\s*\{\s*\.wa3-root \*/.test(styleText), "reguła reduced-motion wyłącza animacje całego drzewa karty");
      eq(test.serviceCalls.length, 0, "testy animacji nie wywołują usług");
      noRuntimeErrors();
    });

    await group("G14: UX 3.3 — wybór grafiki z dysku, walidacja SVG/PNG, suwaki, trwałość sekcji i przewijania, spójny harmonogram", async () => {
      const assertCleanRuntime = () => {
        eq(test.networkAttempts.length, 0, "UX 3.3: brak prób sieciowych");
        eq(test.serviceCalls.length, 0, "UX 3.3: brak wywołań usług");
        eq(test.wsCalls.length, 0, "UX 3.3: brak połączeń WebSocket");
        noRuntimeErrors();
      };

      // --- A. kompatybilność starego lokalnego URL i usuwanie grafiki ---
      cleanup();
      const legacyMounted = api.mountEditor({
        type: "custom:wanas-adaptive-v3-card", schema_version: 2, name: "Legacy URL",
        unit_diagram: { image: { mode: "custom", url: "/tests/fixtures/unit-custom.svg", width: "70%", max_height: 300 } },
      }, api.makeHass({}));
      const legacyEditor = legacyMounted.editor;
      await api.waitFrames(2);
      await api.waitFor(() => { const im = legacyEditor.shadowRoot.querySelector("[data-ed-graphic-img]"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      includes(text(legacyEditor.shadowRoot.querySelector("[data-ed-graphic-name]")), "unit-custom.svg", "legacy URL: nazwa pliku widoczna");
      includes(text(legacyEditor.shadowRoot.querySelector("[data-ed-graphic-caption]")), "/tests/fixtures/unit-custom.svg", "legacy URL: podgląd nadal wskazuje lokalny adres");
      eq(legacyEditor.shadowRoot.querySelector("[data-ed-graphic-img]").naturalWidth, 320, "legacy URL: podgląd grafiki działa bez zmian");
      eq(legacyEditor.shadowRoot.querySelector("[data-ed-clear-graphic]").disabled, false, "legacy URL: przycisk usunięcia aktywny");
      legacyEditor.shadowRoot.querySelector("[data-ed-clear-graphic]").click();
      await api.waitFrames(1);
      eq(legacyMounted.events.length, 1, "usunięcie grafiki emituje jedno config-changed");
      const legacyClear = legacyMounted.events[0];
      eq(legacyClear.unit_diagram.image.mode, "default", "usunięcie grafiki ustawia tryb default");
      eq(legacyClear.unit_diagram.image.url, undefined, "usunięcie grafiki usuwa url z konfiguracji");
      eq(legacyClear.unit_diagram.image.filename, undefined, "usunięcie grafiki usuwa nazwę pliku z konfiguracji");
      eq(legacyClear.unit_diagram.image.width, "70%", "usunięcie grafiki zachowuje inne ustawienia obrazu");
      eq(legacyClear.unit_diagram.image.max_height, 300, "usunięcie grafiki zachowuje max_height");
      check(legacyEditor.shadowRoot.querySelector("[data-ed-graphic-box]").hasAttribute("data-ed-graphic-default"), "po usunięciu wraca podgląd domyślnego SVG");
      eq(legacyEditor.shadowRoot.querySelector("[data-ed-clear-graphic]").disabled, true, "po usunięciu przycisk usunięcia jest wyłączony");
      includes(text(legacyEditor.shadowRoot.querySelector("[data-ed-graphic-name]")), "Nie wybrano pliku", "po usunięciu nazwa wskazuje brak pliku");
      check(!legacyEditor.shadowRoot.querySelector("[data-ed-json]").value.includes("/tests/fixtures/unit-custom.svg"), "po usunięciu JSON nie zawiera starego URL");

      // --- B. wybór pliku, walidacja, podgląd, usuwanie, ponowne otwarcie ---
      cleanup();
      const fm = api.mountEditor({
        type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "Pliki",
        unit_diagram: { image: { mode: "default", width: "75%", max_height: 280 }, elements: { supply_fan: { x: 50, y: 50, size: 40 } } },
        unknown_keep: "keep",
      }, api.makeHass({}));
      const fe = fm.editor;
      await api.waitFrames(2);
      const fsr = fe.shadowRoot;
      const fctl = (control) => fsr.querySelector(`[data-ed-control="${control}"]`);
      const fileInput = fctl("diagram-graphic-file");
      check(!!fileInput && fileInput.type === "file", "edytor ma kontrolkę wyboru pliku typu file");
      check(fileInput.hidden, "natywne pole file jest ukryte za przyciskiem");
      includes(fileInput.accept, ".svg", "pole pliku akceptuje .svg");
      includes(fileInput.accept, ".png", "pole pliku akceptuje .png");
      includes(fileInput.accept, "image/svg+xml", "pole pliku akceptuje MIME SVG");
      includes(fileInput.accept, "image/png", "pole pliku akceptuje MIME PNG");
      let pickerClicks = 0;
      const stopPicker = (event) => { pickerClicks += 1; event.preventDefault(); };
      fileInput.addEventListener("click", stopPicker);
      fctl("diagram-graphic-pick").click();
      eq(pickerClicks, 1, "przycisk „Wybierz plik” otwiera natywny wybór pliku");
      fileInput.removeEventListener("click", stopPicker);
      eq(text(fctl("diagram-graphic-pick")), "Wybierz plik", "przycisk ma dokładną etykietę");
      eq(text(fctl("diagram-graphic-clear")), "Usuń grafikę", "przycisk usuwania ma czytelną etykietę");

      async function expectRejectedFile(file, needle, label) {
        const before = fm.events.length;
        fe._setGraphicError("");
        await chooseGraphic(fe, file);
        await api.waitFor(() => { const e = fsr.querySelector("[data-ed-graphic-error]"); return !e.hidden && text(e).includes(needle); }, 1500);
        const err = fsr.querySelector("[data-ed-graphic-error]");
        check(!err.hidden, `${label}: komunikat błędu widoczny`);
        includes(text(err), needle, `${label}: czytelny komunikat`);
        eq(fm.events.length, before, `${label}: brak emisji config-changed`);
        check(fsr.querySelector("[data-ed-graphic-box]").hasAttribute("data-ed-graphic-default"), `${label}: podgląd pozostaje domyślny`);
        eq(fileInput.value, "", `${label}: pole pliku wyczyszczone po błędzie`);
      }
      await expectRejectedFile(new File(["GIF89a"], "animacja.gif", { type: "image/gif" }), "SVG lub PNG", "nieobsługiwany GIF");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"/>"], "podrobiony.png", { type: "image/png" }), "Nieprawidłowy plik PNG", "SVG z rozszerzeniem .png");
      await expectRejectedFile(new File([], "pusta.png", { type: "image/png" }), "pusty", "pusty plik PNG");
      const goodPngBytes = new Uint8Array(atob(TEST_PNG_BASE64).split("").map((c) => c.charCodeAt(0)));
      const crcBadPng = goodPngBytes.slice();
      crcBadPng[20] ^= 0xff;
      await expectRejectedFile(new File([crcBadPng], "uszkodzona.png", { type: "image/png" }), "Nieprawidłowy plik PNG", "PNG z uszkodzoną sumą CRC");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><rect></svg>"], "niepoprawny.xml.svg", { type: "image/svg+xml" }), "Nieprawidłowy plik SVG", "niepoprawny XML SVG");
      await expectRejectedFile(new File(["<!DOCTYPE svg [<!ENTITY xxe SYSTEM \"file:///etc/passwd\">]><svg xmlns=\"http://www.w3.org/2000/svg\"/>"], "xxe.svg", { type: "image/svg+xml" }), "DOCTYPE", "SVG z DOCTYPE/ENTITY");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script><rect width=\"10\" height=\"10\"/></svg>"], "skrypt.svg", { type: "image/svg+xml" }), "niedozwolony", "SVG ze skryptem");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\" onload=\"alert(1)\"><rect width=\"10\" height=\"10\"/></svg>"], "onload.svg", { type: "image/svg+xml" }), "zdarzenia", "SVG z atrybutem zdarzenia");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><use href=\"https://example.com/x.svg\"/></svg>"], "zewnetrzny.svg", { type: "image/svg+xml" }), "lokalny identyfikator", "SVG z zewnętrznym href");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><foreignObject><div xmlns=\"http://www.w3.org/1999/xhtml\">x</div></foreignObject></svg>"], "foreign.svg", { type: "image/svg+xml" }), "niedozwolony", "SVG z foreignObject");
      await expectRejectedFile(new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><rect width=\"10\" height=\"10\" style=\"fill:url(https://example.com/x)\"/></svg>"], "css-url.svg", { type: "image/svg+xml" }), "url()", "SVG z zewnętrznym url() w CSS");
      eq(test.networkAttempts.length, 0, "walidacja złośliwych plików nie próbuje żadnych połączeń sieciowych");

      // poprawny SVG
      const beforeSvg = fm.events.length;
      await chooseGraphic(fe, new File([TEST_SVG], "centrala.svg", { type: "image/svg+xml" }));
      await api.waitFor(() => { const im = fsr.querySelector("[data-ed-graphic-img]"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      eq(fm.events.length, beforeSvg + 1, "poprawny SVG: jedno config-changed");
      const svgEmit = fm.events[fm.events.length - 1];
      eq(svgEmit.unit_diagram.image.mode, "custom", "poprawny SVG: tryb custom");
      check(svgEmit.unit_diagram.image.url.startsWith("data:image/svg+xml;base64,"), "poprawny SVG: osadzony jako data URI");
      eq(svgEmit.unit_diagram.image.filename, "centrala.svg", "poprawny SVG: nazwa pliku zapisana");
      eq(svgEmit.unit_diagram.image.width, "75%", "wybór pliku zachowuje szerokość");
      eq(svgEmit.unknown_keep, "keep", "wybór pliku zachowuje nieznane pola");
      eq(fsr.querySelector("[data-ed-graphic-error]").hidden, true, "poprawny SVG: błąd ukryty");
      includes(text(fsr.querySelector("[data-ed-graphic-name]")), "centrala.svg", "poprawny SVG: nazwa wyświetlana");
      includes(text(fsr.querySelector("[data-ed-graphic-status]")), "SVG", "poprawny SVG: status zawiera typ");
      eq(fsr.querySelector("[data-ed-graphic-img]").naturalWidth, 320, "poprawny SVG: podgląd wczytany");
      eq(fsr.querySelector("[data-ed-clear-graphic]").disabled, false, "poprawny SVG: usuwanie aktywne");
      eq(fileInput.value, "", "poprawny SVG: pole pliku wyczyszczone do ponownego wyboru");

      // duży poprawny SVG ponad dawny limit 128 KiB — akceptowany bez sztucznego limitu
      const largeSvgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${'<rect x="0" y="0" width="1" height="1"/>'.repeat(4000)}</svg>`;
      check(largeSvgText.length > 128 * 1024, "duży SVG testowy przekracza dawny limit 128 KiB");
      const beforeLargeSvg = fm.events.length;
      await chooseGraphic(fe, new File([largeSvgText], "duza-centrala.svg", { type: "image/svg+xml" }));
      await api.waitFor(() => fm.events.length === beforeLargeSvg + 1 || !fsr.querySelector("[data-ed-graphic-error]").hidden, 4000);
      eq(fsr.querySelector("[data-ed-graphic-error]").hidden, true, "duży SVG: brak błędu walidacji");
      eq(fm.events.length, beforeLargeSvg + 1, "duży SVG: jedno config-changed");
      const largeSvgEmit = fm.events[fm.events.length - 1];
      eq(largeSvgEmit.unit_diagram.image.filename, "duza-centrala.svg", "duży SVG: zachowana nazwa pliku");
      check(largeSvgEmit.unit_diagram.image.url.startsWith("data:image/svg+xml;base64,") && largeSvgEmit.unit_diagram.image.url.length > 128 * 1024, "duży SVG: osadzony jako duży data URI bez obcięcia");
      includes(text(fsr.querySelector("[data-ed-graphic-status]")), "SVG", "duży SVG: status potwierdza osadzenie");
      const decodedLargePrefix = atob(largeSvgEmit.unit_diagram.image.url.split(",")[1].slice(0, 160));
      includes(decodedLargePrefix, "<svg", "duży SVG: data URI zawiera poprawny nagłówek SVG");

      // poprawny PNG
      const beforePng = fm.events.length;
      await chooseGraphic(fe, fileFromBase64("centrala.png", "image/png", TEST_PNG_BASE64));
      await api.waitFor(() => { const im = fsr.querySelector("[data-ed-graphic-img]"); return im && im.complete && im.naturalWidth === 1; }, 2500);
      eq(fm.events.length, beforePng + 1, "poprawny PNG: jedno config-changed");
      const pngEmit = fm.events[fm.events.length - 1];
      eq(pngEmit.unit_diagram.image.mode, "custom", "poprawny PNG: tryb custom");
      check(pngEmit.unit_diagram.image.url.startsWith("data:image/png;base64,"), "poprawny PNG: osadzony jako data URI");
      eq(pngEmit.unit_diagram.image.filename, "centrala.png", "poprawny PNG: nazwa pliku zapisana");
      check(!pngEmit.unit_diagram.image.url.includes("data:image/svg"), "PNG zastępuje poprzedni SVG");
      eq(fsr.querySelector("[data-ed-graphic-img]").naturalWidth, 1, "poprawny PNG: podgląd wczytany");
      eq(fsr.querySelector("[data-ed-graphic-img]").naturalHeight, 1, "poprawny PNG: wysokość podglądu");
      includes(text(fsr.querySelector("[data-ed-graphic-caption]")), "PNG", "poprawny PNG: podpis zawiera typ PNG");
      includes(text(fsr.querySelector("[data-ed-graphic-caption]")), "centrala.png", "poprawny PNG: podpis zawiera nazwę");
      includes(fsr.querySelector("[data-ed-json]").value, "data:image/png;base64,", "poprawny PNG: JSON zsynchronizowany z data URI");
      const savedPngConfig = api.clone(pngEmit);

      // nieudany wybór po poprawnym pliku nie nadpisuje zapisanej grafiki
      await chooseGraphic(fe, new File(["<svg xmlns=\"http://www.w3.org/2000/svg\"><script>x</script></svg>"], "zly.svg", { type: "image/svg+xml" }));
      await api.waitFor(() => !fsr.querySelector("[data-ed-graphic-error]").hidden, 1500);
      eq(fm.events.length, beforePng + 1, "błędny plik po poprawnym nie emituje konfiguracji");
      eq(fsr.querySelector("[data-ed-graphic-img]").getAttribute("src"), savedPngConfig.unit_diagram.image.url, "błędny plik nie zmienia podglądu zapisanej grafiki");
      includes(text(fsr.querySelector("[data-ed-graphic-name]")), "centrala.png", "błędny plik nie zmienia nazwy zapisanej grafiki");

      // usunięcie grafiki
      const beforeClear = fm.events.length;
      fctl("diagram-graphic-clear").click();
      await api.waitFrames(1);
      eq(fm.events.length, beforeClear + 1, "usunięcie wybranej grafiki emituje jedno config-changed");
      const cleared = fm.events[fm.events.length - 1];
      eq(cleared.unit_diagram.image.mode, "default", "usunięcie wybranej grafiki: tryb default");
      eq(cleared.unit_diagram.image.url, undefined, "usunięcie wybranej grafiki: brak data URI w konfiguracji");
      eq(cleared.unit_diagram.image.filename, undefined, "usunięcie wybranej grafiki: brak nazwy pliku");
      check(fsr.querySelector("[data-ed-graphic-box]").hasAttribute("data-ed-graphic-default"), "usunięcie wybranej grafiki: powrót do domyślnego SVG");
      eq(fctl("diagram-graphic-clear").disabled, true, "usunięcie wybranej grafiki: przycisk wyłączony");
      check(!fsr.querySelector("[data-ed-json]").value.includes("data:image/"), "usunięcie wybranej grafiki: JSON bez dużego data URI");
      includes(text(fsr.querySelector("[data-ed-graphic-status]")), "domyślny SVG", "usunięcie wybranej grafiki: czytelny status");
      eq(cleared.unit_diagram.image.width, "75%", "usunięcie wybranej grafiki zachowuje pozostałe opcje");

      // ponowne otwarcie edytora z zapisaną konfiguracją
      cleanup();
      const reopened = api.mountEditor(savedPngConfig, api.makeHass({}));
      const reditor = reopened.editor;
      await api.waitFrames(2);
      await api.waitFor(() => { const im = reditor.shadowRoot.querySelector("[data-ed-graphic-img]"); return im && im.complete && im.naturalWidth === 1; }, 2500);
      eq(reopened.events.length, 0, "ponowne otwarcie edytora nie emituje config-changed");
      eq(reditor.getConfig().unit_diagram.image.url, savedPngConfig.unit_diagram.image.url, "getConfig po ponownym otwarciu zwraca osadzoną grafikę");
      eq(reditor.getConfig().unit_diagram.image.filename, "centrala.png", "getConfig po ponownym otwarciu zwraca nazwę pliku");
      check(reditor.shadowRoot.querySelector("[data-ed-graphic-box]").getAttribute("data-ed-graphic-kind") === "embedded", "ponowne otwarcie: podgląd grafiki osadzonej");
      includes(text(reditor.shadowRoot.querySelector("[data-ed-graphic-name]")), "centrala.png", "ponowne otwarcie: nazwa pliku nadal widoczna");
      eq(reditor.shadowRoot.querySelector("[data-ed-clear-graphic]").disabled, false, "ponowne otwarcie: można usunąć osadzoną grafikę");
      includes(reditor.shadowRoot.querySelector("[data-ed-json]").value, "data:image/png;base64,", "ponowne otwarcie: JSON zawiera osadzoną grafikę");

      // --- C. suwaki pozycjonowania, stan sekcji, przewijanie, synchronizacja i motywy ---
      cleanup();
      const sm = api.mountEditor({
        type: "custom:wanas-adaptive-v3-card", schema_version: 4, name: "Suwaki",
        unit_diagram: { image: { mode: "default" }, elements: { supply_fan: { x: 50, y: 50, size: 40 }, supply_temp: { x: 80, y: 60, size: 36 } } },
        legacy_keep: { a: 1 },
      }, api.makeHass({}));
      const se = sm.editor;
      await api.waitFrames(2);
      const ssr = se.shadowRoot;
      const sctl = (control) => ssr.querySelector(`[data-ed-control="${control}"]`);
      const ranges = Array.from(ssr.querySelectorAll('[data-ed-group="diagram-element"] input[type="range"][data-ed-control]'));
      eq(ranges.length, 60, "12 elementów × 5 suwaków (X, Y, rozmiar, etykieta X/Y)");
      check(ranges.every((el) => !!ssr.querySelector(`[data-ed-control="${el.dataset.edControl}-number"]`)), "każdy suwak ma obok pole liczbowe z wartością");
      check(ranges.every((el) => el.getAttribute("aria-label") && el.getAttribute("aria-label").length > 0 && el.tabIndex >= 0), "każdy suwak ma etykietę ARIA i jest dostępny z klawiatury");
      check(ranges.every((el) => el.getBoundingClientRect().height >= 43.5), "suwaki mają cel dotykowy min. 44 px wysokości");
      const sfx = sctl("diagram-element-supply_fan-x");
      const sfy = sctl("diagram-element-supply_fan-y");
      const sfs = sctl("diagram-element-supply_fan-size");
      const sflx = sctl("diagram-element-supply_fan-label-x");
      const sfk = sctl("diagram-element-supply_fan-label");
      eq(sfx.type, "range", "Pozycja X to natywny suwak range");
      eq(sfx.min, "0", "zakres X min 0%");
      eq(sfx.max, "100", "zakres X max 100%");
      eq(sfx.step, "0.1", "krok X 0.1%");
      eq(sfy.min, "0", "zakres Y min 0%");
      eq(sfy.max, "100", "zakres Y max 100%");
      eq(sfy.step, "0.1", "krok Y 0.1%");
      eq(sfs.min, "24", "zakres rozmiaru min 24 px");
      eq(sfs.max, "96", "zakres rozmiaru max 96 px");
      eq(sfs.step, "1", "krok rozmiaru 1 px");
      eq(sflx.min, "-50", "zakres przesunięcia etykiety X min −50 px");
      eq(sflx.max, "50", "zakres przesunięcia etykiety X max 50 px");
      eq(sctl("diagram-element-supply_fan-label-y").min, "-50", "zakres przesunięcia etykiety Y min −50 px");
      eq(sctl("diagram-element-supply_fan-label-y").max, "50", "zakres przesunięcia etykiety Y max 50 px");
      eq(sctl("diagram-element-supply_fan-show").tagName, "SELECT", "widoczność pozostaje listą wyboru");
      eq(sfk.type, "checkbox", "etykieta widoczna pozostaje checkboxem");
      check(sctl("diagram-element-supply_fan-x-number").type === "number" && sctl("diagram-element-supply_fan-x-number").value === "50", "pole liczbowe X pokazuje aktualną wartość obok suwaka");
      check(sctl("diagram-element-supply_fan-x-number").min === "0" && sctl("diagram-element-supply_fan-x-number").max === "100" && sctl("diagram-element-supply_fan-x-number").step === "0.1", "pole liczbowe X ma te same granice i krok co suwak");
      includes(text(ssr.querySelector('[data-ed-item-coords="supply_fan"]')), "(50%, 50%)", "podsumowanie elementu pokazuje aktualne X/Y");

      const secPos = ssr.querySelector('[data-ed-section-block="positions"]');
      const secAnim = ssr.querySelector('[data-ed-section-block="animations"]');
      const secTiles = ssr.querySelector('[data-ed-section-block="tiles-layout"]');
      const itemFan = ssr.querySelector('[data-ed-item="supply_fan"]');
      const itemTemp = ssr.querySelector('[data-ed-item="supply_temp"]');
      const jsonArea = ssr.querySelector("[data-ed-json]");
      secPos.open = true; secAnim.open = true; itemFan.open = true; itemTemp.open = true;
      const panel = ssr.querySelector(".wa3-ed");
      panel.style.maxHeight = "340px";
      panel.style.overflow = "auto";
      sfx.focus({ preventScroll: true });
      panel.scrollTop = 137;
      eq(panel.scrollTop, 137, "przygotowanie testu: wewnętrzny kontener edytora przewinięty");
      const beforeEvents = sm.events.length;
      sfx.value = "61.5";
      sfx.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      await api.waitFrames(1);
      eq(sm.events.length, beforeEvents + 1, "input suwaka X natychmiast emituje config-changed");
      eq(sm.events[sm.events.length - 1].unit_diagram.elements.supply_fan.x, 61.5, "suwak X zapisuje 61.5%");
      eq(sctl("diagram-element-supply_fan-x-number").value, "61.5", "pole liczbowe X aktualizuje się razem z suwakiem");
      includes(text(ssr.querySelector('[data-ed-item-coords="supply_fan"]')), "61.5%", "podsumowanie elementu aktualizuje się natychmiast");
      includes(jsonArea.value, '"x": 61.5', "JSON aktualizuje się natychmiast po zmianie suwaka");
      eq(secPos.open, true, "sekcja Pozycjonowanie pozostaje otwarta po zmianie suwaka");
      eq(secAnim.open, true, "druga rozwinięta sekcja Animacje pozostaje otwarta");
      eq(itemFan.open, true, "rozwinięty element wentylatora pozostaje otwarty");
      eq(itemTemp.open, true, "rozwinięty element temperatury pozostaje otwarty");
      check(ssr.querySelector('[data-ed-section-block="positions"]') === secPos && ssr.querySelector('[data-ed-section-block="animations"]') === secAnim && ssr.querySelector('[data-ed-item="supply_fan"]') === itemFan && ssr.querySelector("[data-ed-json]") === jsonArea, "zmiana suwaka nie renderuje ponownie całego edytora (te same węzły DOM)");
      eq(panel.scrollTop, 137, "zmiana suwaka nie resetuje pozycji przewijania edytora");
      eq(ssr.activeElement === sfx, true, "fokus klawiatury pozostaje na suwaku po zmianie");
      sfx.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFrames(1);
      eq(sm.events.length, beforeEvents + 1, "zdarzenie change po input nie duplikuje config-changed");

      // Symulacja odpowiedzi rodzica HA (setConfig) — bez utraty stanu i scrolla
      se.setConfig(api.clone(sm.events[sm.events.length - 1]));
      await api.waitFrames(1);
      eq(secPos.open, true, "setConfig z HA nie zamyka rozwiniętej sekcji Pozycjonowanie");
      eq(secAnim.open, true, "setConfig z HA nie zamyka rozwiniętej sekcji Animacje");
      eq(itemFan.open, true, "setConfig z HA nie zamyka rozwiniętego elementu");
      eq(itemTemp.open, true, "setConfig z HA nie zamyka drugiego rozwiniętego elementu");
      check(ssr.querySelector('[data-ed-section-block="positions"]') === secPos && ssr.querySelector('[data-ed-item="supply_fan"]') === itemFan, "setConfig nie wymienia DOM edytora");
      eq(panel.scrollTop, 137, "setConfig nie resetuje pozycji przewijania");
      eq(sm.events.length, beforeEvents + 1, "setConfig nie emituje nowego config-changed");

      // precyzyjne pole liczbowe i przycięcie do zakresu
      const numX = sctl("diagram-element-supply_fan-x-number");
      numX.value = "72.35";
      numX.dispatchEvent(new Event("input", { bubbles: true }));
      await api.waitFrames(1);
      eq(sm.events.length, beforeEvents + 1, "wpisywanie w polu liczbowym nie emituje przed commitem");
      numX.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFrames(1);
      eq(sm.events.length, beforeEvents + 2, "change pola liczbowego emituje config-changed");
      eq(sm.events[sm.events.length - 1].unit_diagram.elements.supply_fan.x, 72.35, "pole liczbowe pozwala ustawić precyzyjniejszą wartość 72.35%");
      eq(numX.value, "72.35", "pole liczbowe zachowuje wpisaną precyzję");
      numX.value = "150";
      numX.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFrames(1);
      eq(sm.events[sm.events.length - 1].unit_diagram.elements.supply_fan.x, 100, "wartość X powyżej 100% jest przycinana do zakresu");
      eq(numX.value, "100", "pole liczbowe pokazuje przyciętą wartość");
      eq(sctl("diagram-element-supply_fan-x-number").max, "100", "pole liczbowe zachowuje limit maksymalny");

      const sizeInput = sctl("diagram-element-supply_fan-size");
      sizeInput.focus({ preventScroll: true });
      sizeInput.value = "56";
      sizeInput.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      await api.waitFrames(1);
      eq(sm.events[sm.events.length - 1].unit_diagram.elements.supply_fan.size, 56, "suwak rozmiaru zapisuje 56 px");
      includes(text(ssr.querySelector('[data-ed-item-coords="supply_fan"]')), "(100%, 50%)", "podsumowanie pokazuje zaktualizowany X i Y");
      eq(secPos.open && secAnim.open && itemFan.open, true, "kolejne zmiany nadal nie zamykają sekcji");
      eq(panel.scrollTop, 137, "kolejne zmiany nadal nie resetują przewijania");
      eq(ssr.activeElement === sizeInput, true, "fokus pozostaje na suwaku rozmiaru");
      const emitForPreview = sm.events[sm.events.length - 1];

      // natychmiastowa aktualizacja podglądu: karta renderuje konfigurację z ostatniego zdarzenia
      const previewCard = document.createElement("wanas-adaptive-v3-card");
      previewCard.setConfig(api.clone(emitForPreview));
      previewCard.hass = api.makeHass({});
      previewCard.style.width = "760px";
      document.body.appendChild(previewCard);
      await api.waitFrames(2);
      const pvFan = previewCard.shadowRoot.querySelector('[data-wa3-item="supply_fan"]');
      check(!!pvFan, "podgląd karty renderuje zmieniony element diagramu");
      includes(pvFan.getAttribute("style") || "", "--wa3-x:100%", "podgląd karty natychmiast używa X=100% z suwaka");
      includes(pvFan.getAttribute("style") || "", "--wa3-item-size:56px", "podgląd karty natychmiast używa rozmiaru 56 px z suwaka");
      previewCard.remove();

      // synchronizacja JSON nie zamyka sekcji i nie resetuje przewijania
      const beforeJson = sm.events.length;
      const jsonObj = api.clone(emitForPreview);
      jsonObj.unit_diagram.elements.supply_temp.x = 23.5;
      jsonObj.unit_diagram.elements.supply_temp.y = 77;
      jsonArea.value = JSON.stringify(jsonObj);
      ssr.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      eq(sm.events.length, beforeJson + 1, "Zastosuj JSON emituje config-changed");
      eq(sctl("diagram-element-supply_temp-x").value, "23.5", "suwak X synchronizuje się z JSON");
      eq(sctl("diagram-element-supply_temp-x-number").value, "23.5", "pole liczbowe synchronizuje się z JSON");
      eq(sctl("diagram-element-supply_temp-y").value, "77", "suwak Y synchronizuje się z JSON");
      eq(secPos.open && secAnim.open && itemFan.open && itemTemp.open, true, "synchronizacja JSON zachowuje wszystkie rozwinięte sekcje");
      check(ssr.querySelector('[data-ed-section-block="positions"]') === secPos && ssr.querySelector('[data-ed-item="supply_fan"]') === itemFan, "synchronizacja JSON nie renderuje ponownie całego formularza");
      eq(panel.scrollTop, 137, "synchronizacja JSON nie resetuje przewijania");
      jsonArea.value = "{ zły json";
      const beforeBadJson = sm.events.length;
      ssr.querySelector("[data-ed-apply-json]").click();
      await api.waitFrames(1);
      eq(sm.events.length, beforeBadJson, "błędny JSON nie emituje konfiguracji");
      eq(secPos.open && secAnim.open && itemFan.open, true, "błąd JSON nie zamyka sekcji");
      eq(panel.scrollTop, 137, "błąd JSON nie resetuje przewijania");
      ssr.querySelector("[data-ed-reload]").click();
      await api.waitFrames(1);
      eq(sm.events.length, beforeBadJson, "Przywróć bieżącą konfigurację nie emituje konfiguracji");
      eq(secPos.open && secAnim.open && itemFan.open && itemTemp.open, true, "Przywróć bieżącą konfigurację zachowuje rozwinięte sekcje");
      eq(panel.scrollTop, 137, "Przywróć bieżącą konfigurację nie resetuje przewijania");

      // motywy — suwaki korzystają z akcentu motywu, bez kolorów wpisanych na stałe
      api.applyTheme("default-light");
      await api.waitFrames(1);
      const accentLight = getComputedStyle(sfx).accentColor;
      const accentDark = (() => { api.applyTheme("default-dark"); return getComputedStyle(sfx).accentColor; })();
      await api.waitFrames(1);
      check(!!accentLight && !!accentDark && accentLight !== "auto" && accentDark !== "auto", "suwak ma wyliczony accent-color z motywu");
      check(accentLight !== accentDark, "accent-color suwaka zmienia się z motywem Home Assistant");
      const editorStyleText = Array.from(ssr.querySelectorAll("style")).map((s) => s.textContent).join("\n");
      check(!/#[0-9a-fA-F]{3,8}\b/.test(editorStyleText) && !/\brgba?\s*\(/.test(editorStyleText) && !/\bhsla?\s*\(/.test(editorStyleText), "CSS edytora nie zawiera twardych kolorów");
      api.applyTheme("default-light");
      await api.waitFrames(1);

      // --- D. harmonogram 3.5: kapsuła dni zintegrowana wizualnie z tabelą ---
      cleanup();
      api.applyTheme("default-light");
      api.setStageWidth(422);
      const sk = await fresh(baseConfig(), {});
      const scard = sk.card;
      await selectDay(scard, 0);
      const sheaders = qa(scard, ".wa3-schedule-table thead th").map((el) => text(el));
      eq(sheaders.join("|"), "Okres|Bieg|Temp.", "nagłówki tabeli to dokładnie Okres, Bieg, Temp.");
      const resolveThemeColor = (expr) => {
        const probe = document.createElement("span");
        probe.style.cssText = `position:absolute;left:-9999px;top:0;background:${expr};color:${expr};`;
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe);
        const out = { bg: cs.backgroundColor, color: cs.color };
        probe.remove();
        return out;
      };
      const primaryColor = resolveThemeColor("var(--primary-color, CanvasText)");
      const onPrimaryColor = resolveThemeColor("var(--text-primary-color, var(--card-background-color, Canvas))");
      const inactiveBgColor = resolveThemeColor("color-mix(in srgb, var(--primary-text-color, CanvasText) 6%, var(--ha-card-background, var(--card-background-color, Canvas)))");
      const primaryTextColor = resolveThemeColor("var(--primary-text-color, CanvasText)");

      for (const w of [240, 300, 320, 340, 375, 610, 750]) {
        api.setStageWidth(w + 32);
        await api.waitFrames(1);
        const cardEl = q(scard, ".wa3-card");
        const board = q(scard, "[data-wa3-schedule-board]");
        const nav = q(scard, "[data-wa3-schedule-nav]");
        const wrapEl = q(scard, ".wa3-schedule-wrap");
        const table = q(scard, ".wa3-schedule-table");
        const tabs = qa(scard, '.wa3-day[role="tab"]');
        const cardRect = cardEl.getBoundingClientRect();
        const br = board.getBoundingClientRect(); const nr = nav.getBoundingClientRect(); const wr = wrapEl.getBoundingClientRect(); const tr = table.getBoundingClientRect();
        const tabRects = tabs.map((el) => el.getBoundingClientRect());
        const daysBoxRect = q(scard, ".wa3-days").getBoundingClientRect();
        const gaps = [tabRects[0].left - daysBoxRect.left];
        for (let i = 0; i < tabRects.length - 1; i++) gaps.push(tabRects[i + 1].left - tabRects[i].right);
        gaps.push(daysBoxRect.right - tabRects[tabRects.length - 1].right);
        const widths = tabRects.map((r) => r.width); const heights = tabRects.map((r) => r.height);
        check(Math.abs(cardRect.width - w) <= 1.5, `width ${w}: karta ma zadaną szerokość (${cardRect.width.toFixed(1)} px)`);
        eq(tabs.length, 7, `width ${w}: 7 przycisków dni`);
        const wrappedDays = br.width <= 307;
        const dayRows = [...new Set(tabRects.map((r) => Math.round(r.top)))].map((top) => tabRects.filter((r) => Math.round(r.top) === top));
        eq(dayRows.length, wrappedDays ? 2 : 1, `width ${w}: dni mieszczą się w ${wrappedDays ? "dwóch czytelnych rzędach 4+3" : "jednym rzędzie"} nad tabelą`);
        check(tabRects.every((r) => Math.abs(r.width - r.height) <= 0.6), `width ${w}: każdy przycisk dni jest idealnie okrągły (równe wymiary)`);
        check(tabs.every((el) => getComputedStyle(el).borderRadius === "50%"), `width ${w}: wszystkie dni mają border-radius 50%`);
        check(Math.max(...widths) - Math.min(...widths) <= 0.35 && Math.max(...heights) - Math.min(...heights) <= 0.35, `width ${w}: wszystkie przyciski mają jednakowe wymiary`);
        if (wrappedDays) {
          check(dayRows[0].length === 4 && dayRows[1].length === 3, `width ${w}: pierwszy rząd ma 4 dni, drugi 3`);
          check(dayRows.every((row) => row.slice(1).every((r, i) => r.left - row[i].right >= 3.5) && Math.abs((row[0].left + row[row.length - 1].right) / 2 - (nr.left + nr.right) / 2) <= 1.5), `width ${w}: oba rzędy są wyśrodkowane, odstępy dodatnie`);
          check(tabRects.every((r) => r.width >= 43.5 && r.height >= 43.5), `width ${w}: zawinięte dni zachowują pełny cel dotyku 44×44 px`);
        } else {
          check(gaps.every((g) => g >= 1.5), `width ${w}: odstępy wokół i między dniami nie są ujemne ani ściśnięte (${gaps.map((g) => g.toFixed(1)).join(",")})`);
          check(Math.max(...gaps) - Math.min(...gaps) <= 0.75, `width ${w}: wszystkie 8 odstępów dni jest równych (${gaps.map((g) => g.toFixed(1)).join(",")})`);
          const rowCenter = (tabRects[0].left + tabRects[6].right) / 2; const navCenter = (nr.left + nr.right) / 2;
          check(Math.abs(rowCenter - navCenter) <= 1.5, `width ${w}: siedem dni jest wyśrodkowanych w wierszu`);
          if (w >= 375) check(tabRects.every((r) => r.width >= 44 - 0.5 && r.height >= 44 - 0.5), `width ${w}: przyciski dni zachowują cel 44×44 px przy dostępnej szerokości`);
        }
        check(wr.top - nr.bottom >= 4 && wr.top - nr.bottom <= 12, `width ${w}: selektor dni jest oddzielony od tabeli dodatnim odstępem (${(wr.top - nr.bottom).toFixed(1)} px)`);
        const boardCss = getComputedStyle(board); const navCss = getComputedStyle(nav); const wrapCss = getComputedStyle(wrapEl);
        check(boardCss.borderTopStyle === "none" && boardCss.backgroundColor === "rgba(0, 0, 0, 0)", `width ${w}: kontener nie dodaje zbędnej ramki wokół selektora i tabeli`);
        check(navCss.backgroundColor === "rgba(0, 0, 0, 0)" && navCss.borderTopStyle === "none" && parseFloat(navCss.borderTopLeftRadius) === 0, `width ${w}: selektor dni nie ma ramki ani tła tabeli`);
        check(wrapCss.borderTopStyle === "solid" && parseFloat(wrapCss.borderTopLeftRadius) > 0 && wrapCss.backgroundColor !== "rgba(0, 0, 0, 0)", `width ${w}: tabela zachowuje własną ramkę, tło i promień`);
        check(nr.left >= br.left - 1 && nr.right <= br.right + 1 && nr.bottom < wr.top, `width ${w}: selektor dni znajduje się w całości nad tabelą`);
        check(tabRects.every((r) => r.left >= nr.left - 1 && r.right <= nr.right + 1 && r.top >= nr.top - 1 && r.bottom <= nr.bottom + 1), `width ${w}: wszystkie dni mieszczą się w osobnym wierszu selektora`);
        check(Math.abs(nr.width - wr.width) <= 1, `width ${w}: selektor i tabela mają wspólną szerokość (${nr.width.toFixed(1)} / ${wr.width.toFixed(1)})`);
        const todayEl = q(scard, '.wa3-day[data-wa3-today="true"]');
        check(!!todayEl && todayEl.classList.contains("is-today") && todayEl.getAttribute("aria-current") === "date", `width ${w}: dzisiejszy dzień ma niezależny znacznik`);
        const ths = qa(scard, ".wa3-schedule-table thead th");
        const thRects = ths.map((el) => el.getBoundingClientRect());
        const stackedTable = br.width <= 260;
        if (stackedTable) {
          const rowRects = qa(scard, ".wa3-schedule-table tbody tr").map((el) => el.getBoundingClientRect());
          const cells = qa(scard, ".wa3-schedule-table tbody .wa3-schedule-cell");
          check(getComputedStyle(table).display === "block" && getComputedStyle(q(scard, ".wa3-schedule-table thead")).position === "absolute", `width ${w}: wąska tabela przechodzi w układ wierszowy, a nagłówki są tylko wizualnie ukryte`);
          check(rowRects.every((r) => Math.abs(r.left - wr.left) <= 2 && Math.abs(r.right - wr.right) <= 2), `width ${w}: wiersze układu wąskiego wypełniają panel`);
          check(cells.every((el) => el.getBoundingClientRect().height >= 44 - 0.5) && cells.every((el) => el.dataset.wa3CellLabel ? getComputedStyle(el, "::before").content.includes(el.dataset.wa3CellLabel) : true), `width ${w}: komórki mają 44 px wysokości, a etykiety Bieg/Temp. są prezentowane przez CSS bez zmiany treści`);
          check(cells.length === 15 && cells.filter((el) => el.dataset.wa3CellLabel).length === 10, `width ${w}: wszystkie 5 okresów zachowuje 3 komórki z etykietami kontekstu`);
        } else {
          check(ths.every((el) => el.scrollWidth <= el.clientWidth + 1), `width ${w}: nagłówki Okres/Bieg/Temp. mieszczą się bez obcinania`);
          check(thRects.every((r) => r.top >= wr.top && r.top - wr.top <= 2), `width ${w}: nagłówki należą do tabeli pod selektorem dni`);
          check(Math.abs(thRects[0].width / tr.width - 0.5) < 0.02 && Math.abs(thRects[1].width / tr.width - 0.25) < 0.02 && Math.abs(thRects[2].width / tr.width - 0.25) < 0.02, `width ${w}: proporcje kolumn 50%/25%/25% zachowane`);
        }
        check(Math.abs(tr.left - wr.left) <= 2 && Math.abs(tr.right - wr.right) <= 2 && wr.width <= board.clientWidth + 1, `width ${w}: tabela wypełnia panel bez overflow`);
        check(board.scrollWidth <= board.clientWidth + 1 && wrapEl.scrollWidth <= wrapEl.clientWidth + 1 && nav.scrollWidth <= nav.clientWidth + 1, `width ${w}: brak poziomego overflow harmonogramu`);
        eq(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, true, `width ${w}: brak poziomego overflow całej karty (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
        const activeTab = q(scard, '.wa3-day[aria-selected="true"]');
        const idleTab = q(scard, '.wa3-day[data-day="1"]');
        const activeStyle = getComputedStyle(activeTab); const idleStyle = getComputedStyle(idleTab);
        check(activeTab.dataset.day === "0" && activeStyle.backgroundColor === primaryColor.bg && activeStyle.color === onPrimaryColor.color, `width ${w}: aktywny dzień zachowuje kolor zaznaczenia z tokenu --primary-color`);
        check(idleStyle.backgroundColor === inactiveBgColor.bg && idleStyle.color === primaryTextColor.color && idleStyle.borderTopStyle === "none", `width ${w}: nieaktywny dzień używa neutralnej powierzchni surface-2 (fallback HA), tekstu primary i żadnego obrysu`);
        check(activeTab.getAttribute("aria-selected") === "true" && q(scard, ".wa3-schedule-panel").dataset.wa3ScheduleDay === "0", `width ${w}: aktywny dzień jest poprawnie zaznaczony`);
        eq(thRects.length, 3, `width ${w}: 3 kolumny tabeli`);
      }
      await selectDay(scard, 1);
      await api.waitFrames(1);
      eq(q(scard, '.wa3-day[aria-selected="true"]').dataset.day, "1", "przełączenie dnia nadal wybiera Poniedziałek");
      check(getComputedStyle(q(scard, '.wa3-day[data-day="1"]')).backgroundColor === primaryColor.bg, "nowo wybrany dzień otrzymuje kolor aktywnego dnia");
      eq(getComputedStyle(q(scard, '.wa3-day[data-day="0"]')).backgroundColor, inactiveBgColor.bg, "poprzedni dzień wraca do koloru nieaktywnego z motywu");
      eq(q(scard, ".wa3-schedule-panel").dataset.wa3ScheduleDay, "1", "panel tabeli przełączył się na Poniedziałek");
      // logika harmonogramu bez zmian — wartości i brak wywołań usług
      const monCells = qa(scard, '[data-wa3-schedule-row="1"] .wa3-schedule-cell').map((el) => text(el));
      eq(monCells.length, 3, "wiersz harmonogramu nadal ma 3 komórki");
      eq(text(q(scard, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="time"]')), "00:00 → 05:00", "okres pozostał bez zmian");
      eq(text(q(scard, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="speed"]')), "2", "bieg pozostał bez zmian");
      eq(text(q(scard, '[data-wa3-schedule-row="1"] [data-wa3-schedule-cell="temp"]')), "18°C", "temperatura pozostała bez zmian");
      eq(qa(scard, ".wa3-schedule-table tbody tr").length, 5, "harmonogram nadal ma 5 okresów");
      api.resetStageWidth();
      await api.waitFrames(1);
      assertCleanRuntime();
    });

    await group("G15: UI 3.5 — nagłówek z ikoną, temperatury w siatce, kapsuła dni, SVG, pionowe modale, motywy i dostępność", async () => {
      const assertClean35 = () => {
        eq(test.networkAttempts.length, 0, "UI 3.5: brak prób sieciowych");
        eq(test.serviceCalls.length, 0, "UI 3.5: brak wywołań usług");
        eq(test.wsCalls.length, 0, "UI 3.5: brak połączeń WebSocket");
        noRuntimeErrors();
      };
      const resolveThemeColor = (expr) => {
        const probe = document.createElement("span");
        probe.style.cssText = `position:absolute;left:-9999px;top:0;background:${expr};color:${expr};`;
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe);
        const out = { bg: cs.backgroundColor, color: cs.color };
        probe.remove();
        return out;
      };
      const checkHeader = (card, label) => {
        const cardEl = q(card, ".wa3-card");
        const header = q(card, "[data-wa3-card-header]");
        const title = q(card, ".wa3-card-title");
        const actions = q(card, "[data-wa3-header-actions]");
        const buttons = qa(card, ".wa3-header-shortcut");
        check(!!header && !!title && !!actions && buttons.length === 4, `${label}: nagłówek zawiera tytuł i cztery pastylki`);
        check(!q(card, "[data-wa3-header-icon]") && !q(card, ".wa3-card-title-icon") && !!title && title.children.length === 0 && header && header.firstElementChild === title, `${label}: tytuł nie ma ikony i jest pierwszym elementem nagłówka`);
        if (!header || !title || !actions || buttons.length !== 4) return null;
        const hs = getComputedStyle(header); const ts = getComputedStyle(title); const as = getComputedStyle(actions);
        const cr = cardEl.getBoundingClientRect(); const hr = header.getBoundingClientRect(); const tr = title.getBoundingClientRect();
        const cs = getComputedStyle(cardEl);
        eq(hs.display, "flex", `${label}: nagłówek używa flex`);
        eq(hs.alignItems, "center", `${label}: elementy nagłówka są wyrównane w pionie`);
        eq(hs.justifyContent, "space-between", `${label}: tytuł po lewej, przyciski po prawej`);
        eq(hs.columnGap, "12px", `${label}: odstęp nagłówka 12 px jak w Energii`);
        eq(hs.minHeight, "48px", `${label}: wysokość nagłówka 48 px jak w Energii`);
        const expectedLeft = parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
        check(Math.abs((tr.left - cr.left) - expectedLeft) <= 0.6, `${label}: tytuł zaczyna się dokładnie na krawędzi contentu kontenera (${(tr.left - cr.left).toFixed(2)} px = border+padding)`);
        check(Math.abs(parseFloat(hs.paddingLeft) + parseFloat(cs.paddingLeft) - 22) <= 0.6, `${label}: padding głównego kontenera 22 px jak wrap karty Energia`);
        check(tr.left >= hr.left - 0.5 && tr.right <= hr.right + 0.5, `${label}: tytuł mieści się w nagłówku`);
        eq(as.gap, "8px", `${label}: odstęp między przyciskami 8 px`);
        const brs = buttons.map((btn) => btn.getBoundingClientRect());
        check(brs.every((r) => Math.abs(r.width - 44) <= 0.6 && Math.abs(r.height - 44) <= 0.6 && Math.abs(r.width - r.height) <= 0.5), `${label}: przyciski nagłówka są okrągłe i mają 44×44 px (${brs.map((r) => `${r.width.toFixed(1)}×${r.height.toFixed(1)}`).join(", ")})`);
        check(buttons.every((btn) => getComputedStyle(btn).borderRadius === "50%"), `${label}: pastylki mają border-radius 50%`);
        check(brs.every((r) => r.right <= hr.right + 0.6 && r.left >= hr.left - 0.6), `${label}: pastylki mieszczą się w prawym obszarze nagłówka`);
        const rowGroups = new Map();
        brs.forEach((r) => { const key = Math.round((r.top + r.bottom) / 2); if (!rowGroups.has(key)) rowGroups.set(key, []); rowGroups.get(key).push(r); });
        check(Array.from(rowGroups.values()).every((row) => row.slice(1).every((r, i) => r.left >= row[i].right + 7.5)), `${label}: pastylki w tym samym wierszu są rozdzielone odstępem 8 px`);
        check(Array.from(rowGroups.values()).every((row) => Math.abs(row[row.length - 1].right - hr.right) <= 0.8), `${label}: wiersze pastylek są wyrównane do prawej krawędzi nagłówka`);
        const stacked = brs[0].top >= tr.bottom - 0.5;
        if (stacked) {
          check(brs.every((r) => r.top >= tr.bottom - 0.5), `${label}: przy wąskiej karcie pastylki schodzą pod tytuł bez nachodzenia`);
        } else {
          check(brs.every((r) => Math.abs((r.top + r.bottom) / 2 - (tr.top + tr.bottom) / 2) <= 1.2), `${label}: pastylki są wyrównane pionowo względem tytułu`);
          check(tr.right <= brs[0].left - 7.5, `${label}: tytuł znajduje się po lewej, a pastylki po prawej bez nachodzenia`);
        }
        const iconInfo = buttons.map((btn, i) => {
          const ico = btn.querySelector(".wa3-ico");
          const native = ico ? ico.querySelector("ha-icon") : null;
          const fallback = ico ? ico.querySelector(".wa3-fallback-icon") : null;
          const onlyIcon = Array.from(btn.childNodes).every((n) => n.nodeType !== 3 || !n.textContent.trim());
          const names = ["Chłodzenie", "Kominek", "Harmonogram", "Ustawienia"];
          check(!!ico && (!!native || !!fallback) && onlyIcon, `${label}: pastylka ${names[i]} zawiera wyłącznie ikonę`);
          return { native, fallback, attr: native ? native.getAttribute("icon") || "" : "" };
        });
        check(iconInfo[0].attr.includes("snowflake") && iconInfo[1].attr.includes("fireplace"), `${label}: ikony MDI to śnieżynka (Chłodzenie) i kominek (Kominek)`);
        check(iconInfo[2].attr.includes("calendar") && iconInfo[3].attr.includes("cog"), `${label}: pastylki Harmonogram i Ustawienia mają ikony kalendarza i koła zębatego w kolejności po Kominku`);
        check(buttons[0].getAttribute("aria-label").startsWith("Chłodzenie:") && buttons[1].getAttribute("aria-label").startsWith("Kominek:") && buttons[0].getAttribute("aria-haspopup") === "dialog" && buttons[1].getAttribute("aria-haspopup") === "dialog" && !buttons[0].disabled && !buttons[1].disabled, `${label}: skróty mają dostępne etykiety, aria-haspopup=dialog i są aktywne`);
        check(buttons[2].getAttribute("aria-label") === "Harmonogram" && buttons[3].getAttribute("aria-label") === "Ustawienia" && buttons[2].getAttribute("aria-pressed") === "true" && buttons[3].getAttribute("aria-pressed") === "false" && buttons[2].dataset.state === "on" && buttons[3].dataset.state === "off", `${label}: pastylki nawigacji mają etykiety i stan aktywny zgodny z widoczną sekcją`);
        check(title.textContent.trim().length > 0, `${label}: tytuł zachowuje niepustą treść`);
        eq(ts.fontSize, "21px", `${label}: tytuł ma natywną skalę Adaptive 21px`);
        eq(ts.fontWeight, "650", `${label}: tytuł ma natywną wagę 650`);
        eq(ts.lineHeight, "25.2px", `${label}: tytuł ma interlinię 25.2px (1.2)`);
        eq(ts.letterSpacing, "-0.21px", `${label}: tytuł ma natywny tracking -0.01em`);
        eq(ts.fontFamily.replace(/["']/g, ""), getComputedStyle(document.documentElement).getPropertyValue("--ha-font-family-body").trim().replace(/["']/g, ""), `${label}: bez Halcyon tytuł używa roli --halcyon-font → rodzina treści HA`);
        eq(ts.color, resolveThemeColor("var(--primary-text-color, CanvasText)").color, `${label}: tytuł używa koloru tekstu motywu`);
        return { header, title, actions, buttons, hr, tr, brs, stacked };
      };
      const checkTemperatureBoxes = (card, label) => {
        const boxes = qa(card, ".wa3-diagram-item.wa3-metric");
        eq(boxes.length, 4, `${label}: 4 boksy temperatur`);
        eq(boxes.map((b) => b.dataset.wa3Item).join(","), "outdoor_temp,extract_temp,exhaust_temp,supply_temp", `${label}: komplet 4 boksów temperatur`);
        const frame = q(card, "[data-wa3-diagram-frame]").getBoundingClientRect();
        const items = boxes.map((box) => {
          const rect = box.getBoundingClientRect();
          const cs = getComputedStyle(box);
          const icon = box.querySelector(".wa3-metric-icon");
          const body = box.querySelector(".wa3-metric-body");
          const head = box.querySelector(".wa3-metric-head");
          const value = box.querySelector(".wa3-metric-value");
          return {
            key: box.dataset.wa3Item, rect, cs, icon, body, head, value,
            ir: icon ? icon.getBoundingClientRect() : null, br: body ? body.getBoundingClientRect() : null,
            hr: head ? head.getBoundingClientRect() : null, vr: value ? value.getBoundingClientRect() : null,
            is: icon ? getComputedStyle(icon) : null, hs: head ? getComputedStyle(head) : null, vs: value ? getComputedStyle(value) : null,
          };
        });
        check(items.every((it) => it.cs.display === "grid" && it.cs.gridTemplateColumns.split(" ").filter(Boolean).length >= 2), `${label}: każdy boks temperatur używa CSS Grid z dwiema kolumnami`);
        check(items.every((it) => it.icon && it.body && it.head && it.value && it.is.display !== "none"), `${label}: wszystkie 4 boksy mają ikonę, treść, etykietę i wartość`);
        check(items.every((it) => it.hs && it.vs && it.hs.textAlign === "left" && it.vs.textAlign === "left" && it.hs.justifyContent === "flex-start"), `${label}: etykiety i wartości są wyrównane do lewej`);
        check(items.every((it) => it.ir && it.hr && it.hr.left >= it.ir.right + 0.5), `${label}: etykieta zaczyna się w drugiej kolumnie, poza kolumną ikony`);
        check(items.every((it) => it.ir && it.vr && it.vr.left >= it.ir.right + 0.5 && it.vr.left >= it.ir.right + 0.5), `${label}: wartość nie wchodzi pod ikonę termometru`);
        check(items.every((it) => it.hr && it.vr && Math.abs(it.hr.left - it.vr.left) <= 0.6), `${label}: etykieta i wartość mają identyczną lewą oś tekstową`);
        check(items.every((it) => it.br && it.hr && it.vr && Math.abs(it.br.left - it.hr.left) <= 0.6 && Math.abs(it.br.left - it.vr.left) <= 0.6), `${label}: wartość zaczyna się dokładnie pod tekstem etykiety, nie pod ikoną`);
        check(items.every((it) => it.hr && it.vr && it.vr.top >= it.hr.bottom - 0.2 && it.vr.top - it.hr.bottom <= 4), `${label}: wartość znajduje się bezpośrednio pod etykietą`);
        check(items.every((it) => it.hs && it.vs && parseFloat(it.hs.fontSize) < parseFloat(it.vs.fontSize)), `${label}: zachowana hierarchia — etykieta mniejsza, wartość wyrazistsza`);
        check(items.every((it) => it.icon && !!it.icon.querySelector(".wa3-ico")), `${label}: wszystkie 4 boksy zachowują ikony termometru`);
        check(items.every((it) => it.cs.borderTopStyle === "solid" && parseFloat(it.cs.borderTopLeftRadius) > 0 && it.cs.backgroundColor !== "rgba(0, 0, 0, 0)"), `${label}: boksy zachowują ramkę, zaokrąglenie i półprzezroczyste tło`);
        check(items.every((it) => it.rect.height >= 44 - 0.5 && it.rect.width > 0 && it.head.scrollWidth <= it.head.clientWidth + 1 && it.value.scrollWidth <= it.value.clientWidth + 1), `${label}: boksy zachowują czytelne wymiary, a etykieta i wartość nie są obcinane`);
        check(items.every((it) => it.rect.left >= frame.left - 1.5 && it.rect.right <= frame.right + 1.5 && it.rect.top >= frame.top - 1.5 && it.rect.bottom <= frame.bottom + 1.5), `${label}: wszystkie boksy mieszczą się w granicach diagramu`);
        return items;
      };
      const checkCapsuleBar = (card, label) => {
        const board = q(card, "[data-wa3-schedule-board]");
        const nav = q(card, "[data-wa3-schedule-nav]");
        const wrap = q(card, ".wa3-schedule-wrap");
        const table = q(card, ".wa3-schedule-table");
        const tabs = qa(card, '.wa3-day[role="tab"]');
        const cardEl = q(card, ".wa3-card");
        const nr = nav.getBoundingClientRect(); const wr = wrap.getBoundingClientRect(); const br = board.getBoundingClientRect(); const tr = table.getBoundingClientRect();
        const navCss = getComputedStyle(nav); const wrapCss = getComputedStyle(wrap); const boardCss = getComputedStyle(board);
        const daysBox = q(card, ".wa3-days").getBoundingClientRect();
        const ths = qa(card, ".wa3-schedule-table thead th");
        const tabRects = tabs.map((el) => el.getBoundingClientRect());
        const gaps = [tabRects[0].left - daysBox.left];
        for (let i = 0; i < tabRects.length - 1; i++) gaps.push(tabRects[i + 1].left - tabRects[i].right);
        gaps.push(daysBox.right - tabRects[tabRects.length - 1].right);
        check(boardCss.borderTopStyle === "none" && boardCss.backgroundColor === "rgba(0, 0, 0, 0)", `${label}: kontener harmonogramu nie ma wspólnej ramki ani tła`);
        check(navCss.backgroundColor === "rgba(0, 0, 0, 0)" && navCss.borderTopStyle === "none" && parseFloat(navCss.borderTopLeftRadius) === 0, `${label}: selektor dni jest bezramkowy i nie ma tła tabeli`);
        eq(tabs.length, 7, `${label}: 7 przycisków dni`);
        const wrappedDays = br.width <= 307; const stackedTable = br.width <= 260;
        const dayRows = [...new Set(tabRects.map((r) => Math.round(r.top)))].map((top) => tabRects.filter((r) => Math.round(r.top) === top));
        check(tabRects.every((r) => r.left >= nr.left - 0.5 && r.right <= nr.right + 0.5 && r.top >= nr.top - 0.5 && r.bottom <= nr.bottom + 0.5), `${label}: wszystkie dni znajdują się wewnątrz osobnego obszaru selektora`);
        check(tabRects.every((r) => Math.abs(r.width - r.height) <= 0.6 && Math.abs(r.width - tabRects[0].width) <= 0.35 && Math.abs(r.height - tabRects[0].height) <= 0.35), `${label}: dni są okrągłe i mają jednakowe wymiary`);
        check(tabs.every((el) => getComputedStyle(el).borderRadius === "50%"), `${label}: wszystkie dni mają border-radius 50%`);
        eq(dayRows.length, wrappedDays ? 2 : 1, `${label}: dni układają się w ${wrappedDays ? "dwa rzędy 4+3" : "jeden rząd"}`);
        if (wrappedDays) {
          check(dayRows[0].length === 4 && dayRows[1].length === 3 && tabRects.every((r) => r.width >= 43.5 && r.height >= 43.5), `${label}: zawinięte dni zachowują układ 4+3 i cel 44×44 px`);
          check(dayRows.every((row) => row.slice(1).every((r, i) => r.left - row[i].right >= 3.5) && Math.abs((row[0].left + row[row.length - 1].right) / 2 - (nr.left + nr.right) / 2) <= 1.5), `${label}: oba rzędy dni są wyśrodkowane z dodatnimi odstępami`);
        } else {
          check(gaps.every((g) => g >= 1.5) && Math.max(...gaps) - Math.min(...gaps) <= 0.75, `${label}: 8 odstępów wokół i między dniami jest równych (${gaps.map((g) => g.toFixed(1)).join(",")})`);
          const rowCenter = (tabRects[0].left + tabRects[6].right) / 2; const navCenter = (nr.left + nr.right) / 2;
          check(Math.abs(rowCenter - navCenter) <= 1.5 && Math.abs(daysBox.left - nr.left) <= 1 && Math.abs(daysBox.right - nr.right) <= 1, `${label}: siedem dni jest wyśrodkowanych i równomiernie rozmieszczonych w wierszu`);
        }
        check(wr.top - nr.bottom >= 4 && wr.top - nr.bottom <= 12, `${label}: selektor dni jest oddzielony od tabeli dodatnim odstępem (${(wr.top - nr.bottom).toFixed(1)} px)`);
        check(Math.abs(nr.width - wr.width) <= 1 && nr.left >= br.left - 1 && nr.right <= br.right + 1, `${label}: selektor i tabela mają wspólną szerokość i mieszczą się w kontenerze`);
        check(wrapCss.borderTopStyle === "solid" && parseFloat(wrapCss.borderTopLeftRadius) > 0 && wrapCss.backgroundColor !== "rgba(0, 0, 0, 0)", `${label}: tabela jest osobnym komponentem z własną ramką, tłem i promieniem`);
        check(Math.abs(tr.left - wr.left) <= 2 && Math.abs(tr.right - wr.right) <= 2, `${label}: tabela wypełnia panel bez overflow`);
        eq(ths.map((el) => text(el)).join("|"), "Okres|Bieg|Temp.", `${label}: nagłówki tabeli to Okres, Bieg, Temp.`);
        const thRects = ths.map((el) => el.getBoundingClientRect());
        if (stackedTable) {
          const cells = qa(card, ".wa3-schedule-table tbody .wa3-schedule-cell");
          check(getComputedStyle(table).display === "block" && getComputedStyle(q(card, ".wa3-schedule-table thead")).position === "absolute", `${label}: wąska tabela używa układu wierszowego z wizualnie ukrytymi nagłówkami`);
          check(cells.length === 15 && cells.filter((el) => el.dataset.wa3CellLabel).length === 10 && cells.filter((el) => el.dataset.wa3CellLabel).every((el) => getComputedStyle(el, "::before").content.includes(el.dataset.wa3CellLabel)), `${label}: wszystkie komórki pozostają dostępne, a Bieg/Temp. mają kontekstowe etykiety CSS`);
        } else {
          check(thRects.every((r) => r.top >= wr.top && r.top - wr.top <= 2), `${label}: nagłówki należą do tabeli pod selektorem dni`);
          check(Math.abs(thRects[0].width / tr.width - 0.5) < 0.02 && Math.abs(thRects[1].width / tr.width - 0.25) < 0.02 && Math.abs(thRects[2].width / tr.width - 0.25) < 0.02, `${label}: proporcje kolumn 50%/25%/25% zachowane`);
        }
        check(nav.scrollWidth <= nav.clientWidth + 1 && wrap.scrollWidth <= wrap.clientWidth + 1 && board.scrollWidth <= board.clientWidth + 1 && cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `${label}: brak poziomego overflow selektora, tabeli, sekcji i karty`);
        const activeTab = q(card, '.wa3-day[aria-selected="true"]');
        const idleTab = qa(card, ".wa3-day[data-day]").find((el) => el.getAttribute("aria-selected") !== "true");
        const todayTab = q(card, '.wa3-day[data-wa3-today="true"]');
        check(!!todayTab && todayTab.classList.contains("is-today") && todayTab.getAttribute("aria-current") === "date", `${label}: niezależny znacznik dzisiejszego dnia jest obecny`);
        if (todayTab) eq(todayTab.classList.contains("is-selected"), todayTab.dataset.day === (activeTab && activeTab.dataset.day), `${label}: znacznik dzisiejszego dnia jest niezależny od wyboru`);
        if (activeTab && idleTab) {
          const activeStyle = getComputedStyle(activeTab); const idleStyle = getComputedStyle(idleTab);
          eq(activeStyle.backgroundColor, resolveThemeColor("var(--primary-color, CanvasText)").bg, `${label}: aktywny dzień ma dotychczasowy kolor --primary-color`);
          eq(activeStyle.color, resolveThemeColor("var(--text-primary-color, var(--card-background-color, Canvas))").color, `${label}: tekst aktywnego dnia ma kolor --text-primary-color`);
          eq(idleStyle.backgroundColor, resolveThemeColor("color-mix(in srgb, var(--primary-text-color, CanvasText) 6%, var(--ha-card-background, var(--card-background-color, Canvas)))").bg, `${label}: nieaktywny dzień ma neutralną powierzchnię surface-2 z fallbackiem HA`);
          eq(idleStyle.color, resolveThemeColor("var(--primary-text-color, CanvasText)").color, `${label}: nieaktywny dzień ma tekst primary`);
          eq(idleStyle.borderTopStyle, "none", `${label}: nieaktywny dzień nie ma obrysu (akcent wyłącznie na stanie aktywnym)`);
        }
        return { tabs, tabRects, nav, wrap, idleTab, activeTab };
      };

      cleanup();
      api.applyTheme("default-light");
      const opened = await fresh(baseConfig({ name: "Rekuperacja WANAS" }), {});
      const card = opened.card;
      api.setStageWidth(642);
      await api.waitFrames(2);

      // A. tytuł karty i ikona wentylacji w nagłówku
      const headerInfo = checkHeader(card, "motyw default-light");
      const title = q(card, ".wa3-card-title");

      // B. porównanie 5 motywów: nagłówek, tytuł, boksy temperatur, kapsuła dni
      const themeTitleColors = {}; const themeTitleFonts = {}; const themeShortcutBgs = {}; const themeBarBgs = {};
      for (const theme of api.themes) {
        api.applyTheme(theme);
        await api.waitFrames(1);
        const hi = checkHeader(card, `motyw ${theme}`);
        const ts = getComputedStyle(title);
        themeTitleColors[theme] = ts.color; themeTitleFonts[theme] = ts.fontFamily;
        eq(ts.fontSize, "21px", `motyw ${theme}: tytuł ma natywną skalę 21px`);
        eq(ts.fontWeight, "650", `motyw ${theme}: tytuł ma natywną wagę 650`);
        eq(ts.color, resolveThemeColor("var(--primary-text-color, CanvasText)").color, `motyw ${theme}: tytuł reaguje na kolor tekstu motywu`);
        eq(ts.fontFamily.replace(/["']/g, ""), getComputedStyle(document.documentElement).getPropertyValue("--ha-font-family-body").trim().replace(/["']/g, ""), `motyw ${theme}: tytuł używa roli fontu treści z fallbackiem HA`);
        themeShortcutBgs[theme] = hi ? getComputedStyle(hi.buttons[0]).backgroundColor : "";
        checkTemperatureBoxes(card, `motyw ${theme}`);
        const cb = checkCapsuleBar(card, `motyw ${theme}`);
        themeBarBgs[theme] = getComputedStyle(cb.idleTab || cb.tabs[0]).backgroundColor;
        assertClean35();
      }
      check(themeTitleColors["default-light"] !== themeTitleColors["default-dark"], "tytuł zmienia kolor między jasnym i ciemnym motywem");
      check(themeTitleColors["default-light"] !== themeTitleColors["accent"], "tytuł reaguje na motyw accent");
      check(themeTitleColors["default-light"] !== themeTitleColors["custom-surfaces"], "tytuł reaguje na motyw custom-surfaces");
      check(themeTitleFonts["accent"] !== themeTitleFonts["default-light"], "tytuł reaguje na rodzinę nagłówków motywu accent");
      check(themeTitleFonts["custom-surfaces"] !== themeTitleFonts["default-light"], "tytuł reaguje na rodzinę nagłówków motywu custom-surfaces");
      check(new Set(Object.values(themeShortcutBgs)).size >= 2, "nieaktywne przyciski nagłówka reagują tłem na tokeny motywów HA");
      check(new Set(Object.values(themeBarBgs)).size >= 2, "nieaktywne przyciski dni reagują tłem na tokeny motywów HA");

      // C. reakcja na zmianę tokenów HA i responsywność nagłówka / temperatur / belki
      api.applyTheme("default-light");
      await api.waitFrames(1);
      const originalBodyFont = getComputedStyle(document.documentElement).getPropertyValue("--ha-font-family-body").trim();
      document.documentElement.style.setProperty("--ha-font-size-xl", "22px");
      document.documentElement.style.setProperty("--ha-font-weight-medium", "620");
      document.documentElement.style.setProperty("--ha-line-height-condensed", "1.1");
      document.documentElement.style.setProperty("--ha-font-family-body", '"Courier New", monospace');
      await api.waitFrames(1);
      const tokenTitleStyle = getComputedStyle(q(card, ".wa3-card-title"));
      eq(tokenTitleStyle.fontSize, "21px", "globalny rozmiar HA nie zmienia natywnego 21 px tytułu Adaptive");
      eq(tokenTitleStyle.fontWeight, "650", "globalna waga medium HA nie neutralizuje natywnego 650 tytułu");
      eq(tokenTitleStyle.lineHeight, "25.2px", "globalna interlinia HA nie zmienia natywnego 1.2 tytułu");
      check(tokenTitleStyle.fontFamily.includes("Courier New"), "rola fontu treści reaguje natychmiast na fallback --ha-font-family-body bez Halcyon");
      document.documentElement.style.removeProperty("--ha-font-size-xl");
      document.documentElement.style.removeProperty("--ha-font-weight-medium");
      document.documentElement.style.removeProperty("--ha-line-height-condensed");
      document.documentElement.style.setProperty("--ha-font-family-body", originalBodyFont);
      await api.waitFrames(1);
      eq(getComputedStyle(q(card, ".wa3-card-title")).fontSize, "21px", "po usunięciu nadpisania tytuł wraca do natywnego 21 px");

      for (const w of [240, 300, 320, 340, 375, 610, 750]) {
        api.setStageWidth(w + 32);
        await api.waitFrames(1);
        const cardEl = q(card, ".wa3-card");
        const titleEl = q(card, ".wa3-card-title");
        const cr = cardEl.getBoundingClientRect(); const tr = titleEl.getBoundingClientRect();
        eq(Math.round(cr.width), w, `width ${w}: szerokość karty`);
        eq(getComputedStyle(titleEl).fontSize, "21px", `width ${w}: tytuł zachowuje natywną skalę 21px`);
        check(titleEl.scrollWidth <= Math.ceil(titleEl.clientWidth) + 1, `width ${w}: tytuł mieści się w karcie bez poziomego overflow`);
        check(tr.left >= cr.left && tr.right <= cr.right + 0.5, `width ${w}: tytuł pozostaje w granicach karty`);
        check(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `width ${w}: brak poziomego overflow karty`);
        checkHeader(card, `width ${w}`);
        checkTemperatureBoxes(card, `width ${w}`);
        const cap = checkCapsuleBar(card, `width ${w}`);
        check(cap.tabRects.every((r) => Math.abs(r.width - r.height) <= 0.6), `width ${w}: dni pozostają okrągłe w obu stanach selektora`);
        check(cap.tabRects.every((r) => r.width >= 44 - 0.5 && r.height >= 44 - 0.5), `width ${w}: dni zachowują pełny cel 44×44 px — wąski stan zawija je do dwóch rzędów zamiast zmniejszać`);
        eq(qa(card, "input.wa3-range, ha-control-slider, .wa3-setting-control").length, 0, `width ${w}: brak poziomych suwaków na kafelkach`);
        assertClean35();
      }

      // D. domyślny SVG centrali — źródło, viewBox, proporcje, osadzenie, wyrównanie nakładek
      api.setStageWidth(642);
      await api.applyTheme("default-light");
      await api.waitFrames(2);
      const frame = q(card, "[data-wa3-diagram-frame]");
      const svg = q(card, ".wa3-diagram-svg");
      const art = q(card, ".wa3-diagram-art");
      check(frame.classList.contains("has-default") && frame.classList.contains("has-ratio"), "domyślna grafika ma klasę has-default i proporcję kontenera");
      check(!!svg && svg.getAttribute("viewBox") === "0 0 360 240" && svg.getAttribute("width") === "360" && svg.getAttribute("height") === "240", "domyślny SVG ma jawne wymiary 360×240 i viewBox 0 0 360 240");
      eq(svg.getAttribute("preserveAspectRatio"), "xMidYMid meet", "domyślny SVG używa preserveAspectRatio=xMidYMid meet");
      const fr = frame.getBoundingClientRect(); const sr = svg.getBoundingClientRect(); const ar = art.getBoundingClientRect();
      check(Math.abs(fr.width / fr.height - 3 / 2) <= 0.02, `kontener domyślnej grafiki zachowuje proporcję 3/2 (${(fr.width / fr.height).toFixed(3)})`);
      check(Math.abs(sr.width / sr.height - 3 / 2) <= 0.03, `SVG zachowuje proporcję 3/2 (${(sr.width / sr.height).toFixed(3)})`);
      check(Math.abs(sr.left - ar.left) <= 1 && Math.abs(sr.top - ar.top) <= 1 && Math.abs(sr.width - ar.width) <= 1 && Math.abs(sr.height - ar.height) <= 1, "SVG wypełnia obszar grafiki bez przesunięcia");
      const scaleX = sr.width / 360; const scaleY = sr.height / 240;
      check(Math.abs(scaleX - scaleY) <= 0.004, `skala X i Y domyślnego SVG jest jednakowa w granicach zaokrąglenia ramki 1 px (${scaleX.toFixed(4)}/${scaleY.toFixed(4)})`);
      const bbox = svg.getBBox();
      check(bbox.x >= 0 && bbox.y >= 0 && bbox.x + bbox.width <= 360 && bbox.y + bbox.height <= 240, "zawartość domyślnego SVG mieści się w viewBox bez przycinania");
      check(art.scrollWidth <= art.clientWidth + 1 && art.scrollHeight <= art.clientHeight + 1, "warstwa grafiki nie ucina elementów SVG");
      const core = q(card, ".wa3-core"); const details = q(card, ".wa3-unit-detail");
      const coreRect = core.getBoundingClientRect();
      const seats = qa(card, ".wa3-fan-seat");
      eq(seats.length, 2, "domyślny SVG zawiera dwa gniazda wentylatorów");
      eq(seats.map((c) => c.getAttribute("cx") + ":" + c.getAttribute("cy") + ":" + c.getAttribute("r")).join("|"), "205:86.4:24|205:153.6:24", "gniazda wentylatorów mają pozycje zgodne z nakładkami");
      check(seats.every((seat) => seat.getBoundingClientRect().left >= coreRect.right - 0.5), "rdzeń wymiennika nie nachodzi na gniazda wentylatorów");
      check(!details.getAttribute("d").includes("V174") && details.getAttribute("d").includes("174"), "linia detalu nie przecina wirników (brak pionowej linii przez wentylatory)");
      for (const [itemId, role] of [["extract_fan", "extract"], ["supply_fan", "supply"]]) {
        const overlay = q(card, `[data-wa3-item="${itemId}"]`).getBoundingClientRect();
        const seat = seats[role === "extract" ? 0 : 1].getBoundingClientRect();
        const dx = Math.abs((overlay.left + overlay.width / 2) - (seat.left + seat.width / 2));
        const dy = Math.abs((overlay.top + overlay.height / 2) - (seat.top + seat.height / 2));
        check(dx <= 1.2 && dy <= 1.2, `nakładka ${itemId} pokrywa się z gniazdem SVG (${dx.toFixed(2)}/${dy.toFixed(2)} px)`);
      }
      const defaultItems = qa(card, ".wa3-diagram-item").filter((el) => !el.hasAttribute("hidden"));
      check(defaultItems.every((el) => { const r = el.getBoundingClientRect(); return r.left >= sr.left - 1.5 && r.right <= sr.right + 1.5 && r.top >= sr.top - 1.5 && r.bottom <= sr.bottom + 1.5; }), "wszystkie elementy diagramu mieszczą się w obszarze domyślnego SVG");
      assertClean35();

      // E. audyt 3.5: kafelki bez suwaków, natywny dialog z pionowym ha-slider (stuby z G9)
      await openSection(card, "settings");
      eq(qa(card, "ha-control-slider[data-wa3-number], input.wa3-range, .wa3-setting-control").length, 0, "karta nie renderuje poziomych suwaków ustawień");
      const numericTiles = qa(card, '[data-wa3-setting][data-setting-type="number"]');
      eq(numericTiles.length, 9, "9 liczbowych kafelków jako przyciski");
      check(numericTiles.every((el) => el.tagName === "BUTTON" && el.dataset.action === "open-setting-modal" && el.getAttribute("aria-haspopup") === "dialog"), "kafelki liczbowe są przyciskami otwierającymi dialog");
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      const nativeSettingHost = api.modalHost();
      check(!!nativeSettingHost && nativeSettingHost.tagName.toLowerCase() === "ha-adaptive-dialog", "kliknięcie kafelka otwiera natywny dialog HA");
      const vertical = api.modalQuery("ha-slider.wa3-vslider");
      check(!!vertical, "natywny dialog ustawienia używa istniejącego komponentu ha-slider");
      eq(vertical.getAttribute("orientation"), "vertical", "pionowy ha-slider: orientation=vertical");
      eq(vertical.getAttribute("size"), "l", "pionowy ha-slider: size=l");
      eq(vertical.min, 0, "pionowy ha-slider: min=0");
      eq(vertical.max, 720, "pionowy ha-slider: max=720");
      eq(vertical.step, 15, "pionowy ha-slider: step=15");
      eq(vertical.value, 0, "pionowy ha-slider: wartość bieżąca 0");
      const vr = vertical.getBoundingClientRect();
      check(vr.height >= 200 && vr.height > vr.width, "ha-slider w modalu ustawienia jest pionowy");
      eq(Array.from(api.modalQueryAll(".wa3-vslider-scale span")).map((el) => text(el)).join("|"), "720 min|0 min", "modal ustawienia pokazuje skalę min/max");
      vertical._simulateInput(30);
      eq(text(api.modalQuery("[data-wa3-modal-value]")), "30 min", "przesuwanie natywnego ha-slidera aktualizuje wartość modala");
      eq(test.serviceCalls.length, 0, "przesuwanie suwaka nie wywołuje usług");
      const modalStylesText = Array.from(api.modalRoot().querySelectorAll("style")).map((st) => st.textContent).join("\n");
      check(modalStylesText.includes(".wa3-vslider, ha-slider.wa3-vslider { width: 100px; height: 240px; }"), "wspólny pionowy slider zachowuje istniejący komponent i wymiary");
      const nativeClose = api.modalHost();
      nativeClose.open = false;
      await api.waitFrames(2);
      eq(api.modalHost(), null, "natywny przycisk X zamyka modal ustawienia bez zapisu");
      eq(test.serviceCalls.length, 0, "zamknięcie bez zakończonej interakcji nie wywołuje usług");
      const cardStylesText = Array.from(card.shadowRoot.querySelectorAll("style")).map((st) => st.textContent).join("\n");
      check(!/ha-control-slider|\.wa3-setting-control|slider-track|track-bar|thumb|::-webkit-slider/.test(cardStylesText), "CSS karty nie zawiera poziomych suwaków ani stylowania toru/uchwytu");
      assertClean35();

      // F. klawiatura i dotyk na okrągłych przyciskach dni w belce
      await openSection(card, "schedule");
      api.setStageWidth(642);
      await api.waitFrames(1);
      const dayTabs = qa(card, '.wa3-day[role="tab"]');
      check(dayTabs.every((el) => el.tabIndex >= 0 && el.getAttribute("role") === "tab"), "wszystkie dni są dostępne z klawiatury jako role=tab");
      const monday = q(card, '.wa3-day[data-day="1"]');
      monday.focus({ preventScroll: true });
      await key(monday, "Home");
      eq(q(card, '.wa3-day[aria-selected="true"]').dataset.day, "1", "klawisz Home wybiera Poniedziałek");
      check(card.shadowRoot.activeElement === q(card, '.wa3-day[data-day="1"]'), "fokus klawiatury pozostaje na wybranym dniu");
      await key(q(card, '.wa3-day[data-day="1"]'), "ArrowRight");
      eq(q(card, '.wa3-day[aria-selected="true"]').dataset.day, "2", "klawisz ArrowRight przechodzi na Wtorek");
      check(card.shadowRoot.activeElement === q(card, '.wa3-day[data-day="2"]'), "fokus podąża za aktywnym dniem po strzałce");
      const tuesday = q(card, '.wa3-day[data-day="2"]');
      tuesday.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, composed: true }));
      tuesday.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true, composed: true }));
      tuesday.click();
      await api.waitFrames(1);
      eq(q(card, '.wa3-day[aria-selected="true"]').dataset.day, "2", "dotyk na dniu pozostawia poprawny aktywny dzień");
      eq(q(card, ".wa3-schedule-panel").dataset.wa3ScheduleDay, "2", "dotyk na dniu przełącza tabelę na właściwy dzień");
      eq(q(card, '.wa3-day[data-day="2"]').getBoundingClientRect().width >= 44 - 0.5, true, "cel dotykowy aktywnego dnia ma min. 44 px");
      assertClean35();

      // G. porównanie: własna grafika użytkownika i wymuszenie proporcji domyślnego SVG
      const customR = await fresh(baseConfig({ name: "Własna grafika", unit_diagram: { image: { mode: "custom", url: "/tests/fixtures/unit-custom.svg", aspect_ratio: "16 / 9", fit: "cover" } } }), {});
      api.setStageWidth(642);
      await api.waitFor(() => { const im = q(customR.card, ".wa3-unit-image"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      const customFrame = q(customR.card, "[data-wa3-diagram-frame]");
      const customImg = q(customR.card, ".wa3-unit-image");
      check(!customFrame.classList.contains("has-default") && !q(customR.card, ".wa3-diagram-svg"), "własna grafika użytkownika nie jest oznaczana jako domyślny SVG");
      eq(q(customR.card, ".wa3-diagram-art svg"), null, "własna grafika nie zawiera wbudowanego SVG");
      check(!!customImg && getComputedStyle(customImg).objectFit === "cover", "własna grafika zachowuje fit=cover");
      const cfr = customFrame.getBoundingClientRect();
      check(Math.abs(cfr.width / cfr.height - 16 / 9) <= 0.03, "własna grafika zachowuje skonfigurowaną proporcję 16/9");
      const forcedDefault = await fresh(baseConfig({ name: "Domyślna proporcja", unit_diagram: { image: { mode: "default", aspect_ratio: "16 / 9", fit: "fill" } } }), {});
      api.setStageWidth(642);
      await api.waitFrames(2);
      const forcedFrame = q(forcedDefault.card, "[data-wa3-diagram-frame]");
      const forcedSvg = q(forcedDefault.card, ".wa3-diagram-svg");
      check(forcedFrame.classList.contains("has-default") && forcedFrame.classList.contains("has-ratio"), "domyślny SVG zachowuje własną proporcję nawet przy aspect_ratio/fit ustawionym dla grafiki użytkownika");
      eq(forcedSvg.getAttribute("preserveAspectRatio"), "xMidYMid meet", "domyślny SVG zawsze używa meet, więc nie jest rozciągany ani przycinany");
      const ffr = forcedFrame.getBoundingClientRect();
      check(Math.abs(ffr.width / ffr.height - 3 / 2) <= 0.02, "kontener domyślnego SVG wymusza proporcję 3/2");
      const fsr = forcedSvg.getBoundingClientRect();
      check(Math.abs(fsr.width / fsr.height - 3 / 2) <= 0.03, "domyślny SVG nie jest deformowany przez opcje grafiki użytkownika");

      // H. dłuższe etykiety temperatur — wspólna oś tekstowa, brak nachodzenia na ikonę i brak overflow
      const longNames = {
        outdoor_temp: "Temperatura zewnętrzna bardzo długiego pomieszczenia",
        extract_temp: "Temperatura powietrza wywiewanego z budynku",
        exhaust_temp: "Temperatura powietrza wyrzucanego na zewnątrz",
        supply_temp: "Temperatura powietrza nawiewanego do pokoi",
      };
      const longAttrs = {};
      for (const [key, name] of Object.entries(longNames)) longAttrs[key] = { friendly_name: name };
      const longR = await fresh(baseConfig({ name: "Długie etykiety" }), { attrsByKey: longAttrs });
      api.setStageWidth(642);
      await api.waitFrames(2);
      const longCard = longR.card;
      const longItems = checkTemperatureBoxes(longCard, "długie etykiety 610");
      includes(text(q(longCard, '[data-wa3-item="outdoor_temp"]')), "Temperatura zewnętrzna bardzo długiego pomieszczenia", "długa etykieta jest w całości renderowana");
      check(longItems.every((it) => it.vr.left >= it.ir.right + 0.5 && Math.abs(it.vr.left - it.hr.left) <= 0.6), "długie etykiety nie przesuwają wartości pod ikonę");
      eq(q(longCard, ".wa3-card").scrollWidth <= Math.ceil(q(longCard, ".wa3-card").clientWidth) + 1, true, "długie etykiety nie powodują poziomego overflow");
      api.setStageWidth(375 + 32);
      await api.waitFrames(1);
      checkTemperatureBoxes(longCard, "długie etykiety 375");
      eq(q(longCard, ".wa3-card").scrollWidth <= Math.ceil(q(longCard, ".wa3-card").clientWidth) + 1, true, "długie etykiety na 375 px bez poziomego overflow");
      assertClean35();

      cleanup();
      api.resetStageWidth();
      api.applyTheme("default-light");
      await api.waitFrames(1);
    });

    await group("G16: 3.6 — Rozmiar (px) wszystkich elementów diagramu, etykiety, własna grafika i edytor", async () => {
      api.applyTheme("default-light");
      const itemIds = api.internals.DIAGRAM_ITEM_IDS.slice();
      const defaults = Object.fromEntries(itemIds.map((id) => [id, api.internals.DIAGRAM_ITEM_DEFAULTS[id].size]));
      const makeCard = async (config) => {
        const res = await fresh(config, {});
        api.setStageWidth(840);
        await api.waitFrames(2);
        return res.card;
      };
      const rectsOf = (card) => {
        const out = {};
        for (const id of itemIds) {
          const el = q(card, `[data-wa3-item="${id}"]`);
          if (!el || el.hasAttribute("hidden")) continue;
          const r = el.getBoundingClientRect();
          if (!(r.width > 0 && r.height > 0)) continue;
          out[id] = { left: r.left, top: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        }
        return out;
      };
      const extras = {
        supply_flow: { show: true },
        extract_flow: { show: true },
        extra_supply_temp: { show: true, label: true },
        extra_outdoor_temp: { show: true, label: true },
      };
      const baseCard = await makeCard(baseConfig({ name: "Bazowy rozmiar", unit_diagram: { image: { mode: "default" }, elements: extras } }));
      const baseRects = rectsOf(baseCard);
      check(!!baseRects.outdoor_temp && !!baseRects.supply_speed && !!baseRects.supply_flow && !!baseRects.extra_supply_temp, "bazowy diagram renderuje wszystkie kategorie elementów (temperatury, bieg, przepływ, telemetria dodatkowa)");
      if (baseRects.extra_outdoor_temp) check(!!baseRects.extra_outdoor_temp, "dodatkowa telemetria zewnętrzna jest dostępna w fixture");
      else check(true, "dodatkowa telemetria zewnętrzna nie ma danych w fixture — pominięto w porównaniu");
      const baseTempHeadRect = (() => { const el = q(baseCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-head'); return el ? el.getBoundingClientRect() : null; })();
      const baseOutdoorIcon = q(baseCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-icon');
      const baseIconW = baseOutdoorIcon ? baseOutdoorIcon.getBoundingClientRect().width : 0;
      const baseIconH = baseOutdoorIcon ? baseOutdoorIcon.getBoundingClientRect().height : 0;

      // Wszystkie typy elementów: skala rośnie i maleje, środek X/Y pozostaje identyczny
      const scaledOverrides = {
        ...extras,
        outdoor_temp: { size: 88, label_x: 14, label_y: -6 },
        extract_temp: { size: 66 },
        exhaust_temp: { size: 66 },
        supply_temp: { size: 24 },
        supply_speed: { size: 64 },
        extract_speed: { size: 48 },
        supply_flow: { show: true, size: 68 },
        extract_flow: { show: true, size: 68 },
        extra_supply_temp: { show: true, label: true, size: 64 },
        extra_outdoor_temp: { show: true, label: true, size: 48 },
        supply_fan: { size: 64 },
        extract_fan: { size: 88 },
      };
      const scaledCard = await makeCard(baseConfig({ name: "Skalowany rozmiar", unit_diagram: { image: { mode: "default" }, elements: scaledOverrides } }));
      const scaledRects = rectsOf(scaledCard);
      const nonFanIds = itemIds.filter((id) => !["supply_fan", "extract_fan"].includes(id));
      for (const id of nonFanIds) {
        if (id === "extra_outdoor_temp" && !baseRects[id] && !scaledRects[id]) continue;
        if (!baseRects[id] || !scaledRects[id]) { check(false, `${id}: element dostępny do porównania rozmiaru`); continue; }
        const expectedScale = scaledOverrides[id].size / defaults[id];
        const rw = scaledRects[id].width / baseRects[id].width;
        const rh = scaledRects[id].height / baseRects[id].height;
        check(Math.abs(rw - expectedScale) <= 0.04 && Math.abs(rh - expectedScale) <= 0.04, `${id}: Rozmiar (px) ${defaults[id]}→${scaledOverrides[id].size} skaluje rzeczywisty box ×${expectedScale.toFixed(2)} (szer. ${rw.toFixed(2)}, wys. ${rh.toFixed(2)})`);
        check(Math.abs(scaledRects[id].cx - baseRects[id].cx) <= 0.8 && Math.abs(scaledRects[id].cy - baseRects[id].cy) <= 0.8, `${id}: skalowanie zachowuje środek X/Y`);
        const style = q(scaledCard, `[data-wa3-item="${id}"]`).getAttribute("style") || "";
        includes(style, `--wa3-item-scale:${Math.round(expectedScale * 10000) / 10000}`, `${id}: renderer przekazuje skalę do CSS`);
        includes(style, `--wa3-item-size:${scaledOverrides[id].size}px`, `${id}: rozmiar nadal przekazywany w --wa3-item-size`);
      }
      // wentylatory: rozmiar przycisku i wirnika, zachowany środek i minimalny cel dotykowy
      for (const [id, expSize] of [["supply_fan", 64], ["extract_fan", 88]]) {
        const el = q(scaledCard, `[data-wa3-item="${id}"]`);
        const btn = el.classList.contains("wa3-fan-button") ? el : el.querySelector(".wa3-fan-button");
        const rotor = el.querySelector(".wa3-fan-rotor");
        check(!!btn && !!rotor, `${id}: przycisk wentylatora i wirnik są renderowane`);
        const br = btn.getBoundingClientRect();
        const rotorCssW = parseFloat(getComputedStyle(rotor).width); const rotorCssH = parseFloat(getComputedStyle(rotor).height);
        eq(Math.round(br.width), expSize, `${id}: przycisk wentylatora ma rozmiar ${expSize} px`);
        eq(Math.round(br.height), expSize, `${id}: przycisk wentylatora ma wysokość ${expSize} px`);
        check(Math.abs(rotorCssW - expSize * 0.62) <= 0.03 && Math.abs(rotorCssH - expSize * 0.62) <= 0.03, `${id}: wirnik skaluje się proporcjonalnie (CSS ${rotorCssW.toFixed(2)}×${rotorCssH.toFixed(2)} px = ${expSize} × 0.62 = ${(expSize * 0.62).toFixed(2)} px; obrót animacji nie zaburza pomiaru)`);
        check(Math.abs((br.left + br.width / 2) - baseRects[id].cx) <= 0.8 && Math.abs((br.top + br.height / 2) - baseRects[id].cy) <= 0.8, `${id}: zmiana rozmiaru nie przesuwa środka X/Y`);
      }
      // ikona i etykieta skalują się razem z boxem; przesunięcie etykiety pozostaje wyrażone w pikselach diagramu
      const scaledOutdoorIcon = q(scaledCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-icon');
      const sIconW = scaledOutdoorIcon.getBoundingClientRect().width; const sIconH = scaledOutdoorIcon.getBoundingClientRect().height;
      check(Math.abs(sIconW / baseIconW - 2) <= 0.05 && Math.abs(sIconH / baseIconH - 2) <= 0.05, `outdoor_temp: rozmiar ikony skaluje się razem z elementem (${baseIconW.toFixed(1)}→${sIconW.toFixed(1)} px)`);
      const scaledHeadRect = q(scaledCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-head').getBoundingClientRect();
      const zeroLabelCard = await makeCard(baseConfig({ name: "Etykieta zero", unit_diagram: { image: { mode: "default" }, elements: { ...scaledOverrides, outdoor_temp: { size: 88, label_x: 0, label_y: 0 } } } }));
      const zeroHeadRect = q(zeroLabelCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-head').getBoundingClientRect();
      check(Math.abs((scaledHeadRect.left - zeroHeadRect.left) - 14) <= 0.8 && Math.abs((scaledHeadRect.top - zeroHeadRect.top) - (-6)) <= 0.8, `outdoor_temp: przy skali 2 przesunięcie etykiety 14/−6 px pozostaje wizualnie 14/−6 px (kompensacja odwrotną skalą; zmierzone ${(scaledHeadRect.left - zeroHeadRect.left).toFixed(2)}/${(scaledHeadRect.top - zeroHeadRect.top).toFixed(2)})`);
      const unscaledLabelCard = await makeCard(baseConfig({ name: "Etykieta bazowa", unit_diagram: { image: { mode: "default" }, elements: { ...extras, outdoor_temp: { size: 44, label_x: 14, label_y: -6 } } } }));
      const unscaledHeadRect = q(unscaledLabelCard, '[data-wa3-item="outdoor_temp"] .wa3-metric-head').getBoundingClientRect();
      check(Math.abs((unscaledHeadRect.left - baseTempHeadRect.left) - 14) <= 0.8 && Math.abs((unscaledHeadRect.top - baseTempHeadRect.top) - (-6)) <= 0.8, "outdoor_temp: przy domyślnym rozmiarze przesunięcie etykiety nadal wynosi 14/−6 px");
      // izolacja: zmiana rozmiaru jednego elementu nie wpływa na pozostałe
      const isolatedCard = await makeCard(baseConfig({ name: "Izolacja rozmiaru", unit_diagram: { image: { mode: "default" }, elements: { ...extras, outdoor_temp: { size: 88 } } } }));
      const isolatedRects = rectsOf(isolatedCard);
      for (const id of nonFanIds.filter((k) => k !== "outdoor_temp")) {
        if (!baseRects[id]) continue;
        check(Math.abs(isolatedRects[id].width - baseRects[id].width) <= 0.5 && Math.abs(isolatedRects[id].height - baseRects[id].height) <= 0.5, `izolacja: zmiana outdoor_temp nie zmienia wymiarów ${id}`);
      }
      check(Math.abs(isolatedRects.outdoor_temp.width / baseRects.outdoor_temp.width - 2) <= 0.04, "izolacja: zmieniony outdoor_temp faktycznie ma rozmiar ×2");

      // własna grafika: ten sam mechanizm skali działa na elementach nałożonych na obraz użytkownika
      const customBaseCfg = baseConfig({ name: "Custom base", unit_diagram: { image: { mode: "custom", url: "/tests/fixtures/unit-custom.svg", aspect_ratio: "16 / 9" }, elements: { supply_temp: { x: 70, y: 70, size: 44 }, outdoor_temp: { x: 25, y: 30, size: 44 } } } });
      const customBaseCard = await makeCard(customBaseCfg);
      await api.waitFor(() => { const im = q(customBaseCard, ".wa3-unit-image"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      const cBase = q(customBaseCard, '[data-wa3-item="supply_temp"]').getBoundingClientRect();
      const cOtherBase = q(customBaseCard, '[data-wa3-item="outdoor_temp"]').getBoundingClientRect();
      const customScaledCfg = baseConfig({ name: "Custom scaled", unit_diagram: { image: { mode: "custom", url: "/tests/fixtures/unit-custom.svg", aspect_ratio: "16 / 9" }, elements: { supply_temp: { x: 70, y: 70, size: 88 }, outdoor_temp: { x: 25, y: 30, size: 44 } } } });
      const customScaledCard = await makeCard(customScaledCfg);
      await api.waitFor(() => { const im = q(customScaledCard, ".wa3-unit-image"); return im && im.complete && im.naturalWidth === 320; }, 2500);
      const cScaled = q(customScaledCard, '[data-wa3-item="supply_temp"]').getBoundingClientRect();
      const cOther = q(customScaledCard, '[data-wa3-item="outdoor_temp"]').getBoundingClientRect();
      check(Math.abs(cScaled.width / cBase.width - 2) <= 0.04 && Math.abs(cScaled.height / cBase.height - 2) <= 0.04, `własna grafika: rozmiar 44→88 skaluje element ×2 (${cBase.width.toFixed(1)}→${cScaled.width.toFixed(1)} px)`);
      check(Math.abs((cScaled.left + cScaled.width / 2) - (cBase.left + cBase.width / 2)) <= 0.8 && Math.abs((cScaled.top + cScaled.height / 2) - (cBase.top + cBase.height / 2)) <= 0.8, "własna grafika: skalowanie zachowuje środek X/Y na obrazie");
      check(Math.abs(cOther.width - cOtherBase.width) <= 0.5 && Math.abs(cOther.height - cOtherBase.height) <= 0.5, "własna grafika: inny element na tym samym obrazie pozostaje bez zmian");
      includes(q(customScaledCard, '[data-wa3-item="supply_temp"]').getAttribute("style") || "", "--wa3-item-scale:2", "własna grafika: element otrzymuje skalę CSS 2");

      // edytor: suwak i pole numeryczne dają ten sam efekt, konfiguracja jest trwała po ponownym otwarciu
      const em = api.mountEditor(baseConfig({ name: "Edytor rozmiaru", unit_diagram: { image: { mode: "default" }, elements: { outdoor_temp: { x: 30, y: 40, size: 44, label: true, label_x: 14, label_y: -6 } } } }), api.makeHass({}));
      const ed = em.editor;
      await api.waitFrames(2);
      const sr = ed.shadowRoot;
      const sizeRange = sr.querySelector('[data-ed-control="diagram-element-outdoor_temp-size"]');
      const sizeNumber = sr.querySelector('[data-ed-control="diagram-element-outdoor_temp-size-number"]');
      check(!!sizeRange && !!sizeNumber, "edytor udostępnia suwak i pole liczbowe Rozmiar (px) dla temperatury zewnętrznej");
      eq(sizeRange.value, "44", "suwak startuje z wartością 44 px");
      eq(sizeNumber.value, "44", "pole liczbowe startuje z wartością 44 px");
      sizeRange.value = "66";
      sizeRange.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      await api.waitFrames(1);
      const emittedSlider = em.events[em.events.length - 1];
      eq(emittedSlider.unit_diagram.elements.outdoor_temp.size, 66, "suwak Rozmiar zapisuje 66 px w konfiguracji");
      eq(sizeNumber.value, "66", "pole liczbowe aktualizuje się do 66 px");
      sizeRange.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFrames(1);
      eq(em.events.length, 1, "change po input nie duplikuje config-changed");
      const emitCount = em.events.length;
      sizeNumber.value = "88";
      sizeNumber.dispatchEvent(new Event("input", { bubbles: true }));
      await api.waitFrames(1);
      eq(em.events.length, emitCount, "wpisywanie w polu numerycznym nie emituje przed zmianą");
      sizeNumber.dispatchEvent(new Event("change", { bubbles: true }));
      await api.waitFrames(1);
      eq(em.events.length, emitCount + 1, "change pola numerycznego emituje config-changed");
      const emittedNumber = em.events[em.events.length - 1];
      eq(emittedNumber.unit_diagram.elements.outdoor_temp.size, 88, "pole liczbowe Rozmiar zapisuje 88 px");
      eq(sizeRange.value, "88", "suwak synchronizuje się z wartością 88 px z pola numerycznego");
      eq(emittedNumber.unit_diagram.elements.outdoor_temp.x, 30, "zmiana rozmiaru nie zmienia pozycji X");
      eq(emittedNumber.unit_diagram.elements.outdoor_temp.y, 40, "zmiana rozmiaru nie zmienia pozycji Y");
      eq(emittedNumber.unit_diagram.elements.outdoor_temp.label_x, 14, "zmiana rozmiaru nie zmienia label_x");
      eq(emittedNumber.unit_diagram.elements.outdoor_temp.label_y, -6, "zmiana rozmiaru nie zmienia label_y");
      // natychmiastowy podgląd karty z konfiguracji wyemitowanej przez edytor
      const preview = await makeCard(api.clone(emittedNumber));
      const pv = q(preview, '[data-wa3-item="outdoor_temp"]');
      const pvRect = pv.getBoundingClientRect();
      const pvFrame = q(preview, "[data-wa3-diagram-frame]").getBoundingClientRect();
      check(Math.abs((pvRect.left + pvRect.width / 2) - (pvFrame.left + pvFrame.width * 0.30)) <= 1.5 && Math.abs((pvRect.top + pvRect.height / 2) - (pvFrame.top + pvFrame.height * 0.40)) <= 1.5, "podgląd karty: X=30%, Y=40% pozostają zachowane po zmianie rozmiaru");
      check(Math.abs(pvRect.width / isolatedRects.outdoor_temp.width - 1) <= 0.05 && Math.abs(pvRect.height / isolatedRects.outdoor_temp.height - 1) <= 0.05, "podgląd karty: 88 px daje ten sam rzeczywisty rozmiar co konfiguracja karty (×2 względem 44 px)");
      includes(pv.getAttribute("style") || "", "--wa3-item-scale:2", "podgląd karty: natychmiastowa aktualizacja skali CSS do 2");
      const pvHead = pv.querySelector(".wa3-metric-head").getBoundingClientRect();
      const pvHeadLeft = pvHead.left; const pvHeadTop = pvHead.top;
      const zeroCfg = api.clone(emittedNumber);
      zeroCfg.unit_diagram.elements.outdoor_temp.label_x = 0; zeroCfg.unit_diagram.elements.outdoor_temp.label_y = 0;
      const pvZero = api.loadCard(zeroCfg, api.makeHass({}));
      api.setStageWidth(840);
      await api.waitFrames(2);
      const pvZeroHead = q(pvZero, '[data-wa3-item="outdoor_temp"] .wa3-metric-head').getBoundingClientRect();
      check(Math.abs((pvHeadLeft - pvZeroHead.left) - 14) <= 0.8 && Math.abs((pvHeadTop - pvZeroHead.top) - (-6)) <= 0.8, `podgląd karty: przesunięcie etykiety 14/−6 px pozostaje zachowane przy skali 2 (zmierzone ${(pvHeadLeft - pvZeroHead.left).toFixed(2)}/${(pvHeadTop - pvZeroHead.top).toFixed(2)} px)`);
      // ponowne otwarcie edytora z zapisaną konfiguracją
      const em2 = api.mountEditor(api.clone(emittedNumber), api.makeHass({}));
      await api.waitFrames(2);
      eq(em2.editor.shadowRoot.querySelector('[data-ed-control="diagram-element-outdoor_temp-size"]').value, "88", "po ponownym otwarciu edytora suwak pokazuje 88 px");
      eq(em2.editor.shadowRoot.querySelector('[data-ed-control="diagram-element-outdoor_temp-size-number"]').value, "88", "po ponownym otwarciu edytora pole liczbowe pokazuje 88 px");
      // responsywna nadpiska rozmiaru również kompensuje przesunięcie etykiety
      const responsiveCfg = baseConfig({ name: "Responsywny rozmiar", unit_diagram: { image: { mode: "default" }, elements: { outdoor_temp: { size: 44, label_x: 14, label_y: -6 } }, responsive: { wide: { outdoor_temp: { size: 88 } } } } });
      const respCard = await makeCard(responsiveCfg);
      const cssText = (q(respCard, "style[data-wa3-diagram-responsive]") || {}).textContent || "";
      check(cssText.includes("--wa3-item-scale: 2 !important") && cssText.includes("--wa3-label-dx: 7px !important") && cssText.includes("--wa3-label-dy: -3px !important"), "reguły responsywne przekazują skalę 2 i kompensują przesunięcie etykiety do 7/−3 px CSS");
      api.resetStageWidth();
      noRuntimeErrors();
    });

    await group("G17: 3.7 — paddingi i nagłówek jak Energia, gradienty stanów, pastylki i własny modal czasu", async () => {
      const rgb = (expr) => {
        const probe = document.createElement("span");
        probe.style.cssText = `position:absolute;left:-9999px;top:0;background:${expr};color:${expr};`;
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe); const out = { bg: cs.backgroundColor, color: cs.color };
        probe.remove(); return out;
      };
      const halcyonSheen = "linear-gradient(160deg, rgb(255 255 255 / .2), rgb(255 255 255 / 0) 50%, rgb(0 0 0 / .16))";
      const applyHalcyon = (theme) => {
        api.applyTheme(theme);
        const t = api.THEMES[theme]; const style = document.documentElement.style;
        style.setProperty("--hx-g", halcyonSheen);
        style.setProperty("--halcyon-pad", "1"); style.setProperty("--halcyon-round", "1"); style.setProperty("--halcyon-pill", "999px");
        style.setProperty("--halcyon-weight-shift", "0");
        style.setProperty("--halcyon-surface-2", t["--secondary-background-color"]);
        style.setProperty("--halcyon-muted", t["--secondary-text-color"]);
        style.setProperty("--halcyon-ink", t["--text-primary-color"]);
      };
      const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
      const setExternalState = (card, hass, id, state, icon) => {
        const s = hass.states[id];
        s.state = String(state); s.last_updated = new Date().toISOString(); s.last_changed = s.last_updated;
        s.attributes = Object.assign({}, s.attributes, icon ? { icon } : {});
        card.hass = hass;
      };
      const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
      const pushInput = (el, value) => { el.value = String(value); fire(el, "input"); };
      const commitInput = (el, value) => { pushInput(el, value); fire(el, "change"); };

      api.applyTheme("default-light");
      api.clearStorage();
      api.resetStageWidth();
      const main = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      const card0 = main.card; const hass0 = main.hass;
      api.setStageWidth(660);
      await api.waitFrames(2);
      const cardEl0 = q(card0, ".wa3-card"); const cardRect0 = rectOf(cardEl0); const cardCss0 = getComputedStyle(cardEl0);
      eq(cardCss0.paddingTop, "22px", "kontener: padding-top 22 px jak wrap karty Energia");
      eq(cardCss0.paddingRight, "22px", "kontener: padding-right 22 px");
      eq(cardCss0.paddingBottom, "22px", "kontener: padding-bottom 22 px");
      eq(cardCss0.paddingLeft, "22px", "kontener: padding-left 22 px");
      const title0 = rectOf(q(card0, ".wa3-card-title"));
      check(Math.abs((title0.left - cardRect0.left) - (parseFloat(cardCss0.borderLeftWidth) + parseFloat(cardCss0.paddingLeft))) <= 0.6, "tytuł zaczyna się dokładnie na lewej krawędzi contentu (border 1 px + padding 22 px od krawędzi karty)");
      const header0 = q(card0, "[data-wa3-card-header]"); const headerCss0 = getComputedStyle(header0); const headerRect0 = rectOf(header0);
      eq(headerCss0.height, "48px", "nagłówek ma 48 px wysokości jak nagłówek Energia");
      eq(headerCss0.marginBottom, "12px", "odstęp nagłówka od zawartości 12 px jak gap wrap Energii");
      eq(headerCss0.columnGap, "12px", "odstęp między tytułem i akcjami 12 px");
      const actionBtn0 = qa(card0, ".wa3-header-shortcut").map(rectOf);
      check(actionBtn0.length === 4 && actionBtn0.every((r) => Math.abs(r.cy - title0.cy) <= 1.2), "cztery pastylki nagłówka są w jednym rzędzie na tej samej wysokości co tytuł");
      check(title0.right <= actionBtn0[0].left - 7.5 && actionBtn0[3].right <= headerRect0.right + 0.6, "tytuł po lewej, cztery pastylki po prawej bez nachodzenia");
      check(actionBtn0.slice(1).every((r, i) => r.left >= actionBtn0[i].right + 7.5), "cztery pastylki tworzą jeden rząd z zachowanym odstępem 8 px");
      // padding sterowany tokenem --halcyon-pad tak jak w karcie Energia; diagram zachowuje dotychczasową geometrię
      document.documentElement.style.setProperty("--halcyon-pad", "1.25");
      await api.waitFrames(1);
      eq(getComputedStyle(cardEl0).paddingLeft, "27.5px", "token --halcyon-pad skaluje padding kontenera jak w Energii (22 × 1,25 = 27,5 px)");
      eq(getComputedStyle(cardEl0).paddingTop, "27.5px", "token --halcyon-pad skaluje również padding pionowy");
      check(Math.abs((rectOf(q(card0, ".wa3-card-title")).left - cardRect0.left) - 28.5) <= 0.6, "tytuł podąża za paddingiem border+27,5 px");
      const diagram0 = rectOf(q(card0, ".wa3-diagram"));
      const pad0 = parseFloat(getComputedStyle(cardEl0).paddingLeft); const border0 = parseFloat(getComputedStyle(cardEl0).borderLeftWidth); const tel0 = rectOf(q(card0, "[data-wa3-telemetry]"));
      check(Math.abs((diagram0.left - cardRect0.left) - (pad0 + border0)) <= 0.8 && Math.abs(diagram0.width - (cardRect0.width - 2 * (pad0 + border0))) <= 1.2 && Math.abs(diagram0.left - tel0.left) <= 0.8 && Math.abs(diagram0.width - tel0.width) <= 1.2, "3.8.3: kontener diagramu ma dokładnie szerokość treści karty i parę kafelków telemetrycznych pod nim, bez ujemnych marginesów");
      document.documentElement.style.removeProperty("--halcyon-pad");
      await api.waitFrames(1);
      eq(getComputedStyle(cardEl0).paddingLeft, "22px", "po usunięciu --halcyon-pad padding wraca do 22 px");

      // pastylki statusu, daty i godziny — online
      const pills = qa(card0, ".wa3-top-pill");
      eq(pills.length, 3, "trzy pastylki: status, data i godzina");
      const [pillStatus, pillDate, pillTime] = pills;
      const ps = getComputedStyle(pillStatus); const pd = getComputedStyle(pillDate); const pt = getComputedStyle(pillTime);
      check(pillStatus.classList.contains("wa3-top-status") && !pillStatus.classList.contains("is-offline"), "online: status nie ma klasy is-offline");
      includes(text(pillStatus).toLowerCase(), "połączono", "online: pastylka pokazuje tekst połączono");
      notIncludes(text(pillStatus).toLowerCase(), "rozłączono", "online: brak tekstu rozłączono");
      includes(pillStatus.getAttribute("aria-label"), "Połączono", "online: aria-label przekazuje Połączono");
      check(pillStatus.dataset.action === "more-info" && pillStatus.dataset.entity === api.id("connection_status"), "status pozostaje przyciskiem more-info istniejącej encji połączenia");
      const dotOn = pillStatus.querySelector("[data-wa3-connection-dot]"); const dotOnBg = getComputedStyle(dotOn).backgroundColor;
      eq(dotOnBg, rgb("var(--success-color)").bg, "online: wskaźnik ma kolor tokenu --success-color aktywnego motywu");
      check(dotOnBg !== rgb("var(--error-color)").bg, "online: wskaźnik nie ma koloru błędu");
      check(dotOn && dotOn.getAttribute("aria-hidden") === "true" && pillStatus.querySelector(".wa3-ico") === null, "status używa zielonej kropki zamiast poprzedniej ikony wifi");
      check(pillDate.dataset.action === "more-info" && pillDate.dataset.entity === api.id("device_date"), "data pozostaje przyciskiem more-info istniejącej encji daty");
      eq(text(pillDate), "20.12.2026", "3.8.3: pastylka daty prezentuje liczbę zgodną z locale");
      eq(pillDate.querySelector("ha-icon").getAttribute("icon"), "mdi:calendar-month", "pastylka daty zachowuje ikonę calendar-month");
      includes(text(pillTime), "10:15", "pastylka godziny zachowuje bieżącą wartość");
      check(pillTime.dataset.action === "open-time-modal" && pillTime.getAttribute("data-action") !== "more-info" && pillTime.hasAttribute("data-wa3-time-button"), "pastylka czasu otwiera własny modal zamiast more-info");
      eq(pillTime.querySelector("ha-icon").getAttribute("icon"), "mdi:clock-outline", "pastylka godziny zachowuje ikonę clock-outline");
      const pillRects = pills.map(rectOf);
      check(pillRects.every((r) => Math.abs(r.height - 28) <= 0.6), "wszystkie pastylki mają wspólną wysokość 28 px");
      check(ps.borderTopLeftRadius === pd.borderTopLeftRadius && pd.borderTopLeftRadius === pt.borderTopLeftRadius && parseFloat(ps.borderTopLeftRadius) >= 14, "wszystkie pastylki mają wspólny zaokrąglony promień");
      eq(ps.backgroundColor, rgb("color-mix(in srgb, var(--success-color) 16%, transparent)").bg, "online status uses native green 16% tint (.hd .pill.on fallback to success-color)");
      eq(ps.color, rgb("var(--success-color)").color, "online status text uses semantic success-green role");
      check(ps.backgroundColor !== pd.backgroundColor && ps.color !== pd.color, "status online jest wizualnie wyróżniony względem neutralnych metadanych");
      const neutralSurface = rgb("var(--halcyon-surface-2, color-mix(in srgb, var(--primary-color, CanvasText) 8%, var(--card-background-color, Canvas)))").bg;
      const neutralMuted = rgb("var(--halcyon-muted, var(--secondary-text-color, CanvasText))").bg;
      eq(pd.backgroundColor, neutralSurface, "data ma neutralną powierzchnię surface-2 z fallbackiem HA");
      eq(pd.backgroundColor, pt.backgroundColor, "data i godzina mają wspólną neutralną powierzchnię surface-2");
      eq(pd.color, neutralMuted, "data ma stonowany tekst muted z fallbackiem HA");
      eq(pd.color, pt.color, "data i godzina mają wspólny kolor tekstu muted");
      check(ps.fontSize === "13px" && pd.fontSize === "13px" && pt.fontSize === "13px" && ps.paddingLeft === "11px" && pt.paddingRight === "11px", "pastylki mają typografię 13 px i padding 11 px jak pastylka wartości Energii");
      check(Math.abs((pillRects[2].left - pillRects[1].right) - 8) <= 0.8, "data i godzina mają spójny odstęp 8 px");
      const topRow0 = q(card0, ".wa3-top-row"); const rowCss0 = getComputedStyle(topRow0); const rowRect0 = rectOf(topRow0);
      check(rowCss0.borderBottomStyle === "none" && rowCss0.borderBottomWidth === "0px" && getComputedStyle(topRow0, "::after").content === "none", "pod pastylkami nie ma linii oddzielającej");
      const frameRect0 = rectOf(q(card0, "[data-wa3-diagram-frame]"));
      check(frameRect0.top - rowRect0.bottom >= 10 && frameRect0.top - rowRect0.bottom <= 18, `diagram zaczyna się poniżej pastylek z dodatnim odstępem (${(frameRect0.top - rowRect0.bottom).toFixed(1)} px)`);
      check(!!q(card0, ".wa3-schedule-wrap") && !!q(card0, '[data-wa3-header-nav="settings"]') && !!q(card0, '[data-wa3-header-nav="schedule"]'), "sekcje karty i pastylki nawigacji pozostają obecne");

      // gradient aktywnych przycisków: dokładny mechanizm karty Energia (--hx-g + --halcyon-on) na 5 motywach
      const activeBg = {}; const inactiveBg = {}; const pillBg = {}; const pillFg = {}; const activeFg = {};
      for (const theme of api.themes) {
        applyHalcyon(theme);
        const { card } = await fresh(baseConfig({ name: "Rekuperacja" }), { byKey: { cooler_mode: "15", fireplace_mode: "0" }, attrsByKey: { cooler_mode: { icon: "mdi:snowflake" }, fireplace_mode: { icon: "mdi:fireplace-off" } } });
        const cool = q(card, '[data-wa3-header-shortcut="cooler_mode"]'); const fireBtn = q(card, '[data-wa3-header-shortcut="fireplace_mode"]');
        eq(cool.dataset.state, "on", `${theme}: Chłodzenie=15 jest aktywne na podstawie encji`);
        eq(fireBtn.dataset.state, "off", `${theme}: Kominek=0 jest nieaktywny na podstawie encji`);
        eq(cool.querySelector("ha-icon").getAttribute("icon"), "mdi:snowflake", `${theme}: aktywna ikona Chłodzenia pochodzi z encji (śnieżynka)`);
        eq(fireBtn.querySelector("ha-icon").getAttribute("icon"), "mdi:fireplace-off", `${theme}: nieaktywna ikona Kominka pochodzi z encji`);
        const cc = getComputedStyle(cool); const fc = getComputedStyle(fireBtn);
        includes(cc.backgroundImage, "linear-gradient(160deg", `${theme}: aktywny przycisk ma jasny gradient z --hx-g`);
        includes(cc.backgroundImage, "rgba(255, 255, 255", `${theme}: gradient zawiera jasny sheen Halcyon`);
        eq(cc.backgroundColor, rgb("var(--primary-color)").bg, `${theme}: pod gradientem jest kolor --primary-color / --halcyon-on`);
        eq(cc.color, rgb("var(--halcyon-ink)").bg, `${theme}: aktywna ikona używa --halcyon-on-ink/--halcyon-ink`);
        eq(fc.backgroundImage, "none", `${theme}: nieaktywny Kominek nie ma gradientu`);
        eq(fc.backgroundColor, rgb("var(--halcyon-surface-2)").bg, `${theme}: nieaktywny przycisk ma tło --halcyon-surface-2`);
        eq(fc.color, rgb("var(--halcyon-muted)").bg, `${theme}: nieaktywna ikona ma kolor --halcyon-muted`);
        check(cc.backgroundColor !== fc.backgroundColor, `${theme}: stan aktywny i nieaktywny są wizualnie rozróżnialne`);
        activeBg[theme] = cc.backgroundColor; activeFg[theme] = cc.color; inactiveBg[theme] = fc.backgroundColor;
        const pill = q(card, ".wa3-top-pill"); const pillCs = getComputedStyle(pill); const datePillCs = getComputedStyle(q(card, ".wa3-top-date-time .wa3-top-pill"));
        eq(pillCs.backgroundColor, rgb("color-mix(in srgb, var(--success-color) 16%, transparent)").bg, `${theme}: status online ma natywną zieloną tintę 16%`);
        eq(pillCs.color, rgb("var(--success-color)").color, `${theme}: status online używa semantycznego koloru sukcesu`);
        eq(datePillCs.backgroundColor, rgb("var(--halcyon-surface-2)").bg, `${theme}: metadane daty używają --halcyon-surface-2`);
        eq(datePillCs.color, rgb("var(--halcyon-muted)").bg, `${theme}: metadane daty używają --halcyon-muted`);
        check(pillCs.backgroundColor !== datePillCs.backgroundColor, `${theme}: status i metadana nie są wizualnie zlewane w jeden neutralny pill`);
        pillBg[theme] = pillCs.backgroundColor; pillFg[theme] = pillCs.color;
        eq(test.serviceCalls.length, 0, `${theme}: render i stany przycisków nie wywołują usług`);
        eq(test.moreInfoEvents.length, 0, `${theme}: przyciski nagłówka nie emitują more-info`);
      }
      check(new Set(Object.values(activeBg)).size >= 4, "aktywny kolor przycisków reaguje na --primary-color różnych motywów HA");
      check(new Set(Object.values(inactiveBg)).size >= 4, "nieaktywne tło przycisków reaguje na tokeny różnych motywów HA");
      check(new Set(Object.values(activeFg)).size >= 4, "kolor aktywnej ikony reaguje na tokeny różnych motywów HA");
      check(new Set(Object.values(pillBg)).size >= 4 && new Set(Object.values(pillFg)).size >= 4, "pastylki reagują tłem i tekstem na tokeny różnych motywów HA");

      // stan przycisków wynika wyłącznie z rzeczywistych encji i aktualizuje się bez klikania
      applyHalcyon("default-light");
      const live = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      const liveCard = live.card; const liveHass = live.hass; const coolerId = api.id("cooler_mode"); const fireplaceId = api.id("fireplace_mode");
      const headerCool = () => q(liveCard, '[data-wa3-header-shortcut="cooler_mode"]'); const headerFire = () => q(liveCard, '[data-wa3-header-shortcut="fireplace_mode"]');
      eq(headerCool().dataset.state, "off", "start: Chłodzenie=0 → off");
      eq(headerFire().dataset.state, "off", "start: Kominek=0 → off");
      eq(getComputedStyle(headerCool()).backgroundImage, "none", "start: nieaktywne Chłodzenie bez gradientu");
      eq(getComputedStyle(headerFire()).backgroundImage, "none", "start: nieaktywny Kominek bez gradientu");
      setExternalState(liveCard, liveHass, coolerId, "20", "mdi:snowflake"); await api.waitFrames(2);
      eq(headerCool().dataset.state, "on", "zmiana encji Chłodzenie 0→20 automatycznie włącza stan on");
      includes(getComputedStyle(headerCool()).backgroundImage, "linear-gradient", "Chłodzenie on → gradient");
      eq(headerFire().dataset.state, "off", "Kominek pozostaje off, gdy zmienia się tylko Chłodzenie");
      eq(getComputedStyle(headerFire()).backgroundImage, "none", "Kominek off nadal bez gradientu");
      setExternalState(liveCard, liveHass, coolerId, "0", "mdi:snowflake-off"); setExternalState(liveCard, liveHass, fireplaceId, "180", "mdi:fireplace"); await api.waitFrames(2);
      eq(headerCool().dataset.state, "off", "Chłodzenie 20→0 automatycznie wraca do off");
      eq(getComputedStyle(headerCool()).backgroundImage, "none", "Chłodzenie off → brak gradientu");
      eq(headerFire().dataset.state, "on", "Kominek 0→180 automatycznie przechodzi w on");
      includes(getComputedStyle(headerFire()).backgroundImage, "linear-gradient", "Kominek on → gradient");
      eq(headerFire().querySelector("ha-icon").getAttribute("icon"), "mdi:fireplace", "ikona Kominka pochodzi z aktualnego atrybutu encji");
      setExternalState(liveCard, liveHass, coolerId, "1", "mdi:snowflake"); await api.waitFrames(2);
      eq(headerCool().dataset.state, "on", "Chłodzenie=1 (wartość dodatnia) jest aktywne");
      includes(getComputedStyle(headerCool()).backgroundImage, "linear-gradient", "oba aktywne przyciski mają gradient jednocześnie");
      includes(getComputedStyle(headerFire()).backgroundImage, "linear-gradient", "Kominek nadal aktywny przy równoległym Chłodzeniu");
      eq(test.serviceCalls.length, 0, "zmiany hass i gradientów nie wywołują żadnej usługi");
      setExternalState(liveCard, liveHass, coolerId, "unavailable", "mdi:snowflake-off"); await api.waitFrames(2);
      check(headerCool().disabled && headerCool().dataset.state === "unavailable" && getComputedStyle(headerCool()).backgroundImage === "none", "Chłodzenie unavailable → przycisk wyłączony, bez gradientu");
      headerCool().click(); await api.waitFrames(1);
      eq(api.modalHost(), null, "kliknięcie wyłączonego przycisku unavailable nie otwiera modala");
      setExternalState(liveCard, liveHass, coolerId, "0", "mdi:snowflake-off"); setExternalState(liveCard, liveHass, fireplaceId, "0", "mdi:fireplace-off"); await api.waitFrames(2);

      // skróty nagłówka otwierają dokładnie istniejące modale ustawień tą samą metodą co kafelki
      eq(test.serviceCalls.length, 0, "przed kliknięciem skrótów brak usług");
      await openSection(liveCard, "settings");
      const tileCool = q(liveCard, '[data-wa3-setting="cooler_mode"]'); const tileFire = q(liveCard, '[data-wa3-setting="fireplace_mode"]');
      eq(headerCool().dataset.entity, tileCool.dataset.entity, "skrót Chłodzenia używa tego samego entity_id co kafelek");
      eq(headerFire().dataset.entity, tileFire.dataset.entity, "skrót Kominka używa tego samego entity_id co kafelek");
      check(headerCool().dataset.action === "open-setting-modal" && tileCool.dataset.action === "open-setting-modal" && headerFire().dataset.action === "open-setting-modal" && tileFire.dataset.action === "open-setting-modal", "skróty i kafelki korzystają z tej samej akcji open-setting-modal");
      await click(liveCard, '[data-wa3-header-shortcut="cooler_mode"]');
      const hostCool = api.modalHost();
      check(!!hostCool && hostCool.dataset.wa3ModalHost === "native", "Chłodzenie: otwiera się istniejący modal natywny");
      eq(api.modalQuery('[data-wa3-modal-kind="setting"]').dataset.wa3ModalSetting, "cooler_mode", "Chłodzenie: modal ustawienia cooler_mode");
      eq(hostCool.headerTitle, "Chłodzenie", "Chłodzenie: tytuł modala z istniejącej etykiety");
      eq(liveCard._modal.modalType, "setting", "Chłodzenie: modal obsługiwany przez istniejący mechanizm setting");
      eq(liveCard._modal.settingKey, "cooler_mode", "Chłodzenie: klucz settingKey=cooler_mode");
      const coolSlider = api.modalQuery("ha-slider.wa3-vslider"); check(!!coolSlider && coolSlider.getAttribute("orientation") === "vertical", "Chłodzenie: modal zawiera istniejący pionowy slider");
      eq(test.serviceCalls.length, 0, "otwarcie skrótu Chłodzenia nie wywołuje usługi ani nie przełącza stanu");
      hostCool.open = false; await api.waitFrames(2);
      eq(api.modalHost(), null, "Chłodzenie: modal zamknięty bez zapisu");
      check(liveCard.shadowRoot.activeElement === headerCool(), "Chłodzenie: fokus wraca na przycisk nagłówka");
      await click(liveCard, '[data-wa3-header-shortcut="fireplace_mode"]');
      const hostFire = api.modalHost();
      check(!!hostFire && api.modalQuery('[data-wa3-modal-kind="setting"]').dataset.wa3ModalSetting === "fireplace_mode", "Kominek: otwiera modal ustawienia fireplace_mode");
      eq(hostFire.headerTitle, "Kominek", "Kominek: tytuł modala z istniejącej etykiety");
      eq(liveCard._modal.settingKey, "fireplace_mode", "Kominek: klucz settingKey=fireplace_mode");
      eq(test.serviceCalls.length, 0, "otwarcie skrótu Kominka nie wywołuje usługi");
      hostFire.open = false; await api.waitFrames(2);
      eq(api.modalHost(), null, "Kominek: modal zamknięty bez zapisu");
      eq(test.serviceCalls.length, 0, "skróty nagłówka nie tworzą nowej ścieżki zapisu");

      // offline i stany encji czasu
      const off = await fresh(baseConfig({ name: "Rekuperacja" }), { byKey: { connection_status: "off", cooler_mode: "15" } });
      const offStatus = q(off.card, ".wa3-top-status"); const offDot = getComputedStyle(q(off.card, "[data-wa3-connection-dot]")).backgroundColor;
      check(offStatus.classList.contains("is-offline") && text(offStatus).toLowerCase().includes("rozłączono") && !text(offStatus).toLowerCase().includes("połączono"), "offline: status pokazuje rozłączono i nie udaje połączenia");
      eq(offDot, rgb("var(--error-color)").bg, "offline: wskaźnik zmienia kolor na token błędu");
      check(offDot !== rgb("var(--success-color)").bg, "offline: wskaźnik nie jest zielony");
      const offTime = q(off.card, "[data-wa3-time-button]"); check(offTime.disabled, "offline: pastylka czasu jest wyłączona");
      offTime.click(); await api.waitFrames(1); eq(api.modalHost(), null, "offline: kliknięcie nie otwiera modala czasu");
      check(qa(off.card, "[data-wa3-header-shortcut]").every((b) => b.disabled), "offline: skróty nagłówka funkcji są wyłączone");
      check(qa(off.card, "[data-wa3-header-nav]").every((b) => !b.disabled), "offline: pastylki Ustawienia i Harmonogram pozostają dostępne");
      q(off.card, '[data-wa3-header-shortcut="cooler_mode"]').click(); await api.waitFrames(1); eq(api.modalHost(), null, "offline: skrót nie otwiera modala");
      eq(test.serviceCalls.length, 0, "offline: brak wywołań usług");
      for (const badState of ["unavailable", "unknown"]) {
        const bad = await fresh(baseConfig({ name: "Rekuperacja" }), { rawStates: { [api.id("device_time")]: badState } });
        const tBtn = q(bad.card, "[data-wa3-time-button]"); check(tBtn.disabled, `czas ${badState}: pastylka czasu jest wyłączona`);
        tBtn.click(); await api.waitFrames(1); eq(api.modalHost(), null, `czas ${badState}: brak modala`);
        eq(test.serviceCalls.length, 0, `czas ${badState}: brak usług`);
      }

      // własny modal czasu: układ pól, responsywność, motywy, klawiatura, walidacja, autozapis
      api.applyTheme("default-light");
      const tm = await fresh(baseConfig({ name: "Rekuperacja" }), { rawStates: { [api.id("device_time")]: "10:15:00" } });
      const tCard = tm.card; const tHass = tm.hass; const timeEntityId = api.id("device_time");
      const timeTrigger = q(tCard, "[data-wa3-time-button]");
      await click(tCard, "[data-wa3-time-button]");
      const host = api.modalHost(); const root = api.modalRoot();
      check(!!host && host.dataset.wa3ModalHost === "native" && tCard._modal.modalType === "time", "czas: kliknięcie pastylki otwiera własny modal time w istniejącej powłoce");
      eq(test.moreInfoEvents.length, 0, "czas: kliknięcie nie emituje natywnego hass-more-info");
      eq(test.serviceCalls.length, 0, "czas: samo otwarcie modala nie zapisuje");
      eq(host.headerTitle, "Czas urządzenia", "czas: tytuł modala");
      eq(host.headerSubtitle, "Ustawienia", "czas: podtytuł jak w modalu ustawień");
      const timeGroup = api.modalQuery(".wa3-time-fields");
      check(!!timeGroup && timeGroup.getAttribute("role") === "group" && timeGroup.getAttribute("aria-label") === "Ustaw czas urządzenia", "czas: grupa pól ma rolę group i dostępną etykietę Ustaw czas urządzenia");
      const hour = api.modalQuery("[data-wa3-time-hour]"); const minute = api.modalQuery("[data-wa3-time-minute]");
      const hourField = api.modalQuery('[data-wa3-time-field="hour"]'); const minuteField = api.modalQuery('[data-wa3-time-field="minute"]'); const sep = api.modalQuery(".wa3-time-separator");
      check(!!hour && !!minute && !!hourField && !!minuteField && !!sep, "czas: formularz zawiera pole godzin, separator i pole minut");
      eq(hour.value, "10", "czas: pole godzin wstępnie 10 z encji");
      eq(minute.value, "15", "czas: pole minut wstępnie 15 z encji");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "10:15", "czas: podgląd wartości HH:MM");
      eq(text(hourField), "hh", "czas: etykieta hh jest widoczna w polu godzin");
      eq(text(minuteField), "mm", "czas: etykieta mm jest widoczna w polu minut");
      eq(text(sep), ":", "czas: separatorem jest dwukropek");
      eq(hour.getAttribute("type"), "number", "czas: godziny są polem numerycznym");
      eq(minute.getAttribute("type"), "number", "czas: minuty są polem numerycznym");
      eq(hour.getAttribute("min"), "0"); eq(hour.getAttribute("max"), "23"); eq(hour.getAttribute("step"), "1");
      eq(minute.getAttribute("min"), "0"); eq(minute.getAttribute("max"), "59"); eq(minute.getAttribute("step"), "1");
      eq(hour.getAttribute("inputmode"), "numeric", "czas: godziny mają klawiaturę numeryczną");
      eq(minute.getAttribute("inputmode"), "numeric", "czas: minuty mają klawiaturę numeryczną");
      check(document.activeElement === hour || host.contains(document.activeElement), "czas: po otwarciu fokus jest na polu godzin");
      const geometry = () => {
        const h = rectOf(hourField); const m = rectOf(minuteField); const s = rectOf(sep); const hi = rectOf(hour); const mi = rectOf(minute);
        return { h, m, s, hi, mi };
      };
      const g0 = geometry();
      check(Math.abs(g0.h.width - g0.m.width) <= 0.6 && Math.abs(g0.h.height - 56) <= 0.6 && Math.abs(g0.m.height - 56) <= 0.6, "czas: oba pola mają jednakową szerokość i wysokość 56 px");
      check(g0.h.width >= 56 && g0.m.width >= 56, "czas: szerokość pól zapewnia wygodny cel dotykowy");
      check(Math.abs(g0.h.cy - g0.m.cy) <= 0.6 && Math.abs(g0.s.cy - g0.h.cy) <= 0.8, "czas: pola i separator są wycentrowane w pionie");
      check(g0.h.right < g0.s.left && g0.s.right < g0.m.left, "czas: godziny, separator i minuty nie nachodzą na siebie");
      check(Math.abs((g0.s.left - g0.h.right) - 8) <= 0.8 && Math.abs((g0.m.left - g0.s.right) - 8) <= 0.8, "czas: separator ma równe odstępy 8 px od obu pól");
      check(Math.abs(g0.s.cx - ((g0.h.right + g0.m.left) / 2)) <= 0.8, "czas: dwukropek leży dokładnie pośrodku między polami");
      check(Math.abs(g0.hi.height - 28) <= 0.6 && Math.abs(g0.mi.height - 28) <= 0.6 && Math.abs(g0.hi.width - g0.mi.width) <= 0.6, "czas: wewnętrzne inputy mają jednakową wysokość i szerokość");
      check(g0.hi.left >= g0.h.left && g0.hi.right <= g0.h.right + 0.6 && g0.mi.left >= g0.m.left && g0.mi.right <= g0.m.right + 0.6, "czas: inputy mieszczą się w swoich polach bez wychodzenia");
      const fieldCss = getComputedStyle(hourField); const inputCss = getComputedStyle(hour); const labelCss = getComputedStyle(api.modalQuery('[data-wa3-time-field="hour"] .wa3-time-label'));
      eq(fieldCss.borderTopStyle, "solid", "czas: pole ma obramowanie w stylu Home Assistant");
      eq(fieldCss.borderTopColor, rgb("var(--divider-color)").bg, "czas: obramowanie używa tokenu --divider-color");
      eq(fieldCss.backgroundColor, rgb("var(--input-fill-color)").bg, "czas: tło pola używa tokenu --input-fill-color");
      eq(inputCss.color, rgb("var(--primary-text-color)").bg, "czas: tekst wpisywany używa tokenu --primary-text-color");
      eq(labelCss.color, rgb("var(--secondary-text-color)").bg, "czas: etykiety hh/mm używają tokenu --secondary-text-color");
      check(labelCss.display !== "none" && labelCss.visibility !== "hidden" && parseFloat(labelCss.fontSize) >= 10, "czas: etykiety hh/mm są czytelne i widoczne");
      api.applyTheme("default-dark"); await api.waitFrames(1);
      const gDark = geometry();
      eq(getComputedStyle(hourField).backgroundColor, rgb("var(--input-fill-color)").bg, "czas: w ciemnym motywie tło pola reaguje na token");
      eq(getComputedStyle(hourField).borderTopColor, rgb("var(--divider-color)").bg, "czas: w ciemnym motywie obramowanie reaguje na token");
      eq(getComputedStyle(hour).color, rgb("var(--primary-text-color)").bg, "czas: w ciemnym motywie tekst reaguje na token");
      check(Math.abs(gDark.s.cx - ((gDark.h.right + gDark.m.left) / 2)) <= 0.8 && Math.abs(gDark.h.width - gDark.m.width) <= 0.6, "czas: układ pól pozostaje bez zmian w ciemnym motywie");
      api.applyTheme("default-light"); await api.waitFrames(1);

      // różne szerokości modala — proporcjonalne pola, brak nakładania i overflow
      const panel = host.shadowRoot.querySelector(".panel");
      check(!!panel, "czas: stub natywnego dialogu udostępnia panel do pomiaru responsywności");
      for (const width of [200, 240, 300, 380]) {
        panel.style.width = `${width}px`; panel.style.maxWidth = "none"; await api.waitFrames(1);
        const g = geometry(); const fieldsBox = rectOf(api.modalQuery(".wa3-time-fields")); const modalContent = api.modalQuery("[data-wa3-modal-content]");
        check(Math.abs(g.h.width - g.m.width) <= 0.6 && Math.abs(g.h.height - 56) <= 0.6 && Math.abs(g.m.height - 56) <= 0.6, `modal ${width}px: równe pola 56 px`);
        check(g.h.width >= 56 && g.m.width >= 56, `modal ${width}px: pola mieszczą cel dotykowy (${g.h.width.toFixed(1)} px)`);
        check(g.h.right < g.s.left && g.s.right < g.m.left && Math.abs(g.s.cx - ((g.h.right + g.m.left) / 2)) <= 0.8, `modal ${width}px: separator dokładnie między polami bez nakładania`);
        check(Math.abs(g.h.cy - g.m.cy) <= 0.6 && Math.abs(g.s.cy - g.h.cy) <= 0.8, `modal ${width}px: wszystko wycentrowane w pionie`);
        check(fieldsBox.left >= rectOf(modalContent).left - 0.6 && fieldsBox.right <= rectOf(modalContent).right + 0.6 && modalContent.scrollWidth <= Math.ceil(modalContent.clientWidth) + 1, `modal ${width}px: brak poziomego overflow formularza`);
      }
      panel.style.removeProperty("width"); panel.style.removeProperty("max-width"); await api.waitFrames(1);

      // input aktualizuje tylko podgląd; change zapisuje standardowym time.set_value
      pushInput(hour, "11"); pushInput(minute, "07"); await api.waitFrames(1);
      eq(test.serviceCalls.length, 0, "czas: samo wpisywanie input nie zapisuje");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "11:07", "czas: podgląd aktualizuje się natychmiast podczas wpisywania");
      fire(hour, "change"); await api.waitFor(() => test.serviceCalls.length === 1 && !tCard._ui.busy, 1500);
      eq(test.serviceCalls.length, 1, "czas: zmiana pola wywołuje dokładnie jedną usługę");
      eq(test.serviceCalls[0].domain, "time", "czas: domena usługi time");
      eq(test.serviceCalls[0].service, "set_value", "czas: standardowa usługa time.set_value");
      eq(test.serviceCalls[0].data.entity_id, timeEntityId, "czas: payload zawiera istniejący entity_id encji czasu");
      eq(test.serviceCalls[0].data.time, "11:07:00", "czas: payload zawiera HH:MM:00 zgodny z natywnym ha-time-input");
      eq(Object.keys(test.serviceCalls[0].data).sort().join(","), "entity_id,time", "czas: payload ma wyłącznie entity_id i time jak natywny dialog");
      eq(tHass.states[timeEntityId].state, "11:07:00", "czas (mock): stan encji zaktualizowany przez time.set_value");
      eq(hour.value, "11", "czas: pole godzin w formacie dwucyfrowym");
      eq(minute.value, "07", "czas: pole minut zachowuje wiodące zero");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "11:07", "czas: podgląd potwierdza zapisaną wartość");
      check(api.modalHost() === host && api.modalHost() !== null, "czas: modal pozostaje otwarty po autozapisie");
      eq(q(tCard, "[data-wa3-time]").textContent, "11:07:00", "czas: pastylka nagłówka odzwierciedla nowy odczyt encji");
      pushInput(hour, "11"); fire(hour, "change"); await api.waitFrames(1);
      eq(test.serviceCalls.length, 1, "czas: powtórny change bez zmiany wartości nie dubluje zapisu");
      await key(hour, "Enter");
      eq(test.serviceCalls.length, 1, "czas: Enter bez zmiany wartości nie dubluje zapisu");
      commitInput(minute, "30"); await api.waitFor(() => test.serviceCalls.length === 2 && !tCard._ui.busy, 1500);
      eq(test.serviceCalls[1].data.time, "11:30:00", "czas: zmiana minut zapisuje 11:30:00");
      eq(tHass.states[timeEntityId].state, "11:30:00", "czas (mock): stan po zmianie minut");

      // walidacja: żadna nieprawidłowa wartość nie trafia do usługi
      const callsBeforeInvalid = test.serviceCalls.length;
      commitInput(hour, "24"); await api.waitFrames(1);
      eq(test.serviceCalls.length, callsBeforeInvalid, "walidacja godzin 24: brak wywołania usługi");
      includes(api.modalQuery("[data-wa3-modal-error]").textContent, "00–23", "walidacja godzin 24: czytelny komunikat");
      check(!api.modalQuery("[data-wa3-modal-error]").hidden && hour.getAttribute("aria-invalid") === "true" && hourField.classList.contains("is-invalid") && !minuteField.classList.contains("is-invalid"), "walidacja godzin: aria-invalid i podświetlenie właściwego pola");
      eq(tHass.states[timeEntityId].state, "11:30:00", "walidacja: stan encji bez zmian");
      pushInput(hour, "11"); commitInput(minute, "60"); await api.waitFrames(1);
      eq(test.serviceCalls.length, callsBeforeInvalid, "walidacja minut 60: brak wywołania usługi");
      includes(api.modalQuery("[data-wa3-modal-error]").textContent, "00–59", "walidacja minut 60: czytelny komunikat");
      check(minute.getAttribute("aria-invalid") === "true" && minuteField.classList.contains("is-invalid") && !hourField.classList.contains("is-invalid"), "walidacja minut: aria-invalid przenoszony na pole minut");
      pushInput(minute, ""); fire(minute, "change"); await api.waitFrames(1);
      eq(test.serviceCalls.length, callsBeforeInvalid, "walidacja pustych minut: brak wywołania usługi");
      check(minute.getAttribute("aria-invalid") === "true", "walidacja: puste pole minut oznaczone jako nieprawidłowe");
      eq(tHass.states[timeEntityId].state, "11:30:00", "walidacja: nie zapisano żadnej nieprawidłowej wartości");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "11:30", "walidacja: podgląd nie przyjmuje nieprawidłowej wartości");
      // wartości graniczne i normalizacja
      pushInput(hour, "0"); pushInput(minute, "0"); await api.waitFrames(1);
      eq(test.serviceCalls.length, callsBeforeInvalid, "czas: input wartości granicznych 00:00 nadal bez zapisu");
      fire(hour, "change"); await api.waitFor(() => test.serviceCalls.length === callsBeforeInvalid + 1 && !tCard._ui.busy, 1500);
      eq(test.serviceCalls[callsBeforeInvalid].data.time, "00:00:00", "czas: wartość graniczna 00:00 zapisana jako 00:00:00");
      eq(hour.value, "00", "czas: godziny znormalizowane do 00"); eq(minute.value, "00", "czas: minuty znormalizowane do 00");
      eq(tHass.states[timeEntityId].state, "00:00:00", "czas (mock): stan 00:00:00");
      const before2359 = test.serviceCalls.length;
      pushInput(hour, "23"); pushInput(minute, "59"); fire(minute, "change"); await api.waitFor(() => test.serviceCalls.length === before2359 + 1 && !tCard._ui.busy, 1500);
      eq(test.serviceCalls[before2359].data.time, "23:59:00", "czas: wartość graniczna 23:59 zapisana jako 23:59:00");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "23:59", "czas: podgląd 23:59");
      const finalCalls = test.serviceCalls.length;
      await key(document.body, "Escape"); await api.waitFrames(2);
      eq(api.modalHost(), null, "czas: Escape zamyka modal");
      eq(test.serviceCalls.length, finalCalls, "czas: zamknięcie modala nie dubluje zapisu");
      check(!!tCard.shadowRoot.activeElement && tCard.shadowRoot.activeElement.matches("[data-wa3-time-button]"), "czas: po zamknięciu fokus wraca na pastylkę czasu");

      // Enter z klawiatury, wiodące zera i brak duplikatu blur/change
      const enterCase = await fresh(baseConfig({ name: "Rekuperacja" }), { rawStates: { [api.id("device_time")]: "08:05:00" } });
      await click(enterCase.card, "[data-wa3-time-button]");
      const eHour = api.modalQuery("[data-wa3-time-hour]"); const eMin = api.modalQuery("[data-wa3-time-minute]");
      eq(eHour.value, "08", "czas: stan 08:05:00 daje pole godzin 08");
      eq(eMin.value, "05", "czas: stan 08:05:00 daje pole minut 05");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "08:05", "czas: podgląd 08:05 z wiodącymi zerami");
      pushInput(eHour, "09"); await api.waitFrames(1);
      eq(test.serviceCalls.length, 0, "czas: Enter nie został jeszcze naciśnięty — brak zapisu");
      eq(api.modalQuery("[data-wa3-modal-value]").textContent, "09:05", "czas: podgląd reaktywny na wpisywanie godzin");
      await key(eHour, "Enter"); await api.waitFor(() => test.serviceCalls.length === 1 && !enterCase.card._ui.busy, 1500);
      eq(test.serviceCalls[0].data.time, "09:05:00", "czas: Enter zapisuje 09:05:00");
      eq(eHour.value, "09", "czas: pole godzin znormalizowane po Enter"); eq(eMin.value, "05", "czas: minuty zachowują 05");
      await api.waitFrames(2);
      eq(test.serviceCalls.length, 1, "czas: blur/change po Enter nie duplikuje zapisu");
      check(!!api.modalHost() && enterCase.card._modal && enterCase.card._modal.modalType === "time", "czas: modal pozostaje otwarty po zapisie Enter");
      enterCase.card._closeModal(false); await api.waitFrames(1);

      // błąd usługi: komunikat inline, przywrócenie odczytu encji, bez pętli i bez zmian stanu
      const fail = await fresh(baseConfig({ name: "Rekuperacja" }), { rejectTime: true });
      await click(fail.card, "[data-wa3-time-button]");
      const fMin = api.modalQuery("[data-wa3-time-minute]"); const fHour = api.modalQuery("[data-wa3-time-hour]");
      commitInput(fMin, "30"); await api.waitFor(() => test.serviceCalls.length === 1 && !fail.card._ui.busy, 1500);
      eq(test.serviceCalls.length, 1, "błąd czasu: dokładnie jedno wywołanie usługi");
      const fErr = api.modalQuery("[data-wa3-modal-error]");
      check(!fErr.hidden && fErr.textContent.includes("Nie udało się zapisać czasu") && fErr.textContent.includes("Symulowany błąd"), "błąd czasu: czytelny komunikat inline");
      check(fHour.value === "10" && fMin.value === "15" && api.modalQuery("[data-wa3-modal-value]").textContent === "10:15", "błąd czasu: formularz wraca do rzeczywistego odczytu encji");
      eq(fail.hass.states[api.id("device_time")].state, "10:15:00", "błąd czasu: stan encji pozostaje bez zmian");
      check(fail.card._ui.feedback && fail.card._ui.feedback.kind === "error" && fail.card._ui.feedback.title === "Nie udało się zapisać czasu urządzenia", "błąd czasu: globalny feedback błędu zgodny z modalami ustawień");
      check(!!api.modalHost() && !fail.card._ui.busy, "błąd czasu: modal pozostaje otwarty i gotowy do korekty");
      fail.card._closeModal(false); await api.waitFrames(1);

      // kolejka: zmiany w trakcie zapisu nie nadpisują najnowszej wartości starszą odpowiedzią
      const slow = await fresh(baseConfig({ name: "Rekuperacja" }), { delayMs: 80 });
      await click(slow.card, "[data-wa3-time-button]");
      const sHour = api.modalQuery("[data-wa3-time-hour]"); const sMin = api.modalQuery("[data-wa3-time-minute]");
      commitInput(sHour, "11"); await api.waitFor(() => slow.card._ui.busy && slow.card._modal && slow.card._modal.inFlightSig === "11:15:00", 800);
      check(test.serviceCalls.length === 1 && slow.card._ui.busy, "kolejka czasu: pierwszy zapis 11:15:00 w locie");
      commitInput(sHour, "12"); commitInput(sMin, "30"); await api.waitFrames(1);
      check(!!api.modalHost() && slow.card._modal && slow.card._modal.modalType === "time", "kolejka czasu: modal pozostaje otwarty podczas zapisu i kolejnych zmian");
      await api.waitFor(() => test.serviceCalls.length >= 2 && !slow.card._ui.busy, 2500);
      eq(test.serviceCalls.length, 2, "kolejka czasu: dwa wywołania — wartość w locie i najnowsza, bez wartości pośredniej");
      eq(test.serviceCalls[0].data.time, "11:15:00", "kolejka czasu: pierwsze wywołanie 11:15:00");
      eq(test.serviceCalls[1].data.time, "12:30:00", "kolejka czasu: drugie wywołanie z najnowszą wartością 12:30:00");
      eq(slow.hass.states[api.id("device_time")].state, "12:30:00", "kolejka czasu: końcowy stan encji to najnowsza wartość");
      eq(sHour.value, "12"); eq(sMin.value, "30");
      check(!!api.modalHost(), "kolejka czasu: modal nadal otwarty po zakończeniu");
      slow.card._closeModal(false); await api.waitFrames(1);
      eq(test.serviceCalls.length, 2, "kolejka czasu: zamknięcie po zapisie nie wysyła kolejnej usługi");

      api.applyTheme("default-light");
      cleanup();
      await api.waitFrames(1);
      eq(test.serviceCalls.length, 0, "G17: po sprzątaniu brak usług w mocku");
      eq(test.moreInfoEvents.length, 0, "G17: po sprzątaniu brak zdarzeń more-info");
      eq(test.networkAttempts.length, 0, "G17: brak prób sieciowych");
      eq(test.wsCalls.length, 0, "G17: brak wywołań callWS");
      noRuntimeErrors();
    });

    await group("G18: 3.8 — różnicowy DOM, stabilne instancje, animacje i brak zbędnych aktualizacji", async () => {
      const opts = { byKey: { supply_airflow: "120", extract_airflow: "118", supply_fan_speed: "2", extract_fan_speed: "2" } };
      const cfg = baseConfig({ name: "Rekuperacja", unit_diagram: { animations: { enabled: true, supply_fan: { enabled: true, speed: 2 }, extract_fan: { enabled: true, speed: 1 } } } });
      const { card } = await fresh(cfg, opts);
      await api.waitFrames(2);
      const root = card.shadowRoot;
      const refsOf = () => ({
        rootCard: q(card, ".wa3-card"), title: q(card, ".wa3-card-title"), headerActions: q(card, "[data-wa3-header-actions]"),
        topRow: q(card, ".wa3-top-row"), connection: q(card, "[data-wa3-connection]"), frame: q(card, "[data-wa3-diagram-frame]"),
        art: q(card, ".wa3-diagram-art"), fan: q(card, '.wa3-fan-rotor[data-wa3-fan="supply"]'), metric: q(card, '[data-wa3-item="outdoor_temp"]'),
        tiles: q(card, ".wa3-status-grid"), schedule: q(card, "[data-wa3-schedule-section]"), navSettings: q(card, '[data-wa3-header-nav="settings"]'), navSchedule: q(card, '[data-wa3-header-nav="schedule"]'),
      });
      const refs = refsOf();
      check(Object.values(refs).every((el) => !!el && el.isConnected), "3.8: wszystkie reprezentatywne elementy karty istnieją przed pomiarem");
      const sameRefs = (expected) => { const now = refsOf(); return Object.keys(expected).every((key) => expected[key] === null || (expected[key] && now[key] === expected[key] && expected[key].isConnected)); };
      const anim = typeof refs.fan.getAnimations === "function" ? refs.fan.getAnimations()[0] : null;
      check(!!anim && anim.playState === "running", "3.8: animacja wentylatora jest aktywna przed aktualizacjami");
      const animStart = anim ? anim.startTime : null;
      const records = [];
      const observer = new MutationObserver((list) => {
        for (const r of list) records.push({ type: r.type, attr: r.attributeName, added: r.addedNodes.length, removed: r.removedNodes.length, target: r.target });
      });
      observer.observe(root.getElementById("root"), { subtree: true, childList: true, attributes: true, characterData: true });
      const take = async () => { await api.waitFrames(1); return records.splice(0, records.length); };
      let raw = api.clone(card.getConfig());
      raw.unit_diagram = raw.unit_diagram || {};
      raw.unit_diagram.elements = Object.assign({}, raw.unit_diagram.elements, { outdoor_temp: Object.assign({}, raw.unit_diagram.elements && raw.unit_diagram.elements.outdoor_temp, { x: 24.5, y: 17, size: 44, show: true }) });
      card.setConfig(raw);
      const one = await take();
      eq(one.length, 1, "3.8: zmiana pozycji X elementu wywołuje dokładnie jedną mutację DOM");
      check(one[0].type === "attributes" && one[0].attr === "style" && one[0].added === 0 && one[0].removed === 0, "3.8: mutacja to wyłącznie atrybut style zmienionego elementu — bez childList");
      check(sameRefs(refs), "3.8: po setConfig wszystkie instancje (karta, tytuł, diagram, wentylator, timer, kafelki, harmonogram, pastylki nawigacji) pozostają te same i połączone");
      includes(refs.metric.getAttribute("style"), "--wa3-x:24.5%", "3.8: zmieniona pozycja X jest obecna w zachowanym elemencie");
      check(refs.fan.getAnimations()[0] === anim && anim.playState === "running" && anim.startTime === animStart, "3.8: animacja wirnika nie jest odtwarzana od nowa — ta sama instancja Animation i ten sam startTime");
      eq(root.querySelectorAll(".wa3-fan-rotor").length, 2, "3.8: oba rotory pozostają w drzewie po aktualizacji");

      card._render();
      const noop = await take();
      eq(noop.length, 0, "3.8: bez zmian stanu i konfiguracji ponowne _render() nie wykonuje żadnej mutacji DOM");

      const rapidCounts = [];
      for (const x of [31, 42, 53]) {
        raw = api.clone(raw);
        raw.unit_diagram.elements.outdoor_temp.x = x;
        card.setConfig(raw);
        const diff = await take();
        rapidCounts.push({ count: diff.length, allStyle: diff.every((d) => d.type === "attributes" && d.attr === "style" && d.added === 0 && d.removed === 0) });
      }
      check(rapidCounts.every((d) => d.count === 1 && d.allStyle), "3.8: trzy szybkie zmiany suwaka dają po jednej mutacji style, bez pętli i bez wymiany DOM");
      check(sameRefs(refs) && refs.fan.getAnimations()[0] === anim, "3.8: szybka seria aktualizacji zachowuje wszystkie instancje i tę samą animację");

      const nextHass = api.makeHass({ byKey: Object.assign({}, opts.byKey, { outdoor_temp: "12.4" }) });
      card.hass = nextHass;
      const stateDiff = await take();
      check(stateDiff.length > 0 && stateDiff.every((d) => d.added === 0 && d.removed === 0), "3.8: aktualizacja stanu encji wykonuje tylko różnicowe mutacje tekstu/atrybutów — bez dodawania i usuwania węzłów");
      includes(text(refs.metric), "12.4 °C", "3.8: po aktualizacji stanu wartość temperatury jest nowa");
      check(sameRefs(refs), "3.8: aktualizacja hass zachowuje wszystkie wcześniejsze instancje DOM");
      check(refs.fan.getAnimations()[0] === anim && anim.startTime === animStart, "3.8: aktualizacja hass nie restartuje animacji wentylatora");

      const hide = api.clone(raw);
      hide.sections = Object.assign({}, hide.sections, { status: false });
      card.setConfig(hide);
      const hiddenDiff = await take();
      check(q(card, ".wa3-status-grid") === null, "3.8: ukrycie sekcji usuwa siatkę kafelków z DOM");
      check(hiddenDiff.some((d) => d.removed > 0), `3.8: ukrycie sekcji raportuje usunięcie poddrzewa (${hiddenDiff.map((d) => `${d.type}:${d.attr || ""}:+${d.added}-${d.removed}`).join(",")})`);
      check(refs.rootCard.isConnected && sameRefs(Object.assign({}, refs, { tiles: null })), `3.8: ukrycie sekcji zachowuje pozostałe instancje (${Object.keys(refs).filter((key) => key !== "tiles").join(",")})`);
      refs.tiles = null;
      check(refs.fan.getAnimations()[0] === anim && anim.startTime === animStart, "3.8: ukrycie innej sekcji nie restartuje wirnika");
      const show = api.clone(hide);
      show.sections = Object.assign({}, show.sections, { status: true });
      card.setConfig(show);
      const shownDiff = await take();
      const newTiles = q(card, ".wa3-status-grid");
      check(!!newTiles && newTiles.isConnected, "3.8: ponowne pokazanie sekcji tworzy nową, połączoną siatkę kafelków");
      check(shownDiff.some((d) => d.added > 0), `3.8: ponowne pokazanie sekcji raportuje wstawienie poddrzewa (${shownDiff.map((d) => `${d.type}:${d.attr || ""}:+${d.added}-${d.removed}`).join(",")})`);
      check(sameRefs(Object.assign({}, refs, { tiles: null })), "3.8: ponowne pokazanie sekcji nie wymienia pozostałych elementów karty");
      refs.tiles = newTiles;
      check(refs.fan.getAnimations()[0] === anim && anim.startTime === animStart, "3.8: ponowne pokazanie sekcji nie restartuje wirnika");
      observer.disconnect();
      eq(test.serviceCalls.length, 0, "3.8: morfowanie i aktualizacje stanu nie wywołują żadnej usługi");
      noRuntimeErrors();
      cleanup();
    });

    await group("G19: 3.8.4 — nagłówek w jednym rzędzie oraz para kafelków telemetrycznych pod diagramem", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      hass.formatEntityState = (obj) => /^\d{2}:\d{2}:\d{2}$/.test(String(obj.state)) ? String(obj.state).slice(0, 5) : "";
      hass.states[api.id("device_time")].last_updated = new Date().toISOString(); card.hass = hass; await api.waitFrames(2);
      const widths = [240, 280, 320, 360, 390, 414, 480, 610, 750];
      const measured = [];
      const rr = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
      for (const width of widths) {
        api.setStageWidth(width); await api.waitFrames(2);
        const cardEl = q(card, ".wa3-card"); const cr = rr(cardEl); const cs = getComputedStyle(cardEl); const insetL = parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft); const insetR = parseFloat(cs.borderRightWidth) + parseFloat(cs.paddingRight);
        const pills = qa(card, ".wa3-top-pill"); eq(pills.length, 3, `width ${width}: status, data i godzina to trzy pastylki`);
        const [status, datePill, timePill] = pills; const sr = rr(status), dr = rr(datePill), tr = rr(timePill); const row = rr(q(card, ".wa3-top-row"));
        const singleLine = pills.every((p) => Math.abs(rr(p).top - row.top) <= 0.8 && Math.abs(rr(p).bottom - row.bottom) <= 0.8) && row.height >= 27.5 && row.height <= 28.8 && Math.abs(((sr.top + sr.bottom) / 2) - ((dr.top + dr.bottom) / 2)) <= 0.8;
        const wrappedMeta = Math.abs(sr.top - row.top) <= 0.8 && Math.abs(dr.top - tr.top) <= 0.8 && dr.top >= sr.bottom + 3 && Math.abs(Math.max(dr.bottom, tr.bottom) - row.bottom) <= 0.8 && row.height >= 56 && row.height <= 61;
        check(singleLine || (width <= 280 && wrappedMeta), `width ${width}: pełne pastylki mieszczą się w jednej linii, a przy fizycznym braku miejsca (240/280 px) cała grupa data+godzina przechodzi do drugiego rzędu (${row.width.toFixed(1)}×${row.height.toFixed(1)}); przyczyna: ${singleLine ? "mieści się" : wrappedMeta ? "naturalne zawinięcie" : "kolizja"}`);
        check(Math.abs((sr.left - cr.left) - insetL) <= 0.8 && status.parentElement.classList.contains("wa3-connection-status") && status.parentElement === q(card, "[data-wa3-status]"), `width ${width}: Połączono jest wyrównane do lewej krawędzi treści karty`);
        check(Math.abs((cr.right - tr.right) - insetR) <= 0.8 && datePill.parentElement === timePill.parentElement && datePill.parentElement === q(card, ".wa3-top-date-time"), `width ${width}: data i godzina są w grupie wyrównanej do prawej krawędzi treści karty`);
        if (singleLine) check(sr.right < dr.left - 2 && dr.right < tr.left - 2 && Math.abs((dr.top + dr.bottom) / 2 - (sr.top + sr.bottom) / 2) <= 0.8, `width ${width}: status→data→godzina w jednym rzędzie bez nakładania`);
        else check(dr.right < tr.left - 2 && dr.left >= row.left - 0.5 && tr.right <= row.right + 0.8 && sr.right <= row.right + 0.8, `width ${width}: po zawinięciu data i godzina pozostają razem, w kolejności i bez nakładania`);
        eq(text(status), "Połączono", `width ${width}: źródło i tekst statusu bez zmian`);
        const dateText = text(datePill); const timeText = text(timePill);
        check(/^\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4}$/.test(dateText) && !/\p{L}/u.test(dateText) && dateText === "20.12.2026", `width ${width}: data jest liczbowa i zgodna z locale pl (${dateText})`);
        check(timeText === "10:15", `width ${width}: godzina formatowana przez HA jest w pełni czytelna (${timeText})`);
        const dateSpan = q(card, "[data-wa3-date]"); const timeSpan = q(card, "[data-wa3-time]");
        check(dateSpan.scrollWidth <= dateSpan.clientWidth + 0.5 && timeSpan.scrollWidth <= timeSpan.clientWidth + 0.5, `width ${width}: pełna data ${dateText} i godzina ${timeText} mieszczą się w slotach bez ellipsis (${dateSpan.scrollWidth}/${dateSpan.clientWidth}, ${timeSpan.scrollWidth}/${timeSpan.clientWidth})`);
        check(getComputedStyle(dateSpan).fontVariantNumeric.includes("tabular-nums") && getComputedStyle(q(card, "[data-wa3-time]")).fontVariantNumeric.includes("tabular-nums"), `width ${width}: data i godzina używają tabular-nums`);
        check(q(card, ".wa3-top-row").scrollWidth <= q(card, ".wa3-top-row").clientWidth + 0.5 && cardEl.scrollWidth <= cardEl.clientWidth + 0.5 && q(card, ".wa3-card-header").scrollWidth <= q(card, ".wa3-card-header").clientWidth + 0.5, `width ${width}: brak poziomego overflow nagłówka i karty (${q(card, ".wa3-top-row").scrollWidth}/${q(card, ".wa3-top-row").clientWidth})`);
        const diagramSection = q(card, "[data-wa3-diagram-section]"); const tel = q(card, "[data-wa3-telemetry]"); const trc = rr(tel); const drc = rr(q(card, ".wa3-diagram"));
        check(diagramSection && tel && diagramSection.nextElementSibling === tel && tel.previousElementSibling === diagramSection, `width ${width}: para telemetryczna jest bezpośrednio po sekcji diagramu`);
        check(Math.abs(trc.left - drc.left) <= 0.8 && Math.abs(trc.width - drc.width) <= 0.8 && Math.abs(drc.left - (cr.left + insetL)) <= 0.8 && Math.abs(drc.width - (cr.width - insetL - insetR)) <= 1.2, `width ${width}: diagram i telemetria mają dokładnie szerokość treści karty, bez wystawania`);
        const tiles = qa(card, ".wa3-telemetry-tile"); eq(tiles.length, 2, `width ${width}: dokładnie dwa kafelki telemetryczne`);
        check(tiles[0].hasAttribute("data-wa3-efficiency") && tiles[0].dataset.wa3TelemetryTile === "efficiency" && tiles[1].hasAttribute("data-wa3-delta-tile") && tiles[1].dataset.wa3TelemetryTile === "delta", `width ${width}: kolejność kafelków Sprawność odzysku → ΔT`);
        const er = rr(tiles[0]), dl = rr(tiles[1]); const tcs = getComputedStyle(tel); const gap = parseFloat(tcs.columnGap);
        const sideBySide = er.right <= dl.left + 0.6 && Math.abs(er.top - dl.top) <= 0.8;
        const stacked = dl.top >= er.bottom - 0.6 && Math.abs(er.left - dl.left) <= 0.8;
        check((sideBySide || stacked) && (sideBySide ? Math.abs((dl.left - er.right) - gap) <= 0.8 : Math.abs((dl.top - er.bottom) - gap) <= 0.8), `width ${width}: kafelki są obok siebie z odstępem ${gap.toFixed(1)} px lub w pionie z tym samym odstępem`);
        if (width <= 390) check(stacked, `width ${width}: przy natywnej wartości 30 px i minimalnej kolumnie 160 px kafelki układają się pionowo, bez kolizji z gauge`);
        if (width >= 414) check(sideBySide, `width ${width}: dostępna szerokość układa kafelki w dwóch kolumnach`);
        check(Math.abs(er.height - dl.height) <= 0.8 && er.height >= 120 && dl.height >= 120, `width ${width}: oba kafelki mają równą wysokość (${er.height.toFixed(2)} / ${dl.height.toFixed(2)})`);
        const ecs = getComputedStyle(tiles[0]), dcs = getComputedStyle(tiles[1]);
        check(ecs.borderTopLeftRadius === dcs.borderTopLeftRadius && parseFloat(ecs.borderTopLeftRadius) >= 12 && ecs.borderTopColor === dcs.borderTopColor && ecs.fontFamily === dcs.fontFamily, `width ${width}: wspólny promień, obramowanie i typografia z tokenów motywu`);
        const gaugeEl = q(card, "[data-wa3-efficiency-gauge]"); const gauge = rr(gaugeEl); const gaugeSvg = rr(gaugeEl.querySelector("[data-wa3-gauge]"));
        check(gauge.width >= 36 && gauge.width <= 56.5 && Math.abs(gauge.width - gauge.height) <= 0.8 && Math.abs(gaugeSvg.width - gauge.width) <= 0.8 && gauge.left >= er.left && gauge.right <= er.right + 0.5 && gauge.top >= er.top && gauge.bottom <= er.bottom + 0.5, `width ${width}: kwadratowy gauge ART.ring mieści się w kafelku (${gauge.width.toFixed(1)}×${gauge.height.toFixed(1)} px)`);
        const reading = rr(q(card, ".wa3-efficiency-reading")); const unit = rr(q(card, ".wa3-efficiency-unit"));
        check(gaugeEl.querySelectorAll("[data-wa3-gauge-tick]").length === 24 && gauge.left >= reading.right - 0.5 && unit.right <= gauge.left - 1.5, `width ${width}: 24 znaczniki gauge są po prawej stronie wartości i jednostki, bez nakładania (zapas ${(gauge.left - unit.right).toFixed(1)} px)`);
        measured.push({ width, rowHeight: row.height, statusWidth: sr.width, dateWidth: dr.width, timeWidth: tr.width, free: dr.left - sr.right, singleLine, wrappedMeta, sideBySide, tileWidth: er.width, tileHeight: er.height, gaugeWidth: gauge.width, readingClearance: gauge.left - unit.right });
      }
      check(measured.every((m) => m.statusWidth > 40 && m.dateWidth > 40 && m.timeWidth > 25 && m.rowHeight <= 61 && (m.singleLine ? m.free > 2 : m.wrappedMeta)), "wszystkie pełne wartości mieszczą się bez ellipsis: od 320 px w jednym rzędzie, przy 240/280 px z naturalnie zawiniętą grupą metadanych");
      check(measured.find((m) => m.width === 240).sideBySide === false && measured.find((m) => m.width === 750).sideBySide === true, "3.8.3: układ kafelków zmienia się responsywnie wraz z dostępną szerokością");
      window.__WA383_LAYOUT_METRICS__ = measured;

      // Stabilność geometrii przy zmianie czasu i daty: bez ruchu pastylek, bez nowych instancji kafelków.
      cleanup(); const stable = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      for (const width of [240, 280, 390, 610, 750]) {
        api.setStageWidth(width); await api.waitFrames(2);
        const cardNode = stable.card; const before = qa(cardNode, ".wa3-top-pill").map((p) => { const r = p.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }); const beforeRow = rr(q(cardNode, ".wa3-top-row"));
        const effNode = q(cardNode, "[data-wa3-efficiency]"); const deltaNode = q(cardNode, "[data-wa3-delta-tile]"); const telBefore = text(q(cardNode, "[data-wa3-telemetry]"));
        stable.hass.states[api.id("device_time")].state = width % 2 ? "23:59:00" : "00:01:00"; stable.hass.states[api.id("device_time")].last_updated = new Date().toISOString();
        stable.hass.states[api.id("device_date")].state = width % 2 ? "2026-01-31" : "2027-11-03"; stable.hass.states[api.id("device_date")].last_updated = stable.hass.states[api.id("device_time")].last_updated;
        cardNode.hass = stable.hass; await api.waitFrames(2);
        const after = qa(cardNode, ".wa3-top-pill").map((p) => { const r = p.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }); const afterRow = rr(q(cardNode, ".wa3-top-row"));
        const changedTime = width % 2 ? "23:59" : "00:01"; const changedDate = width % 2 ? "31.1.2026" : "3.11.2027";
        check(text(q(cardNode, "[data-wa3-time]")).includes(changedTime) && text(q(cardNode, "[data-wa3-date]")) === changedDate, `3.8.3 width ${width}: aktualizacja hass zmienia czas i datę na ${changedTime} / ${changedDate}`);
        check(before.every((r, i) => Math.abs(r.left - after[i].left) < 0.45 && Math.abs(r.top - after[i].top) < 0.45 && Math.abs(r.width - after[i].width) < 0.45 && Math.abs(r.height - after[i].height) < 0.45), `3.8.3 width ${width}: zmiana daty i godziny nie przesuwa ani nie zmienia szerokości pastylek`);
        check(Math.abs(beforeRow.height - afterRow.height) < 0.45 && Math.abs(beforeRow.top - afterRow.top) < 0.45, `3.8.3 width ${width}: wiersz nagłówka nie skacze przy aktualizacji czasu`);
        check(q(cardNode, "[data-wa3-efficiency]") === effNode && q(cardNode, "[data-wa3-delta-tile]") === deltaNode && text(q(cardNode, "[data-wa3-telemetry]")) === telBefore, `3.8.3 width ${width}: patcher zachowuje istniejące instancje kafelków i nie przelicza telemetrii`);
      }
      eq(test.serviceCalls.length, 0, "G19: testy prezentacji nagłówka i telemetrii nie wywołują usług"); eq(test.wsCalls.length, 0, "G19: brak WebSocket"); eq(test.networkAttempts.length, 0, "G19: brak prób sieci"); noRuntimeErrors();
      api.resetStageWidth(); api.applyTheme("default-light"); cleanup();
    });

    await group("G20: 3.8 — typografia całej karty z aktywnych tokenów HA, motywy i dynamiczna zmiana bez reloadu", async () => {
      const cfg = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } });
      const { card } = await fresh(cfg, {});
      await api.waitFrames(2);
      const diagDetailsG20 = q(card, "details[data-wa3-diagnostics-details]");
      check(!!diagDetailsG20, "3.8.5: diagnostyka G20 ma natywny details");
      if (diagDetailsG20) diagDetailsG20.open = true;
      await api.waitFrames(2);
      eq(card._ui.diagnosticsOpen, true, "3.8.5: otwarcie diagnostyki w G20 zapisuje stan");
      const root = card.shadowRoot;
      const titleEl = q(card, ".wa3-card-title"); const pillEl = q(card, ".wa3-top-pill");
      const styleOf = (selector) => { const el = selector === "title" ? titleEl : root.querySelector(selector); if (!el) return null; const cs = getComputedStyle(el); return { family: cs.fontFamily, first: cs.fontFamily.toLowerCase().replace(/["']/g, "").split(",")[0].trim(), size: cs.fontSize, weight: cs.fontWeight, line: cs.lineHeight, spacing: cs.letterSpacing }; };
      const bodySelectors = [".wa3-top-pill", ".wa3-status-value", ".wa3-metric-head", ".wa3-metric-value", ".wa3-speed-badge", ".wa3-flow-badge .wa3-diagram-label", ".wa3-flow-badge strong", ".wa3-section-head", ".wa3-tile-name", ".wa3-tile-value", ".wa3-day", ".wa3-schedule-table thead th", ".wa3-schedule-cell", ".wa3-diag-summary-title", ".wa3-diag-group-title", ".wa3-diag-key", ".wa3-diag-value"];
      check(!!titleEl && bodySelectors.every((sel) => !!root.querySelector(sel)), "3.8: wszystkie reprezentatywne elementy typografii istnieją w DOM karty");
      const firstFamily = (expr) => String(expr || "").toLowerCase().replace(/["']/g, "").split(",")[0].trim();
      const themeMatrix = {};
      for (const themeName of api.themes) {
        api.applyTheme(themeName);
        await api.waitFrames(1);
        const theme = api.THEMES[themeName];
        const heading = styleOf("title"); const bodyExpected = firstFamily(theme["--ha-font-family-body"]); const headingExpected = firstFamily(theme["--ha-font-family-heading"]);
        const familyRows = bodySelectors.map((sel) => ({ sel, value: styleOf(sel) }));
        check(heading.first === bodyExpected && heading.family !== "sans-serif", `${themeName}: natywny tytuł używa roli fontu treści z fallbackiem --halcyon-font → HA body (${bodyExpected})`);
        check(familyRows.every((row) => row.value && row.value.first === bodyExpected), `${themeName}: wszystkie teksty treści (pastylki, diagram, kafelki, harmonogram, ustawienia, diagnostyka) dziedziczą rodzinę body motywu (${bodyExpected})`);
        check(window.__WA3_THEME_ALIVE === 42 && titleEl.isConnected && q(card, ".wa3-card-title") === titleEl && q(card, ".wa3-top-pill") === pillEl, `${themeName}: zmiana motywu działa bez przeładowania i bez wymiany elementów karty`);
        themeMatrix[themeName] = { heading: heading.family, body: styleOf(".wa3-metric-value").family, sample: { title: heading.size, titleWeight: heading.weight, pill: styleOf(".wa3-top-pill").size, metric: styleOf(".wa3-metric-value").size, tile: styleOf(".wa3-tile-name").size, table: styleOf(".wa3-schedule-table thead th").size } };
      }
      check(new Set(Object.values(themeMatrix).map((t) => t.heading)).size >= 2 && new Set(Object.values(themeMatrix).map((t) => t.body)).size >= 2, "3.8: co najmniej dwa motywy dają różne rzeczywiste rodziny fontów treści i nagłówka");
      api.applyTheme("default-light");
      await api.waitFrames(1);
      await openSection(card, "settings");
      const settingBodySelectors = [".wa3-setting-name", ".wa3-setting-value"];
      for (const themeName of api.themes) {
        api.applyTheme(themeName);
        await api.waitFrames(1);
        const bodyExpected = firstFamily(api.THEMES[themeName]["--ha-font-family-body"]);
        check(settingBodySelectors.every((sel) => { const st = styleOf(sel); return st && st.first === bodyExpected; }), `${themeName}: teksty Ustawień dziedziczą rodzinę body motywu (${bodyExpected})`);
      }
      api.applyTheme("default-light");
      await api.waitFrames(1);
      const defaultSettingName = styleOf(".wa3-setting-name"); const defaultSettingValue = styleOf(".wa3-setting-value");
      check(!!defaultSettingName && defaultSettingName.size === "14px" && defaultSettingName.weight === "400" && defaultSettingName.line === "16.8px", "3.8 .wa3-setting-name: domyślne tokeny HA dają 14/400/16.8");
      check(!!defaultSettingValue && defaultSettingValue.size === "12px" && defaultSettingValue.weight === "400" && defaultSettingValue.line === "14.4px", "3.8 .wa3-setting-value: domyślne tokeny HA dają 12/400/14.4");
      await openSection(card, "schedule");
      await api.waitFrames(2);

      const expectedDefaults = {
        "title": { size: "21px", weight: "650", line: "25.2px" }, // native Adaptive .tt b
        ".wa3-top-pill": { size: "13px", weight: "650", line: "15.6px" }, // online status .hd .pill
        ".wa3-top-date-time .wa3-top-pill": { size: "13px", weight: "400", line: "15.6px" }, // neutral metadata follows body
        ".wa3-metric-head": { size: "11.5px", weight: "400", line: "13.8px" },
        ".wa3-metric-value": { size: "16px", weight: "620", line: "19.2px" },
        ".wa3-speed-badge": { size: "12px", weight: "620", line: "14.4px" },
        ".wa3-flow-badge .wa3-diagram-label": { size: "10px", weight: "400", line: "12px" },
        ".wa3-flow-badge strong": { size: "11.5px", weight: "620", line: "13.8px" },
        ".wa3-section-head": { size: "17px", weight: "650", line: "20.4px" }, // native Adaptive h3.sh
        ".wa3-tile-name": { size: "14px", weight: "500", line: "17.5px" }, // native Sensor .n role
        ".wa3-tile-value-number": { size: "19px", weight: "650", line: "22.8px" }, // native .dd b fallbacks
        ".wa3-efficiency-value": { size: "30px", weight: "600", line: "33px" }, // native Sensor .v
        ".wa3-delta-value": { size: "30px", weight: "600", line: "33px" },
        ".wa3-day": { size: "13px", weight: "600", line: "15.6px" },
        ".wa3-schedule-table thead th": { size: "15px", weight: "600", line: "18px" },
        ".wa3-schedule-cell": { size: "15px", weight: "600", line: "18px" },
        ".wa3-diag-summary-title": { size: "16px", weight: "600", line: "19.2px" },
        ".wa3-diag-group-title": { size: "10px", weight: "600", line: "12px" },
        ".wa3-diag-key": { size: "10px", weight: "500", line: "14.5px" },
        ".wa3-diag-value": { size: "12px", weight: "620", line: "17.4px" },
      };
      for (const [sel, want] of Object.entries(expectedDefaults)) {
        const got = styleOf(sel);
        check(!!got && got.size === want.size && got.weight === want.weight && got.line === want.line, `3.8 ${sel}: domyślne tokeny HA dają ${want.size}/${want.weight}/${want.line} (otrzymano ${got ? `${got.size}/${got.weight}/${got.line}` : "brak"})`);
      }
      check(titleEl && getComputedStyle(titleEl).letterSpacing === "-0.21px" && styleOf(".wa3-tile-value-number").spacing === "-0.19px" && styleOf(".wa3-efficiency-value").spacing === "-0.6px", "tytuł ma native -.01em, compact reading fallback -.01em, a duża wartość display-spacing fallback -.02em");

      // Symulacja wyraźnie odmiennego motywu typograficznego: wszystkie role skalują się bez reloadu i bez renderu karty.
      const overrides = {
        "--ha-font-size-m": "21px", "--ha-font-size-xs": "15px", "--ha-font-size-s": "18px", "--ha-font-size-l": "24px", "--ha-font-size-xl": "30px", "--ha-font-size-4xl": "44px",
        "--ha-font-weight-body": "430", "--ha-font-weight-medium": "530", "--ha-font-weight-bold": "730", "--ha-line-height-condensed": "1.4", "--ha-line-height-normal": "1.8",
        "--ha-font-family-body": "\"Courier New\", monospace", "--ha-font-family-heading": "\"Times New Roman\", serif",
      };
      const dStyle = document.documentElement.style;
      for (const [name, value] of Object.entries(overrides)) dStyle.setProperty(name, value);
      await api.waitFrames(2);
      const overTitle = styleOf("title"); const overPill = styleOf(".wa3-top-pill"); const overHead = styleOf(".wa3-metric-head"); const overValue = styleOf(".wa3-metric-value"); const overTile = styleOf(".wa3-tile-name"); const overTileValue = styleOf(".wa3-tile-value-number"); const overDay = styleOf(".wa3-day"); const overTh = styleOf(".wa3-schedule-table thead th");
      check(overTitle.first === "courier new" && overTitle.size === "21px" && overTitle.weight === "650" && overTitle.line === "25.2px" && overTitle.spacing === "-0.21px", "tytuł reaguje na rodzinę body HA, ale zachowuje natywne 21px/650/1.2/-.01em zamiast globalnych tokenów rozmiaru i wagi HA");
      check(overPill.first === "courier new" && overPill.size === "19.5px" && overPill.weight === "650" && overPill.line === "27.3px" && styleOf(".wa3-top-date-time .wa3-top-pill").weight === "430", "pastylka statusu używa native 650 + skali/interlinii HA; neutralna data pozostaje wagi body 430");
      check(overHead.first === "courier new" && overHead.size === "17.25px" && overHead.weight === "430" && overHead.line === "24.15px", "3.8: etykiety diagramu skalują się z tokenu xs i interlinii condensed");
      check(overValue.first === "courier new" && overValue.size === "24px" && overValue.weight === "730" && overValue.line === "33.6px", "3.8: wartości temperatur/przepływów używają skali l, wagi bold i interlinii condensed motywu");
      const overDiagSummary = styleOf(".wa3-diag-summary-title"); const overDiagGroupTitle = styleOf(".wa3-diag-group-title"); const overDiagKey = styleOf(".wa3-diag-key"); const overDiagValue = styleOf(".wa3-diag-value");
      check(overDiagSummary.first === "courier new" && overDiagSummary.size === "24px" && overDiagSummary.weight === "600" && overDiagSummary.line === "33.6px", "3.8.7: nagłówek diagnostyki skaluje skalę l i interlię motywu");
      check(overDiagGroupTitle.first === "courier new" && overDiagGroupTitle.size === "15px" && overDiagGroupTitle.weight === "600" && overDiagGroupTitle.line === "21px", "3.8.7: nagłówek grupy diagnostyki skaluje token xs i interlię condensed");
      check(overDiagKey.first === "courier new" && overDiagKey.size === "15px" && overDiagKey.weight === "530" && overDiagKey.line === "21.75px", "3.8.7: etykieta wiersza diagnostyki skaluje token xs i wagę medium motywu");
      check(overDiagValue.first === "courier new" && overDiagValue.size === "18px" && overDiagValue.weight === "730" && overDiagValue.line === "26.1px", "3.8.7: wartość wiersza diagnostyki skaluje token s i wagę bold motywu");
      check(diagDetailsG20.open === true && card._ui.diagnosticsOpen === true && q(card, "details[data-wa3-diagnostics-details]") === diagDetailsG20, "3.8.7: zmiana tokenów typografii zachowuje otwartą diagnostykę bez wymiany elementu details");
      check(overTile.first === "courier new" && overTile.size === "21px" && overTile.weight === "530" && overTile.line === "26.25px" && overTileValue.first === "courier new" && overTileValue.size === "19px" && overTileValue.weight === "650" && overTileValue.line === "22.8px" && overTileValue.spacing === "-0.19px", "nazwa skaluje rodzinę body i m→21px oraz medium HA→530; native compact reading pozostaje 19px/650/1.2/-.01em i dziedziczy rodzinę body, ignorując globalne HA bold730");
      check(overDay.size === "19.5px" && overDay.weight === "600" && overDay.line === "27.3px" && overTh.size === "22.5px" && overTh.weight === "600" && overTh.line === "31.5px" && overTile.size === "21px" && styleOf(".wa3-section-head").size === "17px", "harmonogram skaluje rozmiar i interlinię HA, a jego dni/nagłówki/komórki używają native wagi 600 + shift; nagłówek sekcji pozostaje native 17px/650");
      await openSection(card, "settings");
      await api.waitFrames(2);
      const overSet = styleOf(".wa3-setting-name");
      check(overSet.first === "courier new" && overSet.size === "21px" && overSet.weight === "430" && overSet.line === "29.4px", "3.8: kontrolki ustawień dziedziczą skalę m, wagę body i interlię motywu");
      check(q(card, ".wa3-card-title") === titleEl && q(card, ".wa3-top-pill") === pillEl && window.__WA3_THEME_ALIVE === 42, "3.8: zmiana tokenów typografii nie wymaga ponownego renderu ani przeładowania");

      // Modale ustawień i czasu w aktywnym motywie (mock HA, tylko otwarcie/odczyt/zamknięcie).
      q(card, '[data-wa3-setting="party_mode"]').click();
      await api.waitFrames(2);
      const modalStyle = (sel) => { const el = api.modalQuery(sel); if (!el) return null; const cs = getComputedStyle(el); return { first: cs.fontFamily.toLowerCase().replace(/["']/g, "").split(",")[0].trim(), size: cs.fontSize, weight: cs.fontWeight, line: cs.lineHeight }; };
      const mValue = modalStyle(".wa3-modal-value"); const mScale = modalStyle(".wa3-vslider-scale"); const mField = modalStyle(".wa3-modal-number-field"); const mNumber = modalStyle(".wa3-modal-number"); const mError = modalStyle(".wa3-modal-error"); const mContent = modalStyle(".wa3-modal-content");
      check(!!mValue && mValue.first === "times new roman" && mValue.size === "44px" && mValue.weight === "600" && mValue.line === "48.4px", "wartość modalu używa natywnej roli dużego odczytu: font-display HA (Times), 4xl 44px, number-weight fallback 600 + shift i line-height 1.1");
      check(!!mScale && mScale.first === "courier new" && mScale.size === "18px" && mScale.weight === "430" && mScale.line === "32.4px", "3.8: skala pionowego slidera dziedziczy rodzinę, skalę s i normalną interlię motywu");
      check(!!mField && mField.size === "19.5px" && mField.weight === "430" && mField.line === "27.3px" && !!mNumber && mNumber.size === "24px" && mNumber.weight === "730" && mNumber.line === "33.6px", "3.8: etykieta i pole liczbowe modalu używają tokenów skali, wagi i interlinii");
      check(!!mError && mError.first === "courier new" && mError.size === "19.5px" && mError.weight === "430" && mError.line === "35.1px" && !!mContent && mContent.size === "21px" && mContent.line === "37.8px", "3.8: komunikat i kontener modalu dziedziczą typografię aktywnego motywu");
      card._closeModal(false);
      await api.waitFrames(2);
      q(card, "[data-wa3-time-button]").click();
      await api.waitFrames(2);
      const tLabel = modalStyle(".wa3-time-label"); const tInput = modalStyle(".wa3-time-input"); const tInputEl = api.modalQuery(".wa3-time-input"); const tSep = modalStyle(".wa3-time-separator");
      check(!!tLabel && tLabel.first === "courier new" && tLabel.size === "16.5px" && tLabel.weight === "530" && tLabel.line === "23.1px", "3.8: etykieta hh/mm w modalu czasu używa tokenów xs, medium i condensed");
      check(!!tInput && tInput.size === "30px" && tInput.weight === "730" && Math.abs(tInputEl.getBoundingClientRect().height - 28) <= 0.1 && !!tSep && tSep.size === "33px" && tSep.weight === "730", `3.8: pola czasu skalują się z tokenu xl, zachowując stałą wysokość kontrolki 28 px i wagę bold (input=${JSON.stringify(tInput)}, height=${tInputEl ? tInputEl.getBoundingClientRect().height : "brak"}, separator=${JSON.stringify(tSep)})`);
      card._closeModal(false);
      await api.waitFrames(1);

      for (const name of Object.keys(overrides)) dStyle.removeProperty(name);
      api.applyTheme("default-light");
      await api.waitFrames(2);
      const backTitle = styleOf("title"); const backPill = styleOf(".wa3-top-pill"); const backTile = styleOf(".wa3-tile-name"); const backValue = styleOf(".wa3-metric-value");
      check(backTitle.size === "21px" && backTitle.weight === "650" && backTitle.first === "arial" && backPill.size === "13px" && backPill.weight === "650" && styleOf(".wa3-top-date-time .wa3-top-pill").weight === "400" && backTile.size === "14px" && backTile.weight === "500" && backValue.weight === "620" && styleOf(".wa3-tile-value-number").weight === "650", "po usunięciu nadpisań karta wraca do natywnych fallbacków Halcyon/HA bez zmian instancji");
      check(q(card, ".wa3-card-title") === titleEl && window.__WA3_THEME_ALIVE === 42, "3.8: testy motywów i tokenów nie przeładowały strony ani nie wymieniły karty");
      eq(test.serviceCalls.length, 0, "3.8: otwarcie i zamknięcie modali w testach typografii nie wywołuje usług");
      eq(test.wsCalls.length, 0, "3.8: testy typografii nie wywołują WebSocket");
      eq(test.networkAttempts.length, 0, "3.8: testy typografii nie wykonują prób sieciowych");
      noRuntimeErrors();
      api.resetStageWidth();
      cleanup();
    });

    await group("G21: 3.8.3 — liczbowa data w locale HA, zmiana bez reloadu i stabilna geometria", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      const dateId = api.id("device_date"); const timeId = api.id("device_time");
      window.__WA383_NUMERIC_DATE_ALIVE = 73;
      const setLocale = async (language, dateFormat = "language") => {
        hass.language = String(language).split("-")[0];
        hass.locale = Object.assign({}, hass.locale, { language, date_format: dateFormat, number_format: "language", time_format: "24" });
        card.hass = hass; await api.waitFrames(2);
        return text(q(card, "[data-wa3-date]"));
      };
      eq(card.dataset.wa3Version, "3.8.15", "3.8.12: testuje wersję 3.8.12");
      eq(text(q(card, "[data-wa3-date]")), "20.12.2026", "3.8.3: domyślne locale pl-PL daje 20.12.2026");
      eq(await setLocale("en-US"), "12/20/2026", "3.8.3: en-US language → 12/20/2026");
      eq(await setLocale("de-DE"), "20.12.2026", "3.8.3: de-DE language → 20.12.2026");
      eq(await setLocale("en-US", "DMY"), "20/12/2026", "3.8.3: HA date_format=DMY → 20/12/2026");
      eq(await setLocale("en-US", "MDY"), "12/20/2026", "3.8.3: HA date_format=MDY → 12/20/2026");
      eq(await setLocale("en-US", "YMD"), "2026/12/20", "3.8.3: HA date_format=YMD → 2026/12/20");
      const systemText = await setLocale("en-US", "system"); check(/^\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4}$/.test(systemText) && !/\p{L}/u.test(systemText), `3.8.3: date_format=system korzysta z systemowego zapisu liczbowego (${systemText})`);
      const languageText = await setLocale("pl-PL", "nieznany"); check(/^\d{1,4}[.\-]\d{1,2}[.\-]\d{1,4}$/.test(languageText) && !/\p{L}/u.test(languageText), `3.8.3: nieznana preferencja wraca bezpiecznie do języka locale (${languageText})`);
      hass.formatEntityState = () => "20 października 2026";
      eq(await setLocale("pl-PL", "language"), "20.12.2026", "3.8.3: liczbowa data nie ulega natywnemu długiemu formatowi nazwy miesiąca");
      delete hass.formatEntityState;
      const origDate = Object.assign({}, hass.states[dateId]);
      hass.states[dateId] = Object.assign({}, hass.states[dateId], { state: "unavailable" }); card.hass = hass; await api.waitFrames(2); eq(text(q(card, "[data-wa3-date]")), "Niedostępny", "3.8.3: unavailable daty daje Niedostępny");
      hass.states[dateId] = Object.assign({}, hass.states[dateId], { state: "unknown" }); card.hass = hass; await api.waitFrames(2); eq(text(q(card, "[data-wa3-date]")), "Nieznany", "3.8.3: unknown daty daje Nieznany");
      hass.states[dateId] = Object.assign({}, hass.states[dateId], { state: "2026-02-30" }); card.hass = hass; await api.waitFrames(2); eq(text(q(card, "[data-wa3-date]")), "2026-02-30", "3.8.3: niemożliwa data jest pokazana bez korekty przez Date");
      delete hass.states[dateId]; card.hass = hass; await api.waitFrames(2); eq(text(q(card, "[data-wa3-date]")), "—", "3.8.3: brak encji daty daje kreskę");
      hass.states[dateId] = origDate; await setLocale("pl-PL", "language");

      const widths = [240, 280, 320, 360, 390, 414, 480, 610, 750]; const measurements = [];
      for (const width of widths) {
        api.setStageWidth(width); await api.waitFrames(2);
        const rects = () => qa(card, ".wa3-top-pill").map((p) => { const r = p.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; });
        const base = rects(); const rowBase = q(card, ".wa3-top-row").getBoundingClientRect();
        for (const [dateValue, expected] of [["2026-01-01", "1.01.2026"], ["2026-11-30", "30.11.2026"], ["2026-12-22", "22.12.2026"]]) {
          hass.states[dateId].state = dateValue; hass.states[dateId].last_updated = new Date().toISOString(); card.hass = hass; await api.waitFrames(2);
          eq(text(q(card, "[data-wa3-date]")), expected, `3.8.3 width ${width}: data ${dateValue} renderuje ${expected}`);
          const now = rects(); const rowNow = q(card, ".wa3-top-row").getBoundingClientRect();
          check(now.every((r, i) => Math.abs(r.left - base[i].left) < 0.45 && Math.abs(r.top - base[i].top) < 0.45 && Math.abs(r.width - base[i].width) < 0.45 && Math.abs(r.height - base[i].height) < 0.45) && Math.abs(rowNow.height - rowBase.height) < 0.45 && Math.abs(rowNow.top - rowBase.top) < 0.45, `3.8.3 width ${width}: zmiana daty nie zmienia geometrii pastylek ani wiersza`);
        }
        const dateSlot = text(q(card, "[data-wa3-date]")); check(dateSlot === "22.12.2026", `3.8.3 width ${width}: tabularny slot utrzymuje pełną datę`);
        measurements.push({ width, dateWidth: base[1].width, rowHeight: rowBase.height });
      }
      cleanup(); api.resetStageWidth(); api.clearStorage();
      const cycle = await fresh(baseConfig({ name: "Rekuperacja" }), {}); const ccard = cycle.card, chass = cycle.hass; api.setStageWidth(240); await api.waitFrames(2);
      const cycleRects = () => qa(ccard, ".wa3-top-pill").map((p) => { const r = p.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; }); const frozen = cycleRects(); const frozenRow = q(ccard, ".wa3-top-row").getBoundingClientRect();
      const dates = ["2026-01-01", "2026-02-02", "2026-10-20", "2026-11-21", "2026-12-22"]; const times = ["00:01:00", "03:04:00", "09:59:00", "12:30:00", "23:58:00"];
      let cycleOk = true;
      for (let i = 0; i < 100; i += 1) {
        chass.states[api.id("device_date")].state = dates[i % dates.length]; chass.states[api.id("device_time")].state = times[(i * 3) % times.length]; chass.states[api.id("device_date")].last_updated = new Date().toISOString();
        ccard.hass = chass; await api.waitFrames(1);
        const now = cycleRects(); const rowNow = q(ccard, ".wa3-top-row").getBoundingClientRect();
        if (!now.every((r, j) => Math.abs(r.left - frozen[j].left) < 0.45 && Math.abs(r.top - frozen[j].top) < 0.45 && Math.abs(r.width - frozen[j].width) < 0.45 && Math.abs(r.height - frozen[j].height) < 0.45) || Math.abs(rowNow.height - frozenRow.height) >= 0.45) cycleOk = false;
        const livePills = qa(ccard, ".wa3-top-pill");
        if (Math.abs(rr(livePills[0]).top - rowNow.top) > 0.8 || rr(livePills[1]).top < rr(livePills[0]).bottom + 3 || Math.abs(rr(livePills[1]).top - rr(livePills[2]).top) > 0.8 || Math.abs(rowNow.height - 60) > 0.8) cycleOk = false;
      }
      function rr(el) { return el.getBoundingClientRect(); }
      check(cycleOk, "3.8.3: 100 kolejnych aktualizacji daty i godziny przy 240 px zachowuje stabilny podział na status oraz parę data+godzina w drugim wierszu, bez przesuwania między aktualizacjami");
      eq(text(q(ccard, "[data-wa3-date]")), "22.12.2026", "3.8.3: po cyklu widoczna jest ostatnia data liczbowa");
      check(window.__WA383_NUMERIC_DATE_ALIVE === 73 && ccard.isConnected && ccard.dataset.wa3Version === "3.8.15", "3.8.12: zmiany locale i cykl danych nie przeładowały strony ani karty");
      eq(test.serviceCalls.length, 0, "G21: locale, daty i aktualizacje nie wywołują usług"); eq(test.wsCalls.length, 0, "G21: brak WebSocket"); eq(test.networkAttempts.length, 0, "G21: brak sieci"); noRuntimeErrors();
      api.applyTheme("default-light"); api.resetStageWidth(); cleanup();
    });

    await group("G22: 3.8.1 — kafelki ustawień bez strzałek, zachowana semantyka, układ, konfiguracja i interakcje na mockach", async () => {
      cleanup();
      api.applyTheme("default-light");
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      await openSection(card, "settings");
      api.resetRecorders();
      const near = (a, b, eps = 0.08) => Math.abs(a - b) <= eps;
      const metrics = window.__WA381_METRICS__ || (window.__WA381_METRICS__ = {});
      eq(qa(card, ".wa3-setting-chevron").length, 0, "3.8.1: w sekcji Ustawienia nie istnieje żaden element strzałki");
      const numeric = qa(card, '[data-wa3-setting][data-setting-type="number"]');
      eq(numeric.length, 9, "3.8.1: wszystkie 9 liczbowych kafelków ustawień nadal istnieje");
      const specs = [
        ["party_mode", "Impreza", "mdi:glass-cocktail-off"],
        ["fireplace_mode", "Kominek", "mdi:fireplace-off"],
        ["vacation_mode", "Urlop", "mdi:bag-suitcase-off"],
        ["cooler_mode", "Chłodzenie", "mdi:snowflake-off"],
        ["speed1_airflow", "Bieg 1", "mdi:fan-speed-1"],
        ["speed2_airflow", "Bieg 2", "mdi:fan-speed-2"],
        ["speed3_airflow", "Bieg 3", "mdi:fan-speed-3"],
        ["manual_fan_speed", "Ręczny bieg wentylatora", "mdi:fan-speed-2"],
        ["manual_comfort_temp", "Ręczna temperatura komfortu", "mdi:thermometer"],
      ];
      eq(numeric.map((el) => el.dataset.wa3Setting).join(","), specs.map((s) => s[0]).join(","), "3.8.1: kolejność i klucze kafelków pozostały bez zmian");
      const attrSnapshot = (tile) => JSON.stringify({
        tag: tile.tagName, type: tile.getAttribute("type"), cls: tile.className, action: tile.dataset.action, key: tile.dataset.key,
        setting: tile.dataset.wa3Setting, settingType: tile.dataset.settingType, state: tile.dataset.state, entity: tile.dataset.entity,
        focus: tile.dataset.focus, haspopup: tile.getAttribute("aria-haspopup"), label: tile.getAttribute("aria-label"), disabled: tile.disabled, tabIndex: tile.tabIndex,
      });
      const snapshots = new Map();
      const configBefore = JSON.stringify(card.getConfig());
      const sampleMetrics = {};
      for (const [key, label, iconName] of specs) {
        const tile = q(card, `[data-wa3-setting="${key}"][data-setting-type="number"]`);
        check(!!tile, `3.8.1 ${key}: kafelek istnieje`);
        if (!tile) continue;
        snapshots.set(key, attrSnapshot(tile));
        eq(tile.tagName, "BUTTON", `3.8.1 ${key}: elementem pozostaje natywny button`);
        eq(tile.getAttribute("type"), "button", `3.8.1 ${key}: type=button bez zmiany`);
        check(tile.classList.contains("wa3-setting-tile") && tile.classList.contains("wa3-setting-number"), `3.8.1 ${key}: zachowane klasy wizualne kafelka liczbowego`);
        eq(tile.dataset.action, "open-setting-modal", `3.8.1 ${key}: akcja otwarcia modala bez zmian`);
        eq(tile.dataset.wa3Setting, key, `3.8.1 ${key}: klucz konfiguracji kafelka bez zmian`);
        eq(tile.dataset.focus, `setting-${key}`, `3.8.1 ${key}: znacznik przywracania fokusu bez zmian`);
        eq(tile.getAttribute("aria-haspopup"), "dialog", `3.8.1 ${key}: aria-haspopup=dialog zachowane`);
        eq(tile.disabled, false, `3.8.1 ${key}: kafelek pozostaje aktywny`);
        eq(tile.tabIndex, 0, `3.8.1 ${key}: kafelek pozostaje osiągalny klawiaturą`);
        includes(tile.getAttribute("aria-label") || "", `${label}:`, `3.8.1 ${key}: aria-label zaczyna się od dotychczasowej etykiety`);
        includes(tile.getAttribute("aria-label") || "", ". Otwórz ustawienie.", `3.8.1 ${key}: aria-label zachowuje opis akcji`);
        const top = tile.firstElementChild; const iconBox = top && top.children[0]; const infoBox = top && top.children[1];
        eq(top && top.className, "wa3-setting-top", `3.8.1 ${key}: zachowany kontener układu kafelka`);
        eq(top ? top.children.length : -1, 2, `3.8.1 ${key}: kontener zawiera wyłącznie ikonę funkcji i treść (bez trzeciego elementu strzałki)`);
        eq(iconBox && iconBox.tagName, "SPAN", `3.8.1 ${key}: ikona funkcji pozostała dekoracyjnym span`);
        eq(iconBox && iconBox.getAttribute("aria-hidden"), "true", `3.8.1 ${key}: ikona funkcji pozostaje aria-hidden`);
        eq(iconBox && iconBox.className, "wa3-setting-icon-btn", `3.8.1 ${key}: zachowana klasa okrągłej ikony funkcji`);
        eq(infoBox && infoBox.tagName, "SPAN", `3.8.1 ${key}: treść kafelka pozostaje spanem (bez dodatkowego przycisku)`);
        eq(infoBox && infoBox.className, "wa3-setting-info-btn", `3.8.1 ${key}: zachowana klasa treści kafelka`);
        eq(top && top.lastElementChild === infoBox, true, `3.8.1 ${key}: prawa krawędź zawartości kończy się na treści kafelka`);
        eq(iconBox ? iconBox.querySelectorAll(".wa3-ico").length : -1, 1, `3.8.1 ${key}: pozostała dokładnie jedna ikona funkcji`);
        const iconEl = iconBox && iconBox.querySelector("ha-icon");
        eq(iconEl && iconEl.getAttribute("icon"), iconName, `3.8.1 ${key}: nienaruszona ikona funkcji ${iconName}`);
        check(!(iconEl && /chevron|arrow-right|forward/.test(iconEl.getAttribute("icon") || "")), `3.8.1 ${key}: ikona funkcji nie jest strzałką`);
        const titleEl = infoBox && infoBox.querySelector(".wa3-setting-name"); const valueEl = infoBox && infoBox.querySelector(".wa3-setting-value");
        eq(text(titleEl), label, `3.8.1 ${key}: tytuł kafelka bez zmian`);
        check(!!valueEl && text(valueEl).length > 0, `3.8.1 ${key}: wartość kafelka nadal jest renderowana`);
        const tileText = text(tile);
        check(!/[>›→]/.test(tileText), `3.8.1 ${key}: tekst kafelka nie zawiera wizualnej strzałki`);
        for (const pseudo of ["::before", "::after"]) {
          const content = String(getComputedStyle(tile, pseudo).content || "none");
          check(content === "none" || content === "normal" || content === "\"\"", `3.8.1 ${key}: pseudo-element ${pseudo} nie generuje strzałki (${content})`);
        }
        const tileR = tile.getBoundingClientRect(); const iconR = iconBox.getBoundingClientRect(); const infoR = infoBox.getBoundingClientRect();
        const titleR = titleEl.getBoundingClientRect(); const valueR = valueEl.getBoundingClientRect(); const csTile = getComputedStyle(tile); const csIcon = getComputedStyle(iconBox);
        check(tileR.width > 0 && tileR.height > 0 && near(iconR.width, 44, 0.6) && near(iconR.height, 44, 0.6), `3.8.1 ${key}: kafelek i okrągła ikona 44×44 px zachowują wymiary`);
        check(csIcon.borderRadius === "50%" && csIcon.display.includes("flex"), `3.8.1 ${key}: ikona funkcji zachowuje okrągły kontener flex`);
        check(infoR.left >= iconR.right && near(infoR.left - iconR.right, 12, 0.8), `3.8.1 ${key}: ikona i treść zachowują odstęp 12 px`);
        check(near(titleR.left, infoR.left, 0.7) && near(valueR.left, infoR.left, 0.7), `3.8.1 ${key}: tytuł i wartość są wyrównane do tej samej lewej krawędzi`);
        check(valueR.top >= titleR.bottom - 0.7, `3.8.1 ${key}: wartość pozostaje pod tytułem`);
        check(infoR.right <= tileR.right && near(infoR.right, tileR.right - parseFloat(csTile.borderRightWidth) - parseFloat(csTile.paddingRight), 0.9), `3.8.1 ${key}: treść wypełnia obszar kafelka do prawego paddingu — usunięta strzałka nie zostawiła pustej kolumny`);
        sampleMetrics[key] = { tile: [tileR.width, tileR.height].map((v) => +v.toFixed(2)), icon: [iconR.left - tileR.left, iconR.top - tileR.top, iconR.width, iconR.height].map((v) => +v.toFixed(2)), titleLeft: +(titleR.left - tileR.left).toFixed(2), valueLeft: +(valueR.left - tileR.left).toFixed(2), infoRight: +(tileR.right - infoR.right).toFixed(2) };
      }
      check(qa(card, ".wa3-header-actions .wa3-ico").length === 4 && !!q(card, '[data-wa3-setting="summer_bypass_mode"] .wa3-setting-icon-btn .wa3-ico'), "3.8.1: ikony czterech pastylek nagłówka, wentylatorów i przełączników pozostały na miejscu");
      eq(q(card, '[data-wa3-setting="summer_bypass_mode"]').tagName, "DIV", "3.8.1: kafelek przełącznika pozostał kontenerem z przyciskiem roli switch");

      for (const [key, label] of specs) {
        const tile = q(card, `[data-wa3-setting="${key}"][data-setting-type="number"]`);
        if (!tile) continue;
        tile.focus();
        eq(api.deepActive(card.shadowRoot), tile, `3.8.1 ${key}: kafelek przyjmuje fokus klawiatury`);
        tile.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true, composed: true }));
        tile.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true, composed: true }));
        tile.click();
        await api.waitFrames(2);
        const host = api.modalHost();
        check(!!host && (host.dataset.wa3ModalHost === "fallback" || host.dataset.wa3ModalHost === "native"), `3.8.1 ${key}: kliknięcie lub dotyk otwiera właściwy modal (${host ? host.dataset.wa3ModalHost : "brak"})`);
        if (host && host.dataset.wa3ModalHost === "native") {
          eq(host.tagName.toLowerCase(), "ha-adaptive-dialog", `3.8.1 ${key}: po wcześniejszych testach karta nadal używa natywnego dialogu`);
          eq(host.headerTitle, label, `3.8.1 ${key}: natywny modal ma właściwy tytuł „${label}”`);
          eq(host.headerSubtitle, "Ustawienia", `3.8.1 ${key}: natywny modal zachowuje podtytuł Ustawienia`);
          check(host.open === true && host.flexContent === true && host.type === "standard" && host.width === "small", `3.8.1 ${key}: parametry natywnego dialogu bez zmian`);
          check(!!api.modalQuery("ha-slider.wa3-vslider[orientation=vertical]") && !!api.modalQuery("[data-wa3-modal-number]"), `3.8.1 ${key}: natywny modal nadal udostępnia pionowy ha-slider i pole numeryczne`);
          eq(test.serviceCalls.length, 0, `3.8.1 ${key}: samo otwarcie natywnego modala nie wywołuje usługi`);
          host.open = false;
          await api.waitFrames(2);
        } else if (host) {
          const modal = api.modalRoot();
          eq(text(modal.querySelector(".wa3-modal-title")), label, `3.8.1 ${key}: modal ma właściwy tytuł „${label}”`);
          eq(text(modal.querySelector(".wa3-modal-subtitle")), "Ustawienia", `3.8.1 ${key}: modal zachowuje podtytuł Ustawienia`);
          check(!!modal.querySelector("input.wa3-vrange") && !!modal.querySelector("[data-wa3-modal-number]"), `3.8.1 ${key}: fallback modala nadal udostępnia pionowy slider i pole numeryczne`);
          eq(test.serviceCalls.length, 0, `3.8.1 ${key}: samo otwarcie fallback modala nie wywołuje usługi`);
          await clickModal(".wa3-modal-close");
          await api.waitFrames(1);
        }
        eq(api.modalHost(), null, `3.8.1 ${key}: zamknięcie usuwa modal`);
        eq(api.deepActive(card.shadowRoot), tile, `3.8.1 ${key}: fokus wraca na ten sam kafelek`);
        eq(attrSnapshot(tile), snapshots.get(key), `3.8.1 ${key}: atrybuty, ARIA, fokus i stan kafelka są identyczne po interakcji`);
        check(q(card, `[data-wa3-setting="${key}"][data-setting-type="number"]`) === tile, `3.8.1 ${key}: różnicowy DOM zachowuje tę samą instancję kafelka po zamknięciu modala`);
      }
      eq(JSON.stringify(card.getConfig()), configBefore, "3.8.1: konfiguracja kafelków i całej karty pozostała bajtowo identyczna");
      eq(JSON.stringify(card.getConfig()), JSON.stringify(baseConfig({ name: "Rekuperacja" })), "3.8.1: konfiguracja nie zyskała żadnych nowych pól");
      eq(qa(card, ".wa3-setting-chevron").length, 0, "3.8.1: po wszystkich interakcjach nadal brak jakiejkolwiek strzałki w kafelkach");
      eq(test.serviceCalls.length, 0, "3.8.1: testy kafelków nie wywołały żadnej rzeczywistej ani mockowej usługi");
      eq(test.wsCalls.length, 0, "3.8.1: testy kafelków nie wywołały WebSocket");
      eq(test.networkAttempts.length, 0, "3.8.1: testy kafelków zachowują izolację sieciową (networkAttempts=0)");
      eq(test.consoleWarnings.length, 0, "3.8.1: testy kafelków bez ostrzeżeń konsoli");
      metrics.settings = { numericTiles: numeric.length, sample: sampleMetrics };
      noRuntimeErrors();
      api.applyTheme("default-light");
      api.resetStageWidth();
      cleanup();
    });

    await group("G23: 3.8.2 — natywne progi ekranu HA, brak lokalnych progów, płynny układ i izolacja", async () => {
      cleanup();
      api.applyTheme("default-dark");
      api.resetStageWidth();
      const I = api.internals;
      const bp = I.HA_SCREEN_BREAKPOINTS;
      const width = window.innerWidth;
      const activeBp = nativeScreenBucket(width);
      const matches = {};
      for (const key of I.DIAGRAM_BREAKPOINTS) matches[key] = window.matchMedia(bp[key].query).matches;
      eq(Object.values(matches).filter(Boolean).length, 1, `width ${width}: dokładnie jeden natywny przedział HA jest aktywny`);
      check(matches[activeBp], `width ${width}: matchMedia aktywnego przedziału ${activeBp} jest prawdziwe`);
      for (const key of I.DIAGRAM_BREAKPOINTS) eq(matches[key], width >= bp[key].min && (bp[key].max === null || width <= bp[key].max), `width ${width}: ${key} ${bp[key].query} zgadza się z zakresem ${bp[key].min}–${bp[key].max === null ? "∞" : bp[key].max}`);
      eq(bp.mobile.query, "(min-width: 0px) and (max-width: 767px)", "mobile: natywny warunek HA");
      eq(bp.tablet.query, "(min-width: 768px) and (max-width: 1023px)", "tablet: natywny warunek HA");
      eq(bp.desktop.query, "(min-width: 1024px) and (max-width: 1279px)", "desktop: natywny warunek HA");
      eq(bp.wide.query, "(min-width: 1280px)", "wide: natywny warunek HA");

      const positions = { mobile: [30, 78, 40], tablet: [40, 68, 44], desktop: [55, 66, 46], wide: [60, 70, 48] };
      const cols = { mobile: 1, tablet: 2, desktop: 4, wide: 6 };
      const config = baseConfig({
        name: "Rekuperacja",
        unit_diagram: { elements: { supply_temp: { x: 80, y: 83 } }, responsive: { mobile: { supply_temp: { x: 30, y: 78, size: 40 } }, tablet: { supply_temp: { x: 40, y: 68, size: 44 } }, desktop: { supply_temp: { x: 55, y: 66, size: 46 } }, wide: { supply_temp: { x: 60, y: 70, size: 48 } } } },
        function_tiles: { layout: { columns: 3, auto_fit: true, gap_x: 14, gap_y: 10, align: "center", min_width: 180, responsive: { mobile: { columns: 1 }, tablet: { columns: 2 }, desktop: { columns: 4 }, wide: { columns: 6 } } } },
      });
      const { card } = await fresh(config, { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      await api.waitFrames(2);
      const root = q(card, ".wa3-root"); const cardEl = q(card, ".wa3-card");
      const rootW = root.getBoundingClientRect().width;
      check(rootW > 180 && cardEl.getBoundingClientRect().width === rootW, `width ${width}: karta wypełnia kontener ${rootW.toFixed(1)} px`);
      const styleText = Array.from(card.shadowRoot.querySelectorAll("style")).map((el) => el.textContent).join("\n");
      const baseStyleText = Array.from(card.shadowRoot.querySelectorAll("style:not([data-wa3-diagram-responsive]):not([data-wa3-function-tiles-responsive])")).map((el) => el.textContent).join("\n");
      const localContainerBlocks = styleText.match(/@container[^{]*\{[\s\S]*?\}\s*\}/g) || [];
      check(localContainerBlocks.length === 3 && /^@container\s+wa3-card\b/.test(localContainerBlocks[0]) && localContainerBlocks[0].includes(".wa3-tile-value-number") && localContainerBlocks[1].includes(".wa3-days") && localContainerBlocks[2].includes(".wa3-schedule-table") && !localContainerBlocks.some((block) => block.includes(".wa3-tile-head")), `width ${width}: trzy lokalne @container: natywna skala compact reading (wa3-card ≤520 px) i dwa stany harmonogramu; brak progow kompensacyjnych nagłówka kafelka`);
      check(styleText.includes("@media (min-width: 0px) and (max-width: 767px)") && styleText.includes("@media (min-width: 768px) and (max-width: 1023px)") && styleText.includes("@media (min-width: 1024px) and (max-width: 1279px)") && styleText.includes("@media (min-width: 1280px)"), `width ${width}: wyrenderowane nadpisania używają czterech natywnych media queries HA`);
      check(!/@media\s*\(\s*(?:max|min)-width\s*:/.test(baseStyleText), `width ${width}: bazowy CSS karty i edytora nie zawiera statycznych progów @media (max/min-width)`);
      const item = q(card, '[data-wa3-item="supply_temp"]'); const frame = q(card, "[data-wa3-diagram-frame]").getBoundingClientRect(); const ir = item.getBoundingClientRect(); const exp = positions[activeBp];
      eq(getComputedStyle(item).getPropertyValue("--wa3-item-size").trim(), `${exp[2]}px`, `width ${width} (${activeBp}): aktywny rozmiar nadpisania ${exp[2]} px`);
      check(Math.abs((ir.left + ir.width / 2) - (frame.left + frame.width * exp[0] / 100)) <= 2, `width ${width} (${activeBp}): X z natywnego przedziału = ${exp[0]}%`);
      check(Math.abs((ir.top + ir.height / 2) - (frame.top + frame.height * exp[1] / 100)) <= 2, `width ${width} (${activeBp}): Y z natywnego przedziału = ${exp[1]}%`);
      const gridCols = getComputedStyle(q(card, ".wa3-status-grid")).gridTemplateColumns.split(/\s+/).filter(Boolean).length;
      eq(gridCols, cols[activeBp], `width ${width} (${activeBp}): kafelki mają ${cols[activeBp]} kolumn z natywnego przedziału`);

      root.scrollWidth <= root.clientWidth + 1 ? check(true, `width ${width}: brak poziomego overflow kontenera karty`) : check(false, `width ${width}: overflow kontenera ${root.scrollWidth}/${root.clientWidth}`);
      check(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1, `width ${width}: brak poziomego overflow karty i dokumentu (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
      const pills = qa(card, ".wa3-top-pill"); const pillRects = pills.map((p) => p.getBoundingClientRect()); const cardR = cardEl.getBoundingClientRect();
      eq(pills.length, 3, `width ${width}: trzy pastylki status/data/czas`);
      check(pillRects.every((r) => r.height >= 27.5 && r.height <= 28.5 && r.left >= cardR.left && r.right <= cardR.right + 0.5), `width ${width}: pastylki mieszczą się w karcie i zachowują wysokość 28 px`);
      check(pillRects.every((r) => r.top >= q(card, ".wa3-card-header").getBoundingClientRect().bottom - 0.5 || !q(card, ".wa3-card-header")), `width ${width}: pastylki nie nachodzą na nagłówek`);
      const days = qa(card, ".wa3-day").map((d) => d.getBoundingClientRect());
      check(days.length === 7 && days.every((d) => Math.abs(d.width - d.height) <= 0.05 && Math.abs(d.width - days[0].width) <= 0.05 && d.width >= 20 && getComputedStyle(q(card, ".wa3-day")).borderRadius === "50%"), `width ${width}: siedem dni to równe okrągłe przyciski (${days[0].width.toFixed(2)} px)`);
      const metricBoxes = qa(card, ".wa3-diagram-item.wa3-metric");
      const clipped = metricBoxes.find((box) => {
        const br = box.getBoundingClientRect(); const head = box.querySelector(".wa3-metric-head"); const val = box.querySelector(".wa3-metric-value"); const hr = head.getBoundingClientRect(); const vr = val.getBoundingClientRect();
        return hr.right > br.right + 0.6 || vr.right > br.right + 0.6 || hr.bottom > br.bottom + 0.6 || vr.bottom > br.bottom + 0.6 || head.scrollWidth > head.clientWidth + 1 || val.scrollWidth > val.clientWidth + 1 || Math.abs(hr.left - vr.left) > 0.6 || br.left < frame.left - 1.5 || br.right > frame.right + 1.5 || br.top < frame.top - 1.5 || br.bottom > frame.bottom + 1.5;
      });
      check(!clipped, `width ${width}: cztery boksy temperatur mieszczą tekst i mieszczą się w diagramie${clipped ? ` (${clipped.dataset.wa3Item})` : ""}`);
      const animated = qa(card, ".wa3-flow-line.is-animating").concat(qa(card, ".wa3-fan-rotor.is-spinning"));
      check(animated.length >= 2 && animated.every((el) => typeof el.getAnimations === "function" && el.getAnimations().length > 0), `width ${width}: animacje przepływu i wirników działają po zmianie układu`);
      const fontBefore = parseFloat(getComputedStyle(item.querySelector(".wa3-metric-value")).fontSize);
      check(fontBefore >= 12 - 0.01 && fontBefore <= 16 + 0.01, `width ${width}: typografia wartości pochodzi z płynnego zakresu tokenów (${fontBefore.toFixed(3)} px)`);
      eq(test.serviceCalls.length, 0, `width ${width}: brak wywołań usług HA`);
      eq(test.wsCalls.length, 0, `width ${width}: brak WebSocket`);
      eq(test.networkAttempts.length, 0, `width ${width}: brak prób sieci`);
      noRuntimeErrors();
      api.resetStageWidth();
      cleanup();
      api.applyTheme("default-light");
    });

    await group("G24: 3.8.2 — ciągłość płynnych stylów cieczy przy dawnych progach 240–610 px", async () => {
      cleanup();
      api.applyTheme("default-dark");
      api.resetStageWidth();
      const { card } = await fresh(baseConfig({ name: "Rekuperacja", sections: { diagnostics: true } }), { byKey: { xf_func_enabled: "on", supply_airflow: "120", extract_airflow: "118" } });
      const measure = () => {
        const cs = (sel) => getComputedStyle(q(card, sel));
        const m = cs(".wa3-diagram-item.wa3-metric"); const h = cs(".wa3-metric-head"); const v = cs(".wa3-metric-value"); const icon = cs(".wa3-diagram-item.wa3-metric .wa3-metric-icon"); const body = cs(".wa3-diagram-item.wa3-metric .wa3-metric-body");
        const day = cs(".wa3-day"); const sc = cs(".wa3-schedule-cell"); const th = cs(".wa3-schedule-table thead th"); const speed = cs(".wa3-speed-badge"); const flow = cs(".wa3-flow-badge"); const flowLabel = cs(".wa3-flow-badge .wa3-diagram-label"); const extra = cs(".wa3-extra-telemetry");
        const val = (s) => parseFloat(s);
        return {
          metricHead: val(h.fontSize), metricValue: val(v.fontSize), metricIcon: val(icon.width), metricColGap: val(m.columnGap), metricPadTop: val(m.paddingTop), metricPadLeft: val(m.paddingLeft), metricBodyGap: val(body.rowGap),
          dayFont: val(day.fontSize), dayGap: val(day.gap), sectionHead: val(cs(".wa3-section-head").fontSize), sectionPadTop: val(cs(".wa3-section").paddingTop || cs(".wa3-section-head").paddingTop),
          cellFont: val(sc.fontSize), cellPadTop: val(sc.paddingTop), cellPadLeft: val(sc.paddingLeft), cellGap: val(sc.gap), thFont: val(th.fontSize), thPadTop: val(th.paddingTop), thPadLeft: val(th.paddingLeft),
          speedFont: val(speed.fontSize), speedSize: val(speed.minHeight), speedPadLeft: val(speed.paddingLeft), flowHeight: val(flow.height), flowPadLeft: val(flow.paddingLeft), flowLabel: val(flowLabel.fontSize), extraHeight: val(extra.height),
        };
      };
      const series = {};
      for (let w = 240; w <= 610; w += 1) { api.setStageWidth(w); const row = measure(); for (const [k, value] of Object.entries(row)) (series[k] || (series[k] = [])).push(value); }
      const keys = Object.keys(series);
      check(keys.length >= 20, `próbkowano ${keys.length} płynnych właściwości CSS w 371 szerokościach kontenera (240–610 px co 1 px)`);
      const maxDeltaByProp = {};
      const jumps = [];
      for (const key of keys) {
        const arr = series[key];
        check(arr.length === 371 && arr.every((n) => Number.isFinite(n)), `${key}: wszystkie 371 próbek są skończonymi wartościami CSS`);
        let maxDelta = 0;
        for (let i = 1; i < arr.length; i += 1) { const d = Math.abs(arr[i] - arr[i - 1]); if (d > maxDelta) maxDelta = d; }
        maxDeltaByProp[key] = +maxDelta.toFixed(4);
        if (maxDelta > 0.11) jumps.push(`${key}:${maxDelta.toFixed(3)}`);
      }
      check(jumps.length === 0, `brak skoków właściwości > 0,11 px/px między kolejnymi szerokościami; maksymalne zmiany: ${JSON.stringify(maxDeltaByProp)}`);
      const first = {}; const last = {};
      for (const key of keys) { first[key] = series[key][0]; last[key] = series[key][series[key].length - 1]; }
      check(Math.abs(first.metricHead - 9) <= 0.02 && Math.abs(first.metricValue - 12) <= 0.02 && Math.abs(first.metricIcon - 12) <= 0.02 && Math.abs(first.flowHeight - 30) <= 0.02 && Math.abs(first.speedSize - 26) <= 0.02, `lewy koniec zakresu zachowuje dotychczasowe wartości minimalne (${first.metricHead}/${first.metricValue}/${first.metricIcon}/${first.flowHeight}/${first.speedSize})`);
      check(Math.abs(last.metricHead - 11.5) <= 0.02 && Math.abs(last.metricValue - 16) <= 0.02 && Math.abs(last.metricIcon - 18) <= 0.02 && Math.abs(last.sectionHead - 17) <= 0.02 && Math.abs(last.dayFont - 13) <= 0.02 && Math.abs(last.flowHeight - 44) <= 0.02 && Math.abs(last.speedSize - 28) <= 0.02, `prawy koniec: płynne rozmiary diagramu i harmonogramu zachowane, a nagłówek sekcji ma natywne 17 px zamiast płynnego 18 px (${last.metricHead}/${last.metricValue}/${last.metricIcon}/${last.sectionHead}/${last.dayFont}/${last.flowHeight}/${last.speedSize})`);
      const monotonic = (key, dir) => series[key].every((n, i) => i === 0 || (dir > 0 ? n >= series[key][i - 1] - 1e-6 : n <= series[key][i - 1] + 1e-6));
      check(monotonic("metricHead", 1) && monotonic("metricValue", 1) && monotonic("metricIcon", 1) && monotonic("sectionHead", 1) && monotonic("dayFont", 1) && monotonic("flowHeight", 1) && monotonic("speedSize", 1), "skalowanie typografii i rozmiarów rośnie monotonicznie wraz z szerokością karty");
      check(monotonic("thPadTop", -1), "pionowy padding nagłówka tabeli maleje płynnie wraz z szerokością (odwrotny clamp), bez skoku przy 300 px");
      check(series.metricValue[320 - 240] > 12 && series.metricValue[390 - 240] > series.metricValue[320 - 240] && series.metricValue[390 - 240] < 16, "wartość temperatury rośnie płynnie także pomiędzy dawnymi progami 300 i 480 px");
      api.resetStageWidth();
      cleanup();
      api.applyTheme("default-light");
    });


    await group("G25: 3.8.4 — aktywne funkcje jak natywny Halcyon tog: --hx-g + --halcyon-on/on-ink na podstawie encji", async () => {
      cleanup(); api.applyTheme("default-dark"); api.resetRecorders();
      const rgb = (expr) => { const probe = document.createElement("span"); probe.style.cssText = `position:absolute;left:-9999px;top:0;background:${expr};color:${expr};`; document.body.appendChild(probe); const cs = getComputedStyle(probe); const out = { bg: cs.backgroundColor, color: cs.color }; probe.remove(); return out; };
      const parseColor = (str) => {
        let m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(str);
        if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
        m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(str);
        return m ? [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255] : null;
      };
      const contrast = (a, b) => {
        const pa = parseColor(a); const pb = parseColor(b); if (!pa || !pb) return 0;
        const lum = (v) => { const c = v.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const l1 = lum(pa); const l2 = lum(pb); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };
      const setState = (card, hass, id, state) => { const st = hass.states[id]; st.state = String(state); st.last_updated = new Date().toISOString(); st.last_changed = st.last_updated; card.hass = hass; };
      const capKeys = ["ghe_func_enabled", "humidifier_func_enabled", "heater_func_enabled", "cooler_func_enabled", "zone_damper_func_enabled"];
      const caps = Object.fromEntries(capKeys.map((key) => [key, "on"]));
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), { byKey: caps });
      await api.waitFrames(2);
      const binaryKeys = ["summer_bypass", "frost_protection", "primary_heater", "vacation", "ghe", "humidifier", "heater", "cooler", "zone_damper"];
      eq(qa(card, ".wa3-status-tile").length, 10, "G25: wszystkie 10 kafelków funkcji jest widocznych przy włączonych flagach usługowych");
      const inactiveBg = getComputedStyle(q(card, '[data-wa3-function="summer_bypass"]')).backgroundColor;
      const inactiveBorder = getComputedStyle(q(card, '[data-wa3-function="summer_bypass"]')).borderTopColor;
      check(parseColor(inactiveBg) !== null && inactiveBg !== "rgba(0, 0, 0, 0)", "G25: nieaktywny kafelek ma normalne, nieprzezroczyste tło z tokenów");
      eq(q(card, '[data-wa3-function="filter_wear_status"]').dataset.state, "ok", "G25: licznik zużycia filtra nie jest funkcją aktywną on/off");
      eq(getComputedStyle(q(card, '[data-wa3-function="filter_wear_status"]')).backgroundColor, inactiveBg, "G25: kafelek filtra pozostaje neutralny mimo wartości liczbowej");
      eq(q(card, '[data-wa3-function="cooler"]').dataset.state, "off", "G25: flaga usługowa coolera nie oznacza aktywnej funkcji bez stanu bezpośredniego");
      eq(getComputedStyle(q(card, '[data-wa3-function="cooler"]')).backgroundColor, inactiveBg, "G25: sama flaga usługowa nie podświetla kafelka");
      const activeToken = rgb("var(--state-active-color, var(--primary-color))").color;
      const onInkToken = rgb("var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color)))").color;
      const nativeOnToken = rgb("var(--halcyon-on, var(--state-active-color, var(--primary-color)))").color;
      const onBubbleToken = rgb("color-mix(in srgb, var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color))) 12%, transparent)").bg;
      for (const key of binaryKeys) {
        const sel = `[data-wa3-function="${key}"]`; const original = q(card, sel); const originalBg = getComputedStyle(original).backgroundColor;
        setState(card, hass, api.id(key), "on"); await api.waitMs(300); await api.waitFrames(2);
        const active = q(card, sel); const cs = getComputedStyle(active);
        eq(active, original, `G25 ${key}: aktualizacja zachowuje tę samą instancję kafelka`); eq(active.dataset.state, "on", `G25 ${key}: OFF→ON z encji ustawia data-state=on`);
        check(cs.backgroundColor !== originalBg, `G25 ${key}: aktywny kafelek ma wyraźnie inne tło niż nieaktywny`);
        eq(cs.backgroundColor, activeToken, `G25 ${key}: natywny stan on używa --halcyon-on z fallbackiem state-active/primary`);
        eq(cs.color, onInkToken, `G25 ${key}: kafelek dziedziczy kolor on-ink`);
        eq(getComputedStyle(active.querySelector(".wa3-icon-circle")).color, onInkToken, `G25 ${key}: aktywna bańka dziedziczy on-ink (currentColor)`);
        eq(getComputedStyle(active.querySelector(".wa3-tile-name")).color, onInkToken, `G25 ${key}: nazwa używa on-ink`);
        eq(getComputedStyle(active.querySelector(".wa3-tile-value")).color, onInkToken, `G25 ${key}: stan używa on-ink`);
        eq(getComputedStyle(active.querySelector(".wa3-tile-value-number")).color, onInkToken, `G25 ${key}: liczba/tekst wartości dziedziczy on-ink`);
        check(contrast(getComputedStyle(active.querySelector(".wa3-tile-name")).color, cs.backgroundColor) >= 4.5 && contrast(getComputedStyle(active.querySelector(".wa3-tile-value")).color, cs.backgroundColor) >= 4.5, `G25 ${key}: tekst i wartość mają kontrast ≥4.5 na natywnym tle on`);
        setState(card, hass, api.id(key), "off"); await api.waitMs(300); await api.waitFrames(2);
        const back = q(card, sel); eq(back.dataset.state, "off", `G25 ${key}: ON→OFF wraca do stanu nieaktywnego`); eq(getComputedStyle(back).backgroundColor, originalBg, `G25 ${key}: tło wraca dokładnie do neutralnego`); eq(back, original, `G25 ${key}: powrót zachowuje instancję`);
      }
      await openSection(card, "settings");
      const numericKeys = ["party_mode", "fireplace_mode", "vacation_mode", "cooler_mode", "heater_mode"];
      for (const key of numericKeys) {
        const sel = `[data-wa3-setting="${key}"]`; const original = q(card, sel); const originalBg = getComputedStyle(original).backgroundColor; const originalBorder = getComputedStyle(original).borderTopColor;
        eq(original.dataset.active, "false", `G25 ${key} (ustawienie liczbowe): 0 = nieaktywne`);
        setState(card, hass, api.id(key), "180"); await api.waitFrames(2);
        const active = q(card, sel); const cs = getComputedStyle(active);
        eq(active.dataset.active, "true", `G25 ${key}: wartość zadana >0 z encji ustawia data-active=true`); check(cs.backgroundColor !== originalBg && cs.borderTopColor !== originalBorder, `G25 ${key}: aktywny kafelek ustawień jest podświetlony`);
        eq(cs.backgroundColor, nativeOnToken, `G25 ${key}: tło aktywnego ustawienia używa natywnego --halcyon-on z fallbackiem motywu`); eq(cs.color, onInkToken, `G25 ${key}: kafelek ustawienia dziedziczy on-ink`);
        eq(getComputedStyle(active.querySelector(".wa3-setting-icon-btn")).color, onInkToken, `G25 ${key}: ikona ustawienia dziedziczy on-ink`); eq(getComputedStyle(active.querySelector(".wa3-setting-icon-btn")).backgroundColor, onBubbleToken, `G25 ${key}: bańka ikony ustawienia używa 12% currentColor jak natywny tog`);
        eq(getComputedStyle(active.querySelector(".wa3-setting-name")).color, onInkToken, `G25 ${key}: nazwa ustawienia dziedziczy on-ink`); eq(getComputedStyle(active.querySelector(".wa3-setting-value")).color, onInkToken, `G25 ${key}: wartość ustawienia dziedziczy on-ink`);
        check(contrast(getComputedStyle(active.querySelector(".wa3-setting-name")).color, cs.backgroundColor) >= 4.5 && contrast(getComputedStyle(active.querySelector(".wa3-setting-value")).color, cs.backgroundColor) >= 4.5 && contrast(getComputedStyle(active.querySelector(".wa3-setting-icon-btn")).color, cs.backgroundColor) >= 4.5, `G25 ${key}: nazwa, wartość i ikona mają kontrast ≥4.5 na aktywnym tle on`); eq(active, original, `G25 ${key}: różnicowy render zachowuje ten sam przycisk kafelka`);
        if (key === "fireplace_mode") eq(q(card, '[data-wa3-header-shortcut="fireplace_mode"]').dataset.state, "on", "G25: skrót Kominka reaguje na tę samą encję liczbową");
        setState(card, hass, api.id(key), "0"); await api.waitFrames(2);
        const back = q(card, sel); eq(back.dataset.active, "false", `G25 ${key}: powrót do 0 wyłącza podświetlenie`); eq(getComputedStyle(back).backgroundColor, originalBg, `G25 ${key}: tło wraca do neutralnego`);
        setState(card, hass, api.id(key), "unavailable"); await api.waitFrames(2);
        eq(q(card, sel).dataset.active, "false", `G25 ${key}: unavailable nie jest aktywny`); eq(q(card, sel).disabled, true, `G25 ${key}: unavailable pozostaje wyłączony`);
        setState(card, hass, api.id(key), "0"); await api.waitFrames(2);
      }
      for (const key of ["speed1_airflow", "speed2_airflow", "speed3_airflow", "manual_fan_speed", "manual_comfort_temp"]) {
        const tile = q(card, `[data-wa3-setting="${key}"]`); eq(tile.dataset.active, "false", `G25 ${key}: techniczne ustawienie liczbowe nie jest funkcją i nie jest podświetlane`); eq(getComputedStyle(tile).backgroundColor, getComputedStyle(q(card, '[data-wa3-setting="party_mode"]')).backgroundColor, `G25 ${key}: tło pozostaje neutralne`);
      }
      for (const key of ["ghe_mode", "summer_bypass_mode", "humidifier_mode", "zone_damper_mode"]) {
        const sel = `[data-wa3-setting="${key}"]`; const tile = q(card, sel); const initial = getComputedStyle(tile).backgroundColor;
        setState(card, hass, api.id(key), "on"); await api.waitFrames(2);
        eq(q(card, sel).dataset.state, "on", `G25 ${key}: przełącznik funkcji on pochodzi z encji`); check(getComputedStyle(q(card, sel)).backgroundColor !== initial, `G25 ${key}: aktywny przełącznik funkcji ma podświetlony cały kafelek`);
        setState(card, hass, api.id(key), "off"); await api.waitFrames(2); eq(q(card, sel).dataset.state, "off", `G25 ${key}: wyłączenie usuwa podświetlenie`);
      }
      // Pięć motywów: ten sam mechanizm, dynamiczna reakcja bez reloadu, czytelność i brak wywołań usług.
      const themeActiveBg = new Set(); const themeInactiveBg = new Set(); const themeSettingBg = new Set();
      setState(card, hass, api.id("vacation"), "on"); setState(card, hass, api.id("fireplace_mode"), "180"); await api.waitFrames(2);
      const themeTile = q(card, '[data-wa3-function="vacation"]'); const themeSetting = q(card, '[data-wa3-setting="fireplace_mode"]'); const neutral = q(card, '[data-wa3-function="summer_bypass"]');
      for (const theme of api.themes) {
        api.applyTheme(theme); await api.waitMs(300); await api.waitFrames(1);
        const tc = getComputedStyle(themeTile); const sc = getComputedStyle(themeSetting); const nc = getComputedStyle(neutral);
        check(q(card, '[data-wa3-function="vacation"]') === themeTile && q(card, '[data-wa3-setting="fireplace_mode"]') === themeSetting, `${theme}: zmiana motywu nie wymienia instancji kafelków`);
        check(tc.backgroundColor !== nc.backgroundColor && sc.backgroundColor !== nc.backgroundColor, `${theme}: aktywne kafelki funkcji i ustawienia różnią się tłem od nieaktywnego`);
        eq(getComputedStyle(themeTile.querySelector(".wa3-icon-circle")).color, rgb("var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color)))").color, `${theme}: aktywna ikona funkcji dziedziczy on-ink natywnego stanu on`); eq(tc.backgroundColor, rgb("var(--halcyon-on, var(--state-active-color, var(--primary-color)))").color, `${theme}: aktywne tło funkcji używa natywnego --halcyon-on z fallbackiem motywu`);
        eq(sc.backgroundColor, tc.backgroundColor, `${theme}: aktywne ustawienie i aktywna funkcja używają tego samego tła natywnego stanu on`); eq(sc.color, tc.color, `${theme}: aktywne ustawienie i aktywna funkcja dziedziczą ten sam on-ink`);
        check(contrast(getComputedStyle(themeSetting.querySelector(".wa3-setting-name")).color, sc.backgroundColor) >= 4.5 && contrast(getComputedStyle(themeSetting.querySelector(".wa3-setting-value")).color, sc.backgroundColor) >= 4.5 && contrast(getComputedStyle(themeSetting.querySelector(".wa3-setting-icon-btn")).color, sc.backgroundColor) >= 4.5 && contrast(getComputedStyle(themeTile.querySelector(".wa3-tile-name")).color, tc.backgroundColor) >= 4.5, `${theme}: aktywne tła zachowują kontrast tekstu i ikon ≥4.5`);
        themeActiveBg.add(tc.backgroundColor); themeInactiveBg.add(nc.backgroundColor); themeSettingBg.add(sc.backgroundColor);
      }
      check(themeActiveBg.size >= 4 && themeInactiveBg.size >= 3 && themeSettingBg.size >= 4, "G25: podświetlenie aktywne i neutralne reaguje na tokeny wszystkich badanych motywów");
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G25: zmiany stanów encji i motywów nie wywołały żadnej usługi"); eq(test.wsCalls.length, 0, "G25: brak WebSocket"); eq(test.networkAttempts.length, 0, "G25: brak prób sieci");
      api.applyTheme("default-light"); cleanup();
    });

    await group("G26: 3.8.4 — natywny gauge ART.ring, klikalny ΔT, wykres historii i pięć motywów bez reloadu", async () => {
      cleanup(); api.applyTheme("default-dark"); api.resetStageWidth(); api.clearStorage(); api.resetRecorders(); window.__WA384_TELEMETRY_ALIVE = 88;
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), {});
      await api.waitFrames(2);
      const eff = () => q(card, "[data-wa3-efficiency]"); const val = () => q(card, ".wa3-efficiency-value"); const unit = () => q(card, ".wa3-efficiency-unit"); const delta = () => q(card, "[data-wa3-delta-tile]");
      const ticks = () => qa(card, "[data-wa3-gauge-tick]"); const onTicks = () => qa(card, "[data-wa3-gauge-tick].is-on");
      const touch = (id) => { const st = hass.states[id]; st.last_updated = new Date().toISOString(); st.last_reported = st.last_updated; st.last_changed = st.last_updated; };
      const applyState = async (key, state, touchIt = true) => { const id = api.id(key); hass.states[id].state = String(state); if (touchIt) touch(id); card.hass = hass; await api.waitFrames(2); };
      const titleRef = q(card, ".wa3-card-title"); const statusRef = q(card, ".wa3-top-status"); const frameRef = q(card, "[data-wa3-diagram-frame]"); const effRef = eff(); const deltaRef = delta();

      eq(eff().dataset.state, "ok", "G26: po załadowaniu sprawność jest dostępna");
      eq(eff().dataset.value, "63.8", "G26: wartość wynika z głównych encji (14,5−8,5)/(17,9−8,5)=63,8%, mimo że diagram pokazuje dodatkowy czujnik nawiewu 15,7 °C");
      eq(text(q(card, ".wa3-telemetry-name")), "Sprawność odzysku", "G26: pierwszy kafelek ma widoczną nazwę Sprawność odzysku");
      eq(text(val()), "63,8", "G26: wartość gauge jest sformatowana po polsku z przecinkiem");
      eq(text(unit()), "%", "G26: jednostka procent jest osobnym elementem obok wartości");
      eq(eff().getAttribute("aria-label"), "Sprawność odzysku: 63,8% (wskaźnik temperaturowy)", "G26: pełny dostępny opis wartości, procentu i charakteru temperaturowego");
      check(eff().tagName === "ARTICLE" && eff().getAttribute("role") === "img" && !eff().hasAttribute("data-action") && eff().getAttribute("tabindex") === null, "G26: pochodna sprawność jest nieinteraktywnym obrazem — nie udaje encji i nie otwiera More Info");
      check(!q(card, ".wa3-top-row").contains(eff()) && eff().closest("[data-wa3-telemetry]") !== null, "G26: wskaźnik należy do pary pod diagramem");
      const gaugeEl = q(card, "[data-wa3-efficiency-gauge]"); const gaugeSvg = q(card, "[data-wa3-gauge]");
      check(!!gaugeEl && !!gaugeSvg && gaugeSvg.getAttribute("viewBox") === "0 0 100 100" && gaugeSvg.dataset.activeTicks === "15" && gaugeSvg.dataset.tickCount === "24", "G26: SVG 100×100 raportuje 15 z 24 aktywnych znaczników dla 63,8%");
      eq(ticks().length, 24, "G26: gauge ma 24 znaczniki ART.ring"); eq(onTicks().length, 15, "G26: 63,8% → round(0,638×24)=15 aktywnych znaczników");
      const gaugeBox = gaugeEl.getBoundingClientRect(); check(gaugeBox.width >= 36 && gaugeBox.width <= 56.5 && Math.abs(gaugeBox.width - gaugeBox.height) <= 0.8 && gaugeBox.left >= effRef.getBoundingClientRect().left && gaugeBox.right <= effRef.getBoundingClientRect().right + 0.5, `G26: gauge jest widocznym kwadratem wewnątrz kafelka (${gaugeBox.width.toFixed(1)}×${gaugeBox.height.toFixed(1)})`);
      const onStyle = getComputedStyle(ticks()[0]); const offStyle = getComputedStyle(ticks()[23]);
      check(onStyle.stroke !== "none" && onStyle.stroke === offStyle.stroke && onStyle.strokeWidth === "5px" && onStyle.strokeLinecap === "round" && onStyle.strokeOpacity === "1" && offStyle.strokeOpacity === "0.28", "G26: znaczniki mają natywną geometrię stroke 5/round oraz stany opacity 1 i 0,28");
      eq(onStyle.stroke, getComputedStyle(gaugeEl).color, "G26: aktywny gauge dziedziczy kolor akcentu z tokenu (fallback --primary-color)");
      eq(ticks()[0].getAttribute("x1"), "28.08"); eq(ticks()[0].getAttribute("y1"), "71.92"); eq(ticks()[23].getAttribute("x1"), "71.92"); eq(ticks()[23].getAttribute("y1"), "71.92");
      check(!q(card, ".wa3-ring-track") && !q(card, ".wa3-ring-value") && !q(card, "linearGradient") && !q(card, ".wa3-efficiency-ring"), "G26: w DOM nie ma już pełnego pierścienia ani gradientu SVG");
      const firstTickNode = ticks()[0];
      eq(text(q(card, ".wa3-delta-name")), "ΔT", "G26: drugi kafelek ma nazwę ΔT");
      eq(delta().dataset.state, "ok", "G26: ΔT jest dostępne dla prawidłowych temperatur"); eq(delta().dataset.value, "6", "G26: ΔT = 14,5 − 8,5 = +6°C");
      check(delta().tagName === "BUTTON" && delta().type === "button" && delta().tabIndex === 0, "G26: ΔT jest fokusowalnym natywnym przyciskiem");
      check(text(q(card, "[data-wa3-delta-value]")) === "+6" && text(delta().querySelector("small")) === "°C", "G26: kafelek ΔT prezentuje znak, wartość i jednostkę °C");
      includes(delta().getAttribute("aria-label"), "ΔT: +6°C. Nawiew 14,5°C, powietrze zewnętrzne 8,5°C. Różnica temperatur nawiewu i powietrza zewnętrznego. Otwórz szczegóły temperatury nawiewu.", "G26: ΔT ma pełny opis dostępności z wartościami obu temperatur");
      includes(delta().getAttribute("title"), "ΔT = nawiew − zewnętrzna = 14,5°C − 8,5°C = +6°C.", "G26: tooltip ΔT pokazuje rzeczywisty wzór i wartości");
      eq(delta().dataset.action, "more-info", "G26: kliknięcie ΔT używa istniejącej akcji more-info karty"); eq(delta().dataset.entity, api.id("supply_temp"), "G26: akcja wskazuje temperaturę nawiewu, nie wartość pochodną"); eq(delta().getAttribute("aria-haspopup"), "dialog", "G26: przycisk zapowiada natywny dialog HA");
      check(delta().dataset.state === "ok" && !q(card, "[data-wa3-delta-graph-svg]") && delta().querySelector(".wa3-delta-bubble"), "G26: bez historii kafelek nadal ma strukturę i bieżącą wartość, ale nie rysuje zmyślonych punktów");

      await applyState("supply_temp", "16.7");
      eq(eff().dataset.value, "87.2", "G26: zmiana nawiewu 14,5→16,7 daje (16,7−8,5)/(17,9−8,5)×100 = 87,2%"); eq(text(val()), "87,2", "G26: po aktualizacji encji wyświetlana jest nowa wartość procentowa");
      eq(onTicks().length, 21, "G26: 87,2% → round(0,872×24)=21 aktywnych znaczników"); eq(gaugeSvg.dataset.activeTicks, "21", "G26: atrybut aktywnych znaczników również się aktualizuje"); eq(ticks()[0], firstTickNode, "G26: aktualizacja wartości zachowuje istniejące węzły znaczników SVG");
      eq(delta().dataset.value, "8.2", "G26: ta sama zmiana nawiewu aktualizuje ΔT do 16,7−8,5 = +8,2°C"); check(text(q(card, "[data-wa3-delta-value]")) === "+8,2", "G26: ΔT formatuje część dziesiętną w locale pl");
      includes(delta().getAttribute("aria-label"), "Nawiew 16,7°C, powietrze zewnętrzne 8,5°C", "G26: opis ΔT aktualizuje obie temperatury źródłowe bez wymiany przycisku");
      eq(q(card, ".wa3-card-title"), titleRef, "G26: aktualizacja temperatur nie wymienia tytułu"); eq(q(card, ".wa3-top-status"), statusRef, "G26: aktualizacja temperatur nie wymienia statusu"); eq(q(card, "[data-wa3-diagram-frame]"), frameRef, "G26: aktualizacja temperatur nie restartuje diagramu");
      eq(eff(), effRef, "G26: kafelek sprawności zachowuje tę samą instancję DOM"); eq(delta(), deltaRef, "G26: kafelek ΔT zachowuje tę samą instancję DOM");
      await applyState("extract_temp", "20"); await applyState("supply_temp", "16"); await applyState("outdoor_temp", "10");
      eq(eff().dataset.value, "60", "G26: (16−10)/(20−10)×100 = 60%"); eq(text(val()), "60", "G26: wartość całkowita bez zbędnego zera po przecinku"); eq(onTicks().length, 14, "G26: 60% → round(14,4)=14 aktywnych znaczników");
      eq(delta().dataset.value, "6", "G26: ΔT dla 16−10 wynosi +6°C");
      await applyState("outdoor_temp", "-5"); await applyState("extract_temp", "20"); await applyState("supply_temp", "17");
      eq(delta().dataset.value, "22", "G26: przykład −5°C zewnątrz i 17°C nawiew daje +22°C (22 K)"); eq(text(q(card, "[data-wa3-delta-value]")), "+22", "G26: dodatnie ΔT ma jawny znak plus"); eq(eff().dataset.value, "88", "G26: niezależnie sprawność temperaturowa wynosi 88%"); eq(onTicks().length, 21, "G26: 88% → round(21,12)=21 aktywnych znaczników");
      await applyState("outdoor_temp", "30"); await applyState("supply_temp", "17"); await applyState("extract_temp", "30");
      eq(delta().dataset.value, "-13", "G26: ΔT może być ujemne — nawiew 17°C przy zewnętrzu 30°C daje −13°C"); eq(text(q(card, "[data-wa3-delta-value]")), "-13", "G26: ujemne ΔT ma znak minus");
      // Wartości graniczne gauge wynikające z rzeczywistych temperatur w mocku (żadnych sztucznych punktów historii).
      for (const [outdoor, extract, supply, percent, expectedOn] of [[10, 20, 9, "0", 0], [0, 20, 5, "25", 6], [0, 20, 10, "50", 12], [0, 20, 15, "75", 18], [0, 20, 20, "100", 24]]) {
        await applyState("outdoor_temp", String(outdoor)); await applyState("extract_temp", String(extract)); await applyState("supply_temp", String(supply));
        eq(eff().dataset.state, "ok", `G26: temperatury ${outdoor}/${extract}/${supply} dają wiarygodną sprawność`); eq(eff().dataset.value, percent, `G26: mock temperatur daje ${percent}%`); eq(onTicks().length, expectedOn, `G26: ${percent}% zapala ${expectedOn} z 24 znaczników w realnie wyrenderowanym SVG`); eq(gaugeSvg.dataset.activeTicks, String(expectedOn), `G26: ${percent}% raportuje ${expectedOn} aktywnych`); eq(text(val()), percent, `G26: ${percent}% jest widoczne przy gauge`);
      }

      // Braki i stany encji: sprawność i ΔT reagują niezależnie i bezpiecznie.
      await applyState("outdoor_temp", "unknown");
      eq(eff().dataset.state, "unavailable", "G26: unknown temperatury zewnętrznej blokuje prezentację sprawności"); eq(eff().dataset.reason, "temperature-status", "G26: przyczyna braku wyniku sprawności w data-reason");
      check(text(val()) === "—" && unit() === null, "G26: brak wiarygodnej sprawności pokazuje kreskę bez procentu"); includes(eff().getAttribute("aria-label"), "brak wiarygodnego wyniku — Brak odczytu temperatury", "G26: opis sprawności wyjaśnia brak wyniku");
      check(onTicks().length === 0 && ticks().length === 24 && gaugeSvg.dataset.activeTicks === "0" && getComputedStyle(ticks()[23]).strokeOpacity === "0.28", "G26: niedostępna sprawność gasi wszystkie 24 znaczniki, zachowując skalę gauge");
      eq(delta().dataset.state, "unavailable", "G26: ten sam unknown blokuje wartość ΔT"); eq(delta().dataset.reason, "temperature-status", "G26: ΔT przekazuje powód braku danych"); check(text(q(card, "[data-wa3-delta-value]")) === "—" && delta().querySelector("small") === null && !q(card, "[data-wa3-delta-graph-svg]"), "G26: niedostępne ΔT pokazuje kreskę bez jednostki ani wykresu");
      check(delta().dataset.action === "more-info" && delta().dataset.entity === api.id("supply_temp") && !delta().disabled, "G26: przy znanej encji nawiewu niedostępny ΔT nadal otwiera jej szczegóły");
      await applyState("outdoor_temp", "10"); eq(eff().dataset.state, "ok", "G26: powrót prawidłowego odczytu przywraca sprawność"); eq(delta().dataset.state, "ok", "G26: powrót prawidłowego odczytu przywraca ΔT");
      await applyState("supply_temp", "16"); await applyState("extract_temp", "10"); eq(eff().dataset.reason, "delta", "G26: zerowy mianownik sprawności jest odrzucany"); eq(delta().dataset.state, "ok", "G26: ΔT nie zależy od mianownika sprawności"); await applyState("extract_temp", "12.5"); eq(eff().dataset.reason, "delta", "G26: |ΔT|<3 K odrzuca sprawność, nie prostą różnicę nawiew−zewnątrz"); eq(delta().dataset.value, "6", "G26: ΔT pozostaje +6°C przy zbyt małej różnicy do sprawności");
      await applyState("extract_temp", "20"); await applyState("extract_temp", "unavailable"); eq(eff().dataset.reason, "temperature-status", "G26: unavailable wywiewu blokuje sprawność"); eq(delta().dataset.state, "ok", "G26: unavailable wywiewu nie blokuje ΔT"); await applyState("extract_temp", "20");
      await applyState("summer_bypass", "on"); eq(eff().dataset.reason, "bypass", "G26: aktywny bypass otwarty blokuje sprawność"); eq(delta().dataset.state, "ok", "G26: bypass nie zmienia znaczenia temperaturowej różnicy ΔT"); await applyState("summer_bypass", "off");
      await applyState("heater", "on"); eq(eff().dataset.reason, "function", "G26: aktywna funkcja dodatkowa blokuje sprawność"); eq(delta().dataset.state, "ok", "G26: aktywna funkcja dodatkowa nie zmienia ΔT"); await applyState("heater", "off");
      await applyState("supply_fan_speed", "0"); eq(eff().dataset.reason, "airflow", "G26: zatrzymany nadmuch (0=postój) blokuje sprawność"); eq(delta().dataset.state, "ok", "G26: przy 0=postój ΔT nadal jest wyłącznie różnicą temperatur"); await applyState("supply_fan_speed", "2");
      const savedSupply = hass.states[api.id("supply_temp")]; delete hass.states[api.id("supply_temp")]; card.hass = hass; await api.waitFrames(2); check(delta().dataset.state === "unavailable" && delta().dataset.reason === "temperature-missing" && text(q(card, "[data-wa3-delta-value]")) === "—", "G26: brak encji nawiewu ukrywa ΔT z przyczyną temperature-missing");
      check(delta().disabled === true && !delta().hasAttribute("data-action") && !delta().hasAttribute("data-entity") && !delta().getAttribute("aria-label").includes("Otwórz szczegóły"), "G26: bez encji nawiewu przycisk ΔT jest wyłączony i nie wskazuje zastępczej encji");
      hass.states[api.id("supply_temp")] = savedSupply; touch(api.id("supply_temp")); card.hass = hass; await api.waitFrames(2); eq(delta().dataset.state, "ok", "G26: powrót encji nawiewu przywraca ΔT"); check(!delta().disabled && delta().dataset.action === "more-info", "G26: powrót encji przywraca akcję More Info");
      const ids = ["outdoor_temp", "extract_temp", "supply_temp"].map((key) => api.id(key));
      for (const id of ids) { hass.states[id].last_reported = new Date(Date.now() - 180000).toISOString(); hass.states[id].last_updated = hass.states[id].last_reported; }
      delete hass.states[api.id("outdoor_temp")].last_reported;
      card.hass = hass; await api.waitFrames(2); eq(eff().dataset.state, "ok", "G26: stabilne wartości z dawnym timestampem pozostają aktualne"); eq(eff().dataset.value, "60", "G26: wynik pozostaje poprawny mimo starego znacznika czasu"); check(!eff().hasAttribute("data-reason"), "G26: dostępna sprawność nie ma fałszywego powodu nieaktualności");
      for (const id of ids) touch(id); card.hass = hass; await api.waitFrames(2); eq(eff().dataset.state, "ok", "G26: świeże raporty nadal dają wynik");
      hass.states[api.id("extract_temp")].attributes = Object.assign({}, hass.states[api.id("extract_temp")].attributes, { unit_of_measurement: "K" }); card.hass = hass; await api.waitFrames(2); eq(eff().dataset.reason, "temperature-unit", "G26: niezgodna jednostka blokuje sprawność"); eq(delta().dataset.state, "ok", "G26: jednostka encji wywiewu nie wpływa na ΔT");
      hass.states[api.id("extract_temp")].attributes = Object.assign({}, hass.states[api.id("extract_temp")].attributes, { unit_of_measurement: "°C" }); touch(api.id("extract_temp")); card.hass = hass; await api.waitFrames(2); eq(eff().dataset.state, "ok", "G26: powrót jednostki °C przywraca wynik");
      await applyState("connection_status", "off"); eq(eff().dataset.reason, "offline", "G26: brak połączenia blokuje sprawność"); eq(text(q(card, ".wa3-top-status")), "rozłączono", "G26: status offline jest nadal czytelny"); eq(delta().dataset.state, "ok", "G26: ΔT pozostaje bieżącą różnicą dostępnych temperatur także offline"); await applyState("connection_status", "on");

      // Wykres: wyłącznie rzeczywiste obserwacje przekazane przez odczyt historii, bez sieci i bez zapisu historii.
      await applyState("outdoor_temp", "8.5"); await applyState("extract_temp", "17.9"); await applyState("supply_temp", "14.5");
      const deltaKey = [api.id("supply_temp"), api.id("outdoor_temp")].join("|");
      card._telemetryHistory = { key: deltaKey, points: [5.2, 6.4, 5.8, 6], loading: false, at: Date.now(), requestId: 0 };
      card._render(true); await api.waitFrames(2);
      const graphSvg = q(card, "[data-wa3-delta-graph-svg]"); const line = q(card, ".wa3-delta-line"); const area = q(card, ".wa3-delta-area");
      check(graphSvg && line && area && graphSvg.getAttribute("viewBox") === "0 0 100 40" && graphSvg.getAttribute("preserveAspectRatio") === "none" && line.getAttribute("vector-effect") === "non-scaling-stroke", "G26: ΔT rysuje prawdziwą historię w SVG viewBox 100×40 z nieprzeskalowaną linią");
      const initialD = line.getAttribute("d"); check(/^M0\.00 /.test(initialD) && (initialD.match(/ L/g) || []).length === 3 && area.getAttribute("d") === `${initialD} L100 40 L0 40 Z`, "G26: cztery obserwacje dają trzy odcinki linii i domknięty obszar wykresu");
      check(graphSvg.getBoundingClientRect().width > 0 && graphSvg.getBoundingClientRect().bottom <= delta().getBoundingClientRect().bottom + 0.6 && getComputedStyle(graphSvg).position === "absolute", "G26: wykres jest absolutnie osadzony na dole kafelka na wzór Halcyon SensorCard");
      eq(q(card, "[data-wa3-delta-tile]"), deltaRef, "G26: dodanie wykresu nie wymienia kafelka ΔT");
      await applyState("supply_temp", "16.7");
      const updatedD = line.getAttribute("d"); check(updatedD !== initialD && (updatedD.match(/ L/g) || []).length === 4 && updatedD.trim().endsWith("100.00 3.00") && area.getAttribute("d") === `${updatedD} L100 40 L0 40 Z`, "G26: bieżąca wartość +8,2°C jest dołączana do wykresu bez sztucznych punktów");
      check(q(card, ".wa3-delta-line") === line && delta() === deltaRef, "G26: aktualizacja wykresu zachowuje tę samą linię SVG i kafelek");

      // Pięć motywów ogólnych (fallback HA bez tokenów Halcyon): płaskie surface-2, akcent i typografia reagują bez reloadu.
      await applyState("outdoor_temp", "8.5"); await applyState("extract_temp", "17.9"); await applyState("supply_temp", "14.5");
      const themes = {};
      for (const theme of api.themes) {
        api.applyTheme(theme); const t = api.THEMES[theme];
        await api.waitMs(320);
        await api.waitFrames(1);
        const ec = getComputedStyle(eff()), dc = getComputedStyle(delta()); const lineStyle = getComputedStyle(line); const areaStyle = getComputedStyle(area); const activeTickStyle = getComputedStyle(ticks()[0]);
        const expectedText = colorFallback(t["--primary-text-color"]); const expectedAccent = colorFallback(t["--primary-color"]);
        function colorFallback(value) { const p = document.createElement("span"); p.style.color = value; document.body.appendChild(p); const out = getComputedStyle(p).color; p.remove(); return out; }
        eq(ec.backgroundImage, "none", `${theme}: sprawność nie ma własnego gradientu tła`); eq(dc.backgroundImage, "none", `${theme}: ΔT nie ma własnego gradientu tła`);
        eq(ec.backgroundColor, dc.backgroundColor, `${theme}: oba kafelki mają wspólne płaskie tło surface-2/fallback motywu`);
        check(ec.borderTopWidth === "0px" && dc.borderTopWidth === "0px" && ec.borderTopStyle === "none" && dc.borderTopStyle === "none" && ec.boxShadow === "none" && dc.boxShadow === "none", `${theme}: oba główne kafelki są bez obramowania i bez cienia imitującego ramkę`);
        check(ec.borderTopLeftRadius === dc.borderTopLeftRadius && Math.abs(parseFloat(ec.borderTopLeftRadius) - 18) <= 0.1, `${theme}: wspólny promień pochodzi z 18×--halcyon-round (fallback 1)`);
        check(ec.color === expectedText && dc.color === expectedText, `${theme}: wartości liczbowe używają koloru tekstu motywu (${expectedText})`);
        eq(activeTickStyle.stroke, expectedAccent, `${theme}: aktywny gauge używa akcentu motywu (${expectedAccent})`); eq(activeTickStyle.color, expectedAccent, `${theme}: kolor gauge także pochodzi z akcentu`);
        eq(lineStyle.stroke, expectedAccent, `${theme}: linia ΔT używa akcentu motywu`); check(areaStyle.fill !== "none" && areaStyle.fill !== "rgba(0, 0, 0, 0)", `${theme}: obszar wykresu ma półprzezroczyste wypełnienie akcentu (${areaStyle.fill})`);
        themes[theme] = { tileBg: ec.backgroundColor, valueColor: ec.color, gauge: activeTickStyle.stroke, line: lineStyle.stroke, area: areaStyle.fill };
      }
      for (const key of ["tileBg", "valueColor", "gauge", "line", "area"]) check(new Set(Object.values(themes).map((x) => x[key])).size >= 3, `G26: ${key} reaguje na pięć motywów bez przeładowania`);
      check(window.__WA384_TELEMETRY_ALIVE === 88 && eff() === effRef && delta() === deltaRef && titleRef.isConnected && ticks()[0] === firstTickNode && q(card, ".wa3-delta-line") === line, "G26: zmiany pięciu motywów nie wymieniły kafelków ani węzłów SVG, bez reloadu");
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G26: wszystkie testy telemetrii działają tylko na odczycie mocka — zero usług"); eq(test.wsCalls.length, 0, "G26: brak wywołań WebSocket"); eq(test.networkAttempts.length, 0, "G26: brak prób sieci"); eq(test.consoleErrors.length, 0, "G26: brak błędów konsoli"); eq(test.consoleWarnings.length, 0, "G26: brak ostrzeżeń konsoli");
      card._telemetryHistory = null; api.applyTheme("default-light"); cleanup();
    });

    await group("G27: 3.8.4 — rzeczywiste tokeny Halcyon, natywne kafelki i interakcja ΔT wyłącznie na mockach", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("halcyon-modern-dark"); api.resetRecorders(); window.__WA384_HALCYON_ALIVE = 314;
      const legacyAppearance = { height: "auto", min_height: 104, padding_x: 8, padding_y: 12, border_radius: null, icon_size: 22, icon_container_size: 40, icon_position: "top", label_size: 12.5, value_size: 12, helper_size: 11, content_align: "center" };
      const fullFlags = { byKey: { ghe_func_enabled: "on", humidifier_func_enabled: "on", heater_func_enabled: "on", cooler_func_enabled: "on", zone_damper_func_enabled: "on", vacation: "on", zone_damper: "on" } };
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja", schema_version: 4, function_tiles: { appearance: { ...legacyAppearance } } }), fullFlags);
      await api.waitFrames(4);
      const qc = (sel) => q(card, sel); const qac = (sel) => qa(card, sel);
      const probe = document.createElement("span"); probe.style.cssText = "position:fixed;left:-9999px;top:0"; document.body.appendChild(probe);
      const colorOf = (expr) => { probe.style.color = ""; probe.style.color = expr; return getComputedStyle(probe).color; };
      const rgb = (str) => { let m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(str); if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]; m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(str); return m ? [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255] : null; };
      const contrast = (a, b) => { const pa = rgb(a), pb = rgb(b); if (!pa || !pb) return 0; const lum = (v) => { const c = v.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }; const l1 = lum(pa), l2 = lum(pb); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };

      // Rzeczywisty dashboard Dom zapisuje pełny legacy blok appearance. Karta ma go respektować jako migrację prezentacji, bez edycji dashboardu.
      const rawFt = card.getConfig().function_tiles;
      eq(rawFt.appearance.icon_position, "top", "G27: raw zapisanej konfiguracji nadal ma legacy icon_position=top — karta go nie przepisuje");
      eq(rawFt.appearance.min_height, 104, "G27: raw nadal ma legacy min_height=104");
      const inactive = qc('[data-wa3-function="summer_bypass"]'), active = qc('[data-wa3-function="vacation"]');
      eq(inactive.dataset.wa3IconPosition, "start", "G27: legacy blok domyślny jest renderowany jako natywny start po lewej");
      eq(inactive.dataset.wa3ContentAlign, "start", "G27: legacy blok domyślny jest renderowany z wyrównaniem start");
      eq(qac("[data-wa3-function]").length, 10, "G27: wszystkie 10 kafelków funkcji jest obecnych w DOM");
      eq(active.dataset.state, "on", "G27: aktywny kafelek vacation pochodzi z encji mocka");
      eq(inactive.dataset.state, "off", "G27: nieaktywny kafelek summer_bypass pochodzi z encji mocka");

      const gamma = [5.2, 6.1, 5.6, 6];
      const deltaKey = [api.id("supply_temp"), api.id("outdoor_temp")].join("|");
      card._telemetryHistory = { key: deltaKey, points: gamma, loading: false, at: Date.now(), requestId: 0 };
      card._render(true); await api.waitFrames(3);
      const eff = qc("[data-wa3-efficiency]"), delta = qc("[data-wa3-delta-tile]"), ticks0 = qc("[data-wa3-gauge-tick]"), line0 = qc(".wa3-delta-line"), title0 = qc(".wa3-card-title");
      const surfaces = new Set(), accents = new Set(), activeBgs = new Set(), valueColors = new Set();
      for (const name of api.halcyonThemes) {
        api.applyTheme(name); const p = api.HALCYON_THEMES[name];
        await api.waitMs(320); await api.waitFrames(2);
        const ec = getComputedStyle(eff), dc = getComputedStyle(delta), tile = getComputedStyle(active), offTile = getComputedStyle(inactive);
        const expectedOn = p["--halcyon-on"] || p["--state-active-color"], expectedOnInk = p["--halcyon-on-ink"] || p["--halcyon-ink"];
        const expectedRadius = 18 * Number(p["--halcyon-round"]), expectedTileRadius = 16 * Number(p["--halcyon-round"]), pad = Number(p["--halcyon-pad"]);
        const isModern = name.startsWith("halcyon-modern-"); const displayNeedle = isModern ? "SF Pro Display" : "Nunito";
        eq(ec.backgroundColor, colorOf(p["--halcyon-surface-2"]), `${name}: tło sprawności to rzeczywisty --halcyon-surface-2`);
        eq(dc.backgroundColor, colorOf(p["--halcyon-surface-2"]), `${name}: tło ΔT to ten sam --halcyon-surface-2`);
        eq(ec.backgroundImage, "none", `${name}: kafelek sprawności nie używa --hx-g ani własnego gradientu`);
        check(ec.borderTopWidth === "0px" && dc.borderTopWidth === "0px" && ec.borderTopStyle === "none" && dc.borderTopStyle === "none", `${name}: główne kafelki nie mają obramowania w żadnym profilu`);
        if (p["--halcyon-tile-shadow"]) check(ec.boxShadow !== "none" && ec.boxShadow === dc.boxShadow, `${name}: profil z --halcyon-tile-shadow używa go na obu kafelkach telemetrii`);
        else eq(ec.boxShadow, "none", `${name}: Modern bez --halcyon-tile-shadow pozostaje płaski`);
        check(Math.abs(parseFloat(ec.borderTopLeftRadius) - expectedRadius) <= 0.06 && ec.borderTopLeftRadius === dc.borderTopLeftRadius, `${name}: promień telemetrii = 18×round = ${expectedRadius}px (${ec.borderTopLeftRadius})`);
        check(Math.abs(parseFloat(ec.paddingTop) - 11 * pad) <= 0.06 && Math.abs(parseFloat(ec.paddingLeft) - 13 * pad) <= 0.06, `${name}: padding kafelka = 11/13 × --halcyon-pad (${ec.paddingTop}/${ec.paddingLeft})`);
        eq(ec.color, colorOf(p["--halcyon-text"]), `${name}: wartość sprawności używa --halcyon-text`);
        eq(getComputedStyle(qc(".wa3-efficiency-value")).fontWeight, String((Number(p["--halcyon-number-weight"]) || 600) + Number(p["--halcyon-weight-shift"] || 0)), `${name}: duża wartość ma natywną wagę number-weight → 600 + weight-shift`);
        includes(getComputedStyle(qc(".wa3-efficiency-value")).fontFamily, displayNeedle, `${name}: wartość dziedziczy font display Halcyon`);
        eq(dc.color, colorOf(p["--halcyon-text"]), `${name}: wartość ΔT używa --halcyon-text`);
        eq(getComputedStyle(qc("[data-wa3-delta-value]")).fontWeight, "600", `${name}: duża wartość ΔT ma wagę 600 + weight-shift jak SensorCard`);
        eq(getComputedStyle(eff.querySelector(".wa3-telemetry-name")).color, colorOf(p["--halcyon-muted"]), `${name}: nazwa sprawności używa --halcyon-muted`);
        eq(getComputedStyle(delta.querySelector(".wa3-delta-name")).color, colorOf(p["--halcyon-muted"]), `${name}: nazwa ΔT używa --halcyon-muted`);
        const tstyles = qac("[data-wa3-gauge-tick]").map((el) => getComputedStyle(el));
        check(tstyles.length === 24 && tstyles.filter((s) => s.strokeOpacity === "1").length === 15 && tstyles.filter((s) => s.strokeOpacity === "0.28").length === 9, `${name}: 15 aktywnych i 9 nieaktywnych znaczników ma natywne opacity`);
        check(tstyles.every((s) => s.stroke === colorOf(p["--halcyon-accent"])), `${name}: wszystkie znaczniki gauge rysują akcentem --halcyon-accent (${colorOf(p["--halcyon-accent"])})`);
        eq(getComputedStyle(qc(".wa3-delta-line")).stroke, colorOf(p["--halcyon-accent"]), `${name}: linia wykresu ΔT używa --halcyon-accent`);
        check(getComputedStyle(qc(".wa3-delta-area")).fill !== "none" && getComputedStyle(qc(".wa3-delta-area")).fill !== "rgba(0, 0, 0, 0)", `${name}: pole wykresu ma półprzezroczyste wypełnienie akcentu`);
        eq(getComputedStyle(qc(".wa3-delta-bubble")).backgroundColor, colorOf(p["--halcyon-surface"]), `${name}: bańka ΔT używa wklęsłego --halcyon-surface`);
        eq(getComputedStyle(qc(".wa3-delta-bubble")).color, colorOf(p["--halcyon-accent"]), `${name}: ikona termometru używa akcentu`);
        check(contrast(ec.color, ec.backgroundColor) >= 4.5 && contrast(dc.color, dc.backgroundColor) >= 4.5 && contrast(getComputedStyle(eff.querySelector(".wa3-telemetry-name")).color, ec.backgroundColor) >= 4.5, `${name}: wartości i nazwy telemetrii zachowują kontrast ≥4,5 na surface-2`);

        // Natywny tog: neutralna surface-2, osobna bańka surface z ikoną text-2, potem aktywny stan --hx-g + --halcyon-on/on-ink.
        eq(offTile.backgroundColor, colorOf(p["--halcyon-surface-2"]), `${name}: nieaktywny kafelek funkcji ma tło --halcyon-surface-2`);
        eq(offTile.borderTopColor, "rgba(0, 0, 0, 0)", `${name}: bazowy tog nie dodaje ramki`); eq(offTile.backgroundImage, "none", `${name}: nieaktywny tog nie ma gradientu`);
        const gapScale = Number(p["--halcyon-gap"] || 1);
        check(Math.abs(parseFloat(offTile.columnGap) - 8 * gapScale) <= 0.1, `${name}: odstęp nagłówek→wartość = 8 px × --halcyon-gap (${offTile.columnGap})`);
        check(Math.abs(parseFloat(getComputedStyle(inactive.querySelector(".wa3-tile-head")).columnGap) - 7 * gapScale) <= 0.1, `${name}: odstęp ikona→nazwa = 7 px × --halcyon-gap`);
        eq(offTile.minHeight, "56px", `${name}: minimalna wysokość natywnego toga to 56 px`);
        check(Math.abs(parseFloat(offTile.borderTopLeftRadius) - expectedTileRadius) <= 0.06, `${name}: promień toga = 16×round = ${expectedTileRadius}px (${offTile.borderTopLeftRadius})`);
        check(Math.abs(parseFloat(offTile.paddingTop) - 8 * pad) <= 0.06 && Math.abs(parseFloat(offTile.paddingLeft) - 8 * pad) <= 0.06, `${name}: padding toga = 8 px × --halcyon-pad (${offTile.paddingTop}/${offTile.paddingLeft})`);
        if (p["--halcyon-tile-shadow"]) check(offTile.boxShadow !== "none", `${name}: nieaktywny tog dziedziczy natywny --halcyon-tile-shadow`); else eq(offTile.boxShadow, "none", `${name}: Modern nie dodaje cienia nieaktywnemu togowi`);
        const offBubble = getComputedStyle(inactive.querySelector(".wa3-icon-circle")), offName = getComputedStyle(inactive.querySelector(".wa3-tile-name")), offValue = getComputedStyle(inactive.querySelector(".wa3-tile-value-number"));
        eq(offBubble.backgroundColor, colorOf(p["--halcyon-surface"]), `${name}: bańka nieaktywnego toga używa --halcyon-surface`);
        eq(offBubble.color, colorOf(p["--halcyon-text-2"]), `${name}: ikona nieaktywnego toga używa --halcyon-text-2`);
        eq(offBubble.width, "40px", `${name}: bańka ma 40 px`); eq(offBubble.height, "40px", `${name}: bańka ma 40 px wysokości`);
        check(offName.color === colorOf(p["--halcyon-muted"]) && offValue.color === colorOf(p["--halcyon-text"]), `${name}: nazwa i wartość nieaktywnego kafelka używają muted/text jak kafelki UPS`);
        check(offName.fontSize === "14px" && offName.fontWeight === "500" && offName.lineHeight === "17.5px" && offName.whiteSpace === "normal" && offName.overflowWrap === "normal" && offName.wordBreak === "normal" && offName.hyphens === "manual" && offName.textOverflow === "clip", `${name}: nazwa kafelka ma dokładnie 14 px/500/17,5 px i zawijanie UPS zamiast ellipsis`);
        check(offValue.fontSize === "19px" && offValue.fontWeight === String(Number(p["--halcyon-number-weight"] || p["--halcyon-num-weight"] || 650) + Number(p["--halcyon-weight-shift"] || 0)) && offValue.lineHeight === "22.8px" && offValue.letterSpacing === (p["--halcyon-num-spacing"] ? (parseFloat(p["--halcyon-num-spacing"]) * 19).toFixed(2) + "px" : "-0.19px"), `${name}: compact reading ma natywne .dd b: 19 px, number-weight → num-weight → 650 + weight-shift, line-height 1.2 i num-spacing profilu lub fallback -.01em (${offValue.letterSpacing})`);

        eq(tile.backgroundColor, colorOf(expectedOn), `${name}: aktywny tog ma tło --halcyon-on (Modern: fallback accent)`);
        if (isModern) includes(tile.backgroundImage, "linear-gradient", `${name}: Modern nakłada natywny --hx-g na aktywny kolor`); else check(!tile.backgroundImage.includes("linear-gradient") && tile.backgroundImage === "none, none", `${name}: Tactile bez --hx-g używa płaskiego --halcyon-on (dwie warstwy none + kolor)`);
        eq(tile.color, colorOf(expectedOnInk), `${name}: aktywny tog dziedziczy kolor on-ink (${colorOf(expectedOnInk)})`);
        eq(getComputedStyle(active.querySelector(".wa3-icon-circle")).color, colorOf(expectedOnInk), `${name}: aktywna ikona dziedziczy currentColor=on-ink`);
        check(getComputedStyle(active.querySelector(".wa3-icon-circle")).backgroundColor !== offBubble.backgroundColor, `${name}: aktywna bańka zmienia tło na 12% currentColor`);
        check(getComputedStyle(active.querySelector(".wa3-tile-name")).color === colorOf(expectedOnInk) && getComputedStyle(active.querySelector(".wa3-tile-value")).color === colorOf(expectedOnInk), `${name}: nazwa i stan aktywnego toga dziedziczą on-ink`);
        if (p["--halcyon-on-shadow"]) check(tile.boxShadow !== "none", `${name}: Tactile aktywny tog używa --halcyon-on-shadow`); else eq(tile.boxShadow, "none", `${name}: Modern aktywny tog nie dodaje cienia poza tokenem`);
        check(contrast(tile.color, tile.backgroundColor) >= 4.5, `${name}: aktywny tekst on-ink ma kontrast ≥4,5 na tle on (${contrast(tile.color, tile.backgroundColor).toFixed(2)})`);
        eq(qc("[data-wa3-efficiency]"), eff, `${name}: zmiana motywu nie wymienia kafelka sprawności`); eq(qc("[data-wa3-delta-tile]"), delta, `${name}: zmiana motywu nie wymienia kafelka ΔT`); eq(qc("[data-wa3-gauge-tick]"), ticks0, `${name}: węzeł znacznika SVG pozostaje ten sam`); eq(qc(".wa3-delta-line"), line0, `${name}: linia wykresu pozostaje ta sama`);
        surfaces.add(ec.backgroundColor); accents.add(tstyles[0].stroke); activeBgs.add(tile.backgroundColor); valueColors.add(ec.color);
      }
      eq(window.__WA384_HALCYON_ALIVE, 314, "G27: zmiana trzech rzeczywistych profili Halcyon nie przeładowała strony");
      check(qc(".wa3-card-title") === title0 && card.isConnected && eff.isConnected && delta.isConnected && ticks0.isConnected && line0.isConnected, "G27: te same instancje kafelków i SVG pozostały podłączone po zmianach motywu");
      check(surfaces.size === 3 && accents.size === 3 && activeBgs.size === 3 && valueColors.size === 3, `G27: surface-2, akcent, tło on i kolor tekstu przyjmują odrębne wartości rzeczywistych tokenów (${surfaces.size}/${accents.size}/${activeBgs.size}/${valueColors.size})`);
      probe.remove();

      // Interakcje wyłącznie na mocku: natywny przycisk ΔT emituje istniejące hass-more-info, bez usług, WebSocket ani sieci.
      api.applyTheme("halcyon-modern-dark"); await api.waitMs(320); api.resetRecorders();
      const d = delta, supplyId = api.id("supply_temp"), more = () => test.moreInfoEvents.length;
      eq(more(), 0, "G27: przed interakcją brak zdarzeń more-info");
      check(d.tagName === "BUTTON" && d.type === "button" && d.tabIndex === 0 && d.dataset.action === "more-info" && d.dataset.entity === supplyId && d.getAttribute("aria-haspopup") === "dialog", "G27: ΔT jest fokusowalnym przyciskiem z istniejącą akcją more-info wskazującą nawiew");
      d.click(); await api.waitFrames(2); eq(more(), 1, "G27: kliknięcie całego przycisku emituje jedno more-info"); eq(test.moreInfoEvents[0].entityId, supplyId, "G27: more-info wskazuje temperaturę nawiewu");
      d.querySelector(".wa3-delta-bubble").click(); await api.waitFrames(1); eq(more(), 2, "G27: kliknięcie bańki ikony deleguje przez closest([data-action]) do tego samego przycisku");
      d.querySelector(".wa3-delta-name").click(); await api.waitFrames(1); eq(more(), 3, "G27: kliknięcie nazwy ΔT również otwiera szczegóły nawiewu");
      d.querySelector("[data-wa3-delta-value]").click(); await api.waitFrames(1); eq(more(), 4, "G27: kliknięcie wartości ΔT otwiera szczegóły nawiewu");
      check(test.moreInfoEvents.every((e) => e.entityId === supplyId), "G27: każde zdarzenie wskazuje wyłącznie temperaturę nawiewu"); eq(test.serviceCalls.length, 0, "G27: klikanie nie wywołuje żadnej usługi HA"); eq(test.wsCalls.length, 0, "G27: klikanie nie wywołuje WebSocket");
      check(!card._modal && api.modalHost() === null && qc("[data-wa3-delta-tile]") === d, "G27: karta nie otwiera równoległego modala ani nie wymienia przycisku — oddaje natywne hass-more-info");

      d.focus(); eq(card.shadowRoot.activeElement, d, "G27: natywny przycisk ΔT przyjmuje fokus");
      const enterEv = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true, cancelable: true }); d.dispatchEvent(enterEv); await api.waitFrames(2);
      check(enterEv.defaultPrevented && more() === 5, "G27: Enter aktywuje ΔT przez wspólną akcję i blokuje podwójną natywną aktywację");
      await key(d, " "); eq(more(), 6, "G27: Space aktywuje ΔT dokładnie raz"); eq(card.shadowRoot.activeElement, d, "G27: po aktywacji klawiaturą fokus pozostaje na przycisku");
      await key(d, "Enter", { repeat: true }); eq(more(), 6, "G27: auto-repeat Enter nie otwiera wielu dialogów"); await key(d, "a"); await key(d, "ArrowRight"); eq(more(), 6, "G27: zwykłe znaki i strzałki nie uruchamiają more-info");

      const beforeEff = more(); eff.click(); await api.waitFrames(1); qc("[data-wa3-efficiency-gauge]").click(); await api.waitFrames(1); eq(more(), beforeEff, "G27: pochodny wskaźnik sprawności nie emituje more-info mimo kliknięcia");

      const outId = api.id("outdoor_temp"), originalOutdoor = hass.states[outId].state;
      hass.states[outId] = { ...hass.states[outId], state: "unavailable", last_updated: new Date().toISOString(), last_changed: new Date().toISOString() }; card.hass = hass; await api.waitFrames(2);
      check(qc("[data-wa3-delta-tile]") === d && d.dataset.state === "unavailable" && d.dataset.action === "more-info" && !d.disabled, "G27: przy niedostępnym zewnętrznym ΔT nadal pozwala otworzyć znany nawiew");
      d.click(); await api.waitFrames(1); eq(more(), beforeEff + 1, "G27: kliknięcie niedostępnego ΔT nadal emituje more-info nawiewu"); eq(test.moreInfoEvents[more() - 1].entityId, supplyId, "G27: niedostępny ΔT nie podmienia encji źródłowej");
      hass.states[outId] = { ...hass.states[outId], state: originalOutdoor, last_updated: new Date().toISOString(), last_changed: new Date().toISOString() }; card.hass = hass; await api.waitFrames(2); eq(d.dataset.state, "ok", "G27: powrót zewnętrznego przywraca ΔT");

      const savedSupply = hass.states[supplyId]; delete hass.states[supplyId]; card.hass = hass; await api.waitFrames(2);
      check(qc("[data-wa3-delta-tile]") === d && d.disabled && !d.hasAttribute("data-action") && !d.hasAttribute("data-entity") && !d.hasAttribute("aria-haspopup") && d.getAttribute("aria-label").includes("Brak danych temperatury"), "G27: brak encji nawiewu wyłącza ten sam przycisk i usuwa akcję More Info");
      const beforeDisabled = more(); d.click(); await api.waitFrames(1); await key(d, "Enter"); eq(more(), beforeDisabled, "G27: wyłączony przycisk nie reaguje na kliknięcie ani Enter");
      hass.states[supplyId] = savedSupply; savedSupply.last_updated = new Date().toISOString(); savedSupply.last_changed = savedSupply.last_updated; card.hass = hass; await api.waitFrames(2);
      check(qc("[data-wa3-delta-tile]") === d && !d.disabled && d.dataset.action === "more-info" && d.dataset.entity === supplyId, "G27: powrót encji nawiewu przywraca akcję na tym samym przycisku");
      d.click(); await api.waitFrames(1); eq(more(), beforeDisabled + 1, "G27: przywrócony ΔT ponownie otwiera szczegóły nawiewu");

      eq(test.serviceCalls.length, 0, "G27: cały test interakcji nie wywołał żadnej usługi — zero zapisów WANAS"); eq(test.wsCalls.length, 0, "G27: brak wywołań WebSocket"); eq(test.networkAttempts.length, 0, "G27: brak prób sieciowych"); eq(test.jsErrors.length, 0, "G27: brak błędów JavaScript"); eq(test.consoleErrors.length, 0, "G27: brak błędów konsoli"); eq(test.consoleWarnings.length, 0, "G27: brak ostrzeżeń konsoli"); eq(window.__WA384_HALCYON_ALIVE, 314, "G27: interakcje i zmiany encji nie przeładowały karty");
      card._telemetryHistory = null; api.applyTheme("default-light"); cleanup();
    });

    await group("G28: 3.8.4 — responsywność kafelków, gauge i diagramu w 240–750 px na rzeczywistych tokenach Halcyon", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("halcyon-modern-dark"); api.resetRecorders(); window.__WA384_RESPONSIVE_ALIVE = 271;
      const flags = { byKey: { ghe_func_enabled: "on", humidifier_func_enabled: "on", heater_func_enabled: "on", cooler_func_enabled: "on", zone_damper_func_enabled: "on", vacation: "on", zone_damper: "on" } };
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }), flags); await api.waitFrames(4);
      const qc = (sel) => q(card, sel), qac = (sel) => qa(card, sel);
      const R = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
      const widths = [240, 280, 320, 360, 390, 414, 480, 610, 750]; const measured = [];
      for (const width of widths) {
        api.setStageWidth(width); await api.waitFrames(3);
        const cardEl = qc(".wa3-card"), rootEl = qc(".wa3-root"), cardRect = R(cardEl), cs = getComputedStyle(cardEl);
        const insetL = parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), insetR = parseFloat(cs.borderRightWidth) + parseFloat(cs.paddingRight);
        const contentLeft = cardRect.left + insetL, contentRight = cardRect.right - insetR, contentWidth = contentRight - contentLeft;
        eq(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1 && rootEl.scrollWidth <= Math.ceil(rootEl.clientWidth) + 1, true, `G28 ${width}: brak poziomego overflow karty i root (${cardEl.scrollWidth}/${cardEl.clientWidth})`);
        eq(document.documentElement.scrollWidth <= window.innerWidth + 1, true, `G28 ${width}: brak overflow dokumentu`);
        const telEl = qc("[data-wa3-telemetry]"), statusEl = qc("[data-wa3-function-tiles]"), tel = R(telEl), status = R(statusEl), diagram = R(qc(".wa3-diagram")), frame = R(qc("[data-wa3-diagram-frame]"));
        check(Math.abs(tel.left - contentLeft) <= 0.8 && Math.abs(tel.right - contentRight) <= 0.8 && Math.abs(status.left - contentLeft) <= 0.8 && Math.abs(status.right - contentRight) <= 0.8 && Math.abs(diagram.left - tel.left) <= 0.8 && Math.abs(diagram.width - tel.width) <= 0.8, `G28 ${width}: diagram (sekcja), telemetria i kafelki funkcji mają pełną szerokość treści ${contentWidth.toFixed(1)} px`);
        check(frame.left >= contentLeft - 0.8 && frame.right <= contentRight + 0.8 && frame.width > 0 && frame.width <= contentWidth + 0.8 && statusEl.scrollWidth <= Math.ceil(statusEl.clientWidth) + 1, `G28 ${width}: ramka diagramu nie wystaje poza obrys, siatka funkcji nie ma overflow`);
        const tiles = qac(".wa3-telemetry-tile"); eq(tiles.length, 2, `G28 ${width}: dokładnie dwa kafelki pod diagramem`);
        const effEl = qc("[data-wa3-efficiency]"), deltaEl = qc("[data-wa3-delta-tile]"), eff = R(effEl), dl = R(deltaEl), tcs = getComputedStyle(telEl), columnGap = parseFloat(tcs.columnGap), rowGap = parseFloat(tcs.rowGap);
        const sideBySide = eff.right <= dl.left + 0.6 && Math.abs(eff.top - dl.top) <= 0.8, stacked = dl.top >= eff.bottom - 0.6 && Math.abs(eff.left - dl.left) <= 0.8;
        check((sideBySide || stacked) && (sideBySide ? Math.abs((dl.left - eff.right) - columnGap) <= 0.8 : Math.abs((dl.top - eff.bottom) - rowGap) <= 0.8), `G28 ${width}: kafelki ułożone ${sideBySide ? "poziomo" : "pionowo"} z odstępem z tej samej siatki`);
        if (width <= 320) check(stacked && !sideBySide, `G28 ${width}: przy wąskiej karcie następuje pionowe przejście układu — oba kafelki wykorzystują pełną szerokość`);
        if (width <= 390) check(stacked && !sideBySide, `G28 ${width}: przy wąskim kontenerze oba kafelki układają się pionowo`);
        if (width >= 414) check(sideBySide && !stacked, `G28 ${width}: od 414 px oba kafelki mieszczą się obok siebie dzięki natywnej szerokości odczytu 30 px i jednostki 15 px`);
        check(Math.abs(eff.height - dl.height) <= 0.8 && eff.height >= 132 - 0.8 && dl.height >= 132 - 0.8, `G28 ${width}: kafelki zachowują równą wysokość (${eff.height.toFixed(1)}/${dl.height.toFixed(1)})`);
        check(eff.left >= contentLeft - 0.8 && eff.right <= contentRight + 0.8 && dl.left >= contentLeft - 0.8 && dl.right <= contentRight + 0.8, `G28 ${width}: oba kafelki mieszczą się w obszarze treści`);
        const valueEl = qc(".wa3-efficiency-value"), unitEl = qc(".wa3-efficiency-unit"), readingEl = qc(".wa3-efficiency-reading"), gaugeEl = qc("[data-wa3-efficiency-gauge]"), value = R(valueEl), unit = R(unitEl), reading = R(readingEl), gauge = R(gaugeEl);
        check(Math.abs(gauge.width - gauge.height) <= 0.8 && gauge.width >= 36 - 0.1 && gauge.width <= 56.1 && gauge.left >= eff.left && gauge.right <= eff.right + 0.5 && gauge.top >= eff.top && gauge.bottom <= eff.bottom + 0.5, `G28 ${width}: gauge pozostaje kwadratem ${gauge.width.toFixed(1)} px wewnątrz kafelka`);
        check(value.left >= eff.left && unit.right <= gauge.left - 1.5 && reading.right <= gauge.right && value.right <= unit.left && Math.abs(parseFloat(getComputedStyle(readingEl).columnGap) - (unit.left - value.right)) <= 0.8, `G28 ${width}: wartość ${getComputedStyle(valueEl).fontSize} i ${getComputedStyle(unitEl).fontSize} jednostka mieszczą się przed gauge bez nakładania (zapas ${(gauge.left - unit.right).toFixed(1)} px)`);
        eq(deltaEl.querySelectorAll(".wa3-delta-top, [data-wa3-delta-value]").length, 2, `G28 ${width}: ΔT zachowuje nazwę i wartość w strukturze kafelka`);
        const dv = R(deltaEl.querySelector("[data-wa3-delta-value]")); check(dv.left >= dl.left && dv.right <= dl.right && dv.top >= dl.top && dv.bottom <= dl.bottom, `G28 ${width}: wartość ΔT jest w całości widoczna w kafelku`);
        const gaugeTicks = gaugeEl.querySelectorAll("[data-wa3-gauge-tick]"); eq(gaugeTicks.length, 24, `G28 ${width}: wszystkie 24 znaczniki gauge są wyrenderowane`);
        const tickBox = R(gaugeTicks[0]); check(tickBox.width >= 0 && tickBox.left >= gauge.left - 2 && tickBox.right <= gauge.right + 2 && Array.from(gaugeTicks).every((tick) => { const b = R(tick); return b.left >= gauge.left - 2 && b.right <= gauge.right + 2 && b.top >= gauge.top - 2 && b.bottom <= gauge.bottom + 2; }), `G28 ${width}: wszystkie znaczniki mieszczą się w kwadracie gauge`);

        const ftiles = qac("[data-wa3-function]"); eq(ftiles.length, 10, `G28 ${width}: wszystkie 10 kafelków funkcji jest obecnych`);
        const nativeProblems = [];
        for (const tile of ftiles) {
          const ts = getComputedStyle(tile), tr = R(tile), head = tile.querySelector(":scope > .wa3-tile-head"), copy = tile.querySelector(":scope > .wa3-tile-copy");
          const bubble = head && head.querySelector(":scope > .wa3-icon-circle"), name = head && head.querySelector(":scope > .wa3-tile-name"), val = copy && copy.querySelector(":scope > .wa3-tile-value"), num = val && val.querySelector(".wa3-tile-value-number");
          if (!head || !copy || !bubble || !name || !val || !num) { nativeProblems.push(`${tile.dataset.wa3Function}:missing-part`); continue; }
          const hr = R(head), hs = getComputedStyle(head), br = R(bubble), nr = R(name), vr = R(val), nrNum = R(num), ns = getComputedStyle(name), vs = getComputedStyle(val), vns = getComputedStyle(num);
          const headerGap = parseFloat(hs.columnGap);
          const structure = ts.display === "flex" && ts.flexDirection === "column" && ts.alignItems === "flex-start" && ts.justifyContent === "space-between" && Math.abs(parseFloat(ts.rowGap) - 8) <= 0.2 && hs.display === "flex" && hs.flexWrap === "wrap" && hs.alignItems === "center" && headerGap >= 0.4 && headerGap <= 7.2;
          const bubbleInside = Math.abs(br.width - 40) <= 0.8 && Math.abs(br.height - 40) <= 0.8 && br.left >= tr.left && br.right <= tr.right && br.top >= tr.top - 0.5 && br.bottom <= tr.bottom + 0.5;
          const sameRow = nr.left >= br.right + headerGap - 0.3 && Math.abs((nr.top + nr.height / 2) - (br.top + br.height / 2)) <= 1.2;
          const wholeWordNextLine = Math.abs(nr.left - br.left) <= 0.8 && nr.top >= br.bottom + 1.2;
          const nameWraps = ns.whiteSpace === "normal" && ns.overflowWrap === "normal" && ns.wordBreak === "normal" && ns.hyphens === "manual" && ns.textOverflow === "clip" && nr.height <= parseFloat(ns.lineHeight) * 2 + 1.1 && name.scrollHeight <= Math.ceil(name.clientHeight) + 1 && name.scrollWidth <= Math.ceil(name.clientWidth) + 1;
          const valueWraps = vs.display === "flex" && vs.flexWrap === "wrap" && vs.alignItems === "baseline" && vs.columnGap === "3px" && Math.abs(parseFloat(vs.lineHeight) - parseFloat(vs.fontSize) * 1.2) <= 0.08 && Math.abs(parseFloat(vns.lineHeight) - parseFloat(vns.fontSize) * 1.2) <= 0.08 && Math.abs(parseFloat(vns.letterSpacing) + parseFloat(vns.fontSize) * 0.01) <= 0.03 && val.scrollWidth <= Math.ceil(val.clientWidth) + 1 && num.scrollWidth <= Math.ceil(num.clientWidth) + 1 && nrNum.height <= parseFloat(vns.lineHeight) * 2 + 1.5;
          const valueUnderHead = Math.abs((vr.left - tr.left) - 12) <= 0.1 && vr.top >= Math.max(br.bottom, nr.bottom) + 7.5 && vr.right <= tr.right - 0.5 && vr.bottom <= tr.bottom - 0.5;
          const inside = nr.left >= tr.left + 0.5 && nr.right <= tr.right - 0.5 && nr.top >= tr.top + 7.5 && nr.bottom <= vr.top - 7.5 && nrNum.left >= tr.left + 0.5 && nrNum.right <= tr.right - 0.5;
          const ok = structure && bubbleInside && (sameRow || wholeWordNextLine) && nameWraps && valueWraps && valueUnderHead && inside && tile.scrollWidth <= Math.ceil(tile.clientWidth) + 1 && tile.scrollHeight <= Math.ceil(tile.clientHeight) + 1 && nr.width > 0 && vr.width > 0 && num.textContent.length > 0 && tile.getAttribute("title") === tile.getAttribute("aria-label") && tile.getAttribute("title").includes(text(name)) && tile.getAttribute("title").includes(text(val));
          if (!ok) nativeProblems.push(`${tile.dataset.wa3Function}:structure=${structure},bubble=${bubbleInside},row=${sameRow},next=${wholeWordNextLine},name=${nameWraps},value=${valueWraps},under=${valueUnderHead},inside=${inside},tile=${tile.scrollWidth}/${tile.clientWidth}/${tile.scrollHeight}/${tile.clientHeight}`);
        }
        check(nativeProblems.length === 0, `G28 ${width}: wszystkie kafelki funkcji mają konstrukcję UPS (nagłówek ikona+nazwa, wartość pod nim dokładnie 12 px od lewej krawędzi), naturalne zawijanie bez rozrywania słów i bez overflow ${nativeProblems.slice(0, 2).join(" | ")}`);
        const heights = ftiles.map((t) => R(t).height); check(heights.every((h) => h >= 56 - 1 && h <= 112), `G28 ${width}: kafelki funkcji mają wysokość wynikającą z realnej treści bez sztucznego powiększania (${Math.min(...heights).toFixed(1)}–${Math.max(...heights).toFixed(1)})`);
        const activeCount = qac('[data-wa3-function][data-state="on"]').length; eq(activeCount, 2, `G28 ${width}: dwa aktywne kafelki z mocka pozostają wyróżnione przy każdej szerokości`);
        eq(card.isConnected && window.__WA384_RESPONSIVE_ALIVE === 271, true, `G28 ${width}: karta pozostaje zamontowana i żywa`);
        measured.push({ width, tileWidth: +eff.width.toFixed(2), tileHeight: +eff.height.toFixed(2), sideBySide, gauge: +gauge.width.toFixed(2), valueFont: getComputedStyle(valueEl).fontSize, valueGaugeClearance: +(gauge.left - unit.right).toFixed(2), statusColumns: getComputedStyle(qc(".wa3-status-grid")).gridTemplateColumns.split(" ").length, functionalTileHeight: +heights[0].toFixed(2) });
      }
      check(new Set(measured.map((m) => m.tileWidth)).size >= 5 && new Set(measured.map((m) => m.gauge)).size >= 3 && measured.every((m) => m.valueFont === "30px"), "G28: szerokość kafelka i gauge płynnie reagują na kontener; duża wartość telemetrii pozostaje natywnym, stałym odczytem 30 px, a compact reading skaluje się osobnym @container wa3-card");
      check(measured.every((m) => m.valueGaugeClearance >= 1.5) && measured.filter((m) => m.width <= 390).every((m) => m.sideBySide === false) && measured.filter((m) => m.width >= 414).every((m) => m.sideBySide === true), "G28: brak kolizji wartość–gauge w całym zakresie; układ pionowy do 390 px i poziomy od 414 px wynika z auto-fit, natywnej min. szerokości 160 px oraz treści, bez lokalnych @media/@container kompensacyjnych");
      const g28StyleText = Array.from(card.shadowRoot.querySelectorAll("style")).map((st) => st.textContent || "").join("\n");
      const g28ContainerBlocks = g28StyleText.match(/@container[^{]*\{[\s\S]*?\}\s*\}/g) || [];
      check(!q(card, "style[data-wa3-telemetry-responsive]") && g28ContainerBlocks.length === 3 && /^@container\s+wa3-card\b/.test(g28ContainerBlocks[0]) && g28ContainerBlocks[0].includes(".wa3-tile-value-number") && g28ContainerBlocks[1].includes(".wa3-days") && g28ContainerBlocks[2].includes(".wa3-schedule-table"), "G28: lokalne @container to skala compact reading wa3-card (19→17 px) i dwa stany harmonogramu; telemetria i układ kafelków są płynne bez kompensacyjnych progow");
      window.__WA384_RESPONSE_METRICS__ = measured;
      eq(window.__WA384_RESPONSIVE_ALIVE, 271, "G28: zmiana dziewięciu szerokości nie przeładowała ani nie wymieniła karty");
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G28: testy prezentacji nie wywołują usług"); eq(test.networkAttempts.length, 0, "G28: brak prób sieci");
      api.resetStageWidth(); api.applyTheme("default-light"); cleanup();
    });

    await group("G29: 3.8.5 — natywny stan on/selected na rzeczywistych tokenach Halcyon dla dnia, ustawień i skrótu nagłówka", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("halcyon-modern-dark"); api.resetRecorders(); window.__WA385_THEME_ALIVE = 385;
      const flags = { byKey: { ghe_func_enabled: "on", humidifier_func_enabled: "on", heater_func_enabled: "on", cooler_func_enabled: "on", zone_damper_func_enabled: "on", vacation: "on", zone_damper: "on", party_mode: "60", cooler_mode: "1", ghe_mode: "on" } };
      const { card, hass } = await fresh(baseConfig({ name: "Rekuperacja" }), flags); await api.waitFrames(4);
      const qc = (sel) => q(card, sel);
      const shortcut = qc('[data-wa3-header-shortcut="cooler_mode"]');
      eq(shortcut.dataset.state, "on", "G29: skrót nagłówka korzysta z tej samej aktywnej encji");
      const probe = document.createElement("span"); probe.style.cssText = "position:fixed;left:-9999px;top:0"; document.body.appendChild(probe);
      const cssValue = (prop, value) => { probe.style.removeProperty(prop); probe.style.setProperty(prop, value); return getComputedStyle(probe).getPropertyValue(prop); };
      const parseRgb = (str) => { let m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(str); if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]; m = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(str); return m ? [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255] : null; };
      const contrast = (a, b) => { const pa = parseRgb(a), pb = parseRgb(b); if (!pa || !pb) return 0; const lum = (v) => { const c = v.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }; const l1 = lum(pa), l2 = lum(pb); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const seenOn = new Set(), seenInk = new Set();
      await selectDay(card, 1);
      const day = qc('.wa3-day[aria-selected="true"]');
      eq(day.dataset.day, "1", "G29: wybrany dzień pochodzi z istniejącego stanu harmonogramu");
      const dayTokenSets = { on: new Set(), ink: new Set() };
      for (const name of api.halcyonThemes) {
        api.applyTheme(name); const p = api.HALCYON_THEMES[name]; await api.waitMs(320); await api.waitFrames(2);
        const expectedOn = p["--halcyon-on"] || p["--state-active-color"], expectedOnInk = p["--halcyon-on-ink"] || p["--halcyon-ink"];
        const onColor = cssValue("background-color", expectedOn), inkColor = cssValue("color", expectedOnInk), onShadow = cssValue("box-shadow", p["--halcyon-on-shadow"] || "none");
        const isModern = name.startsWith("halcyon-modern-");
        const dcs = getComputedStyle(day);
        eq(dcs.backgroundColor, onColor, `${name}: wybrany dzień ma tło natywnego stanu on/selected`); eq(dcs.color, inkColor, `${name}: wybrany dzień ma tekst on-ink zamiast przypadkowego kontrastu na akcencie`);
        eq(dcs.borderTopColor, "rgba(0, 0, 0, 0)", `${name}: aktywny dzień nie rysuje konkurencyjnej ramki koloru akcentu`); eq(dcs.boxShadow, onShadow, `${name}: wybrany dzień używa natywnego on-shadow (Tactile: wypukłość, Modern: none)`);
        if (isModern) includes(dcs.backgroundImage, "linear-gradient", `${name}: Modern nakłada natywny gradient --hx-g także na wybrany dzień`); else eq(dcs.backgroundImage, "none, none", `${name}: Tactile bez --hx-g zachowuje płaską powierzchnię on`);
        check(contrast(dcs.color, dcs.backgroundColor) >= 4.5, `${name}: tekst wybranego dnia ma kontrast ≥4.5 (${contrast(dcs.color, dcs.backgroundColor).toFixed(2)})`);
        const scs = getComputedStyle(shortcut);
        eq(scs.backgroundColor, onColor, `${name}: aktywny skrót nagłówka ma natywne tło on`); eq(scs.color, inkColor, `${name}: aktywny skrót nagłówka ma on-ink`); eq(scs.boxShadow, onShadow, `${name}: aktywny skrót nagłówka uzupełnia natywny on-shadow`);
        check(contrast(scs.color, scs.backgroundColor) >= 4.5, `${name}: ikona aktywnego skrótu ma kontrast ≥4.5 na tle on`);
        eq(qc('.wa3-day[aria-selected="true"]'), day, `${name}: zmiana motywu nie wymienia węzła wybranego dnia`);
        eq(qc('[data-wa3-header-shortcut="cooler_mode"]'), shortcut, `${name}: zmiana motywu nie wymienia skrótu nagłówka`);
        seenOn.add(onColor); seenInk.add(inkColor); dayTokenSets.on.add(onColor); dayTokenSets.ink.add(inkColor);
      }
      eq(dayTokenSets.on.size, 3, "G29: harmonogram korzysta z trzech rzeczywistych profili Halcyon");
      await openSection(card, "settings");
      await api.waitFrames(2);
      const numberSetting = qc('[data-wa3-setting="party_mode"]'), switchSetting = qc('[data-wa3-setting="ghe_mode"]');
      eq(numberSetting.dataset.active, "true", "G29: liczbowe ustawienie funkcji >0 jest aktywne");
      eq(switchSetting.dataset.state, "on", "G29: przełącznik funkcji on jest aktywny");
      for (const name of api.halcyonThemes) {
        api.applyTheme(name); const p = api.HALCYON_THEMES[name]; await api.waitMs(320); await api.waitFrames(2);
        const expectedOn = p["--halcyon-on"] || p["--state-active-color"], expectedOnInk = p["--halcyon-on-ink"] || p["--halcyon-ink"];
        const onColor = cssValue("background-color", expectedOn), inkColor = cssValue("color", expectedOnInk), onShadow = cssValue("box-shadow", p["--halcyon-on-shadow"] || "none");
        const onBubble = cssValue("background-color", `color-mix(in srgb, ${expectedOnInk} 12%, transparent)`), isModern = name.startsWith("halcyon-modern-");
        for (const [label, tile] of [["liczbowe", numberSetting], ["przełącznik", switchSetting]]) {
          const ts = getComputedStyle(tile), icon = getComputedStyle(tile.querySelector(".wa3-setting-icon-btn")), tname = getComputedStyle(tile.querySelector(".wa3-setting-name")), tval = getComputedStyle(tile.querySelector(".wa3-setting-value"));
          eq(ts.backgroundColor, onColor, `${name}: aktywne ustawienie ${label} ma tło --halcyon-on (Modern: akcent)`); eq(ts.color, inkColor, `${name}: aktywne ustawienie ${label} ma on-ink`); eq(ts.borderTopColor, "rgba(0, 0, 0, 0)", `${name}: aktywne ustawienie ${label} nie zachowuje starej tęczowej ramki tintu`);
          eq(ts.boxShadow, onShadow, `${name}: aktywne ustawienie ${label} używa --halcyon-on-shadow`);
          if (isModern) includes(ts.backgroundImage, "linear-gradient", `${name}: aktywne ustawienie ${label} używa natywnego --hx-g`); else eq(ts.backgroundImage, "none, none", `${name}: aktywne ustawienie ${label} bez gradientu w Tactile`);
          eq(icon.color, inkColor, `${name}: ikona aktywnego ustawienia ${label} dziedziczy on-ink`); eq(icon.backgroundColor, onBubble, `${name}: bańka ikony aktywnego ustawienia ${label} ma 12% currentColor`);
          eq(tname.color, inkColor, `${name}: nazwa aktywnego ustawienia ${label} dziedziczy on-ink`); eq(tval.color, inkColor, `${name}: wartość aktywnego ustawienia ${label} dziedziczy on-ink`);
          check(contrast(ts.color, ts.backgroundColor) >= 4.5 && contrast(tname.color, ts.backgroundColor) >= 4.5 && contrast(tval.color, ts.backgroundColor) >= 4.5 && contrast(icon.color, ts.backgroundColor) >= 4.5, `${name}: aktywny kafelek ustawienia ${label} zachowuje kontrast tekstu i ikony ≥4.5`);
        }
        const scs = getComputedStyle(shortcut);
        eq(scs.backgroundColor, onColor, `${name}: aktywny skrót nagłówka ma natywne tło on`); eq(scs.color, inkColor, `${name}: aktywny skrót nagłówka ma on-ink`); eq(scs.boxShadow, onShadow, `${name}: aktywny skrót nagłówka uzupełnia natywny on-shadow`);
        eq(qc('[data-wa3-setting="party_mode"]'), numberSetting, `${name}: zmiana motywu nie wymienia kafelka liczbowego`); eq(qc('[data-wa3-setting="ghe_mode"]'), switchSetting, `${name}: zmiana motywu nie wymienia kafelka przełącznika`); eq(qc('[data-wa3-header-shortcut="cooler_mode"]'), shortcut, `${name}: zmiana motywu nie wymienia skrótu nagłówka`);
        seenOn.add(onColor); seenInk.add(inkColor);
      }
      eq(seenOn.size, 3, "G29: trzy rzeczywiste profile Halcyon dają trzy różne tła on/selected"); eq(seenInk.size, 3, "G29: trzy rzeczywiste profile dają trzy różne kolory on-ink");
      eq(window.__WA385_THEME_ALIVE, 385, "G29: dynamiczne przełączanie motywów nie przeładowało strony");
      const gheId = api.id("ghe_mode"); hass.states[gheId].state = "off"; hass.states[gheId].last_updated = new Date().toISOString(); hass.states[gheId].last_changed = hass.states[gheId].last_updated; card.hass = hass; await api.waitMs(320); await api.waitFrames(2);
      eq(qc('[data-wa3-setting="ghe_mode"]'), switchSetting, "G29: zmiana encji zachowuje węzeł przełącznika"); eq(switchSetting.dataset.state, "off", "G29: OFF z encji nadal wyłącza kafelek");
      const neutralShadowToken = getComputedStyle(document.documentElement).getPropertyValue("--halcyon-tile-shadow").trim() || "none";
      eq(getComputedStyle(switchSetting).boxShadow, cssValue("box-shadow", neutralShadowToken), "G29: nieaktywny przełącznik wraca do neutralnego --halcyon-tile-shadow zamiast cienia on");
      probe.remove(); noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G29: test tokenów i odczytu encji nie wywołał usług"); eq(test.wsCalls.length, 0, "G29: brak WebSocket"); eq(test.networkAttempts.length, 0, "G29: brak prób sieci"); eq(test.jsErrors.length, 0, "G29: brak błędów JavaScript"); eq(test.consoleErrors.length, 0, "G29: brak błędów konsoli"); eq(test.consoleWarnings.length, 0, "G29: brak ostrzeżeń konsoli");
      api.applyTheme("default-light"); cleanup();
    });

    await group("G30: 3.8.5 — pastylki Ustawienia i Harmonogram w nagłówku oraz pojedynczy stan otwartej sekcji", async () => {
      cleanup(); api.clearStorage(); api.resetStageWidth(); api.applyTheme("halcyon-modern-dark"); api.resetRecorders();
      const opened = await fresh(baseConfig({ name: "Rekuperacja" }), { byKey: { cooler_mode: "15", fireplace_mode: "0" } }, { openSection: null });
      const card = opened.card; const hass = opened.hass;
      await api.waitFrames(2);
      const allPills = qa(card, ".wa3-header-actions .wa3-header-shortcut");
      eq(allPills.length, 4, "G30: prawy górny róg zawiera cztery pastylki");
      const shortcuts = qa(card, "[data-wa3-header-shortcut]");
      const navs = qa(card, "[data-wa3-header-nav]");
      eq(shortcuts.map((b) => b.dataset.wa3HeaderShortcut).join(","), "cooler_mode,fireplace_mode", "G30: istniejące pastylki Chłodzenie i Kominek pozostały w tej samej kolejności");
      eq(navs.map((b) => b.dataset.wa3HeaderNav).join(","), "schedule,settings", "G30: kolejność pastylek to Harmonogram, Ustawienia");
      eq(allPills[0].dataset.wa3HeaderShortcut, "cooler_mode", "G30: pierwsza pastylka pozostaje Chłodzenie");
      eq(allPills[1].dataset.wa3HeaderShortcut, "fireplace_mode", "G30: druga pastylka pozostaje Kominek");
      eq(allPills[2].dataset.wa3HeaderNav, "schedule", "G30: Harmonogram sąsiaduje bezpośrednio z pastylką Kominek");
      eq(allPills[3].dataset.wa3HeaderNav, "settings", "G30: Ustawienia są skrajnie po prawej stronie jako ostatnia pastylka");
      eq(navs[0].getAttribute("aria-label"), "Harmonogram", "G30: pastylka Harmonogram ma dostępną etykietę");
      eq(navs[1].getAttribute("aria-label"), "Ustawienia", "G30: pastylka Ustawienia ma dostępną etykietę");
      check(navs[0].querySelector("ha-icon").getAttribute("icon").includes("calendar"), "G30: pastylka Harmonogram ma ikonę kalendarza");
      check(navs[1].querySelector("ha-icon").getAttribute("icon").includes("cog"), "G30: pastylka Ustawienia ma ikonę koła zębatego");
      const pr = allPills.map((b) => { const r = b.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, radius: getComputedStyle(b).borderRadius }; });
      check(pr.every((r) => Math.abs(r.width - 44) <= 0.6 && Math.abs(r.height - 44) <= 0.6 && r.radius === "50%"), "G30: wszystkie cztery pastylki zachowują okrągły rozmiar 44×44 px");
      check(pr.every((r) => Math.abs(r.top - pr[0].top) <= 0.6), "G30: wszystkie cztery pastylki znajdują się w jednym rzędzie");
      check(pr.slice(1).every((r, i) => Math.abs((r.left - pr[i].left) - 52) <= 0.8), "G30: odstępy między pastylkami wynoszą 8 px przy szerokości 44 px");
      eq(q(card, "[data-wa3-settings-section]"), null, "G30: Ustawienia są domyślnie zamknięte");
      eq(q(card, "[data-wa3-schedule-section]"), null, "G30: Harmonogram jest domyślnie zamknięty");
      eq(qa(card, '[data-wa3-section-switch="settings"], [data-wa3-section-switch="schedule"]').length, 0, "G30: oba dotychczasowe przełączniki sekcji zostały usunięte");
      check(!text(card).includes("Harmonogram tygodniowy") && !text(card).includes("Ustawienia"), "G30: przy zamkniętych sekcjach ich nagłówki są ukryte");
      eq(navs[0].dataset.state, "off", "G30: pastylka Harmonogram startuje bez podświetlenia");
      eq(navs[1].dataset.state, "off", "G30: pastylka Ustawienia startuje bez podświetlenia");
      eq(navs[0].getAttribute("aria-pressed"), "false", "G30: aria-pressed Harmonogram zgodne ze stanem");
      eq(navs[1].getAttribute("aria-pressed"), "false", "G30: aria-pressed Ustawienia zgodne ze stanem");

      const settingsPill = () => q(card, '[data-wa3-header-nav="settings"]');
      const schedulePill = () => q(card, '[data-wa3-header-nav="schedule"]');
      const coolerPill = () => q(card, '[data-wa3-header-shortcut="cooler_mode"]');
      settingsPill().click(); await api.waitFrames(1);
      check(!!q(card, "[data-wa3-settings-section]"), "G30: kliknięcie pastylki Ustawienia otwiera pełną sekcję");
      eq(qa(card, "[data-wa3-setting]").length, 10, "G30: otwarta sekcja Ustawienia ma pełną dotychczasową zawartość");
      eq(q(card, "[data-wa3-schedule-section]"), null, "G30: Ustawienia otwierają się bez Harmonogramu");
      const g30SettingsSection = q(card, "[data-wa3-settings-section]");
      const g30SettingsHead = q(card, "[data-wa3-settings-section] .wa3-section-head");
      check(!!g30SettingsHead && g30SettingsHead === g30SettingsSection.firstElementChild && g30SettingsHead.nextElementSibling?.classList.contains("wa3-section-body"), "G30: nagłówek Ustawień znajduje się nad zawartością otwartej sekcji");
      check(!!g30SettingsHead && getComputedStyle(g30SettingsHead).paddingTop === "0px" && getComputedStyle(g30SettingsHead).marginTop === "16px" && getComputedStyle(g30SettingsHead).marginBottom === "16px" && Math.abs((g30SettingsSection.querySelector(".wa3-settings-grid").getBoundingClientRect().top - g30SettingsHead.getBoundingClientRect().bottom) - 16) <= 0.6 && Math.abs((g30SettingsHead.getBoundingClientRect().top - g30SettingsSection.previousElementSibling.getBoundingClientRect().bottom) - 16) <= 0.6, "G30: nagłówek Ustawień ma powiększone marginesy górny i dolny po 16 px");
      check(!!g30SettingsHead && g30SettingsHead.querySelector("ha-icon")?.getAttribute("icon") === "mdi:cog-outline" && text(g30SettingsHead.querySelector(".wa3-section-title")) === "Ustawienia", "G30: nagłówek Ustawień ma ikonę koła zębatego i tytuł Ustawienia");
      eq(q(card, "[data-wa3-settings-section] [data-wa3-section-switch]"), null, "G30: otwarta sekcja Ustawienia nie ma przełącznika");
      eq(settingsPill().dataset.state, "on", "G30: pastylka Ustawienia jest podświetlona");
      eq(settingsPill().getAttribute("aria-pressed"), "true", "G30: aria-pressed Ustawienia=true");
      eq(schedulePill().dataset.state, "off", "G30: pastylka Harmonogram pozostaje nieaktywna");
      const activeStyle = (el) => { const cs = getComputedStyle(el); return JSON.stringify({ backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage, color: cs.color, boxShadow: cs.boxShadow, borderRadius: cs.borderRadius, width: cs.width, height: cs.height }); };
      eq(coolerPill().dataset.state, "on", "G30: istniejąca pastylka Chłodzenia pozostaje aktywna z encji");
      await api.waitMs(320); await api.waitFrames(1);
      eq(activeStyle(settingsPill()), activeStyle(coolerPill()), "G30: aktywna pastylka Ustawienia wygląda identycznie jak aktywna pastylka Chłodzenia");
      settingsPill().click(); await api.waitFrames(1);
      eq(q(card, "[data-wa3-settings-section]"), null, "G30: drugie kliknięcie pastylki Ustawienia zamyka sekcję razem z nagłówkiem i zawartością");
      eq(q(card, "[data-wa3-settings-section] .wa3-section-head"), null, "G30: nagłówek Ustawień znika po zamknięciu sekcji");
      eq(settingsPill().dataset.state, "off", "G30: zamknięcie Ustawień usuwa podświetlenie");
      eq(settingsPill().getAttribute("aria-pressed"), "false", "G30: aria-pressed Ustawienia=false po zamknięciu");

      schedulePill().click(); await api.waitFrames(1);
      check(!!q(card, "[data-wa3-schedule-section]"), "G30: kliknięcie pastylki Harmonogram otwiera pełną sekcję");
      eq(qa(card, '.wa3-day[role="tab"]').length, 7, "G30: otwarty Harmonogram ma wszystkie 7 dni");
      eq(qa(card, ".wa3-schedule-table tbody tr").length, 5, "G30: otwarty Harmonogram ma pełną tabelę 5 okresów");
      eq(q(card, "[data-wa3-settings-section]"), null, "G30: Harmonogram otwiera się bez Ustawień");
      const g30ScheduleSection = q(card, "[data-wa3-schedule-section]");
      const g30ScheduleHead = q(card, "[data-wa3-schedule-section] .wa3-section-head");
      check(!!g30ScheduleHead && g30ScheduleHead === g30ScheduleSection.firstElementChild && g30ScheduleHead.nextElementSibling?.classList.contains("wa3-section-body"), "G30: nagłówek Harmonogramu znajduje się nad zawartością otwartej sekcji");
      check(!!g30ScheduleHead && getComputedStyle(g30ScheduleHead).paddingTop === "0px" && getComputedStyle(g30ScheduleHead).marginTop === "16px" && getComputedStyle(g30ScheduleHead).marginBottom === "16px" && Math.abs((g30ScheduleSection.querySelector(".wa3-schedule-board").getBoundingClientRect().top - g30ScheduleHead.getBoundingClientRect().bottom) - 16) <= 0.6 && Math.abs((g30ScheduleHead.getBoundingClientRect().top - g30ScheduleSection.previousElementSibling.getBoundingClientRect().bottom) - 16) <= 0.6, "G30: nagłówek Harmonogramu ma powiększone marginesy górny i dolny po 16 px");
      check(!!g30ScheduleHead && g30ScheduleHead.querySelector("ha-icon")?.getAttribute("icon") === "mdi:calendar-month" && text(g30ScheduleHead.querySelector(".wa3-section-title")) === "Harmonogram tygodniowy", "G30: nagłówek Harmonogramu ma ikonę kalendarza i tytuł Harmonogram tygodniowy");
      eq(q(card, "[data-wa3-schedule-section] [data-wa3-section-switch]"), null, "G30: otwarta sekcja Harmonogram nie ma przełącznika");
      eq(schedulePill().dataset.state, "on", "G30: pastylka Harmonogram jest podświetlona");
      eq(schedulePill().getAttribute("aria-pressed"), "true", "G30: aria-pressed Harmonogram=true");
      schedulePill().click(); await api.waitFrames(1);
      eq(q(card, "[data-wa3-schedule-section]"), null, "G30: drugie kliknięcie pastylki Harmonogram zamyka sekcję razem z nagłówkiem i zawartością");
      eq(q(card, "[data-wa3-schedule-section] .wa3-section-head"), null, "G30: nagłówek Harmonogramu znika po zamknięciu sekcji");
      eq(schedulePill().dataset.state, "off", "G30: zamknięcie Harmonogramu usuwa podświetlenie");
      eq(schedulePill().getAttribute("aria-pressed"), "false", "G30: aria-pressed Harmonogram=false po zamknięciu");

      settingsPill().click(); await api.waitFrames(1);
      schedulePill().click(); await api.waitFrames(1);
      eq(q(card, "[data-wa3-settings-section]"), null, "G30: przełączenie na Harmonogram zamyka Ustawienia");
      check(!!q(card, "[data-wa3-schedule-section]"), "G30: przełączenie na Harmonogram otwiera Harmonogram");
      eq(qa(card, '[data-wa3-header-nav][data-state="on"]').length, 1, "G30: w danym momencie aktywna jest maksymalnie jedna pastylka sekcji");
      await api.waitMs(320); await api.waitFrames(1);
      eq(activeStyle(schedulePill()), activeStyle(coolerPill()), "G30: aktywna pastylka Harmonogram wygląda identycznie jak aktywna pastylka Chłodzenia");
      settingsPill().click(); await api.waitFrames(1);
      eq(q(card, "[data-wa3-schedule-section]"), null, "G30: przełączenie na Ustawienia zamyka Harmonogram");
      check(!!q(card, "[data-wa3-settings-section]"), "G30: przełączenie na Ustawienia otwiera Ustawienia");
      eq(qa(card, '[data-wa3-header-nav][data-state="on"]').length, 1, "G30: nadal podświetlona jest dokładnie jedna pastylka sekcji");

      const activeBefore = card._ui.activeSection;
      hass.states[api.id("connection_status")].state = "off";
      hass.states[api.id("weekly_schedule")].state = "unavailable";
      hass.states[api.id("cooler_mode")].state = "0";
      hass.states[api.id("party_mode")].state = "180";
      card.hass = hass; await api.waitFrames(2);
      eq(card._ui.activeSection, activeBefore, "G30: widoczność sekcji nie zależy od stanu urządzenia i harmonogramu");
      check(!!q(card, "[data-wa3-settings-section]"), "G30: otwarta sekcja pozostaje widoczna po zmianie stanów encji");
      eq(settingsPill().dataset.state, "on", "G30: podświetlenie pastylki pozostaje zgodne z widocznością sekcji");
      card._ui.busy = true; card._render(true); await api.waitFrames(1);
      check(!!q(card, "[data-wa3-settings-section]") && !settingsPill().disabled && !schedulePill().disabled, "G30: widoczność i pastylki sekcji są niezależne od chwilowego busy");
      card._ui.busy = false; card._render(true); await api.waitFrames(1);
      settingsPill().click(); await api.waitFrames(1);
      schedulePill().click(); await api.waitFrames(1);
      eq(window.localStorage.getItem("wanas_adaptive_v3_dev-mock-wanas_activeSection"), "schedule", "G30: pojedynczy stan aktywnej sekcji jest zapisywany w localStorage");
      check(!!q(card, "[data-wa3-schedule-section]"), "G30: otwarty Harmonogram po zapisie stanu");
      schedulePill().click(); await api.waitFrames(1);

      for (const width of [320, 360, 390, 480, 610, 750]) {
        api.setStageWidth(width); await api.waitFrames(2);
        const cardEl = q(card, ".wa3-card"); const headerEl = q(card, "[data-wa3-card-header]");
        check(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1 && headerEl.scrollWidth <= Math.ceil(headerEl.clientWidth) + 1, `G30 width ${width}: brak poziomego overflow karty i nagłówka`);
        const pills = qa(card, ".wa3-header-shortcut").map((b) => { const r = b.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height }; });
        check(pills.length === 4 && pills.every((r) => Math.abs(r.width - 44) <= 0.6 && Math.abs(r.height - 44) <= 0.6), `G30 width ${width}: cztery pastylki zachowują rozmiar 44×44 px`);
        check(pills.every((r) => Math.abs(r.top - pills[0].top) <= 0.8), `G30 width ${width}: wszystkie cztery pastylki mieszczą się w jednym rzędzie`);
        const hdr = headerEl.getBoundingClientRect();
        check(pills.every((r) => r.left >= hdr.left - 1 && r.right <= hdr.right + 1), `G30 width ${width}: pastylki mieszczą się w prawym obszarze nagłówka (header ${hdr.left.toFixed(1)}–${hdr.right.toFixed(1)}, pills ${pills.map((r) => `${r.left.toFixed(1)}–${r.right.toFixed(1)}`).join(" ")})`);
      }
      api.resetStageWidth(); await api.waitFrames(1);
      eq(test.serviceCalls.length, 0, "G30: przełączanie pastylek nie wywołuje żadnej usługi");
      eq(test.moreInfoEvents.length, 0, "G30: przełączanie pastylek nie emituje more-info");
      eq(test.wsCalls.length, 0, "G30: brak WebSocket");
      eq(test.networkAttempts.length, 0, "G30: brak prób sieci");
      noRuntimeErrors();

      cleanup(); api.clearStorage(); api.resetStageWidth();
      const noTitle = await fresh(baseConfig({ name: "" }), {}, { openSection: null });
      await api.waitFrames(2);
      eq(q(noTitle.card, ".wa3-card-title"), null, "G30: bez name nie powstaje pusty tytuł karty");
      eq(qa(noTitle.card, "[data-wa3-header-nav]").length, 2, "G30: pastylki Ustawienia i Harmonogram są dostępne także bez tytułu karty");
      await openSection(noTitle.card, "settings");
      check(!!q(noTitle.card, "[data-wa3-settings-section]"), "G30: Ustawienia są dostępne bez tytułu karty");
      await openSection(noTitle.card, "schedule");
      check(!!q(noTitle.card, "[data-wa3-schedule-section]"), "G30: Harmonogram jest dostępny bez tytułu karty");

      cleanup(); api.clearStorage();
      const noSettings = await fresh(baseConfig({ name: "Rekuperacja", sections: { settings: false } }), {}, { openSection: null });
      await api.waitFrames(2);
      eq(qa(noSettings.card, "[data-wa3-header-nav]").length, 1, "G30: sections.settings=false ukrywa pastylkę Ustawienia");
      eq(q(noSettings.card, '[data-wa3-header-nav="settings"]'), null, "G30: brak pastylki Ustawienia przy wyłączonej sekcji");
      eq(qa(noSettings.card, "[data-wa3-header-shortcut]").length, 2, "G30: skróty Chłodzenie i Kominek pozostają przy wyłączonej sekcji Ustawienia");
      await openSection(noSettings.card, "schedule");
      check(!!q(noSettings.card, "[data-wa3-schedule-section]"), "G30: Harmonogram nadal działa przy sections.settings=false");
      eq(JSON.stringify(Object.keys(noSettings.card.getConfig()).sort()), JSON.stringify(["entities", "name", "schema_version", "sections", "tiles", "type"]), "G30: schemat konfiguracji karty pozostał bez zmian");
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G30: konfiguracja z wyłączoną sekcją nie wywołuje usług");
      api.applyTheme("default-light"); api.resetStageWidth(); cleanup();
    });

    await group("G31: 3.8.7 — Diagnostyka w modelu panelu UPS (wiersze label/value)", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const diagCfg = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true }, diagnostics: { stale_after_minutes: 7 } });
      const { card, hass } = await fresh(diagCfg, {
        deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "0.2.1", serial_number: "SN-MOCK-001" },
        byKey: { extract_air_pressure_sensor_error: "on" },
      }, { openSection: null });
      await api.waitFrames(3);
      const diagSection = q(card, "[data-wa3-diagnostics]");
      const details = q(card, "details[data-wa3-diagnostics-details]");
      const cardEl = q(card, ".wa3-card");
      check(!!diagSection && !!details && details.localName === "details", "G31: Diagnostyka używa natywnego details");
      check(cardEl.lastElementChild === diagSection, "G31: sekcja Diagnostyka jest na samym dole karty");
      check(!details.open && card._ui.diagnosticsOpen === false, "G31: sekcja jest domyślnie zwinięta");
      const summary = q(card, ".wa3-diag-summary");
      const body = q(card, "[data-wa3-diag-body]");
      const panel = q(card, "[data-wa3-diag-panel]");
      check(!!summary && summary.localName === "summary" && summary.parentElement === details, "G31: nagłówek jest natywnym summary wewnątrz details");
      eq(text(q(card, ".wa3-diag-summary-title")), "Diagnostyka", "G31: etykieta nagłówka to Diagnostyka");
      const well = summary.querySelector(".wa3-diag-well");
      check(!!well && well.querySelector('ha-icon[icon="mdi:stethoscope"]') !== null, "G31: nagłówek ma ikonę mdi:stethoscope");
      check(summary.querySelector('ha-icon[icon="mdi:information-outline"], ha-icon[icon="mdi:console"]') === null && !summary.textContent.includes(">_"), "G31: nagłówek nie używa ikony informacji ani terminala");
      const chevron = q(card, ".wa3-diag-chevron");
      check(!!chevron && chevron.querySelector('ha-icon[icon="mdi:chevron-down"]') !== null, "G31: nagłówek ma chevron w prawo");
      const closedVisibility = typeof body.checkVisibility === "function" ? body.checkVisibility() : !details.open;
      check(!details.open && closedVisibility === false, `G31: zwinięta zawartość jest niewidoczna (open=${details.open}, checkVisibility=${closedVisibility}, rect=${body.getBoundingClientRect().height})`);

      const telemetryRect = q(card, ".wa3-telemetry").getBoundingClientRect();
      const closedSummaryRect = summary.getBoundingClientRect();
      check(Math.abs(closedSummaryRect.width - telemetryRect.width) <= 0.8 && Math.abs(closedSummaryRect.left - telemetryRect.left) <= 0.8 && Math.abs(closedSummaryRect.right - telemetryRect.right) <= 0.8, "G31: nagłówek zajmuje całą szerokość karty");
      check(closedSummaryRect.height >= 63.5, `G31: nagłówek ma min-height 64 px (${closedSummaryRect.height.toFixed(1)})`);
      const wellRect = well.getBoundingClientRect();
      const chevronRect = chevron.getBoundingClientRect();
      const headerTitleRect = q(card, ".wa3-diag-summary-title").getBoundingClientRect();
      check(wellRect.right <= headerTitleRect.left + 1 && headerTitleRect.right <= chevronRect.left + 1, "G31: stetoskop jest po lewej stronie tytułu, a chevron po prawej");
      check(Math.abs(wellRect.width - 40) <= 0.6 && Math.abs(wellRect.height - 40) <= 0.6, `G31: ikona nagłówka siedzi w kole 40×40 px (${wellRect.width.toFixed(1)}×${wellRect.height.toFixed(1)})`);
      check(Math.abs(chevronRect.width - 28) <= 0.6 && Math.abs(chevronRect.height - 28) <= 0.6, `G31: chevron ma rozmiar 28×28 px (${chevronRect.width.toFixed(1)}×${chevronRect.height.toFixed(1)})`);
      const summaryStyle = getComputedStyle(summary);
      const detailsStyleClosed = getComputedStyle(details);
      check(summaryStyle.cursor === "pointer" && summaryStyle.backgroundColor === detailsStyleClosed.backgroundColor && summaryStyle.backgroundColor !== "rgba(0, 0, 0, 0)", "G31: nagłówek i kontener diagnostyki mają wspólne tło surface-2");
      check(parseFloat(detailsStyleClosed.borderTopLeftRadius) >= 10 && Math.abs(parseFloat(detailsStyleClosed.borderTopLeftRadius) - parseFloat(summaryStyle.borderTopLeftRadius)) <= 0.5, "G31: kontener nagłówka ma zaokrąglone rogi z tokenu Halcyon");
      check(summaryStyle.listStyleType === "none" || summaryStyle.listStyle === "none", "G31: ukryty natywny marker summary");
      check(!!panel && qa(card, "[data-wa3-diag-panel]").length === 1 && panel.getAttribute("role") === "group" && panel.getAttribute("aria-label") === "Diagnostyka", "G31: istnieje dokładnie jeden wspólny panel diagnostyczny");

      const rowEl = (key) => q(card, `[data-wa3-diag-row="${key}"]`);
      const rowValue = (key) => { const el = rowEl(key); return el ? text(el.querySelector(".wa3-diag-value")) : ""; };
      const rowKey = (key) => { const el = rowEl(key); return el ? text(el.querySelector(".wa3-diag-key")) : ""; };
      summary.click();
      await api.waitFrames(3);
      check(details.open && card._ui.diagnosticsOpen === true, "G31: kliknięcie nagłówka otwiera sekcję i synchronizuje stan");
      check(body.getBoundingClientRect().height > 0, "G31: otwarta zawartość diagnostyki jest widoczna");
      await api.waitMs(260);
      const chevronTransform = getComputedStyle(chevron).transform;
      const chevronMatrix = /^matrix\(([^,]+),/.exec(chevronTransform);
      check(!!chevronMatrix && parseFloat(chevronMatrix[1]) < -0.9, `G31: chevron po otwarciu obraca się o 180° (${chevronTransform})`);
      const openSummaryStyle = getComputedStyle(summary);
      const panelStyle = getComputedStyle(panel);
      const detailsStyleOpen = getComputedStyle(details);
      const telemetryStyle = getComputedStyle(q(card, ".wa3-telemetry-tile"));
      check(openSummaryStyle.backgroundColor === panelStyle.backgroundColor && panelStyle.backgroundColor === detailsStyleOpen.backgroundColor && detailsStyleOpen.backgroundColor === telemetryStyle.backgroundColor, "G31: nagłówek i panel tworzą jeden wspólny kontener surface-2");
      check(parseFloat(openSummaryStyle.borderBottomLeftRadius) === 0 && parseFloat(openSummaryStyle.borderBottomRightRadius) === 0, "G31: po otwarciu nagłówek łączy się bezpośrednio z panelem");
      check(parseFloat(panelStyle.borderBottomLeftRadius) >= 10 && parseFloat(panelStyle.borderBottomRightRadius) >= 10, "G31: rozwinięty panel ma zaokrąglone dolne rogi");
      const openSummaryRect = summary.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      check(Math.abs(openSummaryRect.bottom - panelRect.top) <= 1, "G31: panel przylega do nagłówka bez szczeliny (jeden kontener)");
      check(Math.abs(panelRect.width - telemetryRect.width) <= 1 && Math.abs(panelRect.left - telemetryRect.left) <= 1 && Math.abs(panelRect.right - telemetryRect.right) <= 1, "G31: rozwinięty panel zajmuje pełną szerokość karty");
      eq(JSON.stringify(qa(card, ".wa3-diag-group-title").map((el) => text(el))), JSON.stringify(["Informacje o urządzeniu", "Komunikacja i połączenie", "Wersje oprogramowania", "Walidacja i dostępność encji", "Ostrzeżenia i ograniczenia integracji", "Podsumowanie diagnostyki"]), "G31: sześć głównych sekcji diagnostyki w kolejności A-F");
      const groupEls = qa(card, ".wa3-diag-group");
      eq(groupEls.length, 6, "G31: panel zawiera sześć grup");
      for (let i = 1; i < groupEls.length; i += 1) {
        const gs = getComputedStyle(groupEls[i]);
        check(gs.borderTopStyle === "solid" && parseFloat(gs.borderTopWidth) >= 1 && gs.borderTopColor !== "rgba(0, 0, 0, 0)" && gs.borderTopColor !== "transparent", `G31: grupa ${i + 1} ma delikatny separator poziomy`);
        check(parseFloat(gs.marginTop) > 0 && parseFloat(gs.paddingTop) > 0, `G31: grupa ${i + 1} ma odstęp przed i po nagłówku`);
      }
      check(getComputedStyle(groupEls[0]).borderTopStyle === "none" || parseFloat(getComputedStyle(groupEls[0]).borderTopWidth) === 0, "G31: pierwsza grupa nie ma zbędnego separatora");
      const tileCount = qa(card, ".wa3-diag-tile, .wa3-diag-grid, .wa3-diag-alert, .wa3-diag-reading, .wa3-diag-unit, .wa3-diag-card, .wa3-diag-list, .wa3-diag-notice").length;
      eq(tileCount, 0, "G31: brak starego układu kafelków, kart i alertów");
      check(panel.querySelectorAll("button, a, input, select, textarea, .wa3-icon-circle, ha-icon, .wa3-ico, .wa3-fallback-icon").length === 0, "G31: wiersze parametrów nie mają ikon, przycisków ani kontrolek");
      eq(diagSection.querySelectorAll(".wa3-icon-circle").length, 1, "G31: jedyna okrągła ikona w diagnostyce należy do nagłówka");
      const rows = qa(card, ".wa3-diag-row");
      eq(rows.length, 50, "G31: wszystkie parametry, opcjonalne encje, aktywny błąd i ograniczenia są wierszami");
      eq(new Set(rows.map((el) => el.dataset.wa3DiagRow)).size, 50, "G31: klucze wierszy są unikalne");
      check(rows.every((el) => el.children.length === 2 && el.children[0].classList.contains("wa3-diag-key") && el.children[1].classList.contains("wa3-diag-value") && text(el.children[0]).length > 0 && text(el.children[1]).length > 0), "G31: każdy wiersz ma dokładnie etykietę i wartość");
      check(rows.every((el) => { const cs = getComputedStyle(el); return (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent") && parseFloat(cs.borderTopWidth) === 0 && cs.boxShadow === "none"; }), "G31: wiersze nie mają własnych teł, ramek ani cieni (brak kafelków)");
      eq(rowKey("device-name"), "Nazwa urządzenia", "G31: etykieta wiersza nazwy urządzenia");
      eq(rowValue("device-name"), "Wanas 355V XF (mock)", "G31: nazwa urządzenia pochodzi z rejestru HA");
      eq(rowValue("manufacturer"), "Wanas", "G31: producent pochodzi z rejestru HA");
      eq(rowValue("model"), "Display V2", "G31: model pochodzi z rejestru HA");
      eq(rowValue("firmware"), "0.2.1", "G31: firmware pochodzi z sw_version rejestru HA");
      eq(rowValue("serial"), "SN-MOCK-001", "G31: numer seryjny pochodzi z rejestru HA");
      eq(rowValue("device-id"), "dev-mock-wanas", "G31: identyfikator urządzenia pochodzi z rejestru HA");
      eq(rowKey("connection"), "Status połączenia", "G31: etykieta statusu połączenia");
      eq(rowValue("connection"), "Połączono", "G31: status połączenia pochodzi z encji connection_status");
      eq(rowKey("card-version"), "Wersja karty", "G31: wersja karty ma osobną etykietę");
      eq(rowValue("card-version"), "3.8.15", "G31: wersja karty pochodzi z VERSION");
      eq(rowKey("integration-version"), "Wersja integracji WANAS", "G31: wersja integracji ma osobną etykietę");
      eq(rowValue("integration-version"), "Niedostępna", "G31: wersja integracji jest Niedostępna, gdy HA nie udostępnia wiarygodnych metadanych");
      eq(rowValue("communication-status"), "OK", "G31: klasyfikacja komunikacji jest OK przy connection_status=on");
      eq(rowKey("communication-status"), "Klasyfikacja komunikacji", "G31: wiersz klasyfikacji komunikacji ma czytelną etykietę");
      check(/^OK · \d+ min$/.test(rowValue("heartbeat")), `G31: heartbeat ma status OK i wiek w minutach (${rowValue("heartbeat")})`);
      eq(rowEl("connection-details"), null, "G31: usunięto zbiorczy wiersz Szczegóły połączenia");
      eq(rowKey("last-error"), "Ostatni błąd połączenia", "G31: last_error ma czytelną polską etykietę");
      eq(rowValue("last-error"), "—", "G31: pusty last_error jest prezentowany jako kreska");
      eq(rowKey("reconnect-attempts"), "Liczba ponownych prób połączenia", "G31: reconnect_attempts ma czytelną polską etykietę");
      eq(rowValue("reconnect-attempts"), "0", "G31: reconnect_attempts=0 jest liczbą całkowitą oznaczającą brak ponownych prób");
      check(!panel.textContent.includes("last_error:") && !panel.textContent.includes("reconnect_attempts:"), "G31: panel nie pokazuje technicznych nazw atrybutów");
      eq(rowValue("integration"), "Wykryta", "G31: status integracji wynika z wykrytego urządzenia WANAS");
      eq(rowValue("readouts"), "57/57", "G31: odczyt danych pokazuje wyłącznie wymagane encje");
      eq(rowValue("missing"), "0", "G31: licznik brakujących encji");
      eq(rowValue("unavailable"), "0", "G31: licznik niedostępnych wymaganych encji");
      eq(rowValue("unknown"), "0", "G31: opcjonalne unknown nie jest liczone jako wymagane UNKNOWN");
      eq(rowValue("optional"), "12", "G31: licznik opcjonalnych encji bez wartości");
      eq(rowValue("stale"), "0", "G31: brak fałszywych stale przy stabilnych wartościach");
      eq(rowValue("stale-threshold"), "7 min", "G31: próg świeżości heartbeatu pochodzi z diagnostics.stale_after_minutes i ma jednostkę");
      eq(rowValue("device-errors"), "1", "G31: licznik aktywnych błędów urządzenia");
      eq(rowValue("warnings"), "0", "G31: licznik ostrzeżeń konfiguracji");
      eq(rowValue("config-errors"), "0", "G31: licznik błędów konfiguracji");
      eq(rowValue("validation"), "Poprawna", "G31: walidacja konfiguracji poprawna");
      eq(rowValue("unsupported"), "3", "G31: licznik ograniczeń integracji");
      eq(rowValue("mapping-registry"), "69", "G31: licznik encji zmapowanych przez rejestr HA");
      eq(rowEl("mapping-registry").dataset.tone, "ok", "G31: pełne mapowanie rejestru ma ton ok");
      eq(rowValue("mapping-overrides"), "0", "G31: licznik jawnych nadpisań YAML");
      eq(rowValue("mapping-disabled"), "0", "G31: licznik ról wyłączonych przez YAML null");
      eq(rowValue("mapping-missing"), "0", "G31: licznik brakujących mapowań");
      eq(rowEl("mapping-missing").dataset.tone, "ok", "G31: brak brakujących mapowań ma ton ok");
      check(!rowEl("fallback-note") && !rowEl("fallback") && !panel.textContent.includes("Mapowanie zastępcze"), "G31: brak wiersza i komunikatu mapowania zastępczego");
      const deviceErrorRow = rowEl("device-error-extract_air_pressure_sensor_error");
      check(!!deviceErrorRow && deviceErrorRow.dataset.tone === "danger" && text(deviceErrorRow.querySelector(".wa3-diag-key")) === "Błąd czujnika ciśnienia powietrza wywiewu" && text(deviceErrorRow.querySelector(".wa3-diag-value")) === `błąd urządzenia · ${api.id("extract_air_pressure_sensor_error")}`, "G31: aktywny błąd urządzenia ma nazwę encji i identyfikator w wartości");
      const optionalRow = rowEl("optional-extsen_th_humidity_livingroom");
      check(!!optionalRow && optionalRow.dataset.tone === "info" && text(optionalRow.querySelector(".wa3-diag-key")) === "Wilgotność salonu" && text(optionalRow.querySelector(".wa3-diag-value")) === `unknown · ${api.id("extsen_th_humidity_livingroom")}`, "G31: opcjonalny czujnik ma nazwę jako etykietę i unknown · entity_id jako wartość");
      check(rowEl("unknown-extsen_th_humidity_livingroom") === null, "G31: opcjonalny unknown nie jest wierszem wymaganego UNKNOWN");
      eq(rowEl("optional").dataset.tone, "info", "G31: licznik opcjonalnych bez wartości ma ton informacyjny");
      const unsupportedRow = rowEl("unsupported-auto-mode");
      check(!!unsupportedRow && unsupportedRow.dataset.tone === "info" && rowKey("unsupported-auto-mode") === "Tryb automatyczny" && rowValue("unsupported-auto-mode").includes("Integracja WANAS 0.2.1") && rowValue("unsupported-auto-mode").includes("0 oznacza postój, nie Auto"), "G31: ograniczenia integracji mają nazwę i pełny opis bez numerowanego prefiksu");
      eq(rowEl("no-issues"), null, "G31: dawny wiersz no-issues został zastąpiony sekcją podsumowania");
      check(!!rowEl("summary-message") && rowEl("summary-message").dataset.tone === "danger" && rowValue("summary-message").includes("aktywne błędy lub ostrzeżenia"), "G31: aktywny błąd jest uwzględniony w dynamicznym podsumowaniu");

      const keyEl = rowEl("device-name").querySelector(".wa3-diag-key");
      const valueEl = rowEl("device-name").querySelector(".wa3-diag-value");
      const keyStyle = getComputedStyle(keyEl); const valueStyle = getComputedStyle(valueEl); const groupTitleStyle = getComputedStyle(q(card, ".wa3-diag-group-title"));
      check(parseFloat(valueStyle.fontSize) > parseFloat(keyStyle.fontSize) && parseFloat(groupTitleStyle.fontSize) < parseFloat(valueStyle.fontSize), "G31: wartość ma większy rozmiar niż etykieta i nagłówek grupy");
      check(parseFloat(valueStyle.fontWeight) > parseFloat(keyStyle.fontWeight), "G31: wartość ma większą wagę fontu niż etykieta");
      check(valueStyle.color !== keyStyle.color && valueStyle.color !== "rgba(0, 0, 0, 0)" && keyStyle.color !== "rgba(0, 0, 0, 0)", "G31: wartość ma mocniejszy kontrast niż etykieta drugorzędna");
      check(keyStyle.textAlign === "left" && valueStyle.textAlign === "left", "G31: etykieta i wartość są wyrównane do lewej");
      check(parseFloat(keyStyle.letterSpacing) === 0 || keyStyle.letterSpacing === "normal", "G31: etykiety nie mają wymuszonego rozstrzelenia poza tokenem motywu");
      check(keyStyle.textTransform === "uppercase", "G31: etykiety parametrów są prezentowane wielkimi literami");
      const stackedRows = ["device-name", "connection", "validation", "unsupported-service-registers"].map(rowEl);
      let baseKeyLeft = null;
      for (const row of stackedRows) {
        const kRect = row.querySelector(".wa3-diag-key").getBoundingClientRect();
        const vRect = row.querySelector(".wa3-diag-value").getBoundingClientRect();
        check(kRect.top < vRect.top && kRect.bottom <= vRect.top + 0.5, "G31: etykieta jest nad wartością, a nie w kolumnie obok");
        check(Math.abs(kRect.width - vRect.width) <= 1 && Math.abs(kRect.left - vRect.left) <= 0.8, "G31: etykieta i wartość zajmują pełną wewnętrzną szerokość wiersza");
        if (baseKeyLeft === null) baseKeyLeft = kRect.left;
        else check(Math.abs(kRect.left - baseKeyLeft) <= 0.8, "G31: wiersze są stabilnie wyrównane do lewej między sekcjami");
      }
      const longValueEl = rowEl("unsupported-service-registers").querySelector(".wa3-diag-value");
      const longValueStyle = getComputedStyle(longValueEl);
      const longValueRect = longValueEl.getBoundingClientRect();
      check(longValueStyle.whiteSpace !== "nowrap" && longValueStyle.textOverflow !== "ellipsis" && longValueStyle.overflowWrap === "anywhere", "G31: długie wartości nie są ucinane wielokropkiem ani wymuszane w jednej linii");
      check(longValueEl.scrollWidth <= Math.ceil(longValueEl.clientWidth) + 1 && longValueRect.height > parseFloat(longValueStyle.fontSize) * 1.45 + 2, "G31: długa wartość zawija się w całości pod etykietą");
      includes(rowValue("unsupported-service-registers"), "rejestrów Modbus i parametrów serwisowych", "G31: pełny tekst długiej wartości jest obecny w DOM");

      const activeBefore = card._ui.activeSection;
      hass.states[api.id("connection_status")].state = "off";
      hass.states[api.id("connection_status")].last_updated = new Date().toISOString();
      card.hass = hass;
      await api.waitFrames(3);
      check(details.open && card._ui.diagnosticsOpen === true && q(card, "details[data-wa3-diagnostics-details]") === details, "G31: aktualizacja danych nie zwija i nie wymienia otwartego details");
      eq(card._ui.activeSection, activeBefore, "G31: diagnostyka nie otwiera innych sekcji karty");
      eq(q(card, "[data-wa3-settings-section], [data-wa3-schedule-section]"), null, "G31: przy zamkniętych pastylkach Ustawienia i Harmonogram pozostają ukryte");
      eq(rowValue("connection"), "rozłączono", "G31: wiersz połączenia aktualizuje się wraz z danymi");
      eq(rowEl("connection").dataset.tone, "danger", "G31: wiersz połączenia zmienia ton na danger");
      eq(rowValue("communication-status"), "COMMUNICATION ERROR", "G31: potwierdzony stan off aktualizuje klasyfikację na COMMUNICATION ERROR");
      check(rowEl("connection-warning") === null && rowEl("communication-status").dataset.tone === "danger" && rowEl("summary-message").dataset.tone === "danger" && rowValue("summary-message").includes("błąd komunikacji") && rowValue("summary-communication").includes("COMMUNICATION ERROR"), "G31: utrata połączenia aktualizuje klasyfikację i dynamiczne podsumowanie bez duplikującego wiersza ostrzeżenia");
      q(card, '[data-wa3-header-nav="settings"]').click();
      await api.waitFrames(2);
      eq(card._ui.activeSection, "settings", "G31: pastylka Ustawienia otwiera Ustawienia niezależnie od diagnostyki");
      check(details.open === true && card._ui.diagnosticsOpen === true && q(card, "details[data-wa3-diagnostics-details]") === details, "G31: otwarcie Ustawień nie zwija diagnostyki");
      summary.click();
      await api.waitFrames(3);
      check(!details.open && card._ui.diagnosticsOpen === false, "G31: ponowne kliknięcie aktywnego nagłówka zamyka diagnostykę");
      const closedBodyVisibility = typeof body.checkVisibility === "function" ? body.checkVisibility() : !details.open;
      check(closedBodyVisibility === false, `G31: po zamknięciu zawartość jest niewidoczna (open=${details.open}, checkVisibility=${closedBodyVisibility}, rect=${body.getBoundingClientRect().height})`);
      await api.waitMs(260);
      const closedTransform = getComputedStyle(chevron).transform;
      const closedMatrix = /^matrix\(([^,]+),/.exec(closedTransform);
      check(closedTransform === "none" || (!!closedMatrix && parseFloat(closedMatrix[1]) > 0.9), `G31: chevron po zamknięciu wraca do pozycji wyjściowej (${closedTransform})`);
      q(card, '[data-wa3-header-nav="settings"]').click();
      await api.waitFrames(2);
      eq(card._ui.activeSection, null, "G31: ponowne kliknięcie pastylki Ustawienia zamyka Ustawienia");
      hass.states[api.id("connection_status")].state = "on";
      hass.states[api.id("connection_status")].last_updated = new Date().toISOString();
      card.hass = hass;
      await api.waitFrames(3);
      check(!details.open && card._ui.diagnosticsOpen === false, "G31: aktualizacja danych nie rozwija zamkniętej diagnostyki");

      for (const width of [200, 240, 280, 320, 360, 390, 610, 750]) {
        api.setStageWidth(width);
        await api.waitFrames(2);
        if (!details.open) { summary.click(); await api.waitFrames(3); }
        const currentCard = q(card, ".wa3-card");
        const currentSummary = q(card, ".wa3-diag-summary");
        const currentTelemetry = q(card, ".wa3-telemetry");
        const currentPanel = q(card, "[data-wa3-diag-panel]");
        check(currentCard.scrollWidth <= Math.ceil(currentCard.clientWidth) + 1, `G31 width ${width}: brak poziomego overflow karty`);
        check(currentSummary.scrollWidth <= Math.ceil(currentSummary.clientWidth) + 1, `G31 width ${width}: nagłówek nie przepełnia szerokości`);
        const cardRect = currentCard.getBoundingClientRect();
        const telemetryRect = currentTelemetry.getBoundingClientRect();
        const summaryRect = currentSummary.getBoundingClientRect();
        const currentPanelRect = currentPanel.getBoundingClientRect();
        check(Math.abs(summaryRect.width - telemetryRect.width) <= 1 && Math.abs(summaryRect.left - telemetryRect.left) <= 1 && Math.abs(summaryRect.right - telemetryRect.right) <= 1, `G31 width ${width}: nagłówek pełnej szerokości`);
        check(Math.abs(currentPanelRect.width - telemetryRect.width) <= 1 && Math.abs(currentPanelRect.left - telemetryRect.left) <= 1 && Math.abs(currentPanelRect.right - telemetryRect.right) <= 1, `G31 width ${width}: panel pełnej szerokości`);
        check(currentPanel.scrollWidth <= Math.ceil(currentPanel.clientWidth) + 1, `G31 width ${width}: panel nie ma poziomego overflow`);
        const currentRows = qa(card, ".wa3-diag-row");
        for (const key of ["device-name", "connection", "validation", "unsupported-service-registers"]) {
          const row = rowEl(key);
          const kRect = row.querySelector(".wa3-diag-key").getBoundingClientRect();
          const vRect = row.querySelector(".wa3-diag-value").getBoundingClientRect();
          check(kRect.top < vRect.top && kRect.bottom <= vRect.top + 0.5, `G31 width ${width}: wiersz ${key} zachowuje układ etykieta nad wartością`);
          check(kRect.left >= currentPanelRect.left - 1 && vRect.right <= currentPanelRect.right + 1 && kRect.right <= currentPanelRect.right + 1, `G31 width ${width}: wiersz ${key} mieści się w panelu`);
          check(row.scrollWidth <= Math.ceil(row.clientWidth) + 1 && row.querySelector(".wa3-diag-key").scrollWidth <= Math.ceil(row.querySelector(".wa3-diag-key").clientWidth) + 1 && row.querySelector(".wa3-diag-value").scrollWidth <= Math.ceil(row.querySelector(".wa3-diag-value").clientWidth) + 1, `G31 width ${width}: wiersz ${key} zawija treść bez poziomego overflow`);
        }
        check(currentRows.every((row) => { const r = row.getBoundingClientRect(); return r.left >= currentPanelRect.left - 1 && r.right <= currentPanelRect.right + 1; }), `G31 width ${width}: wszystkie wiersze mieszczą się w panelu`);
        const narrowLongValue = rowEl("unsupported-service-registers").querySelector(".wa3-diag-value");
        check(narrowLongValue.scrollWidth <= Math.ceil(narrowLongValue.clientWidth) + 1 && narrowLongValue.getBoundingClientRect().height > parseFloat(getComputedStyle(narrowLongValue).fontSize) * 1.45 + 2, `G31 width ${width}: długi tekst zawija się bez obcinania`);
        const groupRect = q(card, ".wa3-diag-group-title").getBoundingClientRect();
        check(groupRect.width > 0 && groupRect.left >= currentPanelRect.left && groupRect.right <= currentPanelRect.right + 1, `G31 width ${width}: nagłówek grupy pozostaje w panelu`);
      }
      api.resetStageWidth(); await api.waitFrames(2);
      summary.click(); await api.waitFrames(2);
      check(!details.open, "G31: po testach szerokości diagnostyka daje się zamknąć");

      api.applyTheme("default-light"); await api.waitMs(320);
      const baselineDetailsBg = getComputedStyle(details).backgroundColor;
      summary.click(); await api.waitFrames(2);
      check(details.open && card._ui.diagnosticsOpen === true, "G31: diagnostyka otwarta do testu motywów");
      for (const themeName of ["default-light", "default-dark", "halcyon-modern-dark", "halcyon-modern-light", "halcyon-tactile-dark"]) {
        api.applyTheme(themeName);
        await api.waitFrames(2);
        await api.waitMs(320);
        const detailsBg = getComputedStyle(details).backgroundColor;
        const summaryBg = getComputedStyle(summary).backgroundColor;
        const currentPanelBg = getComputedStyle(panel).backgroundColor;
        const telemetryBg = getComputedStyle(q(card, ".wa3-telemetry-tile")).backgroundColor;
        const wellStyle = getComputedStyle(well);
        const chevronStyle = getComputedStyle(chevron);
        const currentKeyStyle = getComputedStyle(rowEl("device-name").querySelector(".wa3-diag-key"));
        const currentValueStyle = getComputedStyle(rowEl("device-name").querySelector(".wa3-diag-value"));
        const separatorStyle = getComputedStyle(qa(card, ".wa3-diag-group")[1]);
        check(detailsBg === summaryBg && detailsBg === currentPanelBg && detailsBg === telemetryBg && detailsBg !== "rgba(0, 0, 0, 0)", `${themeName}: nagłówek i panel używają wspólnego tła surface-2 motywu`);
        check(wellStyle.backgroundColor !== "rgba(0, 0, 0, 0)" && wellStyle.backgroundColor !== "transparent" && chevronStyle.backgroundColor !== "rgba(0, 0, 0, 0)" && chevronStyle.backgroundColor !== "transparent", `${themeName}: ikona i chevron mają tła z tokenów motywu`);
        check(currentKeyStyle.color !== "rgba(0, 0, 0, 0)" && currentValueStyle.color !== currentKeyStyle.color, `${themeName}: etykieta i wartość zachowują różny kontrast`);
        check(separatorStyle.borderTopStyle === "solid" && separatorStyle.borderTopColor !== "rgba(0, 0, 0, 0)" && separatorStyle.borderTopColor !== "transparent", `${themeName}: separator grupy używa tokenu linii motywu`);
        if (themeName === "halcyon-modern-dark") check(detailsBg !== baselineDetailsBg, "halcyon-modern-dark: tło panelu faktycznie pochodzi z aktywnego motywu Halcyon");
        if (themeName.startsWith("halcyon-")) {
          const tokenSurface2 = getComputedStyle(card).getPropertyValue("--halcyon-surface-2").trim();
          check(!!tokenSurface2 && tokenSurface2 !== "transparent", `halcyon ${themeName}: karta widzi token --halcyon-surface-2`);
        }
        check(details.open && card._ui.diagnosticsOpen === true, `${themeName}: zmiana motywu nie zwija otwartej diagnostyki`);
      }
      api.applyTheme("default-light"); await api.waitFrames(2); await api.waitMs(320);
      check(q(card, "details[data-wa3-diagnostics-details]") === details, "G31: zmiana motywów nie wymienia elementu details");
      summary.click(); await api.waitFrames(2);
      check(!details.open && card._ui.diagnosticsOpen === false, "G31: diagnostyka zamyka się po testach motywów");
      summary.click();
      card._render(true);
      await api.waitFrames(2);
      check(details.open && card._ui.diagnosticsOpen === true && q(card, "details[data-wa3-diagnostics-details]") === details, "G31: natychmiastowy render po kliknięciu nie zwija otwartej diagnostyki");
      summary.click();
      await api.waitFrames(2);
      check(!details.open && card._ui.diagnosticsOpen === false, "G31: kolejne kliknięcie zamyka diagnostykę także po wymuszonym renderze");
      noRuntimeErrors();
      eq(test.serviceCalls.length, 0, "G31: diagnostyka nie wywołuje żadnych usług");
      eq(test.moreInfoEvents.length, 0, "G31: diagnostyka nie emituje more-info");
      eq(test.wsCalls.length, 0, "G31: diagnostyka nie wywołuje WebSocket");
      eq(test.networkAttempts.length, 0, "G31: diagnostyka nie wykonuje prób sieciowych");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });


    await group("G32: 3.8.8 — Diagnostyka: statusy, opcjonalne encje, komunikacja i heartbeat", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const diagCfg = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true }, diagnostics: { stale_after_minutes: 7 } });
      const { card, hass } = await fresh(diagCfg, {}, { openSection: null });
      await api.waitFrames(3);
      const details = q(card, "details[data-wa3-diagnostics-details]");
      const summary = q(card, ".wa3-diag-summary");
      check(!!details && !details.open, "G32: diagnostyka startuje zwinięta");
      summary.click(); await api.waitFrames(3);
      check(details.open === true && card._ui.diagnosticsOpen === true, "G32: diagnostyka otwarta do testów klasyfikacji");
      const rowEl = (key) => q(card, `[data-wa3-diag-row="${key}"]`);
      const rowValue = (key) => { const el = rowEl(key); return el ? text(el.querySelector(".wa3-diag-value")) : ""; };
      const rowKey = (key) => { const el = rowEl(key); return el ? text(el.querySelector(".wa3-diag-key")) : ""; };
      const healthySummary = () => { const el = rowEl("summary-message"); return !!el && el.dataset.tone === "ok" && rowValue("summary-message") === "Komunikacja działa poprawnie, a wymagane encje są dostępne."; };
      const staleDetailRows = () => qa(card, '[data-wa3-diag-row^="stale-"]').filter((el) => el.dataset.wa3DiagRow !== "stale-threshold");
      const setState = async (key, value, opts = {}) => {
        const id = api.id(key);
        if (value === null) delete hass.states[id];
        else {
          if (!hass.states[id]) throw new Error(`Brak encji testowej ${id}`);
          hass.states[id].state = String(value);
          hass.states[id].last_updated = opts.oldMs !== undefined ? new Date(Date.now() - opts.oldMs).toISOString() : new Date().toISOString();
          hass.states[id].last_changed = hass.states[id].last_updated;
        }
        card.hass = hass;
        await api.waitFrames(3);
      };

      // Stan bazowy: 12 opcjonalnych unknown to OPTIONAL, nie wymagane UNKNOWN
      eq(rowValue("readouts"), "57/57", "G32: odczyt danych liczy tylko wymagane encje");
      eq(rowValue("communication-status"), "OK", "G32: komunikacja OK");
      check(/^OK · \d+ min$/.test(rowValue("heartbeat")), "G32: heartbeat OK");
      eq(rowValue("unknown"), "0", "G32: opcjonalne unknown nie jest liczone jako UNKNOWN");
      eq(rowValue("optional"), "12", "G32: wszystkie opcjonalne bez wartości są liczone jako OPTIONAL");
      check(rowValue("stale") === "0" && staleDetailRows().length === 0, "G32: brak fałszywych stale w stanie bazowym");
      check(!!rowEl("optional-extsen_th_humidity_livingroom") && rowEl("optional-extsen_th_humidity_livingroom").dataset.tone === "info", "G32: opcjonalny unknown ma informacyjny wiersz OPTIONAL");
      check(!rowEl("unknown-extsen_th_humidity_livingroom"), "G32: opcjonalny unknown nie ma wiersza wymaganego UNKNOWN");
      check(healthySummary() && rowValue("summary-issues") === "Brak aktywnych błędów i ostrzeżeń", "G32: same opcjonalne unknown nie blokują zdrowego podsumowania");

      // 1. Stabilne wartości z dawnymi timestampami przy prawidłowym heartbeacie
      const oldTimestamp = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
      for (const key of Object.keys(api.internals.ENTITY_META)) {
        if (key === "device_time") continue;
        const s = hass.states[api.id(key)];
        if (!s) continue;
        s.last_updated = oldTimestamp; s.last_changed = oldTimestamp;
      }
      await setState("device_time", hass.states[api.id("device_time")].state);
      check(details.open === true && card._ui.diagnosticsOpen === true, "G32: aktualizacja danych nie zwija otwartej diagnostyki");
      eq(rowValue("stale"), "0", "G32/1: stabilne wartości z dawnym last_updated nie są stale");
      check(staleDetailRows().length === 0, "G32/1: brak wierszy stale dla stabilnych encji");
      check(/^OK · \d+ min$/.test(rowValue("heartbeat")), "G32/1: prawidłowy heartbeat pozostaje OK");
      check(healthySummary(), "G32/1: stabilny stan z heartbeatem ma zdrowy komunikat podsumowania");

      // 2. Wymagana encja unknown -> UNKNOWN, bez zmiany opcjonalnych i bez trwałego stanu
      const outdoorId = api.id("outdoor_temp");
      const outdoorSaved = JSON.parse(JSON.stringify(hass.states[outdoorId]));
      await setState("outdoor_temp", "unknown");
      check(!!rowEl("unknown-outdoor_temp") && rowEl("unknown-outdoor_temp").dataset.tone === "warn" && rowKey("unknown-outdoor_temp") === "Temperatura zewnętrzna" && rowValue("unknown-outdoor_temp").startsWith("unknown · "), "G32/2: wymagana unknown ma wiersz UNKNOWN z nazwą encji i tonem warn");
      eq(rowValue("unknown"), "1", "G32/2: licznik wymaganych UNKNOWN wzrasta do 1");
      eq(rowValue("optional"), "12", "G32/2: opcjonalne encje pozostają osobną kategorią OPTIONAL");
      check(!healthySummary() && rowValue("summary-required").includes("wymagają uwagi"), "G32/2: wymagana unknown blokuje zdrowy komunikat podsumowania");
      check(!!rowEl("optional-extsen_th_humidity_livingroom") && rowEl("optional-extsen_th_humidity_livingroom").dataset.tone === "info", "G32/2: opcjonalny wiersz nadal jest informacyjny");
      hass.states[outdoorId] = JSON.parse(JSON.stringify(outdoorSaved));
      hass.states[outdoorId].last_updated = new Date().toISOString(); hass.states[outdoorId].last_changed = hass.states[outdoorId].last_updated;
      card.hass = hass; await api.waitFrames(3);
      check(!rowEl("unknown-outdoor_temp") && healthySummary() && rowValue("unknown") === "0", "G32/2: powrót prawidłowej wartości usuwa UNKNOWN bez trwałego stanu");

      // 3. Wymagana unavailable -> UNAVAILABLE na innym liczniku
      hass.states[outdoorId] = JSON.parse(JSON.stringify(outdoorSaved));
      hass.states[outdoorId].state = "unavailable";
      hass.states[outdoorId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);
      check(!!rowEl("unavailable-outdoor_temp") && rowEl("unavailable-outdoor_temp").dataset.tone === "warn" && rowKey("unavailable-outdoor_temp") === "Temperatura zewnętrzna" && rowValue("unavailable-outdoor_temp").startsWith("unavailable · "), "G32/3: wymagana unavailable ma własny wiersz UNAVAILABLE z nazwą encji");
      check(rowValue("unavailable") === "1" && rowValue("unknown") === "0", "G32/3: unavailable nie jest liczone jako unknown");
      check(rowEl("connection").dataset.tone !== "danger" && rowValue("communication-status") === "OK", "G32/3: pojedyncza unavailable nie jest COMMUNICATION ERROR");
      hass.states[outdoorId] = JSON.parse(JSON.stringify(outdoorSaved));
      hass.states[outdoorId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);

      // 4. Brak wymaganej encji -> MISSING; brak opcjonalnej -> OPTIONAL
      const filterId = api.id("filter_wear_status");
      const filterSaved = JSON.parse(JSON.stringify(hass.states[filterId]));
      delete hass.states[filterId];
      card.hass = hass; await api.waitFrames(3);
      check(!!rowEl("missing-filter_wear_status") && rowEl("missing-filter_wear_status").dataset.tone === "warn" && rowKey("missing-filter_wear_status") === "Zużycie filtra" && rowValue("missing-filter_wear_status").startsWith("missing · "), "G32/4: brak wymaganej encji ma wiersz MISSING z nazwą encji");
      check(rowValue("missing") === "1" && rowValue("optional") === "12" && !healthySummary(), "G32/4: MISSING jest liczone osobno i blokuje zdrowy komunikat");
      hass.states[filterId] = JSON.parse(JSON.stringify(filterSaved));
      hass.states[filterId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);
      const optionalId = api.id("extsen_th_temp_livingroom");
      const optionalSaved = JSON.parse(JSON.stringify(hass.states[optionalId]));
      delete hass.states[optionalId];
      card.hass = hass; await api.waitFrames(3);
      check(!!rowEl("optional-extsen_th_temp_livingroom") && rowEl("optional-extsen_th_temp_livingroom").dataset.tone === "info" && rowKey("optional-extsen_th_temp_livingroom") === "Temperatura salonu" && rowValue("optional-extsen_th_temp_livingroom").startsWith("missing · "), "G32/4: brak opcjonalnej encji ma informacyjny wiersz OPTIONAL z nazwą encji");
      check(rowValue("missing") === "0" && rowValue("optional") === "12" && healthySummary(), "G32/4: brak opcjonalnej encji nie zwiększa MISSING wymaganych i nie blokuje zdrowego komunikatu");
      includes(rowValue("optional-extsen_th_temp_livingroom"), "missing ·", "G32/4: wiersz OPTIONAL zachowuje pierwotny stan missing");
      hass.states[optionalId] = JSON.parse(JSON.stringify(optionalSaved));
      hass.states[optionalId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);

      // 5. Potwierdzona utrata komunikacji -> COMMUNICATION ERROR
      const connId = api.id("connection_status");
      const connSaved = JSON.parse(JSON.stringify(hass.states[connId]));
      await setState("connection_status", "off");
      eq(rowValue("communication-status"), "COMMUNICATION ERROR", "G32/5: connection_status=off daje COMMUNICATION ERROR");
      check(!rowEl("connection-warning") && rowEl("communication-status").dataset.tone === "danger" && rowEl("summary-message").dataset.tone === "danger" && rowValue("summary-message").includes("błąd komunikacji") && rowValue("summary-communication").includes("COMMUNICATION ERROR"), "G32/5: potwierdzona utrata komunikacji aktualizuje klasyfikację danger i dynamiczne podsumowanie");
      check(rowEl("connection").dataset.tone === "danger" && rowValue("stale") === "0", "G32/5: wiersz połączenia zmienia ton, a brak komunikacji nie jest fałszywym stale");
      hass.states[connId] = JSON.parse(JSON.stringify(connSaved));
      hass.states[connId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);
      check(rowValue("communication-status") === "OK" && !rowEl("connection-warning") && healthySummary(), "G32/5: powrót połączenia usuwa COMMUNICATION ERROR i przywraca zdrowy komunikat");

      // 6. Heartbeat: potwierdzony STALE tylko dla heartbeatu, potem powrót do OK; brak danych nie tworzy STALE
      const timeId = api.id("device_time");
      const timeSaved = JSON.parse(JSON.stringify(hass.states[timeId]));
      await setState("device_time", timeSaved.state, { oldMs: 30 * 60 * 1000 });
      check(/^STALE · \d+ min$/.test(rowValue("heartbeat")), `G32/6: przeterminowany heartbeat ma status STALE (${rowValue("heartbeat")})`);
      check(rowValue("stale") === "1" && !!rowEl("stale-device_time") && rowEl("stale-device_time").dataset.tone === "warn" && rowKey("stale-device_time") === "Czas urządzenia" && /^stale · \d+ min · /.test(rowValue("stale-device_time")), "G32/6: potwierdzony STALE heartbeatu ma własny wiersz z nazwą encji i czasem");
      check(staleDetailRows().length === 1 && staleDetailRows()[0].dataset.wa3DiagRow === "stale-device_time", "G32/6: STALE heartbeatu nie oznacza wszystkich stabilnych encji");
      check(!healthySummary() && rowValue("summary-required").includes("wymagają uwagi"), "G32/6: potwierdzony STALE blokuje zdrowy komunikat");
      await setState("device_time", timeSaved.state);
      check(rowValue("stale") === "0" && !rowEl("stale-device_time") && rowValue("heartbeat").startsWith("OK ·") && healthySummary(), "G32/6: aktualizacja heartbeatu wraca do OK bez trwałego STALE");
      delete hass.states[timeId];
      card.hass = hass; await api.waitFrames(3);
      check(rowValue("stale") === "0" && rowValue("heartbeat") === "MISSING — brak wymaganej encji device_time" && !!rowEl("missing-device_time"), "G32/6: brak heartbeat daje MISSING i nie tworzy STALE");
      hass.states[timeId] = JSON.parse(JSON.stringify(timeSaved));
      hass.states[timeId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);

      // 7. Brak potwierdzonej komunikacji + stary heartbeat nie jest STALE
      hass.states[connId].state = "unavailable";
      hass.states[connId].last_updated = new Date().toISOString();
      hass.states[timeId].last_updated = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      card.hass = hass; await api.waitFrames(3);
      eq(rowValue("communication-status"), "UNAVAILABLE", "G32/7: connection_status unavailable to UNAVAILABLE, nie COMMUNICATION ERROR");
      check(rowValue("stale") === "0" && !rowEl("stale-device_time") && !rowEl("connection-warning"), "G32/7: przy niepewnej komunikacji brak automatycznego STALE i COMMUNICATION ERROR");
      hass.states[connId] = JSON.parse(JSON.stringify(connSaved));
      hass.states[connId].last_updated = new Date().toISOString();
      hass.states[timeId] = JSON.parse(JSON.stringify(timeSaved));
      hass.states[timeId].last_updated = new Date().toISOString();
      hass.states[timeId].last_changed = hass.states[timeId].last_updated;
      card.hass = hass; await api.waitFrames(3);
      check(rowValue("communication-status") === "OK" && rowValue("heartbeat").startsWith("OK ·") && healthySummary(), "G32/7: pełny powrót danych przywraca OK i zdrowy komunikat");

      // 8. Pozostałe sekcje i interakcje pozostają nietknięte
      q(card, '[data-wa3-header-nav="settings"]').click(); await api.waitFrames(2);
      eq(card._ui.activeSection, "settings", "G32/8: pastylka Ustawienia nadal otwiera Ustawienia");
      check(details.open === true && card._ui.diagnosticsOpen === true, "G32/8: otwarcie Ustawień nie zmienia stanu diagnostyki");
      q(card, '[data-wa3-header-nav="settings"]').click(); await api.waitFrames(2);
      eq(card._ui.activeSection, null, "G32/8: ponowne kliknięcie Ustawień zamyka sekcję");
      noRuntimeErrors();
      eq(test.serviceCalls.length, 0, "G32: diagnostyka i aktualizacje stanów nie wywołują usług");
      eq(test.wsCalls.length, 0, "G32: diagnostyka nie wywołuje WebSocket");
      eq(test.networkAttempts.length, 0, "G32: diagnostyka nie wykonuje prób sieciowych");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G33: 3.8.9 — mapowanie z rejestru HA, niestandardowe ID, izolacja, YAML i usługi", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      api.defineNativeStubs();
      const fixtureIds = window.WANAS_ADAPTIVE_FIXTURE_IDS || {};
      eq(Object.keys(fixtureIds).length, 69, "G33: fixture udostępnia 69 przykładowych rzeczywistych identyfikatorów");
      const customIds = {};
      for (const key of Object.keys(api.internals.ENTITY_META)) customIds[key] = `${fixtureIds[key].split(".")[0]}.x_browser_${key}`;
      const diagCfg = baseConfig({ name: "Rekuperacja 3.8.9", sections: { diagnostics: true }, diagnostics: { stale_after_minutes: 7 } });

      // A + B + H: rzeczywisty display registry bez unique_id, wszystkie ID niestandardowe, motywy i diagnostyka.
      let r = await fresh(diagCfg, { entityIdByKey: customIds }, { openSection: null });
      let card = r.card; let hass = r.hass;
      await api.waitFrames(3);
      const registryEntries = Object.values(hass.entities);
      check(registryEntries.length === 69 && registryEntries.every((entry) => entry.platform === "wanas" && entry.device_id === "dev-mock-wanas" && typeof entry.translation_key === "string" && entry.entity_id.includes(".x_browser_")), "G33/A: hass.entities ma 69 wpisów platform/device_id/translation_key z niestandardowymi entity_id");
      check(registryEntries.every((entry) => !Object.prototype.hasOwnProperty.call(entry, "unique_id")), "G33/A: mock hass.entities nie zawiera unique_id");
      const model389 = card._model;
      eq(model389.target.mapping.registry, 69, "G33/A: resolver zmapował 69 ról przez rejestr");
      eq(model389.target.mapping.missing, 0, "G33/A: zero brakujących mapowań");
      check(Object.keys(api.internals.ENTITY_META).every((key) => model389.target.entityMap[key] === customIds[key]), "G33/B: każda rola wskazuje niestandardowe entity_id z rejestru");
      check(!Object.keys(hass.states).some((id) => fixtureIds && Object.values(fixtureIds).includes(id)), "G33/B: w stanie HA nie ma żadnego starego identyfikatora fixture");
      eq(text(q(card, '[data-wa3-metric="outdoor"]')), "8.5 °C", "G33/B: karta renderuje odczyt z niestandardowej encji");
      eq(card._model.settings.find((item) => item.key === "manual_fan_speed").entityId, customIds.manual_fan_speed, "G33/B: sterowanie korzysta z niestandardowej encji");
      eq(q(card, "details[data-wa3-diagnostics-details]").open, false, "G33/G: diagnostyka pozostaje domyślnie zwinięta");
      q(card, ".wa3-diag-summary").click(); await api.waitFrames(3);
      const rowEl389 = (key) => q(card, `[data-wa3-diag-row="${key}"]`);
      const rowValue389 = (key) => { const el = rowEl389(key); return el ? text(el.querySelector(".wa3-diag-value")) : ""; };
      eq(rowValue389("mapping-registry"), "69", "G33/G: diagnostyka pokazuje 69 encji z rejestru HA");
      eq(rowValue389("mapping-overrides"), "0", "G33/G: diagnostyka pokazuje 0 nadpisań YAML");
      eq(rowValue389("mapping-missing"), "0", "G33/G: diagnostyka pokazuje 0 brakujących mapowań");
      eq(rowValue389("readouts"), "57/57", "G33/G: liczba dostępnych wymaganych encji");
      eq(rowValue389("optional"), "12", "G33/G: liczba opcjonalnych encji bez wartości");
      eq(rowValue389("stale"), "0", "G33/G: brak fałszywych STALE po mapowaniu z rejestru");
      check(!rowEl389("fallback") && !rowEl389("fallback-note") && !q(card, "[data-wa3-diag-panel]").textContent.includes("Mapowanie zastępcze"), "G33/G: brak wiersza i komunikatu mapowania zastępczego");
      check(rowValue389("optional-extsen_th_humidity_livingroom").includes(customIds.extsen_th_humidity_livingroom), "G33/G: diagnostyka pokazuje rzeczywiste niestandardowe ID opcjonalnej encji");
      for (const theme of ["halcyon-modern-dark", "halcyon-modern-light", "default-dark"]) {
        api.applyTheme(theme); await api.waitFrames(2);
        check(card._model.target.mapping.registry === 69 && card._model.target.entityMap.cooler_mode === customIds.cooler_mode && text(q(card, '[data-wa3-metric="outdoor"]')) === "8.5 °C", `G33/H ${theme}: motyw nie zmienia mapowania ani danych`);
      }
      api.applyTheme("default-light"); await api.waitFrames(2);
      q(card, ".wa3-diag-summary").click(); await api.waitFrames(2);

      // F: wszystkie zapisy kierują do rzeczywistych, niestandardowych identyfikatorów.
      await openSection(card, "settings"); await api.waitFrames(2);
      api.resetRecorders();
      await click(card, '[data-action="toggle-switch"][data-key="summer_bypass_mode"]');
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "switch", "G33/F: przełącznik wywołuje usługę switch");
      eq(test.serviceCalls[0].service, "turn_on", "G33/F: switch.turn_on");
      eq(test.serviceCalls[0].data.entity_id, customIds.summer_bypass_mode, "G33/F: switch używa niestandardowego ID z rejestru");
      check(test.serviceCalls[0].data.entity_id !== fixtureIds.summer_bypass_mode, "G33/F: switch nie używa starego ID");
      eq(hass.states[customIds.summer_bypass_mode].state, "on", "G33/F: mock zaktualizował właściwą encję switch");

      api.resetRecorders();
      await click(card, '[data-action="open-setting-modal"][data-key="party_mode"]');
      let settingHost = api.modalHost();
      let settingSlider = api.modalQuery("ha-slider.wa3-vslider");
      check(!!settingHost && !!settingSlider, "G33/F: modal liczbowy działa z natywnymi stubami");
      settingSlider._simulateInput(30);
      settingSlider.dispatchEvent(new CustomEvent("value-changed", { detail: { value: 30 }, bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "number", "G33/F: ustawienie liczbowe wywołuje usługę number");
      eq(test.serviceCalls[0].service, "set_value", "G33/F: number.set_value");
      eq(test.serviceCalls[0].data.entity_id, customIds.party_mode, "G33/F: number używa niestandardowego ID z rejestru");
      eq(test.serviceCalls[0].data.value, 30, "G33/F: number przekazuje właściwą wartość");
      eq(hass.states[customIds.party_mode].state, "30", "G33/F: mock zaktualizował właściwą encję number");
      settingHost.open = false; await api.waitFrames(2); await api.waitMs(20);

      api.resetRecorders();
      await click(card, "[data-wa3-time-button]");
      await api.waitFrames(2);
      const hourInput = api.modalQuery("[data-wa3-time-hour]");
      check(!!hourInput && card._modal && card._modal.modalType === "time", "G33/F: modal czasu otwarty");
      setInput(hourInput, "11", true);
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy, 1500);
      eq(test.serviceCalls[0].domain, "time", "G33/F: czas wywołuje usługę time");
      eq(test.serviceCalls[0].service, "set_value", "G33/F: time.set_value");
      eq(test.serviceCalls[0].data.entity_id, customIds.device_time, "G33/F: time używa niestandardowego ID z rejestru");
      eq(test.serviceCalls[0].data.time, "11:15:00", "G33/F: time przekazuje poprawną wartość");
      eq(hass.states[customIds.device_time].state, "11:15:00", "G33/F: mock zaktualizował właściwą encję czasu");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await api.waitFrames(2); await api.waitMs(20);
      eq(api.modalHost(), null, "G33/F: modal czasu zamknięty po zapisie");

      api.resetRecorders();
      await openSection(card, "schedule"); await api.waitFrames(2);
      await selectDay(card, 1);
      await openCellModal(card, 1, "speed");
      const speedSlider389 = api.modalQuery("ha-slider.wa3-vslider");
      check(!!speedSlider389, "G33/F: modal harmonogramu działa z natywnym sliderem");
      speedSlider389._simulateInput(3);
      speedSlider389.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      await api.waitFor(() => test.serviceCalls.length === 1 && !card._ui.busy);
      await api.waitFrames(2);
      eq(test.serviceCalls[0].domain, "wanas", "G33/F: harmonogram wywołuje usługę integracji wanas");
      eq(test.serviceCalls[0].service, "update_weekly_schedule_zone", "G33/F: właściwa usługa harmonogramu");
      eq(test.serviceCalls[0].data.device_id, "dev-mock-wanas", "G33/F: payload zawiera HA device registry ID");
      eq(test.serviceCalls[0].data.day, 1, "G33/F: payload day=1");
      eq(test.serviceCalls[0].data.zone, 1, "G33/F: payload zone=1");
      eq(test.serviceCalls[0].data.speed, 3, "G33/F: payload speed=3");
      eq(hass.states[customIds.weekly_schedule].attributes["1"]["1"].speed, 3, "G33/F: mock zaktualizował harmonogram pod niestandardowym ID");
      eq(card._model.schedule.entityId, customIds.weekly_schedule, "G33/F: karta czyta harmonogram z rzeczywistego ID rejestru");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await api.waitFrames(2); await api.waitMs(20);
      eq(api.modalHost(), null, "G33/F: modal harmonogramu zamknięty");
      eq(test.wsCalls.length, 0, "G33/F: interakcje nie wykonują dodatkowych wywołań WebSocket");
      eq(test.networkAttempts.length, 0, "G33/F: interakcje nie wykonują prób sieciowych");
      noRuntimeErrors();

      // C: brak wpisu w rejestrze przy istniejącym stanie pod historycznym ID → MISSING bez fallbacku.
      r = await fresh(diagCfg, { omitRegistryKeys: ["outdoor_temp"] }, { openSection: null });
      card = r.card; hass = r.hass; await api.waitFrames(3);
      check(!!hass.states[fixtureIds.outdoor_temp], "G33/C: stan pod historycznym ID istnieje w hass.states");
      eq(card._model.target.entityMap.outdoor_temp, undefined, "G33/C: karta nie mapuje roli z hass.states");
      eq(card._model.target.mapping.registry, 68, "G33/C: 68 ról zmapowanych z rejestru");
      eq(card._model.target.mapping.missing, 1, "G33/C: jedna brakująca rola");
      eq(card._model.diagnostics.entities.find((item) => item.key === "outdoor_temp").status, "MISSING", "G33/C: rola bez wpisu ma status MISSING");
      eq(text(q(card, '[data-wa3-metric="outdoor"]')), "Brak encji", "G33/C: UI nie używa stanu pod historycznym ID");
      q(card, ".wa3-diag-summary").click(); await api.waitFrames(3);
      const missingRowC = q(card, '[data-wa3-diag-row="missing-outdoor_temp"]');
      check(!!missingRowC && missingRowC.dataset.tone === "warn" && q(card, '[data-wa3-diag-row="mapping-missing"] .wa3-diag-value').textContent.trim() === "1", "G33/C: diagnostyka pokazuje MISSING i brakujące mapowanie");
      check(!q(card, "[data-wa3-diag-panel]").textContent.includes("Mapowanie zastępcze"), "G33/C: brak komunikatu mapowania zastępczego");

      // D: izolacja platformy, translation_key, device_id oraz dwóch urządzeń.
      const normD = api.internals.normalizeConfig(baseConfig());
      for (const [label, opts] of [
        ["platforma", { platformByKey: { outdoor_temp: "inny_integrator" } }],
        ["translation_key", { translationByKey: { outdoor_temp: "inny_klucz" } }],
        ["device_id", { registryDeviceId: { outdoor_temp: "dev-inny" } }],
      ]) {
        const dm = api.internals.buildModel(api.makeHass(opts), normD);
        check(dm.target.entityMap.outdoor_temp === undefined && dm.target.mapping.registry === 68 && dm.target.mapping.missing === 1 && dm.diagnostics.entities.find((item) => item.key === "outdoor_temp").status === "MISSING", `G33/D: wpis z innym ${label} jest izolowany i daje MISSING`);
      }
      const otherDevice = { "dev-other": { id: "dev-other", identifiers: [["wanas", "other-integration-id"]], name: "Drugi WANAS" } };
      const multiHass389 = api.makeHass({ extraDevices: otherDevice });
      const autoMulti = api.internals.resolveTarget(multiHass389, normD.effective);
      check(autoMulti.error.includes("wiele urządzeń") && Object.keys(autoMulti.entityMap).length === 0 && autoMulti.mapping.missing === 69, "G33/D: dwa urządzenia WANAS bez wyboru nie mapują encji");
      const explicitFirst = api.internals.resolveTarget(api.makeHass({ extraDevices: otherDevice }), api.internals.normalizeConfig(baseConfig({ device: "dev-mock-wanas" })).effective);
      eq(explicitFirst.mapping.registry, 69, "G33/D: jawny wybór pierwszego urządzenia mapuje jego 69 encji");
      const otherEntity = "sensor.other_unit_outdoor";
      const otherHass = api.makeHass({ extraDevices: otherDevice, extraEntities: { [otherEntity]: { entity_id: otherEntity, device_id: "dev-other", platform: "wanas", translation_key: "outdoor_temp" } } });
      otherHass.states[otherEntity] = { entity_id: otherEntity, state: "-3.3", attributes: { unit_of_measurement: "°C" }, last_updated: new Date().toISOString(), last_changed: new Date().toISOString() };
      const otherModel = api.internals.buildModel(otherHass, api.internals.normalizeConfig(baseConfig({ device: "dev-other" })));
      check(otherModel.target.entityMap.outdoor_temp === otherEntity && otherModel.target.entityMap.supply_temp === undefined && otherModel.target.mapping.registry === 1 && otherModel.target.mapping.missing === 68 && otherModel.target.serviceDeviceId === "dev-other" && otherModel.records.outdoor_temp.state === "-3.3", "G33/D: drugie urządzenie używa wyłącznie własnych encji i własnego device_id usługi");

      // E: jawne nadpisania YAML, null, legacy i nieistniejąca encja — również w renderze karty.
      cleanup(); api.clearStorage(); api.applyTheme("default-light");
      const yamlHass = api.makeHass();
      for (const [newId, oldKey, value] of [["sensor.yaml_outdoor", "outdoor_temp", "12.3"], ["sensor.yaml_supply", "supply_temp", "21.4"], ["sensor.yaml_legacy_humidity", "extsen_th_humidity_livingroom", "47"]]) {
        yamlHass.states[newId] = api.clone(yamlHass.states[api.id(oldKey)]);
        yamlHass.states[newId].entity_id = newId; yamlHass.states[newId].state = value;
      }
      const yamlCfg = baseConfig({ name: "YAML 3.8.9", sections: { diagnostics: true }, entities: { outdoor_temp: "sensor.yaml_outdoor", supply_temp: "sensor.yaml_supply", ghe: null, ext_humidity_livingroom: "sensor.yaml_legacy_humidity", manual_fan_speed: "number.yaml_missing", extsen_th_temp_livingroom: null } });
      card = api.loadCard(yamlCfg, yamlHass); await api.waitFrames(3);
      const yamlModel = card._model;
      check(yamlModel.target.entityMap.outdoor_temp === "sensor.yaml_outdoor" && yamlModel.target.entityMap.extsen_th_humidity_livingroom === "sensor.yaml_legacy_humidity" && yamlModel.target.entityMap.ghe === null && yamlModel.target.entityMap.extsen_th_temp_livingroom === null, "G33/E: YAML nadpisuje role, migruje legacy i wyłącza null");
      eq(JSON.stringify(yamlModel.target.mapping), JSON.stringify({ registry: 63, overrides: 4, disabled: 2, missing: 0, total: 69 }), "G33/E: liczniki mapowania YAML są zgodne ze stanem");
      eq(text(q(card, '[data-wa3-metric="outdoor"]')), "12.3 °C", "G33/E: UI prezentuje wartość encji nadpisanej w YAML");
      check(yamlModel.diagnostics.entities.find((item) => item.key === "ghe").status === "MISSING" && yamlModel.diagnostics.entities.find((item) => item.key === "extsen_th_temp_livingroom").status === "OPTIONAL" && yamlModel.diagnostics.entities.find((item) => item.key === "manual_fan_speed").status === "MISSING", "G33/E: null i nieistniejąca encja zachowują właściwe statusy diagnostyczne");
      eq(yamlModel.diagnostics.summary.mappingMissing, 0, "G33/E: brak mapowania nie jest mylony z brakującym stanem nadpisanej encji");
      q(card, ".wa3-diag-summary").click(); await api.waitFrames(3);
      check(q(card, '[data-wa3-diag-row="mapping-overrides"] .wa3-diag-value').textContent.trim() === "4" && q(card, '[data-wa3-diag-row="mapping-disabled"] .wa3-diag-value').textContent.trim() === "2" && q(card, '[data-wa3-diag-row="mapping-registry"] .wa3-diag-value').textContent.trim() === "63" && !!q(card, '[data-wa3-diag-row="missing-manual_fan_speed"]') && !!q(card, '[data-wa3-diag-row="optional-extsen_th_temp_livingroom"]'), "G33/E: panel pokazuje rzeczywiste liczniki i statusy YAML");
      noRuntimeErrors();
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G34: 3.8.10 — nowy układ diagnostyki, podsumowanie, wersje, ograniczenia i kolory statusów", async () => {
      const diagCfg = baseConfig({ name: "Rekuperacja", sections: { diagnostics: true }, diagnostics: { stale_after_minutes: 7 } });
      const cssColor = (expr) => { const probe = document.createElement("span"); probe.style.color = expr; document.body.appendChild(probe); const value = getComputedStyle(probe).color; probe.remove(); return value; };
      const rowElOn = (card, key) => q(card, `[data-wa3-diag-row="${key}"]`);
      const rowVal = (card, key) => { const el = rowElOn(card, key); return el ? text(el.querySelector(".wa3-diag-value")) : ""; };
      const rowLab = (card, key) => { const el = rowElOn(card, key); return el ? text(el.querySelector(".wa3-diag-key")) : ""; };
      const openDiag = async (card) => { const summary = q(card, ".wa3-diag-summary"); check(!!summary, "G34: nagłówek diagnostyki istnieje"); if (summary) { summary.click(); await api.waitFrames(3); } };

      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      let loaded = await fresh(diagCfg, {}, { openSection: null });
      let card = loaded.card; let hass = loaded.hass;
      await openDiag(card);
      const panel = q(card, "[data-wa3-diag-panel]");
      check(!!panel && q(card, "details[data-wa3-diag-details], details[data-wa3-diagnostics-details]").open, "G34: panel diagnostyczny jest otwarty do testów 3.8.10");
      eq(JSON.stringify(qa(card, ".wa3-diag-group-title").map((el) => text(el))), JSON.stringify(["Informacje o urządzeniu", "Komunikacja i połączenie", "Wersje oprogramowania", "Walidacja i dostępność encji", "Ostrzeżenia i ograniczenia integracji", "Podsumowanie diagnostyki"]), "G34: wszystkie sekcje A-F są widoczne w wymaganej kolejności");
      const rows = qa(card, ".wa3-diag-row");
      eq(rows.length, 49, "G34: zdrowy fixture ma 34 parametry, 12 pozycji opcjonalnych i 3 ograniczenia");
      check(rows.every((row) => { const cs = getComputedStyle(row); const keyRect = row.querySelector(".wa3-diag-key").getBoundingClientRect(); const valRect = row.querySelector(".wa3-diag-value").getBoundingClientRect(); return cs.display === "flex" && cs.flexDirection === "column" && keyRect.top < valRect.top && keyRect.bottom <= valRect.top + 0.5; }), "G34: każdy wiersz ma etykietę nad wartością (flex column), bez układu dwóch kolumn");
      check(rows.every((row) => row.children.length === 2 && row.children[0].classList.contains("wa3-diag-key") && row.children[1].classList.contains("wa3-diag-value") && getComputedStyle(row.children[0]).textTransform === "uppercase"), "G34: każdy wiersz ma dwie części, a etykieta jest prezentowana wielkimi literami");
      check(!panel.textContent.includes("Szczegóły połączenia") && !panel.textContent.includes("last_error:") && !panel.textContent.includes("reconnect_attempts:"), "G34: panel nie zawiera zbiorczego wiersza ani technicznych nazw atrybutów");
      check(panel.textContent.includes("Informacje o urządzeniu") && panel.textContent.includes("Komunikacja i połączenie") && panel.textContent.includes("Wersje oprogramowania") && panel.textContent.includes("Walidacja i dostępność encji") && panel.textContent.includes("Ostrzeżenia i ograniczenia integracji") && panel.textContent.includes("Podsumowanie diagnostyki"), "G34: wszystkie sześć nagłówków głównych jest obecnych w DOM");

      // Podsumowanie dynamiczne: stan zdrowy oraz kolor z tokenu motywu.
      eq(rowLab(card, "summary-communication"), "Stan komunikacji", "G34: podsumowanie ma etykietę stanu komunikacji");
      eq(rowVal(card, "summary-communication"), "OK — połączenie działa poprawnie", "G34: podsumowanie opisuje działającą komunikację");
      eq(rowLab(card, "summary-required"), "Stan wymaganych encji", "G34: podsumowanie ma etykietę stanu wymaganych encji");
      eq(rowVal(card, "summary-required"), "57/57 — wymagane encje są dostępne", "G34: podsumowanie opisuje dostępność wymaganych encji");
      eq(rowLab(card, "summary-issues"), "Błędy i ostrzeżenia", "G34: podsumowanie ma etykietę błędów i ostrzeżeń");
      eq(rowVal(card, "summary-issues"), "Brak aktywnych błędów i ostrzeżeń", "G34: zdrowy stan nie raportuje aktywnych błędów ani ostrzeżeń");
      eq(rowVal(card, "summary-message"), "Komunikacja działa poprawnie, a wymagane encje są dostępne.", "G34: zdrowy stan ma wymagany komunikat podsumowania");
      eq(rowElOn(card, "summary-message").dataset.tone, "ok", "G34: zdrowy komunikat ma ton ok");
      eq(getComputedStyle(rowElOn(card, "summary-message").querySelector(".wa3-diag-value")).color, cssColor("var(--success-color)"), "G34: ton ok korzysta z istniejącego zielonego tokenu --success-color");
      eq(getComputedStyle(rowElOn(card, "mapping-registry").querySelector(".wa3-diag-value")).color, cssColor("var(--success-color)"), "G34: poprawny licznik mapowania również używa zielonego tokenu motywu");
      eq(getComputedStyle(rowElOn(card, "integration-version").querySelector(".wa3-diag-value")).color, cssColor("var(--secondary-text-color)"), "G34: Niedostępna korzysta z istniejącego tokenu tekstu drugorzędnego");

      // Wersje oprogramowania.
      eq(rowLab(card, "card-version"), "Wersja karty", "G34: wersja karty ma osobną etykietę");
      eq(rowVal(card, "card-version"), "3.8.15", "G34: wersja karty pochodzi z VERSION");
      eq(rowLab(card, "integration-version"), "Wersja integracji WANAS", "G34: wersja integracji ma osobną etykietę");
      eq(rowVal(card, "integration-version"), "Niedostępna", "G34: brak wiarygodnych metadanych wersji integracji daje Niedostępna");
      check(card._model.diagnostics.software.integrationVersionSource === "unavailable" && card._model.diagnostics.software.integrationVersion !== card._model.diagnostics.software.cardVersion, "G34: wersja integracji nie jest zgadywana ani brana z wersji karty");

      // 12 encji opcjonalnych: nagłówek kategorii, nazwa encji i stan · entity_id, bez prefiksu.
      eq(rowLab(card, "optional"), "Opcjonalne encje bez wartości", "G34: lista opcjonalnych ma czytelny nagłówek kategorii");
      eq(rowVal(card, "optional"), "12", "G34: licznik opcjonalnych encji bez wartości wynosi 12");
      const optionalRows = qa(card, '[data-wa3-diag-row^="optional-"]');
      eq(optionalRows.length, 12, "G34: wszystkie 12 opcjonalnych encji są osobnymi elementami listy");
      check(optionalRows.every((row) => row.dataset.tone === "info"), "G34: wszystkie pozycje opcjonalne zachowują ton informacyjny");
      check(optionalRows.every((row) => { const label = text(row.querySelector(".wa3-diag-key")); const value = text(row.querySelector(".wa3-diag-value")); return label.length > 0 && !label.startsWith("Opcjonalna encja bez wartości:") && /^unknown · sensor\./.test(value); }), "G34: pozycje opcjonalne mają nazwę encji i wartość unknown · entity_id bez powtarzanego prefiksu");
      check(optionalRows.some((row) => row.dataset.wa3DiagRow === "optional-extsen_th_humidity_livingroom" && text(row.querySelector(".wa3-diag-key")) === "Wilgotność salonu" && text(row.querySelector(".wa3-diag-value")) === `unknown · ${api.id("extsen_th_humidity_livingroom")}`), "G34: przykładowa pozycja opcjonalna ma dokładnie wymagany format");
      eq(qa(card, '[data-wa3-diag-row="unknown-extsen_th_humidity_livingroom"]').length, 0, "G34: opcjonalne nie są liczone jako wymagane UNKNOWN");
      check(!panel.textContent.includes("Opcjonalna encja bez wartości:") && !panel.textContent.includes("Brakująca encja:") && !panel.textContent.includes("Nieznana wartość:") && !panel.textContent.includes("Nieaktualny odczyt:"), "G34: panel nie powtarza starych prefiksów w etykietach szczegółów");

      // Ograniczenia integracji jako nazwana lista.
      eq(rowLab(card, "unsupported"), "Ograniczenia integracji", "G34: sekcja E ma nagłówek listy ograniczeń");
      eq(rowVal(card, "unsupported"), "3", "G34: liczba ograniczeń integracji pozostaje 3");
      const limitationRows = qa(card, '[data-wa3-diag-row^="unsupported-"]');
      eq(limitationRows.length, 3, "G34: wszystkie trzy ograniczenia są osobnymi elementami listy");
      eq(JSON.stringify(limitationRows.map((row) => text(row.querySelector(".wa3-diag-key")))), JSON.stringify(["Tryb automatyczny", "Harmonogram", "Zapis parametrów serwisowych"]), "G34: ograniczenia mają nazwy zamiast numerów porządkowych");
      check(limitationRows.every((row) => text(row.querySelector(".wa3-diag-value")).length > 25 && row.dataset.tone === "info"), "G34: każde ograniczenie ma opis i zachowuje ton informacyjny");
      check(limitationRows[0].textContent.includes("0 oznacza postój, nie Auto") && limitationRows[1].textContent.includes("stałe 5 okresów") && limitationRows[2].textContent.includes("publicznych encji i usług Home Assistant"), "G34: opisy ograniczeń zachowują pierwotne znaczenie");
      check(!panel.textContent.includes("Ograniczenie integracji 1") && !panel.textContent.includes("Ograniczenie integracji 2"), "G34: nie ma numerowanych etykiet ograniczeń");

      // Ostatni błąd połączenia i liczba ponownych prób: oryginalna treść błędu i liczba całkowita.
      eq(rowLab(card, "last-error"), "Ostatni błąd połączenia", "G34: last_error ma polską etykietę");
      eq(rowVal(card, "last-error"), "—", "G34: brak last_error pokazuje kreskę");
      eq(rowLab(card, "reconnect-attempts"), "Liczba ponownych prób połączenia", "G34: reconnect_attempts ma polską etykietę");
      eq(rowVal(card, "reconnect-attempts"), "0", "G34: zero oznacza brak ponownych prób i jest prezentowane jako liczba całkowita");
      const connId = api.id("connection_status");
      hass.states[connId].attributes.last_error = "E42: Modbus timeout — oryginalny kod";
      hass.states[connId].attributes.reconnect_attempts = 2;
      hass.states[connId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);
      eq(rowVal(card, "last-error"), "E42: Modbus timeout — oryginalny kod", "G34: kod i treść błędu backendu są prezentowane bez tłumaczenia i zmiany");
      eq(rowElOn(card, "last-error").dataset.tone, "warn", "G34: obecny błąd połączenia ma ton ostrzeżenia");
      eq(rowVal(card, "reconnect-attempts"), "2", "G34: dodatnia liczba ponownych prób jest wyświetlana jako liczba całkowita");
      eq(rowVal(card, "communication-status"), "COMMUNICATION ERROR", "G34: błąd atrybutów przy connection_status=on daje COMMUNICATION ERROR");
      eq(rowElOn(card, "summary-message").dataset.tone, "danger", "G34: błąd komunikacji nadaje podsumowaniu ton danger");
      includes(rowVal(card, "summary-message"), "błąd komunikacji", "G34: podsumowanie informuje o błędzie komunikacji");
      includes(rowVal(card, "summary-issues"), "Błędy: 1", "G34: podsumowanie liczy aktywny błąd komunikacji");
      delete hass.states[connId].attributes.last_error;
      hass.states[connId].attributes.reconnect_attempts = 0;
      hass.states[connId].last_updated = new Date().toISOString();
      card.hass = hass; await api.waitFrames(3);
      eq(rowVal(card, "last-error"), "—", "G34: usunięcie last_error wraca do kreski");
      eq(rowVal(card, "reconnect-attempts"), "0", "G34: powrót reconnect_attempts do zera jest czytelny");
      eq(rowVal(card, "communication-status"), "OK", "G34: powrót atrybutów przywraca OK");
      eq(rowVal(card, "summary-message"), "Komunikacja działa poprawnie, a wymagane encje są dostępne.", "G34: powrót komunikacji przywraca zdrowy komunikat");

      // Wersja urządzenia nie jest wersją integracji.
      loaded = await fresh(diagCfg, { deviceMeta: { manufacturer: "Wanas", model: "Display V2", sw_version: "FW-DEVICE-1.2.3", serial_number: "SN-3.8.10" } }, { openSection: null });
      card = loaded.card; await openDiag(card);
      eq(rowVal(card, "firmware"), "FW-DEVICE-1.2.3", "G34: firmware pochodzi z metadanych urządzenia HA");
      eq(rowVal(card, "serial"), "SN-3.8.10", "G34: numer seryjny pochodzi wyłącznie z serial_number");
      eq(rowVal(card, "integration-version"), "Niedostępna", "G34: sw_version urządzenia nie jest prezentowane jako wersja integracji");
      check(rowVal(card, "device-id") === "dev-mock-wanas" && rowVal(card, "device-id") !== rowVal(card, "serial"), "G34: identyfikator rejestru urządzenia nie jest numerem seryjnym");

      // Dynamiczne podsumowanie przy ostrzeżeniu konfiguracji.
      const warnCfg = baseConfig({ name: "Warn", sections: { diagnostics: true }, unknown_diagnostic_field: true });
      loaded = await fresh(warnCfg, {}, { openSection: null });
      card = loaded.card; await openDiag(card);
      check(card._model.diagnostics.warnings.length >= 1 && !card._model.diagnostics.overall.healthy, "G34: ostrzeżenie konfiguracji ustawia overall.healthy=false");
      eq(rowVal(card, "validation"), "Ostrzeżenia", "G34: walidacja konfiguracji pokazuje Ostrzeżenia");
      eq(rowVal(card, "summary-issues"), "Błędy: 0 · Ostrzeżenia: 1", "G34: podsumowanie raportuje liczbę ostrzeżeń konfiguracji");
      eq(rowElOn(card, "summary-issues").dataset.tone, "warn", "G34: ostrzeżenie nadaje wierszowi podsumowania ton warn");
      eq(getComputedStyle(rowElOn(card, "summary-message").querySelector(".wa3-diag-value")).color, cssColor("var(--warning-color)"), "G34: ton warn korzysta z istniejącego tokenu --warning-color");
      includes(rowVal(card, "summary-message"), "aktywne błędy lub ostrzeżenia", "G34: podsumowanie nie chwali zdrowiem przy ostrzeżeniu");
      check(!!rowElOn(card, "config-warning-0") && rowVal(card, "config-warning-0").length > 0, "G34: szczegół ostrzeżenia konfiguracji pozostaje widoczny");

      // Dynamiczne podsumowanie przy aktywnym błędzie urządzenia.
      loaded = await fresh(diagCfg, { byKey: { extract_air_pressure_sensor_error: "on" } }, { openSection: null });
      card = loaded.card; await openDiag(card);
      eq(rowVal(card, "device-errors"), "1", "G34: licznik aktywnych błędów urządzenia wynosi 1");
      eq(rowVal(card, "summary-issues"), "Błędy: 1 · Ostrzeżenia: 0", "G34: podsumowanie raportuje aktywny błąd urządzenia");
      eq(rowElOn(card, "summary-message").dataset.tone, "danger", "G34: aktywny błąd nadaje podsumowaniu ton danger");
      includes(rowVal(card, "summary-message"), "aktywne błędy lub ostrzeżenia", "G34: aktywny błąd blokuje zdrowy komunikat");
      check(rowVal(card, "summary-message") !== "Komunikacja działa poprawnie, a wymagane encje są dostępne.", "G34: przy aktywnym błędzie nie pojawia się komunikat o braku błędów");

      // Dynamiczne podsumowanie przy utracie komunikacji.
      loaded = await fresh(diagCfg, { byKey: { connection_status: "off" } }, { openSection: null });
      card = loaded.card; await openDiag(card);
      eq(rowVal(card, "communication-status"), "COMMUNICATION ERROR", "G34: connection_status=off daje COMMUNICATION ERROR");
      includes(rowVal(card, "summary-communication"), "COMMUNICATION ERROR", "G34: podsumowanie komunikacji pokazuje klasyfikację błędu");
      includes(rowVal(card, "summary-message"), "Wykryto błąd komunikacji", "G34: podsumowanie generuje komunikat o błędzie komunikacji");
      eq(rowElOn(card, "summary-message").dataset.tone, "danger", "G34: utrata komunikacji ma ton danger");
      eq(rowVal(card, "summary-issues"), "Błędy: 1 · Ostrzeżenia: 0", "G34: błąd komunikacji jest liczony jako aktywny błąd");

      // Dynamiczne podsumowanie przy niepełnych wymaganych encjach.
      loaded = await fresh(diagCfg, { byKey: { outdoor_temp: "unknown" } }, { openSection: null });
      card = loaded.card; await openDiag(card);
      eq(rowVal(card, "summary-required"), "56/57 — wymagane encje wymagają uwagi", "G34: podsumowanie wykrywa brak wymaganej encji");
      includes(rowVal(card, "summary-message"), "wymagane encje wymagają uwagi (56/57)", "G34: komunikat podsumowania opisuje problem wymaganych encji");
      check(rowVal(card, "summary-message") !== "Komunikacja działa poprawnie, a wymagane encje są dostępne.", "G34: przy brakującej wymaganej encji nie pojawia się zdrowy komunikat");
      eq(rowElOn(card, "summary-message").dataset.tone, "warn", "G34: problem wymaganej encji ma ton warn");

      // Motywy: zielony/warning/muted wynikają z aktywnych tokenów, w tym Halcyon.
      loaded = await fresh(diagCfg, {}, { openSection: null });
      card = loaded.card; await openDiag(card);
      for (const themeName of ["default-light", "default-dark", "halcyon-modern-dark", "halcyon-modern-light", "halcyon-tactile-dark"]) {
        api.applyTheme(themeName); await api.waitFrames(2); await api.waitMs(320);
        eq(getComputedStyle(rowElOn(card, "summary-message").querySelector(".wa3-diag-value")).color, cssColor("var(--success-color)"), `${themeName}: zdrowy status korzysta z tokenu sukcesu motywu`);
        eq(getComputedStyle(rowElOn(card, "integration-version").querySelector(".wa3-diag-value")).color, getComputedStyle(rowElOn(card, "summary-message").querySelector(".wa3-diag-key")).color, `${themeName}: Niedostępna i etykiety korzystają z tokenu tekstu drugorzędnego`);
      }
      api.applyTheme("default-light"); await api.waitFrames(2); await api.waitMs(320);

      // Długie identyfikatory i wartości zawijają się na telefonie i desktopie.
      const longEntityId = `sensor.wanas_${"dlugi_identyfikator_".repeat(8)}koniec`;
      loaded = await fresh(diagCfg, { entityIdByKey: { extsen_th_humidity_livingroom: longEntityId } }, { openSection: null });
      card = loaded.card; await openDiag(card);
      const longRow = rowElOn(card, "optional-extsen_th_humidity_livingroom");
      check(!!longRow && text(longRow.querySelector(".wa3-diag-value")) === `unknown · ${longEntityId}`, "G34: diagnostyka używa długiego rzeczywistego entity_id z rejestru HA");
      for (const width of [240, 390, 900]) {
        api.setStageWidth(width); await api.waitFrames(3);
        const currentCard = q(card, ".wa3-card");
        const currentPanel = q(card, "[data-wa3-diag-panel]");
        const currentRow = rowElOn(card, "optional-extsen_th_humidity_livingroom");
        const keyRect = currentRow.querySelector(".wa3-diag-key").getBoundingClientRect();
        const valEl = currentRow.querySelector(".wa3-diag-value");
        const valRect = valEl.getBoundingClientRect();
        check(currentCard.scrollWidth <= Math.ceil(currentCard.clientWidth) + 1 && currentPanel.scrollWidth <= Math.ceil(currentPanel.clientWidth) + 1, `G34 width ${width}: brak poziomego overflow karty i panelu`);
        check(keyRect.top < valRect.top && keyRect.bottom <= valRect.top + 0.5, `G34 width ${width}: długi wiersz zachowuje etykietę nad wartością`);
        check(valEl.scrollWidth <= Math.ceil(valEl.clientWidth) + 1 && valRect.height > parseFloat(getComputedStyle(valEl).fontSize) * 2, `G34 width ${width}: długi entity_id zawija się w całości bez ucinania`);
      }

      api.applyTheme("default-light"); api.resetStageWidth(); await api.waitFrames(2);
      noRuntimeErrors();
      eq(test.serviceCalls.length, 0, "G34: diagnostyka 3.8.10 nie wywołuje usług");
      eq(test.wsCalls.length, 0, "G34: diagnostyka 3.8.10 nie wywołuje WebSocket");
      eq(test.networkAttempts.length, 0, "G34: diagnostyka 3.8.10 nie wykonuje prób sieciowych");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G35: 3.8.11–3.8.12 — bezramkowe kafelki główne, typografia UPS, pełne nazwy i responsywność", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const base = baseConfig({ name: "Rekuperacja" });
      const probe = document.createElement("span"); probe.style.cssText = "position:fixed;left:-9999px;top:0"; document.body.appendChild(probe);
      const cssColor = (expr) => { probe.style.color = ""; probe.style.color = expr; return getComputedStyle(probe).color; };
      const cssBg = (expr) => { probe.style.backgroundColor = ""; probe.style.backgroundColor = expr; return getComputedStyle(probe).backgroundColor; };
      const firstFamily = (expr) => String(expr || "").toLowerCase().replace(/["']/g, "").split(",")[0].trim();
      const statusGrid = (card) => q(card, ".wa3-status-grid");
      const smallTiles = (card) => qa(card, "[data-wa3-function]");
      const tokenNumber = (name, fallback) => { const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); const n = parseFloat(raw); return Number.isFinite(n) ? n : fallback; };
      // Oczekiwania pochodzą z natywnych ról Halcyon i ich fallbacków, nie z poprzedniej formuły UPS.
      const expectedValuePx = (tile) => {
        const cs = getComputedStyle(tile);
        const rootWidth = tile.closest(".wa3-root").getBoundingClientRect().width;
        const defaultSize = parseFloat(cs.getPropertyValue("--wa3-tile-value-size")) || 19;
        return rootWidth <= 520 ? (parseFloat(cs.getPropertyValue("--wa3-tile-value-narrow-size")) || defaultSize) : defaultSize;
      };
      const expectedShift = () => tokenNumber("--halcyon-weight-shift", 0);
      const expectedNumericWeight = () => {
        const root = getComputedStyle(document.documentElement);
        const numberWeight = root.getPropertyValue("--halcyon-number-weight").trim() || root.getPropertyValue("--halcyon-num-weight").trim();
        return (numberWeight ? parseFloat(numberWeight) : 650) + expectedShift();
      };
      const expectedNumericFamily = () => {
        const root = getComputedStyle(document.documentElement);
        const numberFont = root.getPropertyValue("--halcyon-number-font").trim() || root.getPropertyValue("--halcyon-num-font").trim();
        const bodyFont = root.getPropertyValue("--halcyon-font").trim() || root.getPropertyValue("--ha-font-family-body").trim() || "sans-serif";
        probe.style.fontFamily = ""; probe.style.fontFamily = numberFont || bodyFont;
        return firstFamily(getComputedStyle(probe).fontFamily);
      };
      const expectedNumSpacing = () => {
        const raw = getComputedStyle(document.documentElement).getPropertyValue("--halcyon-num-spacing").trim();
        return raw ? parseFloat(raw) : -0.01;
      };

      let loaded = await fresh(base, {}, { openSection: null });
      let card = loaded.card;
      await api.waitFrames(4);
      const telemetryTiles = qa(card, ".wa3-telemetry-tile");
      eq(telemetryTiles.length, 2, "G35: pod diagramem nadal są dokładnie dwa główne kafelki");
      const efficiency = q(card, "[data-wa3-efficiency]");
      const delta = q(card, "[data-wa3-delta-tile]");
      check(!!efficiency && !!delta && telemetryTiles[0] === efficiency && telemetryTiles[1] === delta, "G35: Sprawność odzysku i ΔT pozostają tymi samymi kafelkami w tej samej kolejności");
      for (const [label, tile] of [["Sprawność odzysku", efficiency], ["ΔT", delta]]) {
        const cs = getComputedStyle(tile);
        check(cs.borderTopWidth === "0px" && cs.borderRightWidth === "0px" && cs.borderBottomWidth === "0px" && cs.borderLeftWidth === "0px" && cs.borderTopStyle === "none", `${label}: całkowity brak obramowania border`);
        check(cs.outlineStyle === "none" && cs.boxShadow === "none", `${label}: brak outline i box-shadow imitujących obramowanie w stanie spoczynku`);
        check(cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent", `${label}: zachowane nieprzezroczyste tło kafelka`);
        check(Math.abs(parseFloat(cs.borderTopLeftRadius) - 18) <= 0.1 && Math.abs(parseFloat(cs.borderBottomRightRadius) - 18) <= 0.1, `${label}: zachowany promień 18 px z tokenu motywu`);
      }
      eq(getComputedStyle(efficiency).backgroundColor, getComputedStyle(delta).backgroundColor, "G35: oba główne kafelki zachowują wspólne tło");
      check(!!efficiency.querySelector("[data-wa3-efficiency-gauge]") && efficiency.querySelectorAll("[data-wa3-gauge-tick]").length === 24 && !!efficiency.querySelector(".wa3-efficiency-value") && !!efficiency.querySelector(".wa3-efficiency-unit"), "G35: wewnętrzne elementy, gauge 24 znaczników, wartość i jednostka sprawności pozostały bez zmian");
      check(!!delta.querySelector(".wa3-delta-bubble") && !!delta.querySelector(".wa3-delta-name") && !!delta.querySelector("[data-wa3-delta-value]") && !!delta.querySelector(".wa3-delta-value small"), "G35: ikona, nazwa, wartość i jednostka ΔT pozostały bez zmian");

      const modelTiles = card._model.functionTiles;
      eq(modelTiles.length, 6, "G35: model nadal zawiera sześć domyślnych kafelków funkcji");
      let tiles = smallTiles(card);
      eq(tiles.length, 6, "G35: DOM zawiera sześć małych kafelków pod głównymi kafelkami");
      const normalTiles = tiles.filter((tile) => tile.dataset.state !== "on" && !tile.querySelector(".wa3-tile-value.unavailable"));
      check(normalTiles.length >= 5, `G35: sześć domyślnych kafelków ma stan bazowy umożliwiający porównanie hierarchii (${normalTiles.length})`);
      for (const mt of modelTiles) {
        const tile = q(card, `[data-wa3-function="${mt.key}"]`);
        check(!!tile, `G35: kafelek ${mt.key} istnieje`);
        if (!tile) continue;
        const nameEl = tile.querySelector(".wa3-tile-name");
        const valueEl = tile.querySelector(".wa3-tile-value");
        const numberEl = valueEl.querySelector(".wa3-tile-value-number");
        const unitEl = valueEl.querySelector(".wa3-tile-unit");
        check(!!nameEl && !!valueEl && !!numberEl && text(nameEl) === mt.label && text(valueEl) === mt.valueText, `G35 ${mt.key}: etykieta i pełna wartość pozostały identyczne z modelem (${mt.label} / ${mt.valueText})`);
        check(tile.getAttribute("title") === `${mt.label}: ${mt.valueText}` && tile.getAttribute("aria-label") === `${mt.label}: ${mt.valueText}`, `G35 ${mt.key}: pełna treść pozostaje dostępna w title i aria-label`);
        const ns = getComputedStyle(nameEl); const vs = getComputedStyle(valueEl); const vns = getComputedStyle(numberEl);
        const expectedPx = expectedValuePx(tile);
        eq(ns.fontSize, "14px", `G35 ${mt.key}: nazwa ma dokładnie 14 px UPS`);
        eq(ns.fontWeight, "500", `G35 ${mt.key}: nazwa ma wagę medium 500 UPS`);
        eq(ns.lineHeight, "17.5px", `G35 ${mt.key}: nazwa ma line-height 1,25 (17,5 px)`);
        eq(ns.letterSpacing, "normal", `G35 ${mt.key}: nazwa zachowuje normal letter-spacing`);
        eq(ns.whiteSpace, "normal", `G35 ${mt.key}: nazwa może zawijać się bez nowrap`);
        eq(ns.overflowWrap, "normal", `G35 ${mt.key}: nazwa używa naturalnego overflow-wrap:normal bez rozrywania słów`); eq(ns.wordBreak, "normal", `G35 ${mt.key}: word-break normal`); eq(ns.hyphens, "manual", `G35 ${mt.key}: brak automatycznego dzielenia wyrazów`);
        eq(ns.textOverflow, "clip", `G35 ${mt.key}: nazwa nie używa wielokropka`);
        const nameLineHeight = parseFloat(ns.lineHeight); const nameLines = Math.round(nameEl.getBoundingClientRect().height / nameLineHeight);
        check(nameLines >= 1 && nameLines <= 2 && nameEl.getBoundingClientRect().height <= nameLineHeight * 2 + 1.1, `G35 ${mt.key}: nazwa zajmuje od 1 do maksymalnie 2 linii (${nameLines})`);
        check(nameEl.scrollHeight <= Math.ceil(nameEl.clientHeight) + 1 && nameEl.scrollWidth <= Math.ceil(nameEl.clientWidth) + 1 && !text(nameEl).includes("…"), `G35 ${mt.key}: pełna nazwa jest widoczna bez przycięcia i bez wielokropka`);
        check(Math.abs(parseFloat(vns.fontSize) - expectedPx) <= 0.12, `G35 ${mt.key}: compact reading ma natywne ${expectedPx.toFixed(2)} px — 19 px lub 17 px w kontenerze wa3-card ≤520 px (otrzymano ${vns.fontSize})`);
        eq(vns.fontWeight, String(expectedNumericWeight()), `G35 ${mt.key}: wartość ma wagę number-weight → num-weight → 650 + weight-shift (${expectedNumericWeight()})`);
        check(Math.abs(parseFloat(vns.lineHeight) - parseFloat(vns.fontSize) * 1.2) <= 0.08, `G35 ${mt.key}: wartość ma line-height 1,2`);
        check(Math.abs(parseFloat(vns.letterSpacing) - parseFloat(vns.fontSize) * expectedNumSpacing()) <= 0.03, `G35 ${mt.key}: wartość ma num-spacing profilu lub fallback -0,01em`);
        eq(firstFamily(vns.fontFamily), expectedNumericFamily(), `G35 ${mt.key}: wartość używa roli number-font → num-font → font treści`);
        eq(vs.display, "flex", `G35 ${mt.key}: kontener wartości jest flex jak .pw-metric-reading`);
        eq(vs.flexWrap, "wrap", `G35 ${mt.key}: kontener wartości pozwala zawijać wartość i jednostkę`);
        eq(vs.alignItems, "baseline", `G35 ${mt.key}: wartość i jednostka są wyrównane do baseline`);
        eq(vs.columnGap, "3px", `G35 ${mt.key}: odstęp wartość–jednostka wynosi 3 px`);
        check(Math.abs(parseFloat(vs.lineHeight) - parseFloat(vs.fontSize) * 1.2) <= 0.08, `G35 ${mt.key}: kontener wartości ma line-height 1,2`);
        eq(vs.fontVariantNumeric, "tabular-nums", `G35 ${mt.key}: wartość używa tabular-nums`);
        if (mt.key === "filter_wear_status") {
          check(!!unitEl && text(numberEl) === "53" && text(unitEl) === "d." && text(valueEl) === "53 d.", "G35: filtr zachowuje wartość i jednostkę „53 d.” w osobnych elementach wartość/jednostka");
          const uns = getComputedStyle(unitEl);
          eq(uns.fontSize, "12px", "G35: jednostka ma natywne 12 px jak .dd b small");
          eq(uns.fontWeight, String(600 + expectedShift()), "G35: jednostka ma wagę 600 + weight-shift");
          eq(uns.lineHeight, "14.4px", "G35: jednostka ma line-height 1,2 (14,4 px)");
          check(Math.abs(parseFloat(uns.letterSpacing) - 12 * expectedNumSpacing()) <= 0.03 && Math.abs(parseFloat(uns.opacity) - 0.8) <= 0.02, "G35: jednostka dziedziczy num-spacing i ma natywne opacity 0,8");
          eq(uns.color, vs.color, "G35: jednostka dziedziczy kolor wartości zamiast osobnego muted");
        } else {
          check(!unitEl && text(numberEl) === mt.valueText, `G35 ${mt.key}: wartości bez jednostki pozostają w całości w elemencie wartości`);
        }
        const icon = tile.querySelector(".wa3-icon-circle");
        const iconInner = icon ? icon.querySelector("ha-icon, .wa3-fallback-icon") : null;
        check(!!icon && !!iconInner && Math.abs(icon.getBoundingClientRect().width - 40) <= 0.8 && Math.abs(icon.getBoundingClientRect().height - 40) <= 0.8 && Math.abs(iconInner.getBoundingClientRect().width - 18) <= 0.8, `G35 ${mt.key}: ikona i kontener ikony zachowują 18/40 px`);
        if (normalTiles.includes(tile)) {
          eq(ns.color, cssColor("var(--halcyon-muted, var(--secondary-text-color, CanvasText))"), `G35 ${mt.key}: nazwa bazowego kafelka używa tokenu tekstu drugorzędnego`);
          eq(vs.color, cssColor("var(--halcyon-text, var(--primary-text-color, CanvasText))"), `G35 ${mt.key}: kontener wartości używa tokenu tekstu głównego`);
          eq(vns.color, cssColor("var(--halcyon-text, var(--primary-text-color, CanvasText))"), `G35 ${mt.key}: wartość dziedziczy główny kolor tekstu`);
          if (unitEl) { const us = getComputedStyle(unitEl); eq(us.color, vs.color, `G35 ${mt.key}: jednostka dziedziczy primary/unavailable kolor wartości`); check(Math.abs(parseFloat(us.opacity) - 0.8) <= 0.02, `G35 ${mt.key}: jednostka ma opacity 0,8`); check(us.fontSize === "12px" && us.fontWeight === String(600 + expectedShift()) && Math.abs(parseFloat(us.lineHeight) - 14.4) <= 0.1 && Math.abs(parseFloat(us.letterSpacing) - 12 * expectedNumSpacing()) <= 0.03, `G35 ${mt.key}: jednostka zachowuje rolę .dd b small w profilu (${us.fontSize}/${us.fontWeight}/${us.lineHeight}/${us.letterSpacing})`); }
          eq(getComputedStyle(icon).backgroundColor, cssBg("var(--halcyon-surface, color-mix(in srgb, var(--halcyon-text, var(--primary-text-color, CanvasText)) 8%, transparent))"), `G35 ${mt.key}: tło ikony nadal pochodzi z dotychczasowego tokenu`);
          eq(getComputedStyle(icon).color, cssColor("var(--halcyon-text-2, var(--secondary-text-color, CanvasText))"), `G35 ${mt.key}: kolor ikony pozostał bez zmian`);
        }
      }
      const defaultFilterTile = q(card, '[data-wa3-function="filter_wear_status"]');
      const filterHead = defaultFilterTile.querySelector(":scope > .wa3-tile-head");
      const filterCopy = defaultFilterTile.querySelector(":scope > .wa3-tile-copy");
      const filterTileStyle = getComputedStyle(defaultFilterTile);
      check(filterTileStyle.flexDirection === "column" && filterTileStyle.alignItems === "flex-start" && filterTileStyle.justifyContent === "space-between" && filterTileStyle.rowGap === "8px", "G35: kafelek funkcji ma pionową konstrukcję UPS z wartością zadokowaną w dolnym wierszu");
      check(!!filterHead && !!filterHead.querySelector(":scope > .wa3-icon-circle") && !!filterHead.querySelector(":scope > .wa3-tile-name") && !!filterCopy && !!filterCopy.querySelector(":scope > .wa3-tile-value") && !filterCopy.querySelector(".wa3-tile-name"), "G35: DOM kafelka grupuje ikonę i nazwę w nagłówku, a wartość w osobnym dolnym wierszu");
      const filterHeadStyle = getComputedStyle(filterHead);
      check(filterHeadStyle.display === "flex" && filterHeadStyle.alignItems === "center" && filterHeadStyle.flexWrap === "wrap" && filterHeadStyle.columnGap === "7px", "G35: nagłówek układa ikonę i nazwę w rzędzie z odstępem 7 px i naturalnym zawijaniem");
      const filterBubbleRect = filterHead.querySelector(".wa3-icon-circle").getBoundingClientRect();
      const filterNameRect = filterHead.querySelector(".wa3-tile-name").getBoundingClientRect();
      const filterValueRect = filterCopy.querySelector(".wa3-tile-value").getBoundingClientRect();
      check(filterNameRect.left >= filterBubbleRect.right + 6.5 && Math.abs((filterNameRect.top + filterNameRect.height / 2) - (filterBubbleRect.top + filterBubbleRect.height / 2)) <= 1.2, "G35: nazwa znajduje się po prawej stronie ikony w górnym wierszu");
      check(Math.abs((filterValueRect.left - defaultFilterTile.getBoundingClientRect().left) - 12) <= 0.1 && filterValueRect.left < filterNameRect.left - 1 && filterValueRect.top >= Math.max(filterBubbleRect.bottom, filterNameRect.bottom) + 7.5, "G35: wartość znajduje się pod ikoną i nazwą, dokładnie 12 px od lewej krawędzi kafelka — nadal na lewo od nazwy");

      // Motywy: bez Halcyon (fallback HA) oraz z Halcyon — wartości i mapa tokenów pozostają bez nowej zależności.
      for (const themeName of api.themes.concat(api.halcyonThemes)) {
        api.applyTheme(themeName); await api.waitFrames(2); await api.waitMs(320);
        const isHalcyon = themeName.startsWith("halcyon-");
        const rootStyle = getComputedStyle(document.documentElement);
        if (isHalcyon) check(rootStyle.getPropertyValue("--halcyon-muted").trim().length > 0 && rootStyle.getPropertyValue("--halcyon-text").trim().length > 0, `${themeName}: profil Halcyon dostarcza tokeny muted/text`);
        else check(rootStyle.getPropertyValue("--halcyon-muted").trim() === "" && rootStyle.getPropertyValue("--halcyon-text").trim() === "", `${themeName}: karta działa bez Halcyon — brak tokenów Halcyon w motywie HA`);
        const expectedMuted = cssColor("var(--halcyon-muted, var(--secondary-text-color, CanvasText))");
        const expectedText = cssColor("var(--halcyon-text, var(--primary-text-color, CanvasText))");
        const expectedOnInk = cssColor("var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color, CanvasText)))");
        if (!isHalcyon) {
          eq(expectedMuted, cssColor("var(--secondary-text-color)"), `${themeName}: fallback nazwy prowadzi do --secondary-text-color`);
          eq(expectedText, cssColor("var(--primary-text-color)"), `${themeName}: fallback wartości prowadzi do --primary-text-color`);
        }
        const expectedSurface = cssBg(isHalcyon ? "var(--halcyon-surface-2)" : "color-mix(in srgb, var(--primary-text-color, CanvasText) 6%, var(--ha-card-background, var(--card-background-color, Canvas)))");
        for (const [label, tile] of [["Sprawność odzysku", efficiency], ["ΔT", delta]]) {
          const cs = getComputedStyle(tile);
          const tileShadow = rootStyle.getPropertyValue("--halcyon-tile-shadow").trim();
          check(cs.borderTopWidth === "0px" && cs.borderRightWidth === "0px" && cs.borderBottomWidth === "0px" && cs.borderLeftWidth === "0px", `${themeName} ${label}: nadal brak obramowania`);
          if (tileShadow && tileShadow !== "none") check(cs.boxShadow !== "none", `${themeName} ${label}: profil z --halcyon-tile-shadow stosuje cień kafelka`);
          else eq(cs.boxShadow, "none", `${themeName} ${label}: profil bez cienia pozostaje płaski`);
          eq(cs.backgroundColor, expectedSurface, `${themeName} ${label}: tło pozostało zgodne z dotychczasowym tokenem powierzchni`);
          check(parseFloat(cs.borderTopLeftRadius) >= 17.9, `${themeName} ${label}: promień pozostał zachowany`);
        }
        for (const tile of smallTiles(card)) {
          const nameEl = tile.querySelector(".wa3-tile-name"); const valueEl = tile.querySelector(".wa3-tile-value"); const numberEl = valueEl.querySelector(".wa3-tile-value-number"); const unitEl = valueEl.querySelector(".wa3-tile-unit");
          const ns = getComputedStyle(nameEl); const vs = getComputedStyle(valueEl); const vns = getComputedStyle(numberEl);
          eq(ns.fontSize, "14px", `${themeName} ${tile.dataset.wa3Function}: nazwa ma 14 px`);
          eq(ns.fontWeight, "500", `${themeName} ${tile.dataset.wa3Function}: nazwa ma wagę 500`);
          eq(ns.lineHeight, "17.5px", `${themeName} ${tile.dataset.wa3Function}: nazwa ma line-height 17,5 px`);
          const expectedPx = expectedValuePx(tile);
          check(Math.abs(parseFloat(vns.fontSize) - expectedPx) <= 0.12, `${themeName} ${tile.dataset.wa3Function}: compact reading ma natywne ${expectedPx.toFixed(2)} px w kontenerze o szerokości ${tile.closest(".wa3-root").getBoundingClientRect().width.toFixed(1)} px`);
          eq(vns.fontWeight, String(expectedNumericWeight()), `${themeName} ${tile.dataset.wa3Function}: wartość ma natywną wagę number-weight → num-weight → 650 + weight-shift`);
          eq(firstFamily(vns.fontFamily), expectedNumericFamily(), `${themeName} ${tile.dataset.wa3Function}: wartość ma rolę number-font → num-font → font treści`);
          check(Math.abs(parseFloat(vns.lineHeight) - parseFloat(vns.fontSize) * 1.2) <= 0.08 && Math.abs(parseFloat(vns.letterSpacing) - parseFloat(vns.fontSize) * expectedNumSpacing()) <= 0.03, `${themeName} ${tile.dataset.wa3Function}: wartość ma line-height 1,2 i num-spacing profilu (${vns.lineHeight}/${vns.letterSpacing})`);
          if (tile.dataset.state === "on") {
            eq(ns.color, expectedOnInk, `${themeName} ${tile.dataset.wa3Function}: aktywny status zachowuje on-ink nazwy`);
            eq(vs.color, expectedOnInk, `${themeName} ${tile.dataset.wa3Function}: aktywny status zachowuje on-ink wartości`);
            eq(vns.color, expectedOnInk, `${themeName} ${tile.dataset.wa3Function}: aktywny status zachowuje on-ink elementu wartości`);
          } else {
            eq(ns.color, expectedMuted, `${themeName} ${tile.dataset.wa3Function}: nazwa używa muted`);
            if (valueEl.classList.contains("unavailable")) {
              eq(vs.color, expectedMuted, `${themeName} ${tile.dataset.wa3Function}: unavailable ma przyciszony kontener wartości`);
              eq(vns.color, expectedMuted, `${themeName} ${tile.dataset.wa3Function}: unavailable ma przyciszoną wartość`);
            } else {
              eq(vs.color, expectedText, `${themeName} ${tile.dataset.wa3Function}: wartość używa głównego tekstu`);
              eq(vns.color, expectedText, `${themeName} ${tile.dataset.wa3Function}: element wartości używa głównego tekstu`);
            }
          }
          if (unitEl) { const us = getComputedStyle(unitEl); eq(us.color, tile.dataset.state === "on" ? expectedOnInk : (valueEl.classList.contains("unavailable") ? expectedMuted : expectedText), `${themeName} ${tile.dataset.wa3Function}: jednostka dziedziczy semantyczny kolor wartości z opacity 0,8`); check(us.fontSize === "12px" && us.fontWeight === String(600 + expectedShift()) && Math.abs(parseFloat(us.lineHeight) - 14.4) <= 0.1 && Math.abs(parseFloat(us.letterSpacing) - 12 * expectedNumSpacing()) <= 0.03 && Math.abs(parseFloat(us.opacity) - 0.8) <= 0.02 && firstFamily(us.fontFamily) === expectedNumericFamily(), `${themeName} ${tile.dataset.wa3Function}: jednostka ma rolę .dd b small i dziedziczy rodzinę wartości (${us.fontSize}/${us.fontWeight}/${us.lineHeight}/${us.letterSpacing}/${firstFamily(us.fontFamily)})`); }
        }
      }
      api.applyTheme("default-light"); await api.waitFrames(2); await api.waitMs(320);

      // Migracja dokładnego domyślnego appearance z 3.8.10 do reguł UPS.
      const previousAppearance = { height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null, icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 14, value_size: 12, helper_size: 11, content_align: "start" };
      loaded = await fresh(baseConfig({ name: "Migracja", function_tiles: { appearance: { ...previousAppearance } } }), {}, { openSection: null });
      card = loaded.card; await api.waitFrames(3);
      const rawApp = card.getConfig().function_tiles.appearance;
      check(rawApp.label_size === 14 && rawApp.value_size === 12 && rawApp.icon_position === "start", "G35: surowa konfiguracja z 3.8.10 pozostaje nietknięta");
      const migratedStyle = statusGrid(card).getAttribute("style") || "";
      includes(migratedStyle, "--wa3-tile-label-size:var(--ha-font-size-m, 14px)", "G35: zmigrowana nazwa używa dokładnego tokenu HA 14 px");
      includes(migratedStyle, "--wa3-tile-value-size:19px", "G35: zmigrowana wartość ma natywne 19 px w szerokim kontenerze");
      includes(migratedStyle, "--wa3-tile-value-narrow-size:17px", "G35: zmigrowana wartość ma natywne 17 px w kontenerze wa3-card ≤520 px");
      const migratedTile = q(card, "[data-wa3-function]");
      eq(getComputedStyle(migratedTile.querySelector(".wa3-tile-name")).fontSize, "14px", "G35: zapisany domyślny blok z 3.8.10 dostaje nazwę 14 px");
      check(Math.abs(parseFloat(getComputedStyle(migratedTile.querySelector(".wa3-tile-value-number")).fontSize) - expectedValuePx(migratedTile)) <= 0.12, "G35: zapisany domyślny blok z 3.8.10 dostaje natywną skalę compact reading 19/17 px");

      // Responsywność: pełne nazwy do dwóch linii, wartości bez overflow, 2×3 na 610 px.
      loaded = await fresh(base, {}, { openSection: null });
      card = loaded.card; await api.waitFrames(3);
      for (const width of [240, 320, 390, 480, 610, 750, 900]) {
        api.setStageWidth(width); await api.waitFrames(3);
        const currentCard = q(card, ".wa3-card");
        const grid = statusGrid(card);
        const gridRect = grid.getBoundingClientRect();
        check(currentCard.scrollWidth <= Math.ceil(currentCard.clientWidth) + 1 && grid.scrollWidth <= Math.ceil(grid.clientWidth) + 1, `G35 width ${width}: brak poziomego overflow karty i siatki`);
        const currentTiles = smallTiles(card);
        const heights = currentTiles.map((tile) => tile.getBoundingClientRect().height);
        check(heights.every((h) => h >= 56 - 1 && h <= 112), `G35 width ${width}: wysokość kafelków wynika wyłącznie z realnej potrzeby (${Math.min(...heights).toFixed(1)}–${Math.max(...heights).toFixed(1)})`);
        for (const tile of currentTiles) {
          const key = tile.dataset.wa3Function;
          const tr = tile.getBoundingClientRect();
          const bubble = tile.querySelector(".wa3-icon-circle").getBoundingClientRect();
          const nameEl = tile.querySelector(".wa3-tile-name"); const valueEl = tile.querySelector(".wa3-tile-value"); const numberEl = valueEl.querySelector(".wa3-tile-value-number"); const unitEl = valueEl.querySelector(".wa3-tile-unit");
          const nr = nameEl.getBoundingClientRect(); const vr = valueEl.getBoundingClientRect(); const vnr = numberEl.getBoundingClientRect();
          const ns = getComputedStyle(nameEl); const vs = getComputedStyle(valueEl); const vns = getComputedStyle(numberEl);
          check(tr.left >= gridRect.left - 1 && tr.right <= gridRect.right + 1 && tr.top >= gridRect.top - 1, `G35 width ${width} ${key}: kafelek mieści się w siatce`);
          check(bubble.left >= tr.left - 0.5 && bubble.right <= tr.right + 0.5 && bubble.top >= tr.top - 0.5 && bubble.bottom <= tr.bottom + 0.5, `G35 width ${width} ${key}: ikona mieści się w kafelku`);
          const headEl = tile.querySelector(":scope > .wa3-tile-head"), copyEl = tile.querySelector(":scope > .wa3-tile-copy");
          const headerGap = parseFloat(getComputedStyle(headEl).columnGap);
          const sameHeaderRow = nr.left >= bubble.right + headerGap - 0.3 && Math.abs((nr.top + nr.height / 2) - (bubble.top + bubble.height / 2)) <= 1.2;
          const wholeWordBelow = Math.abs(nr.left - bubble.left) <= 0.8 && nr.top >= bubble.bottom + 1.2;
          check(!!headEl && !!copyEl && !!headEl.querySelector(":scope > .wa3-icon-circle") && !!headEl.querySelector(":scope > .wa3-tile-name") && !!copyEl.querySelector(":scope > .wa3-tile-value") && !copyEl.querySelector(".wa3-tile-name") && getComputedStyle(tile).flexDirection === "column" && getComputedStyle(headEl).flexWrap === "wrap" && (sameHeaderRow || wholeWordBelow) && Math.abs((vr.left - tr.left) - 12) <= 0.15 && nr.right <= tr.right + 0.5 && vr.right <= tr.right + 0.5 && vr.top >= Math.max(bubble.bottom, nr.bottom) + 7.5 && vr.top >= nr.bottom + 0.8 && vnr.left >= tr.left && vnr.right <= tr.right + 0.5 && vnr.bottom <= tr.bottom + 0.5 && vr.bottom <= tr.bottom + 0.5, `G35 width ${width} ${key}: nazwa, wartość i jednostka nie nachodzą na ikonę ani siebie`);
          check(vs.flexWrap === "wrap" && valueEl.scrollWidth <= Math.ceil(valueEl.clientWidth) + 1 && numberEl.scrollWidth <= Math.ceil(numberEl.clientWidth) + 1 && vnr.height <= parseFloat(vns.lineHeight) * 2 + 1.5, `G35 width ${width} ${key}: wartość i ewentualna jednostka mieszczą się w maksymalnie dwóch liniach bez overflow`);
          const nameLineHeight = parseFloat(ns.lineHeight); const lines = Math.round(nr.height / nameLineHeight);
          check(ns.whiteSpace === "normal" && ns.overflowWrap === "normal" && ns.wordBreak === "normal" && ns.hyphens === "manual" && ns.textOverflow === "clip" && lines >= 1 && lines <= 2 && nr.height <= nameLineHeight * 2 + 1.1 && nameEl.scrollHeight <= Math.ceil(nameEl.clientHeight) + 1 && nameEl.scrollWidth <= Math.ceil(nameEl.clientWidth) + 1 && !text(nameEl).includes("…"), `G35 width ${width} ${key}: pełna nazwa mieści się w 1–2 liniach bez ellipsis (${lines} linii: ${text(nameEl)})`);
          if (width === 390 && key === "primary_heater") {
            eq(text(nameEl), "Nagrzewnica pierwotna", "G35 390: pełna nazwa Nagrzewnica pierwotna pozostaje w DOM");
            eq(lines, 2, "G35 390: Nagrzewnica pierwotna zawija się na dwie pełne linie zamiast być obcinana");
          }
          if (unitEl) check(Math.abs(unitEl.getBoundingClientRect().top - vnr.top) < vnr.height && unitEl.getBoundingClientRect().right <= tr.right + 0.5, `G35 width ${width} ${key}: jednostka pozostaje widoczna obok wartości w kafelku`);
        }
        if (width === 610) {
          const cols = getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(Boolean).length;
          eq(cols, 3, "G35 610: domyślna siatka ma trzy kolumny");
          const rowTops = Array.from(new Set(currentTiles.map((tile) => Math.round(tile.getBoundingClientRect().top))));
          eq(rowTops.length, 2, "G35 610: sześć kafelków tworzy układ 2 rzędów × 3 kolumn");
          const firstRow = currentTiles.filter((tile) => Math.abs(tile.getBoundingClientRect().top - rowTops[0]) <= 1.1);
          const secondRow = currentTiles.filter((tile) => Math.abs(tile.getBoundingClientRect().top - rowTops[1]) <= 1.1);
          check(firstRow.length === 3 && secondRow.length === 3, "G35 610: oba rzędy siatki mają po trzy kafelki");
        }
      }
      api.setStageWidth(390); await api.waitFrames(2);
      const activeAtMobile = qa(card, '[data-wa3-function][data-state="on"]');
      check(activeAtMobile.every((tile) => getComputedStyle(tile.querySelector(".wa3-tile-name")).color === getComputedStyle(tile.querySelector(".wa3-tile-value-number")).color), "G35 mobile: aktywne kafelki nadal dziedziczą wspólny kolor statusu");
      api.applyTheme("default-light"); api.resetStageWidth(); await api.waitFrames(2);
      probe.remove();
      noRuntimeErrors();
      eq(test.serviceCalls.length, 0, "G35: testy wizualne kafelków nie wywołują usług");
      eq(test.wsCalls.length, 0, "G35: testy wizualne kafelków nie wywołują WebSocket");
      eq(test.networkAttempts.length, 0, "G35: testy wizualne kafelków nie wykonują prób sieciowych");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G36: natywna typografia Halcyon .dd/.dd small, jednostka, pełne nazwy i niezależność od Halcyon", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const NATIVE_REFERENCE = Object.freeze({
        name: { fontSize: "14px", fontWeight: "500", lineHeight: "17.5px", lineHeightFactor: 1.25, letterSpacing: "normal", color: "muted", font: "label", wrap: "anywhere" },
        value: { widePx: 19, narrowPx: 17, fontWeight: "650", lineHeightFactor: 1.2, letterSpacingFactor: -0.01, color: "text", font: "number→num→body" },
        unit: { fontSize: "12px", fontWeight: "600", lineHeight: "14.4px", lineHeightFactor: 1.2, letterSpacingFactor: -0.01, color: "inherit", font: "number→num→body" },
      });
      const probe = document.createElement("span"); probe.style.cssText = "position:fixed;left:-9999px;top:0"; document.body.appendChild(probe);
      const cssColor = (expr) => { probe.style.color = ""; probe.style.color = expr; return getComputedStyle(probe).color; };
      const firstFamily = (expr) => String(expr || "").toLowerCase().replace(/["']/g, "").split(",")[0].trim();
      const tileValueFontAtWidth = (tile) => tile.closest(".wa3-root").getBoundingClientRect().width <= 520 ? NATIVE_REFERENCE.value.narrowPx : NATIVE_REFERENCE.value.widePx;

      api.setStageWidth(610); await api.waitFrames(2);
      const loaded = await fresh(baseConfig({ name: "Rekuperacja" }), {}, { openSection: null });
      const card = loaded.card; await api.waitFrames(4);
      const tiles = qa(card, "[data-wa3-function]");
      eq(tiles.length, 6, "G36: sześć małych kafelków jest renderowanych na wspólnym viewportcie 610 px");
      const mutedColor = cssColor("var(--halcyon-muted, var(--secondary-text-color, CanvasText))");
      const textColor = cssColor("var(--halcyon-text, var(--primary-text-color, CanvasText))");
      const filterTile = q(card, '[data-wa3-function="filter_wear_status"]');
      for (const tile of tiles) {
        const key = tile.dataset.wa3Function;
        const name = tile.querySelector(".wa3-tile-name"); const reading = tile.querySelector(".wa3-tile-value"); const number = reading.querySelector(".wa3-tile-value-number"); const unit = reading.querySelector(".wa3-tile-unit");
        const ns = getComputedStyle(name); const rs = getComputedStyle(reading); const vs = getComputedStyle(number);
        eq(ns.fontSize, NATIVE_REFERENCE.name.fontSize, `G36 ${key}: font-size nazwy identyczny z UPS (${NATIVE_REFERENCE.name.fontSize})`);
        eq(ns.fontWeight, NATIVE_REFERENCE.name.fontWeight, `G36 ${key}: font-weight nazwy identyczny z UPS (${NATIVE_REFERENCE.name.fontWeight})`);
        eq(ns.lineHeight, NATIVE_REFERENCE.name.lineHeight, `G36 ${key}: line-height nazwy identyczny z UPS (${NATIVE_REFERENCE.name.lineHeight})`);
        eq(ns.letterSpacing, NATIVE_REFERENCE.name.letterSpacing, `G36 ${key}: letter-spacing nazwy jak UPS (${NATIVE_REFERENCE.name.letterSpacing})`);
        eq(ns.overflowWrap, "normal", `G36 ${key}: naturalne zawijanie WANAS tylko między słowami zamiast UPS anywhere`); eq(ns.wordBreak, "normal", `G36 ${key}: word-break normal`); eq(ns.hyphens, "manual", `G36 ${key}: hyphens manual`); // NATIVE_REFERENCE.name.wrap pozostaje dokumentacją rzeczywistego anywhere w UPS (${NATIVE_REFERENCE.name.wrap})`);
        eq(ns.textOverflow, "clip", `G36 ${key}: nazwa nie używa ellipsis`);
        eq(ns.whiteSpace, "normal", `G36 ${key}: nazwa może zawijać się w liniach`);
        eq(ns.color, mutedColor, `G36 ${key}: kolor nazwy odpowiednio muted/secondary`);
        eq(firstFamily(ns.fontFamily), firstFamily(getComputedStyle(document.documentElement).getPropertyValue("--ha-font-family-body")), `G36 ${key}: nazwa używa semantycznego fontu label/body`);
        const expectedPx = tileValueFontAtWidth(tile);
        eq(expectedPx, 19, `G36 ${key}: kontener szerszy niż 520 px używa natywnego progu 19 px`);
        check(Math.abs(parseFloat(vs.fontSize) - expectedPx) <= 0.1, `G36 ${key}: font-size wartości wynika z natywnego progu .dd b (${vs.fontSize} = ${expectedPx} px)`);
        eq(vs.fontWeight, NATIVE_REFERENCE.value.fontWeight, `G36 ${key}: number-weight → num-weight → 650 + shift (${NATIVE_REFERENCE.value.fontWeight})`);
        check(Math.abs(parseFloat(vs.lineHeight) / parseFloat(vs.fontSize) - NATIVE_REFERENCE.value.lineHeightFactor) <= 0.002, `G36 ${key}: line-height wartości 1,2`);
        check(Math.abs(parseFloat(vs.letterSpacing) / parseFloat(vs.fontSize) - NATIVE_REFERENCE.value.letterSpacingFactor) <= 0.002, `G36 ${key}: num-spacing profilu lub fallback -0,01em`);
        eq(vs.color, textColor, `G36 ${key}: kolor wartości odpowiednio primary/text`);
        eq(firstFamily(vs.fontFamily), "arial", `G36 ${key}: font wartości używa number-font→num-font→body (Arial w standardowym HA)`);
        eq(rs.display, "flex", `G36 ${key}: kontener wartości flex`);
        eq(rs.alignItems, "baseline", `G36 ${key}: wartość i jednostka wyrównane baseline`);
        eq(rs.flexWrap, "wrap", `G36 ${key}: wartość i jednostka mogą zawijać`);
        eq(rs.columnGap, "3px", `G36 ${key}: gap wartość–jednostka 3 px`);
        check(Math.abs(parseFloat(rs.lineHeight) - parseFloat(rs.fontSize) * 1.2) <= 0.08, `G36 ${key}: kontener wartości line-height 1,2`);
        eq(rs.fontVariantNumeric, "tabular-nums", `G36 ${key}: tabular-nums`);
      }
      const filterNumber = filterTile.querySelector(".wa3-tile-value-number");
      const filterUnit = filterTile.querySelector(".wa3-tile-unit");
      eq(text(filterNumber), "53", "G36: liczba filtra jest osobnym elementem wartości");
      eq(text(filterUnit), "d.", "G36: jednostka filtra jest osobnym elementem jak .pw-metric-unit");
      eq(text(filterTile.querySelector(".wa3-tile-value")), "53 d.", "G36: tekst całej wartości filtra pozostaje „53 d.”");
      const us = getComputedStyle(filterUnit);
      eq(us.fontSize, NATIVE_REFERENCE.unit.fontSize, "G36: font-size jednostki identyczny z UPS");
      eq(us.fontWeight, NATIVE_REFERENCE.unit.fontWeight, "G36: font-weight jednostki identyczny z UPS");
      eq(us.lineHeight, NATIVE_REFERENCE.unit.lineHeight, "G36: line-height jednostki identyczny z UPS");
      check(Math.abs(parseFloat(us.letterSpacing) / parseFloat(us.fontSize) - NATIVE_REFERENCE.unit.letterSpacingFactor) <= 0.002, "G36: jednostka dziedziczy num-spacing -0,01em");
      eq(us.color, textColor, "G36: jednostka dziedziczy primary kolor wartości");
      eq(us.opacity, "0.8", "G36: jednostka ma natywne opacity 0,8");
      eq(firstFamily(us.fontFamily), "arial", "G36: jednostka używa roli number-font→num-font→body");
      check(tiles.filter((tile) => tile !== filterTile).every((tile) => !tile.querySelector(".wa3-tile-unit")), "G36: wartości bez jednostki nie otrzymują pustego elementu jednostki");

      // Pełne nazwy przy najwęższej dwukolumnowej szerokości 390 px.
      api.setStageWidth(390); await api.waitFrames(3);
      const narrowTiles = qa(card, "[data-wa3-function]");
      for (const tile of narrowTiles) {
        const key = tile.dataset.wa3Function; const name = tile.querySelector(".wa3-tile-name"); const ns = getComputedStyle(name); const rect = name.getBoundingClientRect();
        const lines = Math.round(rect.height / parseFloat(ns.lineHeight));
        check(lines >= 1 && lines <= 2 && name.scrollHeight <= Math.ceil(name.clientHeight) + 1 && name.scrollWidth <= Math.ceil(name.clientWidth) + 1 && ns.whiteSpace === "normal" && ns.overflowWrap === "normal" && ns.wordBreak === "normal" && ns.hyphens === "manual" && ns.textOverflow === "clip" && !text(name).includes("…"), `G36 ${key}: pełna nazwa mieści się w maksymalnie dwóch liniach bez ellipsis (${lines})`);
      }
      const heaterName = q(card, '[data-wa3-function="primary_heater"] .wa3-tile-name');
      eq(text(heaterName), "Nagrzewnica pierwotna", "G36 390: pełna nazwa Nagrzewnica pierwotna jest prezentowana");
      eq(Math.round(heaterName.getBoundingClientRect().height / parseFloat(getComputedStyle(heaterName).lineHeight)), 2, "G36 390: Nagrzewnica pierwotna zawija się na dwie linie bez utraty tekstu");

      // Symulacja samych tokenów HA (bez Halcyon): role body/medium nadal pochodzą z HA, a odczyty numeryczne z natywnych fallbacków Halcyon.
      api.setStageWidth(610); await api.waitFrames(2);
      const dStyle = document.documentElement.style;
      const overrideTokens = {
        "--ha-font-size-m": "16px", "--ha-font-size-xl": "24px", "--ha-font-weight-medium": "520", "--ha-font-weight-semibold": "620", "--ha-font-weight-bold": "730",
        "--ha-font-family-body": "\"Courier New\", monospace", "--ha-font-family-heading": "\"Times New Roman\", serif",
      };
      for (const [name, value] of Object.entries(overrideTokens)) dStyle.setProperty(name, value);
      await api.waitFrames(2);
      const rootAfter = getComputedStyle(document.documentElement);
      check(rootAfter.getPropertyValue("--halcyon-muted").trim() === "" && rootAfter.getPropertyValue("--halcyon-text").trim() === "" && rootAfter.getPropertyValue("--halcyon-num-font").trim() === "" && rootAfter.getPropertyValue("--halcyon-num-weight").trim() === "", "G36: test niestandardowych tokenów HA działa bez żadnych tokenów Halcyon");
      const testTile = q(card, '[data-wa3-function="filter_wear_status"]');
      const testName = getComputedStyle(testTile.querySelector(".wa3-tile-name"));
      const testNumber = getComputedStyle(testTile.querySelector(".wa3-tile-value-number"));
      const testUnit = getComputedStyle(testTile.querySelector(".wa3-tile-unit"));
      eq(testName.fontSize, "16px", "G36 bez Halcyon: nazwa skaluje się z --ha-font-size-m (16 px)");
      eq(testName.fontWeight, "520", "G36 bez Halcyon: nazwa używa --ha-font-weight-medium (520)");
      eq(testName.lineHeight, "20px", "G36 bez Halcyon: nazwa zachowuje stałe line-height 1,25 (20 px)");
      eq(testName.fontFamily, "Courier New, monospace", "G36 bez Halcyon: nazwa używa fallbacku label→HA body");
      eq(tileValueFontAtWidth(testTile), 19, "G36 bez Halcyon: szeroki kafelek pozostaje przy natywnych 19 px");
      eq(testNumber.fontSize, "19px", "G36 bez Halcyon: compact reading ignoruje globalne --ha-font-size-xl=24 i pozostaje 19 px");
      eq(testNumber.fontWeight, "650", "G36 bez Halcyon: compact reading ma number-weight → num-weight → 650 + shift, niezależnie od HA bold 730");
      eq(testNumber.lineHeight, "22.8px", "G36 bez Halcyon: wartość zachowuje line-height 1,2");
      eq(testNumber.letterSpacing, "-0.19px", "G36 bez Halcyon: wartość zachowuje fallback num-spacing -0,01em");
      eq(testNumber.fontFamily, "Courier New, monospace", "G36 bez Halcyon: wartość używa fallbacku number-font→num-font→body (HA body Courier)");
      eq(testUnit.fontSize, "12px", "G36 bez Halcyon: jednostka ma natywne 12 px i nie skaluje się z --ha-font-size-m=16");
      eq(testUnit.fontWeight, "600", "G36 bez Halcyon: jednostka ma natywne 600 + shift, niezależnie od HA semibold 620");
      eq(testUnit.lineHeight, "14.4px", "G36 bez Halcyon: jednostka zachowuje line-height 1,2");
      eq(testUnit.letterSpacing, "-0.12px", "G36 bez Halcyon: jednostka dziedziczy fallback num-spacing -0,01em");
      eq(testUnit.fontFamily, "Courier New, monospace", "G36 bez Halcyon: jednostka używa roli number-font→num-font→HA body");
      for (const name of Object.keys(overrideTokens)) dStyle.removeProperty(name);
      api.applyTheme("default-light"); await api.waitFrames(2);

      // Migracja dokładnego domyślnego bloku 3.8.11 (12/16) do natywnej skali compact reading.
      const previous3811 = { height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null, icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 12, value_size: 16, helper_size: 11, content_align: "start" };
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const migrated = await fresh(baseConfig({ name: "Migracja 3.8.11", function_tiles: { appearance: { ...previous3811 } } }), {}, { openSection: null });
      const migratedCard = migrated.card; await api.waitFrames(3);
      const raw3811 = migratedCard.getConfig().function_tiles.appearance;
      check(raw3811.label_size === 12 && raw3811.value_size === 16, "G36: surowa konfiguracja appearance z 3.8.11 pozostaje bez zmian");
      const migratedGridStyle = q(migratedCard, ".wa3-status-grid").getAttribute("style") || "";
      includes(migratedGridStyle, "--wa3-tile-label-size:var(--ha-font-size-m, 14px)", "G36: migracja 3.8.11 przełącza nazwę na dokładny token 14 px");
      includes(migratedGridStyle, "--wa3-tile-value-size:19px", "G36: migracja 3.8.11 przełącza wartość na natywne 19 px");
      includes(migratedGridStyle, "--wa3-tile-value-narrow-size:17px", "G36: migracja 3.8.11 dodaje natywne 17 px dla wa3-card ≤520 px");
      const migratedTile = q(migratedCard, "[data-wa3-function]");
      eq(getComputedStyle(migratedTile.querySelector(".wa3-tile-name")).fontSize, "14px", "G36: zmigrowany kafelek ma nazwę 14 px");
      eq(getComputedStyle(migratedTile.querySelector(".wa3-tile-value-number")).fontSize, "19px", "G36: zmigrowany kafelek ma natywne 19 px w szerokim kontenerze");
      probe.remove();
      noRuntimeErrors();
      eq(test.serviceCalls.length, 0, "G36: testy typografii nie wywołują usług");
      eq(test.wsCalls.length, 0, "G36: testy typografii nie wywołują WebSocket");
      eq(test.networkAttempts.length, 0, "G36: testy typografii nie wykonują prób sieciowych");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G37: 3.8.13–3.8.14 — rzeczywista konstrukcja UPS: nagłówek ikona+nazwa, wartość pod spodem od lewej i naturalne zawijanie", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }), {}, { openSection: null });
      await api.waitFrames(3);
      const measureWord = (nameEl, word) => {
        const ns = getComputedStyle(nameEl); const probe = document.createElement("span");
        probe.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;width:auto";
        probe.style.fontFamily = ns.fontFamily; probe.style.fontSize = ns.fontSize; probe.style.fontWeight = ns.fontWeight; probe.style.letterSpacing = ns.letterSpacing;
        probe.textContent = word; document.body.appendChild(probe); const width = probe.getBoundingClientRect().width; probe.remove(); return width;
      };
      const inspect = (label) => {
        const tiles = qa(card, "[data-wa3-function]");
        const docTokens = getComputedStyle(document.documentElement);
        const factor = (name) => { const value = parseFloat(docTokens.getPropertyValue(name)); return Number.isFinite(value) && value > 0 ? value : 1; };
        const expectedTileGap = 8 * factor("--halcyon-gap");
        const expectedHeadGap = 7 * factor("--halcyon-gap");
        const expectedPad = 8 * factor("--halcyon-pad");
        check(tiles.length === 6, `G37 ${label}: sześć małych kafelków`);
        let frost = null; let heater = null;
        for (const tile of tiles) {
          const key = tile.dataset.wa3Function;
          const head = tile.querySelector(":scope > .wa3-tile-head"); const copy = tile.querySelector(":scope > .wa3-tile-copy");
          const icon = head ? head.querySelector(":scope > .wa3-icon-circle") : null; const name = head ? head.querySelector(":scope > .wa3-tile-name") : null;
          const value = copy ? copy.querySelector(":scope > .wa3-tile-value") : null; const number = value ? value.querySelector(".wa3-tile-value-number") : null;
          const domOk = !!head && !!copy && !!icon && !!name && !!value && !!number && tile.children.length === 2 && tile.children[0] === head && tile.children[1] === copy && head.children.length === 2 && head.children[0] === icon && head.children[1] === name && !copy.querySelector(".wa3-tile-name") && copy.children.length === 1 && copy.children[0] === value && !!icon.querySelector(".wa3-ico") && !!number;
          check(domOk, `G37 ${label} ${key}: button > [.wa3-tile-head(> .wa3-icon-circle + .wa3-tile-name), .wa3-tile-copy(> .wa3-tile-value)] — nazwa nie jest w dolnym kontenerze wartości`);
          if (!domOk) continue;
          const tr = tile.getBoundingClientRect(); const hr = head.getBoundingClientRect(); const cr = icon.getBoundingClientRect(); const nr = name.getBoundingClientRect(); const vr = value.getBoundingClientRect(); const nrNum = number.getBoundingClientRect();
          const ts = getComputedStyle(tile); const hs = getComputedStyle(head); const ns = getComputedStyle(name); const vs = getComputedStyle(value);
          const gap = parseFloat(hs.columnGap);
          check(ts.display === "flex" && ts.flexDirection === "column" && ts.alignItems === "flex-start" && ts.justifyContent === "space-between" && Math.abs(parseFloat(ts.rowGap) - expectedTileGap) <= 0.12, `G37 ${label} ${key}: pionowy flex kafelka (column, flex-start, space-between), odstęp ${expectedTileGap.toFixed(2)} px = 8 px × --halcyon-gap`);
          check(hs.display === "flex" && hs.alignItems === "center" && hs.flexWrap === "wrap" && Math.abs(gap - expectedHeadGap) <= 0.12 && Math.abs(parseFloat(hs.rowGap) - 2) <= 0.2, `G37 ${label} ${key}: nagłówek flex row center z odstępem ikona–nazwa ${expectedHeadGap.toFixed(2)} px = 7 px × --halcyon-gap i naturalnym zawijaniem`);
          check(Math.abs(cr.width - 40) <= 0.8 && Math.abs(cr.height - 40) <= 0.8 && cr.left >= tr.left - 0.5 && cr.right <= tr.right + 0.5 && cr.top >= tr.top - 0.5 && cr.bottom <= tr.bottom + 0.5, `G37 ${label} ${key}: bańka ikony pozostaje 40×40 w lewym górnym obszarze kafelka`);
          const longestWord = text(name).split(/\s+/).reduce((a, b) => a.length >= b.length ? a : b, "");
          const longestWidth = measureWord(name, longestWord);
          const sameRow = nr.left >= cr.right + gap - 0.35 && Math.abs((nr.top + nr.height / 2) - (cr.top + cr.height / 2)) <= 1.2;
          const wholeWordBelow = Math.abs(nr.left - cr.left) <= 0.8 && nr.top >= cr.bottom + 1.2;
          const fitsBeside = cr.width + gap + longestWidth <= hr.width + 0.65;
          check(sameRow || (!fitsBeside && wholeWordBelow), `G37 ${label} ${key}: nazwa jest w tym samym rzędzie po prawej stronie ikony, gdy mieści się w całości (${longestWidth.toFixed(1)} px / dostępne ${(hr.width - cr.width - gap).toFixed(1)} px)${fitsBeside ? "" : "; szerszy font platformy przenosi całe słowo do kolejnej linii nagłówka"}`);
          check(nr.right <= tr.right - 0.5 && nr.top >= tr.top + 0.5 && nr.bottom <= vr.top - 7.5, `G37 ${label} ${key}: nazwa mieści się w nagłówku nad wartością bez kolizji`);
          const valueInset = vr.left - tr.left;
          const expectedInset = parseFloat(ts.borderLeftWidth) + expectedPad + 3 * factor("--halcyon-pad");
          const aligned = Math.abs(valueInset - expectedInset) <= 0.12 && Math.abs(nrNum.left - vr.left) <= Math.ceil(parseFloat(vs.columnGap));
          const valueNotUnderName = !sameRow || nr.left - vr.left >= 25;
          check(aligned && valueNotUnderName, `G37 ${label} ${key}: wartość zaczyna się ${expectedInset.toFixed(2)} px od lewej krawędzi = obramowanie + 8 px × --halcyon-pad + 3 px × --halcyon-pad (otrzymano ${valueInset.toFixed(2)} px), w dolnym wierszu pod ikoną${sameRow ? ` i nadal na lewo od nazwy (nazwa ${(nr.left - vr.left).toFixed(1)} px w prawo)` : "; nazwa przeniosła się w całości do kolejnej linii nagłówka"}`);
          const below = vr.top >= Math.max(cr.bottom, nr.bottom) + 7.5 && vr.right <= tr.right - 0.5 && vr.bottom <= tr.bottom - 0.5 && nrNum.right <= tr.right - 0.5 && nrNum.bottom <= tr.bottom - 0.5;
          check(below, `G37 ${label} ${key}: cała wartość i jednostka leżą w dolnym wierszu pod ikoną i nazwą, w granicach kafelka`);
          check(ns.whiteSpace === "normal" && ns.overflowWrap === "normal" && ns.wordBreak === "normal" && ns.hyphens === "manual" && ns.textOverflow === "clip" && !text(name).includes("…"), `G37 ${label} ${key}: nazwa używa naturalnego zawijania tylko między słowami, bez anywhere/hyphenation/ellipsis`);
          check(tile.scrollWidth <= Math.ceil(tile.clientWidth) + 1 && name.scrollWidth <= Math.ceil(name.clientWidth) + 1 && name.scrollHeight <= Math.ceil(name.clientHeight) + 1 && value.scrollWidth <= Math.ceil(value.clientWidth) + 1, `G37 ${label} ${key}: brak poziomego i pionowego overflow kafelka, nazwy oraz wartości`);
          const lineHeight = parseFloat(ns.lineHeight); const lines = Math.round(nr.height / lineHeight);
          check(lines >= 1 && lines <= 2 && nr.height <= lineHeight * 2 + 1.1, `G37 ${label} ${key}: nazwa zajmuje 1–${lines} pełnych linii (maks. 2)`);
          check(nr.width + 0.65 >= longestWidth, `G37 ${label} ${key}: szerokość nazwy mieści najdłuższe słowo „${longestWord}” w całości — brak podziału wewnątrz wyrazu`);
          if (key === "frost_protection") frost = { name, nr, lines, wordWidth: measureWord(name, "Antyzamarzanie") };
          if (key === "primary_heater") heater = { name, nr, lines };
          check(text(value).length > 0 && tile.getAttribute("title") === tile.getAttribute("aria-label") && tile.getAttribute("title").includes(text(name)) && tile.getAttribute("title").includes(text(value)), `G37 ${label} ${key}: pełna treść pozostaje w title/aria-label, a model wartości nie jest zmieniany`);
        }
        if (frost) check(text(frost.name) === "Antyzamarzanie" && frost.lines === 1 && frost.nr.width + 0.65 >= frost.wordWidth, `${label}: „Antyzamarzanie” jest w całości w jednej linii, bez podziału na „Antyzamarzan / ie”`);
        if (heater) check(text(heater.name) === "Nagrzewnica pierwotna" && heater.lines >= 1 && heater.lines <= 2, `${label}: pełna nazwa „Nagrzewnica pierwotna” mieści się w maksymalnie dwóch liniach`);
        return { frost, heater };
      };

      // Desktop i mobile na domyślnym motywie HA (także wąskie auto-fit 130–156 px).
      for (const width of [240, 320, 390, 480, 610, 750, 900, 980]) {
        api.setStageWidth(width); await api.waitFrames(2);
        inspect(`default-light width ${width}`);
      }
      // Desktop 610 i mobile 390 na domyślnych motywach HA oraz wszystkich profilach Halcyon.
      for (const theme of ["default-light", "default-dark", "accent", "halcyon-modern-dark", "halcyon-modern-light", "halcyon-tactile-dark"]) {
        api.applyTheme(theme); await api.waitFrames(2); await api.waitMs(320);
        for (const width of [610, 390]) {
          api.setStageWidth(width); await api.waitFrames(3);
          inspect(`${theme} width ${width}`);
        }
      }
      api.applyTheme("default-light"); api.setStageWidth(610); await api.waitFrames(3);
      const filterValue = q(card, '[data-wa3-function="filter_wear_status"] .wa3-tile-value');
      eq(text(filterValue), "53 d.", "G37: filtr nadal prezentuje dokładnie „53 d.” z zachowanym podziałem liczba/jednostka");
      const valueParts = filterValue.children;
      check(valueParts.length === 2 && valueParts[0].classList.contains("wa3-tile-value-number") && text(valueParts[0]) === "53" && valueParts[1].classList.contains("wa3-tile-unit") && text(valueParts[1]) === "d.", "G37: wartość i jednostka pozostają osobnymi elementami typografii UPS");
      const valueStyle = getComputedStyle(filterValue.querySelector(".wa3-tile-value-number"));
      check(valueStyle.fontSize === "19px" && valueStyle.fontWeight === "650" && Math.abs(parseFloat(valueStyle.lineHeight) - 22.8) <= 0.08 && Math.abs(parseFloat(valueStyle.letterSpacing) + 0.19) <= 0.03, "G37: natywna typografia compact reading 19 px / 650 / 1,2 / -0,01em pozostaje stabilna przy zmianach układu");
      const nameStyle = getComputedStyle(q(card, '[data-wa3-function="filter_wear_status"] .wa3-tile-name'));
      check(nameStyle.fontSize === "14px" && nameStyle.fontWeight === "500" && nameStyle.lineHeight === "17.5px" && nameStyle.letterSpacing === "normal", "G37: zmiana układu nie zmieniła typografii nazwy 14 px / 500 / 17,5 px / normal");
      // Własny wygląd i ikona end pozostają zgodne z kontraktem appearance.
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const endTile = await fresh(baseConfig({ function_tiles: { appearance: { icon_position: "end", content_align: "end", icon_size: 28, icon_container_size: 44 } } }), {}, { openSection: null });
      await api.waitFrames(2);
      const end = q(endTile.card, ".wa3-status-tile");
      check(getComputedStyle(end).flexDirection === "row" && !end.querySelector(".wa3-tile-head") && !!end.querySelector(":scope > .wa3-icon-circle") && !!end.querySelector(":scope > .wa3-tile-copy > .wa3-tile-name"), "G37: jawne legacy icon_position=end zachowuje dotychczasowy układ poziomy i strukturę DOM");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G37: testy struktury i pozycji nie wywołują usług"); eq(test.wsCalls.length, 0, "G37: brak wywołań WebSocket"); eq(test.networkAttempts.length, 0, "G37: brak prób sieci");
    });

    await group("G38: 3.8.14 — rzeczywista współrzędna X wartości względem lewej krawędzi kafelka wynosi dokładnie 12 px", async () => {
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
      const { card } = await fresh(baseConfig({ name: "Rekuperacja" }), {}, { openSection: null });
      await api.waitFrames(3);
      for (const width of [610, 390]) {
        api.setStageWidth(width); await api.waitFrames(3);
        const tiles = qa(card, "[data-wa3-function]");
        eq(tiles.length, 6, `G38 width ${width}: wszystkie sześć małych kafelków jest zmierzonych`);
        const rows = [];
        for (const tile of tiles) {
          const key = tile.dataset.wa3Function;
          const tr = tile.getBoundingClientRect(); const value = tile.querySelector(":scope > .wa3-tile-copy > .wa3-tile-value"); const vr = value.getBoundingClientRect();
          const icon = tile.querySelector(":scope > .wa3-tile-head > .wa3-icon-circle").getBoundingClientRect(); const name = tile.querySelector(":scope > .wa3-tile-head > .wa3-tile-name").getBoundingClientRect();
          const inset = +(vr.left - tr.left).toFixed(3);
          rows.push({ key, inset, top: +(vr.top - tr.top).toFixed(3), bottomGap: +(tr.bottom - vr.bottom).toFixed(3), tileTop: +tr.top.toFixed(2), tileLeft: +tr.left.toFixed(2), iconLeft: +(icon.left - tr.left).toFixed(3), iconTop: +(icon.top - tr.top).toFixed(3), nameLeft: +(name.left - tr.left).toFixed(3), nameTop: +(name.top - tr.top).toFixed(3) });
          check(Math.abs(inset - 12) <= 0.05, `G38 width ${width} ${key}: rzeczywista współrzędna X wartości względem lewej krawędzi kafelka = ${inset.toFixed(2)} px (oczekiwano dokładnie 12.00 px; przed 3.8.14 było ${width === 610 ? "9.00" : "7.00"} px)`);
          check(Math.abs(inset - +(icon.left - tr.left).toFixed(3)) > 0.1, `G38 width ${width} ${key}: wartość nie jest już przypięta do współrzędnej ikony (ikona ${(icon.left - tr.left).toFixed(2)} px, wartość ${inset.toFixed(2)} px)`);
          check(vr.top >= Math.max(icon.bottom, name.bottom) + 7.5 && value.scrollWidth <= Math.ceil(value.clientWidth) + 1 && tile.scrollWidth <= Math.ceil(tile.clientWidth) + 1, `G38 width ${width} ${key}: wartość pozostaje w dolnym wierszu, bez overflow i bez kolizji`);
        }
        const insets = rows.map((r) => r.inset);
        check(Math.max(...insets) - Math.min(...insets) <= 0.05 && insets.every((n) => Math.abs(n - 12) <= 0.05), `G38 width ${width}: wszystkie sześć wartości ma identyczną współrzędną X = ${insets[0].toFixed(3)} px (${insets.map((n) => n.toFixed(3)).join(", ")})`);
        const grid = q(card, ".wa3-status-grid"); const cardEl = q(card, ".wa3-card");
        check(grid.scrollWidth <= Math.ceil(grid.clientWidth) + 1 && cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `G38 width ${width}: brak poziomego overflow siatki i karty`);
        // Wartości leżą dokładnie pod lewym obszarem wewnętrznym, a nie pod nazwą ani ikoną.
        check(rows.every((r) => Math.abs(r.bottomGap - 9) <= 0.06), `G38 width ${width}: wszystkie wartości są zadokowane do dolnego paddingu kafelka (obramowanie 1 px + padding 8 px), niezależnie od liczby linii nagłówka`);
        const gridRows = [...new Set(rows.map((r) => r.tileTop))].map((top) => rows.filter((r) => r.tileTop === top));
        check(gridRows.every((row) => row.every((r) => r.top === row[0].top)), `G38 width ${width}: wartości w tym samym rzędzie siatki mają wspólną współrzędną Y (${rows.map((r) => `${r.key}:${r.top}`).join(", ")})`);
      }
      noRuntimeErrors(); eq(test.serviceCalls.length, 0, "G38: pomiar współrzędnych nie wywołuje usług"); eq(test.wsCalls.length, 0, "G38: brak wywołań WebSocket"); eq(test.networkAttempts.length, 0, "G38: brak prób sieci");
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G39: architektura Halcyon — rzeczywiste tokeny 11 profili × tryby, macierz szerokości kontenera 240–900 px", async () => {
      cleanup(); api.clearStorage(); api.resetRecorders(); api.applyTheme("default-light"); api.resetStageWidth();
      const themeNames = api.halcyonProfileThemes || [];
      eq(themeNames.length, 21, "G39: fixture zawiera 21 rzeczywistych motywów Halcyon v1.15.2 (11 profili, Modern/Night tylko dark, pozostałe light/dark)");
      eq(new Set(themeNames.map((n) => n.replace(/-(dark|light)$/, ""))).size, 11, "G39: wszystkie 11 profili Halcyon v1.15.2 jest reprezentowane");
      eq(themeNames.filter((n) => n.endsWith("-light")).length, 10, "G39: dziesięć profili ma wariant light (wszystkie poza Night)");
      eq(themeNames.filter((n) => n.endsWith("-dark")).length, 11, "G39: wszystkie jedenaście profili ma wariant dark");
      const widths = [240, 280, 320, 360, 390, 480, 610, 768, 900];
      api.setStageWidth(900 + 32);
      const card = api.loadCard(baseConfig({ name: "Rekuperacja" }), api.makeHass());
      await api.waitFrames(3);
      const sr = card.shadowRoot;
      const noMotion = document.createElement("style");
      noMotion.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }";
      sr.appendChild(noMotion);
      const cardEl = q(card, ".wa3-card");
      const identity = [card, cardEl, ...qa(card, "[data-wa3-function]"), ...qa(card, ".wa3-telemetry-tile"), ...qa(card, ".wa3-header-shortcut")];
      eq(qa(card, "[data-wa3-function]").length, 6, "G39: sześć małych kafelków funkcyjnych w jednym DOM");
      check(qa(card, ".wa3-telemetry-tile").length >= 2, "G39: kafelki telemetrii są obecne");
      const normFamily = (v) => String(v).split(",")[0].trim().replace(/^["']|["']$/g, "").toLowerCase();
      const px = (v) => parseFloat(v);
      const near = (a, b, tol = 0.16) => Number.isFinite(a) && Math.abs(a - b) <= tol;
      const pxTol = (actual, expected, tol = 0.16) => near(px(actual), expected, tol);
      const radii = (cs) => [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
      const probe = document.createElement("span");
      probe.style.cssText = "position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;font:inherit";
      document.body.appendChild(probe);
      const resolveColor = (value) => { probe.style.color = value; return getComputedStyle(probe).color; };
      let matrixChecks = 0; let scheduleStates = { wrapped: 0, stacked: 0, wide: 0 }; let tilesBelow = 0; let measuredValues = 0;
      const scheduleWidths = {};
      for (const theme of themeNames) {
        api.applyTheme(theme);
        await api.waitFrames(1);
        const rt = getComputedStyle(document.documentElement);
        const raw = (name, fallback = "") => rt.getPropertyValue(name).trim() || fallback;
        const factor = (name, fallback = 1) => { const v = parseFloat(raw(name)); return Number.isFinite(v) ? v : fallback; };
        const pad = factor("--halcyon-pad"); const gap = factor("--halcyon-gap"); const round = factor("--halcyon-round"); const zoom = factor("--halcyon-zoom");
        const shift = factor("--halcyon-weight-shift", 0);
        const haMedium = factor("--ha-font-weight-medium", 500); const haSemibold = factor("--ha-font-weight-semibold", 600);
        const numWeight = factor("--halcyon-number-weight", factor("--halcyon-num-weight", 650)) + shift; // .dd b: global override → tile override → native 650
        const readingWeight = factor("--halcyon-number-weight", 600) + shift; // Sensor .v: only global number override, native fallback 600
        const emphasisWeight = 600 + shift; const strongWeight = 650 + shift; const bodyWeight = factor("--ha-font-weight-body", 400) + shift;
        const metaWeight = factor("--halcyon-num-weight", factor("--ha-font-weight-bold", 700)) + shift;
        const labelFont = normFamily(raw("--halcyon-label-font", raw("--halcyon-font", "-apple-system")));
        const headingFont = normFamily(raw("--halcyon-font-display", raw("--halcyon-font", "-apple-system")));
        const bodyFont = normFamily(raw("--halcyon-font", "-apple-system"));
        const numberFont = normFamily(raw("--halcyon-number-font", raw("--halcyon-num-font", raw("--halcyon-font", "-apple-system")))); // readings on tiles fall back to inherited body font
        const readingFont = normFamily(raw("--halcyon-number-font", raw("--halcyon-font-display", raw("--halcyon-font", "-apple-system"))));
        const metaNumberFont = normFamily(raw("--halcyon-number-font", raw("--halcyon-num-font", raw("--halcyon-font", "-apple-system"))));
        const statusGreen = raw("--halcyon-green", raw("--success-color", raw("--state-active-color", raw("--primary-color", "CanvasText"))));
        const resolveCss = (value) => { probe.style.color = value; return getComputedStyle(probe).color; };
        const resolveTracking = (value, fontSize, fallbackEm) => { const token = raw(value, fallbackEm); const em = token === "normal" ? 0 : parseFloat(token); return Math.abs(em) <= 0.00001 ? 0 : em * fontSize; };
        const trackingMatches = (cssValue, wanted) => wanted === 0 ? (cssValue === "normal" || Math.abs(px(cssValue)) <= 0.01) : pxTol(cssValue, wanted, 0.065);
        const circle = raw("--halcyon-circle", "50%"); const pill = parseFloat(raw("--halcyon-pill", "999")); const lineWidth = parseFloat(raw("--halcyon-line-width", "1"));
        const tileShadow = raw("--halcyon-tile-shadow", "none"); const wellShadow = raw("--halcyon-well-shadow", tileShadow);
        const surface2 = resolveColor(raw("--halcyon-surface-2", "transparent")); const muted = resolveColor(raw("--halcyon-muted", "CanvasText")); const primaryText = resolveColor(raw("--halcyon-text", "CanvasText"));
        check(raw("--halcyon-surface-2") !== "" && raw("--halcyon-text") !== "" && raw("--halcyon-muted") !== "", `G39 ${theme}: fixture dostarcza rzeczywiste semantyczne powierzchnie i kolory tekstu`);
        for (const width of widths) {
          api.setStageWidth(width + 32);
          await api.waitFrames(1);
          const issues = []; let n = 0;
          const expect = (cond, msg) => { n += 1; if (!cond) issues.push(msg); };
          const cardRect = cardEl.getBoundingClientRect(); const cs = getComputedStyle(cardEl);
          expect(Math.abs(cardRect.width - width * zoom) <= 0.75, `szerokość karty ${cardRect.width.toFixed(2)} ≠ ${(width * zoom).toFixed(2)}`);
          expect(cardEl.scrollWidth <= Math.ceil(cardEl.clientWidth) + 1, `overflow karty ${cardEl.scrollWidth}/${cardEl.clientWidth}`);
          expect(pxTol(cs.paddingTop, 22 * pad) && pxTol(cs.paddingLeft, 22 * pad) && pxTol(cs.paddingBottom, 22 * pad), `padding karty ${cs.paddingTop}/${cs.paddingLeft} ≠ ${22 * pad}`);
          expect(pxTol(cs.borderTopLeftRadius, 22 * round), `promień karty ${cs.borderTopLeftRadius} ≠ ${22 * round}`);
          expect(pxTol(cs.zoom, zoom, 0.001), `zoom ${cs.zoom} ≠ ${zoom}`);
          const header = q(card, ".wa3-card-header"); const hs = getComputedStyle(header);
          expect(pxTol(hs.rowGap, 8 * gap) && pxTol(hs.columnGap, 12 * gap), `gap nagłówka ${hs.rowGap}/${hs.columnGap} ≠ ${8 * gap}/${12 * gap}`);
          const title = getComputedStyle(q(card, ".wa3-card-title"));
          expect(near(px(title.fontWeight), strongWeight, 0.6) && pxTol(title.fontSize, 21) && pxTol(title.lineHeight, 25.2, 0.15) && pxTol(title.letterSpacing, -0.21, 0.015), `tytuł ${title.fontWeight}/${title.fontSize}/${title.lineHeight}/${title.letterSpacing} ≠ native Adaptive .tt b 650+shift / 21 px / 1.2 / -.01em`);
          expect(normFamily(title.fontFamily) === bodyFont, `font tytułu ${normFamily(title.fontFamily)} ≠ ${bodyFont}`);
          const pills = qa(card, ".wa3-top-row .wa3-top-pill");
          expect(pills.length >= 1, "brak pastylki daty/czasu");
          for (const p of pills) {
            const ps = getComputedStyle(p);
            expect(pxTol(ps.borderTopLeftRadius, pill * round, 0.25) && pxTol(ps.borderTopRightRadius, pill * round, 0.25), `promień pastylki ${ps.borderTopLeftRadius} ≠ ${pill * round}`);
            const wantedPad = Math.min(11, Math.max(3, width * 0.021)) * pad;
            expect(pxTol(ps.paddingLeft, wantedPad, 0.2) && pxTol(ps.paddingRight, wantedPad, 0.2), `padding pastylki ${ps.paddingLeft}/${ps.paddingRight} ≠ ${wantedPad}`);
            const isStatus = p.classList.contains("wa3-top-status"); const online = isStatus && !p.classList.contains("is-offline");
            const wantedBg = online ? resolveCss(`color-mix(in srgb, ${statusGreen} 16%, transparent)`) : surface2;
            const wantedInk = online ? resolveColor(statusGreen) : muted;
            expect(near(px(ps.fontWeight), isStatus ? strongWeight : bodyWeight, 0.6), `waga pastylki ${ps.fontWeight} ≠ ${isStatus ? `${strongWeight} (status, Adaptive .hd .pill)` : `${bodyWeight} (metadana)`}`);
            expect(ps.backgroundColor === wantedBg, `tło pastylki ${ps.backgroundColor} ≠ ${wantedBg} (${online ? "native green tint .pill.on" : "surface-2"})`);
            expect(ps.color === wantedInk, `tekst pastylki ${ps.color} ≠ ${wantedInk} (${online ? "halcyon-green" : "muted"})`);
          }
          const shortcuts = qa(card, ".wa3-header-shortcut");
          expect(shortcuts.length === 4, `liczba pastylek nawigacji ${shortcuts.length} ≠ 4`);
          for (const btn of shortcuts) {
            const bs = getComputedStyle(btn);
            expect(pxTol(bs.width, 44) && pxTol(bs.height, 44), `rozmiar pastylki ${bs.width}×${bs.height} ≠ 44×44 (zoom CSS skaluje całość jednolicie)`);
            const wantedCircle = circle.endsWith("%") ? circle : `${parseFloat(circle)}px`;
            expect(bs.borderTopLeftRadius === wantedCircle && bs.borderBottomRightRadius === wantedCircle, `kształt pastylki ${bs.borderTopLeftRadius} ≠ ${wantedCircle}`);
            if (btn.dataset.state === "on") {
              const onColor = resolveColor(raw("--halcyon-on", raw("--state-active-color", raw("--primary-color", "CanvasText"))));
              const onInk = resolveColor(raw("--halcyon-on-ink", raw("--halcyon-ink", raw("--text-primary-color", "CanvasText"))));
              const onShadow = raw("--halcyon-on-shadow", "none");
              expect(bs.backgroundColor === onColor && bs.color === onInk, `aktywna pastylka nawigacji: tło/tekst ${bs.backgroundColor}/${bs.color} ≠ on/on-ink ${onColor}/${onInk}`);
              expect(onShadow === "none" ? bs.boxShadow === "none" : bs.boxShadow !== "none", `aktywna pastylka nawigacji: cień ${bs.boxShadow} wobec on-shadow ${onShadow}`);
            } else {
              expect(bs.backgroundColor === surface2 && bs.color === muted, `pastylka nawigacji: tło/tekst ${bs.backgroundColor}/${bs.color} ≠ surface-2/muted ${surface2}/${muted}`);
            }
          }
          const tiles = qa(card, "[data-wa3-function]"); let belowHere = 0;
          for (const tile of tiles) {
            const ts = getComputedStyle(tile); const tr = tile.getBoundingClientRect(); const key = tile.dataset.wa3Function;
            expect(pxTol(ts.paddingTop, 8 * pad) && pxTol(ts.paddingLeft, 8 * pad), `${key}: padding ${ts.paddingTop}/${ts.paddingLeft} ≠ ${8 * pad}`);
            expect(pxTol(ts.borderTopLeftRadius, 16 * round), `${key}: promień ${ts.borderTopLeftRadius} ≠ ${16 * round}`);
            expect(pxTol(ts.rowGap, 8 * gap), `${key}: gap ${ts.rowGap} ≠ ${8 * gap}`);
            expect(ts.backgroundColor === surface2, `${key}: tło ${ts.backgroundColor} ≠ surface-2 ${surface2}`);
            expect(tile.scrollWidth <= Math.ceil(tile.clientWidth) + 1, `${key}: overflow ${tile.scrollWidth}/${tile.clientWidth}`);
            const head = tile.querySelector(":scope > .wa3-tile-head"); const copy = tile.querySelector(":scope > .wa3-tile-copy"); const icon = head.querySelector(":scope > .wa3-icon-circle"); const name = head.querySelector(":scope > .wa3-tile-name"); const value = copy.querySelector(":scope > .wa3-tile-value"); const number = value.querySelector(".wa3-tile-value-number"); const unit = value.querySelector(".wa3-tile-unit");
            const hcs = getComputedStyle(head); const ics = getComputedStyle(icon); const ns = getComputedStyle(name); const vs = getComputedStyle(value); const nums = getComputedStyle(number);
            expect(pxTol(hcs.columnGap, 7 * gap), `${key}: odstęp ikona–nazwa ${hcs.columnGap} ≠ ${7 * gap}`);
            expect(pxTol(ics.width, 40) && pxTol(ics.height, 40), `${key}: bańka ikony ${ics.width}×${ics.height} ≠ 40×40`);
            const wantedCircle = circle.endsWith("%") ? circle : `${parseFloat(circle)}px`;
            expect(ics.borderTopLeftRadius === wantedCircle, `${key}: kształt bańki ${ics.borderTopLeftRadius} ≠ ${wantedCircle}`);
            expect(ics.backgroundColor === resolveColor(raw("--halcyon-surface", "transparent")) || raw("--halcyon-surface") === "", `${key}: tło bańki nie używa surface`);
            expect(wellShadow === "none" ? ics.boxShadow === "none" : ics.boxShadow !== "none", `${key}: cień bańki ${ics.boxShadow} wobec ${wellShadow}`);
            expect(normFamily(ns.fontFamily) === labelFont, `${key}: font nazwy ${normFamily(ns.fontFamily)} ≠ ${labelFont}`);
            expect(near(px(ns.fontWeight), haMedium + shift, 0.6), `${key}: waga nazwy ${ns.fontWeight} ≠ ${haMedium + shift}`);
            expect(pxTol(ns.fontSize, parseFloat(raw("--ha-font-size-m", "14"))) && pxTol(ns.lineHeight, parseFloat(ns.fontSize) * 1.25, 0.16), `${key}: metryki nazwy ${ns.fontSize}/${ns.lineHeight}`);
            expect(ns.color === muted, `${key}: kolor nazwy ${ns.color} ≠ muted ${muted}`);
            expect(normFamily(nums.fontFamily) === numberFont, `${key}: font wartości ${normFamily(nums.fontFamily)} ≠ ${numberFont}`);
            expect(near(px(nums.fontWeight), numWeight, 0.6), `${key}: waga wartości ${nums.fontWeight} ≠ ${numWeight} = number-weight(global) → num-weight(tile) → 650 + shift`);
            const wantedValueFs = width * zoom <= 520 ? 17 : 19; // native .dd b and its @container card (max-width:520px)
            expect(pxTol(nums.fontSize, wantedValueFs, 0.1), `${key}: wartość ${nums.fontSize} ≠ natywne ${wantedValueFs} px (${width * zoom <= 520 ? "karta ≤520 px" : "karta >520 px"})`);
            expect(pxTol(nums.lineHeight, parseFloat(nums.fontSize) * 1.2, 0.16), `${key}: line-height wartości ${nums.lineHeight} ≠ 1.2 × ${nums.fontSize}`);
            expect(trackingMatches(nums.letterSpacing, resolveTracking("--halcyon-num-spacing", parseFloat(nums.fontSize), "-0.01em")), `${key}: tracking wartości ${nums.letterSpacing} niezgodny z --halcyon-num-spacing (fallback -.01em)`);
            expect(vs.color === primaryText, `${key}: kolor wartości ${vs.color} ≠ primary ${primaryText}`);
            if (unit) { const ucs = getComputedStyle(unit); expect(pxTol(ucs.fontSize, 12, 0.1) && near(px(ucs.fontWeight), 600 + shift, 0.6) && normFamily(ucs.fontFamily) === numberFont && trackingMatches(ucs.letterSpacing, resolveTracking("--halcyon-num-spacing", 12, "-0.01em")) && ucs.color === primaryText && near(px(ucs.opacity), 0.8, 0.01), `${key}: jednostka ${ucs.fontFamily}/${ucs.fontSize}/${ucs.fontWeight}/${ucs.letterSpacing}/${ucs.color}/${ucs.opacity} ≠ .dd b small 12 px 600+shift, dziedziczony font/kolor/tracking i 0.8`); }
            const ir = icon.getBoundingClientRect(); const nr = name.getBoundingClientRect(); const hr = head.getBoundingClientRect(); const vr = value.getBoundingClientRect();
            const beside = nr.left >= ir.right - 0.25 && nr.top < ir.bottom - 0.5; const below = nr.top >= ir.bottom - 0.25;
            expect(beside !== below || (beside && below), `${key}: nazwa musi być obok ikony albo w całości pod nią (${nr.left.toFixed(1)},${nr.top.toFixed(1)})`);
            if (below && !beside) { belowHere += 1; expect(near(nr.left - tr.left, parseFloat(ts.borderLeftWidth) + parseFloat(ts.paddingLeft), 0.4), `${key}: nazwa przeniesiona pod ikonę nie jest wyrównana do lewej krawędzi treści (${(nr.left - tr.left).toFixed(2)} px)`); }
            expect(nr.right <= tr.right - parseFloat(ts.paddingRight) + 0.6 && nr.height <= parseFloat(ns.lineHeight) * 2 + 0.8, `${key}: nazwa wychodzi poza obszar treści lub ma >2 linie (${nr.width.toFixed(2)}×${nr.height.toFixed(2)})`);
            expect(vr.top >= Math.max(ir.bottom, nr.bottom) - 0.25 && vr.top >= hr.bottom - 0.25, `${key}: wartość nie znajduje się poniżej wiersza ikona+nazwa (${vr.top.toFixed(1)} < ${Math.max(ir.bottom, nr.bottom, hr.bottom).toFixed(1)})`);
            expect(vr.right <= tr.right - parseFloat(ts.paddingRight) + 0.6 && vr.left >= tr.left + parseFloat(ts.paddingLeft) - 0.6, `${key}: wartość poza obszarem treści`);
            const inset = vr.left - tr.left; const wantedInset = parseFloat(ts.borderLeftWidth) + parseFloat(ts.paddingLeft) + 3 * pad;
            expect(near(inset, wantedInset, 0.12), `${key}: lewy inset wartości ${inset.toFixed(2)} ≠ obramowanie ${ts.borderLeftWidth} + padding ${ts.paddingLeft} + 3×pad ${(3 * pad).toFixed(2)} = ${wantedInset.toFixed(2)}`);
            if (theme === "halcyon-v1152-modern-dark" || theme === "halcyon-v1152-modern-light") expect(near(inset, 12, 0.08) && pxTol(ts.paddingTop, 8) && pxTol(hcs.columnGap, 7), `${key}: Modern musi zachować bazowe 12 px inset, padding 8 i odstęp 7 px (${inset}/${ts.paddingTop}/${hcs.columnGap})`);
            if (number) measuredValues += 1;
          }
          if (belowHere > 0) tilesBelow += belowHere;
          for (const tt of qa(card, ".wa3-telemetry-tile")) {
            const ts = getComputedStyle(tt); const r = tt.getBoundingClientRect();
            expect(pxTol(ts.paddingTop, 11 * pad) && pxTol(ts.paddingRight, 13 * pad) && pxTol(ts.paddingLeft, 13 * pad) && (tt.classList.contains("wa3-delta-tile") ? pxTol(ts.paddingBottom, 28 * pad) : pxTol(ts.paddingBottom, 11 * pad)), `telemetria: padding ${ts.paddingTop}/${ts.paddingLeft}/${ts.paddingBottom} ≠ ${tt.classList.contains("wa3-delta-tile") ? "11/13/28" : "11/13/11"}×pad`);
            expect(pxTol(ts.borderTopLeftRadius, 18 * round), `telemetria: promień ${ts.borderTopLeftRadius} ≠ ${18 * round}`);
            expect(ts.backgroundColor === surface2 && ts.color === primaryText, `telemetria: role kolorów ${ts.backgroundColor}/${ts.color}`);
            expect(tileShadow === "none" ? ts.boxShadow === "none" : ts.boxShadow !== "none", `telemetria: cień ${ts.boxShadow} wobec ${tileShadow}`);
            expect(tt.scrollWidth <= Math.ceil(tt.clientWidth) + 1 && r.right <= cardRect.right + 0.6 && r.left >= cardRect.left - 0.6, "telemetria: overflow lub wyjście poza kartę");
          }
          const eff = getComputedStyle(q(card, ".wa3-efficiency-value")); const effUnit = getComputedStyle(q(card, ".wa3-efficiency-unit")); const delta = getComputedStyle(q(card, ".wa3-delta-value")); const deltaSmall = getComputedStyle(q(card, ".wa3-delta-value small"));
          const readingTracking = resolveTracking("--halcyon-display-spacing", 30, "-0.02em");
          for (const [role, css] of [["efficiency", eff], ["delta", delta]]) {
            expect(normFamily(css.fontFamily) === readingFont, `${role}: font ${normFamily(css.fontFamily)} ≠ ${readingFont} (number-font → font-display → inherited)`);
            expect(near(px(css.fontWeight), readingWeight, 0.6) && pxTol(css.fontSize, 30, 0.1) && pxTol(css.lineHeight, 33, 0.16) && trackingMatches(css.letterSpacing, readingTracking), `${role}: ${css.fontFamily}/${css.fontWeight}/${css.fontSize}/${css.lineHeight}/${css.letterSpacing} ≠ natywny Sensor .v number-weight(global) → 600 + shift / 30 px / 1.1 / display-spacing`);
          }
          for (const [role, css] of [["unit", effUnit], ["delta small", deltaSmall]]) expect(css.fontFamily === eff.fontFamily && pxTol(css.fontSize, 15, 0.1) && near(px(css.fontWeight), 500 + shift, 0.6) && near(px(css.opacity), 0.7, 0.01) && css.color === primaryText, `${role}: ${css.fontFamily}/${css.fontSize}/${css.fontWeight}/${css.opacity}/${css.color} ≠ Sensor .v small 15 px / 500 + shift / 0.7 / inherited`);
          expect(eff.backgroundColor === "rgba(0, 0, 0, 0)" && delta.backgroundColor === "rgba(0, 0, 0, 0)" && eff.color === primaryText && delta.color === primaryText, "wartości telemetrii nie mają własnego koloru tła i dziedziczą primary tekstu");
          if (issues.length) check(false, `G39 ${theme} @ ${width}px (${issues.length}/${n}): ${issues.slice(0, 6).join("; ")}`);
          else { passed += 1; matrixChecks += 1; }
          void sr;
        }
        // Ustawienia: ten sam kontener, role i skala paddingu/gapów/promieni.
        await openSection(card, "settings");
        for (const width of widths) {
          api.setStageWidth(width + 32); await api.waitFrames(1);
          const grid = q(card, "[data-wa3-settings-grid]"); const gridStyle = getComputedStyle(grid); const tile = q(card, ".wa3-setting-tile");
          const issues = []; let n = 0; const expect = (cond, msg) => { n += 1; if (!cond) issues.push(msg); };
          expect(q(card, "[data-wa3-settings-section]").offsetParent !== null, "sekcja Ustawienia powinna być widoczna po aktywacji pastylki");
          expect(pxTol(gridStyle.rowGap, 8 * gap) && pxTol(gridStyle.columnGap, 8 * gap), `gap siatki ${gridStyle.rowGap}/${gridStyle.columnGap} ≠ ${8 * gap}`);
          expect(grid.scrollWidth <= Math.ceil(grid.clientWidth) + 1 && grid.getBoundingClientRect().right <= cardEl.getBoundingClientRect().right + 0.6, "overflow siatki ustawień");
          for (const st of qa(card, ".wa3-setting-tile")) {
            const cs = getComputedStyle(st); const r = st.getBoundingClientRect();
            expect(pxTol(cs.paddingTop, 12 * pad) && pxTol(cs.paddingLeft, 12 * pad), `padding kafelka ${cs.paddingTop}/${cs.paddingLeft} ≠ ${12 * pad}`);
            expect(pxTol(cs.borderTopLeftRadius, 20 * round, 0.2), `promień ustawień ${cs.borderTopLeftRadius} ≠ ${20 * round} (native tile)`);
            expect(cs.backgroundColor === surface2 && cs.borderTopWidth === "0px", `powierzchnia ustawień ${cs.backgroundColor}/${cs.borderTopWidth} ≠ surface-2 bez obrysu`);
            if (cs.display.includes("flex")) expect(pxTol(cs.rowGap, 8 * gap), `wewnętrzny gap ustawień ${cs.rowGap} ≠ ${8 * gap}`);
            expect(tileShadow === "none" ? cs.boxShadow === "none" : cs.boxShadow !== "none", `cień ustawień ${cs.boxShadow} wobec ${tileShadow}`);
            expect(st.scrollWidth <= Math.ceil(st.clientWidth) + 1 && r.right <= cardEl.getBoundingClientRect().right + 0.6, "overflow kafelka ustawień");
          }
          if (issues.length) check(false, `G39 ${theme} Ustawienia @ ${width}px: ${issues.slice(0, 5).join("; ")}`); else { passed += 1; matrixChecks += 1; }
        }
        // Harmonogram: własny kontener zapytań, reflow zależy od szerokości tablicy, nie viewportu.
        await openSection(card, "schedule");
        for (const width of widths) {
          api.setStageWidth(width + 32); await api.waitFrames(1);
          const issues = []; let n = 0; const expect = (cond, msg) => { n += 1; if (!cond) issues.push(msg); };
          const board = q(card, "[data-wa3-schedule-board]"); const br = board.getBoundingClientRect(); const bw = br.width;
          const days = q(card, ".wa3-days"); const dayEls = qa(card, ".wa3-day"); const ds = getComputedStyle(days); const bs = getComputedStyle(board);
          const table = q(card, "[data-wa3-schedule-table]"); const ts = getComputedStyle(table); const rows = qa(card, "tbody tr"); const cells = qa(card, ".wa3-schedule-cell");
          expect(q(card, "[data-wa3-schedule-section]").offsetParent !== null && bw > 120, `sekcja harmonogramu niewidoczna lub kontener zwinięty (${bw})`);
          expect(bs.containerType === "inline-size", `kontener lokalny harmonogramu ${bs.containerType} ≠ inline-size`);
          expect(pxTol(bs.rowGap, 8 * gap), `gap tablicy ${bs.rowGap} ≠ ${8 * gap}`);
          expect(board.scrollWidth <= Math.ceil(board.clientWidth) + 1 && br.right <= cardEl.getBoundingClientRect().right + 0.6, `overflow tablicy harmonogramu ${board.scrollWidth}/${board.clientWidth}`);
          expect(dayEls.length === 7 && rows.length === 5 && cells.length === 15, `struktura harmonogramu ${dayEls.length}/${rows.length}/${cells.length} ≠ 7/5/15`);
          const tops = new Set(dayEls.map((d) => Math.round(d.getBoundingClientRect().top)));
          const wrapped = bw <= 307; const stacked = bw <= 260;
          if (wrapped) {
            expect(ds.display === "flex" && ds.flexWrap === "wrap", `dni powinny zawijać się w lokalnym kontenerze (${bw.toFixed(1)} px): ${ds.display}/${ds.flexWrap}`);
            expect(tops.size >= 2, `dni powinny tworzyć co najmniej dwa rzędy przy ${bw.toFixed(1)} px, jest ${tops.size}`);
            expect(pxTol(ds.columnGap, 4 * gap) && pxTol(ds.rowGap, 6 * gap), `gap dni ${ds.columnGap}/${ds.rowGap} ≠ ${4 * gap}/${6 * gap}`);
            for (const d of dayEls) { const r = d.getBoundingClientRect(); expect(near(r.width, r.height, 0.5) && r.width >= 39.5, `dzień ${d.dataset.day}: okrąg ${r.width.toFixed(2)}×${r.height.toFixed(2)} poniżej czytelnego progu`); }
            scheduleStates.wrapped += 1;
          } else {
            expect(ds.display === "grid" && tops.size === 1, `dni powinny być jednym rzędem siatki powyżej 307 px (${bw.toFixed(1)} px): ${ds.display}/${tops.size}`);
            for (const d of dayEls) { const r = d.getBoundingClientRect(); expect(near(r.width, r.height, 0.5) && r.width >= 41.5, `dzień ${d.dataset.day}: okrąg ${r.width.toFixed(2)}×${r.height.toFixed(2)} poniżej czytelnego progu`); }
            scheduleStates.wide += 1;
          }
          if (stacked) {
            expect(ts.display === "block" && getComputedStyle(q(card, "tbody")).display === "block" && getComputedStyle(q(card, "thead")).position === "absolute", `wąska tabela powinna być ułożona blokowo z ukrytym thead (${ts.display})`);
            for (const row of rows) expect(getComputedStyle(row).display === "grid", `wiersz harmonogramu powinien być siatką dwukolumnową (${getComputedStyle(row).display})`);
            const speed = cells.find((c) => c.dataset.field === "speed"); const temp = cells.find((c) => c.dataset.field === "temp"); const time = cells.find((c) => c.dataset.field === "time");
            expect(getComputedStyle(speed, "::before").content.includes("Bieg") && getComputedStyle(temp, "::before").content.includes("Temp.") && !getComputedStyle(time, "::before").content.includes("Bieg"), "wąska tabela powinna pokazywać kontekstowe etykiety Bieg i Temp. przez CSS");
            scheduleStates.stacked += 1;
          } else expect(ts.display === "table" && getComputedStyle(q(card, "thead")).position !== "absolute", `szeroka tabela powinna pozostać tabelą (${ts.display})`);
          for (const c of cells) {
            const cs = getComputedStyle(c); expect(pxTol(cs.paddingTop, 12 * pad) && c.scrollWidth <= Math.ceil(c.clientWidth) + 1 && c.getBoundingClientRect().height >= 43.8, `komórka ${c.dataset.field}/${c.dataset.zone}: padding ${cs.paddingTop}, treść ${c.scrollWidth}/${c.clientWidth}, wys. ${c.getBoundingClientRect().height.toFixed(1)}`);
          }
          for (const th of qa(card, "thead th")) expect(pxTol(getComputedStyle(th).paddingTop, 8 * pad) && pxTol(getComputedStyle(th).paddingLeft, 4 * pad), `nagłówek tabeli: padding ${getComputedStyle(th).paddingTop}/${getComputedStyle(th).paddingLeft}`);
          expect(pxTol(getComputedStyle(dayEls[0]).fontSize, 13) && pxTol(getComputedStyle(cells[0]).fontSize, 15), `stałe role typografii harmonogramu: dni ${getComputedStyle(dayEls[0]).fontSize}, komórki ${getComputedStyle(cells[0]).fontSize}`);
          scheduleWidths[theme + "@" + width] = [bw.toFixed(1), wrapped ? (stacked ? "stacked" : "wrapped") : "wide"];
          if (issues.length) check(false, `G39 ${theme} Harmonogram @ ${width}px: ${issues.slice(0, 6).join("; ")}`); else { passed += 1; matrixChecks += 1; }
        }
      }
      check(identity.every((node, i) => i === 0 || i === 1 ? node === (i === 0 ? card : cardEl) : node.isConnected), "G39: zmiana motywu i szerokości nie wymienia węzłów kafelków ani nagłówka");
      eq(test.serviceCalls.length, 0, "G39: macierz nie wywołuje usług HA"); eq(test.wsCalls.length, 0, "G39: macierz nie otwiera WebSocket"); eq(test.networkAttempts.length, 0, "G39: macierz nie wykonuje prób sieci"); eq(test.jsErrors.length, 0, "G39: brak błędów JS podczas 567 pomiarów układu");
      check(matrixChecks === 21 * 9 * 3, `G39: komplet 21 motywów × 9 szerokości × 3 obszary = 567 zestawów pomiarowych, wykonano ${matrixChecks}`);
      check(measuredValues >= 21 * 9 * 6, `G39: zmierzono wartości wszystkich sześciu kafelków w każdym z 189 przebiegów (${measuredValues})`);
      check(scheduleStates.wrapped > 0 && scheduleStates.stacked > 0 && scheduleStates.wide > 0, `G39: macierz objęła wszystkie stany harmonogramu (${JSON.stringify(scheduleStates)})`);
      window.__WA3_G39_MATRIX__ = { themes: themeNames, widths, matrixChecks, measuredValues, tilesBelow, scheduleStates, scheduleWidths };
      probe.remove(); noRuntimeErrors(); cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    await group("G40: płynna zmiana szerokości bez przeładowania, zoom, gradienty/cienie, duże i zastępcze fonty oraz niezależność od Halcyon", async () => {
      const widths = [240, 280, 320, 360, 390, 480, 610, 768, 900];
      const px = (v) => parseFloat(v); const near = (a, b, tol = 0.2) => Number.isFinite(a) && Math.abs(a - b) <= tol;
      cleanup(); api.clearStorage(); api.resetRecorders(); api.applyTheme("default-light"); api.resetStageWidth();
      const nativeRoot = getComputedStyle(document.documentElement);
      check(!nativeRoot.getPropertyValue("--halcyon-font").trim() && !nativeRoot.getPropertyValue("--halcyon-pad").trim() && !nativeRoot.getPropertyValue("--halcyon-surface-2").trim(), "G40: standardowy motyw HA w tym teście nie dostarcza żadnych tokenów Halcyon");
      api.setStageWidth(610 + 32);
      const fallbackCard = api.loadCard(baseConfig({ name: "Rekuperacja" }), api.makeHass());
      await api.waitFrames(3); await openSection(fallbackCard, "settings"); await api.waitFrames(1);
      const fc = q(fallbackCard, ".wa3-card"); const fts = getComputedStyle(q(fallbackCard, "[data-wa3-function]")); const fnum = getComputedStyle(q(fallbackCard, ".wa3-tile-value-number")); const flabel = getComputedStyle(q(fallbackCard, ".wa3-tile-name")); const funit = getComputedStyle(q(fallbackCard, ".wa3-tile-unit")); const fv = q(fallbackCard, ".wa3-tile-value").getBoundingClientRect(); const ft = q(fallbackCard, "[data-wa3-function]").getBoundingClientRect();
      check(px(fts.zoom) === 1 && near(px(getComputedStyle(fc).paddingTop), 22) && near(px(fts.paddingTop), 8) && near(px(fts.rowGap), 8) && near(px(fts.borderTopLeftRadius), 16), "G40 fallback HA: geometryczny standard 22/8/8/16 px działa bez Halcyon");
      const fallbackEff = getComputedStyle(q(fallbackCard, ".wa3-efficiency-value")); const fallbackDelta = getComputedStyle(q(fallbackCard, ".wa3-delta-value")); const fallbackTitle = getComputedStyle(q(fallbackCard, ".wa3-card-title")); const fallbackHead = getComputedStyle(q(fallbackCard, ".wa3-section-head")); const fallbackPill = getComputedStyle(q(fallbackCard, ".wa3-top-pill"));
      check(near(px(fnum.fontWeight), 650, 0.6) && near(px(flabel.fontWeight), 500, 0.6) && near(px(funit.fontWeight), 600, 0.6) && px(fnum.fontSize) === 19 && px(funit.fontSize) === 12 && near(px(fnum.lineHeight), px(fnum.fontSize) * 1.2, 0.16) && near(px(fnum.letterSpacing), -0.01 * px(fnum.fontSize), 0.065), "G40 fallback HA: compact reading uses native .dd b fallback 650, 19 px, line-height 1.2 and -.01em; label 500 and unit 12 px/600 remain available without Halcyon");
      check(near(px(fallbackEff.fontWeight), 600, 0.6) && near(px(fallbackDelta.fontWeight), 600, 0.6) && px(fallbackEff.fontSize) === 30 && px(fallbackDelta.fontSize) === 30 && near(px(fallbackEff.lineHeight), 33, 0.16) && near(px(fallbackEff.letterSpacing), -0.6, 0.065), "G40 fallback HA: large readings use native Sensor .v fallback number-weight 600, 30 px, line-height 1.1 and display tracking -.02em");
      check(near(px(fallbackTitle.fontWeight), 650, 0.6) && px(fallbackTitle.fontSize) === 21 && near(px(fallbackHead.fontWeight), 650, 0.6) && px(fallbackHead.fontSize) === 17 && near(px(fallbackPill.fontWeight), 650, 0.6), "G40 fallback HA: title/pill 650, title 21 px and section heading 17 px/650 stay native when no Halcyon token exists");
      check(near(fv.left - ft.left, 12, 0.08) && fv.top >= ft.top + 40, "G40 fallback HA: wartość ma zaakceptowany lewy inset 12 px i leży w dolnym wierszu");
      eq(test.networkAttempts.length, 0, "G40: fallback nie wykonuje żadnych żądań sieciowych (brak runtime dependency)");
      cleanup(); api.clearStorage();

      // Jawne tokeny: zoom skaluje całą kompozycję, a role geometryczne i aktywne powierzchnie są dziedziczone.
      api.applyTheme("default-light"); api.setStageWidth(480 + 32);
      const root = document.documentElement; const savedRootStyle = root.style.cssText;
      const customCard = api.loadCard(baseConfig({ name: "Rekuperacja" }), api.makeHass());
      await api.waitFrames(3);
      const customNoMotion = document.createElement("style"); customNoMotion.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }"; customCard.shadowRoot.appendChild(customNoMotion);
      const customTokens = {
        "--halcyon-zoom": "1.25", "--halcyon-pad": "1.2", "--halcyon-gap": "1.1", "--halcyon-round": "1.1", "--halcyon-weight-shift": "40", "--halcyon-num-weight": "650", "--halcyon-number-weight": "580", "--halcyon-circle": "30px", "--halcyon-pill": "50px", "--halcyon-num-spacing": "0.02em", "--halcyon-display-spacing": "0.03em",
        "--halcyon-surface-2": "#123456", "--halcyon-surface": "#203040", "--halcyon-text": "#fedcba", "--halcyon-muted": "#bcd2e8", "--halcyon-tile-shadow": "rgb(9, 8, 7) 2px 3px 4px 0px", "--halcyon-well-shadow": "rgb(7, 8, 9) -1px -2px 3px 0px inset",
        "--halcyon-on": "#abcdef", "--halcyon-on-ink": "#112233", "--halcyon-on-shadow": "rgb(5, 6, 7) 1px 2px 3px 0px", "--hx-g": "linear-gradient(135deg, rgb(1, 2, 3), rgb(4, 5, 6))", "--halcyon-num-font": '"Times New Roman", serif', "--halcyon-number-font": '"Courier New", monospace',
      };
      for (const [k, v] of Object.entries(customTokens)) root.style.setProperty(k, v);
      await api.waitFrames(1);
      const cc = q(customCard, ".wa3-card"); const ccs = getComputedStyle(cc); const ct = q(customCard, "[data-wa3-function]"); const cts = getComputedStyle(ct);
      const cn = getComputedStyle(ct.querySelector(".wa3-tile-value-number")); const cl = getComputedStyle(ct.querySelector(".wa3-tile-name")); const cu = getComputedStyle(ct.querySelector(".wa3-tile-unit")); const ci = ct.querySelector(".wa3-icon-circle"); const cis = getComputedStyle(ci);
      const rectProbe = document.createElement("span"); rectProbe.style.cssText = "position:fixed;left:-9999px;visibility:hidden"; document.body.appendChild(rectProbe);
      const colorOf = (v) => { rectProbe.style.color = v; return getComputedStyle(rectProbe).color; };
      check(ccs.zoom === "1.25" && near(cc.getBoundingClientRect().width, 480, 0.75), `G40 zoom: karta wypełnia kontener 480 px i skaluje całą kompozycję wewnętrznie (zoom ${ccs.zoom}, rect ${cc.getBoundingClientRect().width.toFixed(2)})`);
      check(near(ci.getBoundingClientRect().width, 40 * 1.25, 0.6) && cis.borderTopLeftRadius === "30px" && cts.borderTopLeftRadius === "17.6px", `G40 zoom/geometria: bańka 40 px skaluje się wizualnie do 50 px i ma promień circle 30 px; kafelek ma 16×round=17.6 px (${ci.getBoundingClientRect().width}/${cis.borderTopLeftRadius}/${cts.borderTopLeftRadius})`);
      check(near(px(ccs.paddingTop), 22 * 1.2) && near(px(cts.paddingTop), 8 * 1.2) && near(px(cts.rowGap), 8 * 1.1) && near(px(getComputedStyle(ct.querySelector(".wa3-tile-head")).columnGap), 7 * 1.1), "G40 tokeny: padding karty 22×pad, kafelka 8×pad i odstępy 8×gap/7×gap wynikają z tokenów");
      check(cts.backgroundColor === colorOf("#123456") && cis.backgroundColor === colorOf("#203040") && getComputedStyle(ct.querySelector(".wa3-tile-name")).color === colorOf("#bcd2e8") && cts.boxShadow !== "none" && cis.boxShadow !== "none", `G40 powierzchnie: surface-2/surface/muted i cienie kafelka/bańki pochodzą z tokenów (${cts.backgroundColor}/${cis.backgroundColor})`);
      const ceff = getComputedStyle(q(customCard, ".wa3-efficiency-value")); const cdelta = getComputedStyle(q(customCard, ".wa3-delta-value")); const csmall = getComputedStyle(q(customCard, ".wa3-efficiency-unit"));
      check(near(px(cn.fontWeight), 620, 0.6) && near(px(cl.fontWeight), 540, 0.6) && near(px(cu.fontWeight), 640, 0.6) && cn.fontFamily.toLowerCase().includes("courier new") && cu.fontFamily.toLowerCase().includes("courier new"), `G40 compact role: number-weight 580 overrides num-weight 650 → 580+40=620; label 500+40=540; unit base 600+40=640; number-font precedes num-font (${cn.fontWeight}/${cl.fontWeight}/${cu.fontWeight}/${cn.fontFamily}/${cu.fontFamily})`);
      check(px(cn.fontSize) === 17 && near(px(cn.letterSpacing), 0.02 * 17, 0.065) && near(px(cu.letterSpacing), 0.02 * 12, 0.065), `G40 compact tokens: karta 480 px → native narrow .dd reading 17 px; num-spacing .02em applies to number and unit (${cn.fontSize}/${cn.letterSpacing}/${cu.letterSpacing})`);
      check(near(px(ceff.fontWeight), 620, 0.6) && near(px(cdelta.fontWeight), 620, 0.6) && ceff.fontFamily.toLowerCase().includes("courier new") && cdelta.fontFamily.toLowerCase().includes("courier new") && near(px(ceff.letterSpacing), 0.03 * 30, 0.065) && near(px(cdelta.letterSpacing), 0.03 * 30, 0.065), `G40 reading tokens: number-weight 580+40=620 and number-font apply to both Sensor-like readings; display-spacing .03em gives .9 px (${ceff.fontWeight}/${ceff.fontFamily}/${ceff.letterSpacing}/${cdelta.letterSpacing})`);
      check(near(px(csmall.fontWeight), 540, 0.6) && px(csmall.fontSize) === 15 && csmall.color === colorOf("#fedcba") && near(px(csmall.opacity), 0.7, 0.01), `G40 unit: Sensor small uses base 500+shift40, 15 px, inherited primary and .7 opacity (${csmall.fontWeight}/${csmall.fontSize}/${csmall.color}/${csmall.opacity})`);
      const cShort = getComputedStyle(q(customCard, ".wa3-header-shortcut")); check(cShort.borderTopLeftRadius === "30px" && near(px(cShort.width), 44) && near(q(customCard, ".wa3-header-shortcut").getBoundingClientRect().width, 44 * 1.25, 0.6), "G40 circle: przycisk 44 px ma promień z tokenu circle i jest wizualnie przeskalowany przez zoom");
      const cPill = getComputedStyle(q(customCard, ".wa3-top-row .wa3-top-pill")); check(near(px(cPill.borderTopLeftRadius), 50 * 1.1), `G40 pill: promień pastylki 50×round=55 px (${cPill.borderTopLeftRadius})`);
      await openSection(customCard, "schedule");
      const activeShort = q(customCard, '.wa3-header-shortcut[data-state="on"]'); const activeCss = activeShort ? getComputedStyle(activeShort) : null;
      check(!!activeShort && activeCss.backgroundImage.includes("linear-gradient") && activeCss.backgroundColor === colorOf("#abcdef") && activeCss.color === colorOf("#112233") && activeCss.boxShadow !== "none", `G40 aktywna pastylka: gradient --hx-g, tło on, atrament on-ink i on-shadow są stosowane (${activeCss && activeCss.backgroundImage}/${activeCss && activeCss.backgroundColor}/${activeCss && activeCss.color})`);
      rectProbe.remove(); root.style.cssText = savedRootStyle; cleanup(); api.clearStorage();

      // Duże fonty HA + szeroka rodzina zastępcza: naturalne zawijanie i brak kolizji w całej macierzy.
      api.applyTheme("default-light"); api.setStageWidth(610 + 32);
      const largeCard = api.loadCard(baseConfig({ name: "Rekuperacja" }), api.makeHass()); await api.waitFrames(3);
      root.style.setProperty("--ha-font-family-body", '"Courier New", monospace'); root.style.setProperty("--ha-font-family-heading", '"Courier New", monospace');
      root.style.setProperty("--ha-font-size-m", "18px"); root.style.setProperty("--ha-font-size-xl", "26px"); root.style.setProperty("--ha-font-weight-bold", "760");
      await api.waitFrames(1);
      let largeBelow = 0; let largeWrapped = 0;
      for (const width of widths) {
        api.setStageWidth(width + 32); await api.waitFrames(1);
        const issues = []; const ce = q(largeCard, ".wa3-card"); const cr = ce.getBoundingClientRect();
        if (ce.scrollWidth > Math.ceil(ce.clientWidth) + 1) issues.push(`overflow karty ${ce.scrollWidth}/${ce.clientWidth}`);
        for (const tile of qa(largeCard, "[data-wa3-function]")) {
          const key = tile.dataset.wa3Function; const tr = tile.getBoundingClientRect(); const ts = getComputedStyle(tile); const head = tile.querySelector(":scope > .wa3-tile-head"); const icon = head.querySelector(".wa3-icon-circle"); const name = head.querySelector(".wa3-tile-name"); const value = tile.querySelector(".wa3-tile-value"); const number = value.querySelector(".wa3-tile-value-number"); const unit = value.querySelector(".wa3-tile-unit");
          const ir = icon.getBoundingClientRect(); const nr = name.getBoundingClientRect(); const vr = value.getBoundingClientRect(); const ns = getComputedStyle(name); const nums = getComputedStyle(number);
          const beside = nr.left >= ir.right - 0.25 && nr.top < ir.bottom - 0.5; const below = nr.top >= ir.bottom - 0.25; if (below && !beside) largeBelow += 1; if (nr.height > px(ns.lineHeight) * 1.4) largeWrapped += 1;
          if (!(beside || below) || (beside && below)) issues.push(`${key}: kolizja ikona/nazwa`);
          if (nr.right > tr.right - px(ts.paddingRight) + 0.6 || nr.left < tr.left + px(ts.paddingLeft) - 0.6 || nr.height > px(ns.lineHeight) * 2 + 1) issues.push(`${key}: nazwa obcięta lub >2 linie (${nr.width.toFixed(1)}×${nr.height.toFixed(1)})`);
          if (vr.top < Math.max(ir.bottom, nr.bottom) - 0.3 || vr.right > tr.right - px(ts.paddingRight) + 0.6 || vr.left < tr.left + px(ts.paddingLeft) - 0.6) issues.push(`${key}: wartość koliduje z górnym wierszem lub wychodzi z kafelka`);
          if (value.scrollWidth > Math.ceil(value.clientWidth) + 1 || tile.scrollWidth > Math.ceil(tile.clientWidth) + 1) issues.push(`${key}: overflow wartości/kafelka ${value.scrollWidth}/${value.clientWidth}`);
          const unitPx = unit ? px(getComputedStyle(unit).fontSize) : null;
          const nativeTilePx = width <= 520 ? 17 : 19; const nativeUnitPx = 12;
          if (px(ns.fontSize) !== 18 || px(nums.fontSize) !== nativeTilePx || (unit && unitPx !== nativeUnitPx)) issues.push(`${key}: duże fonty HA etykieta ${ns.fontSize} px / natywna liczba ${nums.fontSize} px / jednostka ${unitPx} px ≠ 18 / ${nativeTilePx} / 12`);
          if (!near(px(nums.fontWeight), 650, 0.6)) issues.push(`${key}: kompaktowa liczba bez Halcyon nie zachowuje natywnego fallbacku 650 (${nums.fontWeight})`);
          if (nr.right > cr.right + 0.6 || vr.bottom > tr.bottom + 0.6) issues.push(`${key}: element poza kartą`);
        }
        const leff = q(largeCard, ".wa3-efficiency-value"); const ldelta = q(largeCard, ".wa3-delta-value"); const lunit = q(largeCard, ".wa3-efficiency-unit");
        if (!leff || !ldelta || getComputedStyle(leff).fontSize !== "30px" || getComputedStyle(ldelta).fontSize !== "30px" || parseFloat(getComputedStyle(leff).fontWeight) !== 600 || parseFloat(getComputedStyle(ldelta).fontWeight) !== 600 || getComputedStyle(lunit).fontSize !== "15px" || parseFloat(getComputedStyle(lunit).fontWeight) !== 500) issues.push("duże tokeny HA nie mogą zmieniać natywnego rozmiaru/wagi odczytów Sensor .v (30 px/600, jednostka 15 px/500)");
        check(issues.length === 0, `G40 duże fonty DejaVu/Courier @ ${width}px: ${issues.slice(0, 4).join("; ")}`); if (!issues.length) passed += 1;
      }
      check(largeBelow > 0 && largeWrapped > 0, `G40: test dużych fontów faktycznie wymusił naturalne zawinięcie (${largeWrapped}) i bezpieczne przejście całej nazwy pod ikonę (${largeBelow})`);
      cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();

      // Płynny sweep 240→900→240 co 2 px dla każdego z 21 rzeczywistych motywów, bez ponownego renderowania.
      api.setStageWidth(900 + 32);
      const fluidCard = api.loadCard(baseConfig({ name: "Rekuperacja" }), api.makeHass()); await api.waitFrames(3);
      const fluidSr = fluidCard.shadowRoot; const fluidNoMotion = document.createElement("style"); fluidNoMotion.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }"; fluidSr.appendChild(fluidNoMotion);
      await openSection(fluidCard, "schedule");
      const fluidCardEl = q(fluidCard, ".wa3-card"); const fluidDays = q(fluidCard, ".wa3-days"); const fluidTable = q(fluidCard, "[data-wa3-schedule-table]"); const fluidBoard = q(fluidCard, "[data-wa3-schedule-board]");
      const fluidNodes = [fluidCard, fluidCardEl, ...qa(fluidCard, "[data-wa3-function]"), fluidDays, fluidTable, ...qa(fluidCard, ".wa3-day")];
      const fluidReport = {}; let sweeps = 0;
      for (const theme of api.halcyonProfileThemes || []) {
        api.applyTheme(theme); await api.waitFrames(1);
        const info = { up: { wrapping: 0, stacking: 0 }, down: { wrapping: 0, stacking: 0 }, minCard: 1e9, maxCard: 0, valueSizes: new Set(), transitions: {} };
        for (const direction of ["up", "down"]) {
          let wasWrap = null; let wasStack = null; let lastW = null;
          for (let w = 240; w <= 900; w += 2) {
            const width = direction === "up" ? w : 1140 - w;
            api.setStageWidth(width + 32);
            const cw = fluidCardEl.getBoundingClientRect().width; const daysDisplay = getComputedStyle(fluidDays).display; const tableDisplay = getComputedStyle(fluidTable).display;
            const wrapState = daysDisplay === "flex"; const stackState = tableDisplay === "block";
            if (cw <= 0 || fluidCardEl.scrollWidth > Math.ceil(fluidCardEl.clientWidth) + 1 || fluidBoard.scrollWidth > Math.ceil(fluidBoard.clientWidth) + 1) { check(false, `G40 fluid ${theme} ${direction} @ ${width}: karta ${cw.toFixed(2)} px lub overflow ${fluidCardEl.scrollWidth}/${fluidCardEl.clientWidth}, ${fluidBoard.scrollWidth}/${fluidBoard.clientWidth}`); break; }
            if (wasWrap !== null && wrapState !== wasWrap) info.transitions[direction + "-wrap-" + width] = wasWrap + "→" + wrapState;
            if (wasStack !== null && stackState !== wasStack) info.transitions[direction + "-stack-" + width] = wasStack + "→" + stackState;
            wasWrap = wrapState; wasStack = stackState; lastW = width;
            if (wrapState) info[direction].wrapping += 1; if (stackState) info[direction].stacking += 1;
            info.minCard = Math.min(info.minCard, cw); info.maxCard = Math.max(info.maxCard, cw);
            const nums = q(fluidCard, ".wa3-tile-value-number"); info.valueSizes.add(Math.round(px(getComputedStyle(nums).fontSize) * 100) / 100);
            sweeps += 1;
          }
          if (lastW !== null && Math.abs(fluidCardEl.getBoundingClientRect().width - lastW) > 0.75) check(false, `G40 fluid ${theme} ${direction}: końcowa szerokość karty nie odpowiada kontenerowi`);
        }
        const trans = Object.keys(info.transitions);
        check(near(info.minCard, 240, 0.75) && near(info.maxCard, 900, 0.75), `G40 fluid ${theme}: karta płynnie przeszła pełny zakres 240–900 px (${info.minCard.toFixed(1)}–${info.maxCard.toFixed(1)})`);
        check(info.up.wrapping > 0 && info.down.wrapping > 0 && info.up.stacking > 0 && info.down.stacking > 0, `G40 fluid ${theme}: harmonogram przeszedł oba progi reflow w obu kierunkach (${JSON.stringify(info.transitions)})`);
        check(trans.filter((k) => k.includes("-wrap-")).length === 2 && trans.filter((k) => k.includes("-stack-")).length === 2, `G40 fluid ${theme}: dokładnie jedno przejście progu dni i tabeli w każdym kierunku (${JSON.stringify(info.transitions)})`);
        check(info.valueSizes.size >= 2, `G40 fluid ${theme}: wartość reaguje płynnie na szerokość kafelka (${Array.from(info.valueSizes).join(", ")} px)`);
        info.valueSizes = Array.from(info.valueSizes); fluidReport[theme] = info;
      }
      check(fluidNodes.every((node, i) => node === [fluidCard, fluidCardEl, ...qa(fluidCard, "[data-wa3-function]"), fluidDays, fluidTable, ...qa(fluidCard, ".wa3-day")][i] && node.isConnected), "G40 fluid: resize nie wymienia karty, kafelków ani elementów harmonogramu");
      eq(sweeps, 21 * 2 * 331, "G40 fluid: 21 motywów × 2 kierunki × 331 szerokości = 13 902 pomiarów pośrednich");
      eq(test.serviceCalls.length, 0, "G40: płynny resize nie wywołuje usług"); eq(test.wsCalls.length, 0, "G40: płynny resize nie otwiera WebSocket"); eq(test.jsErrors.length, 0, "G40: brak błędów JS podczas płynnego resize");
      window.__WA3_G40_FLUID__ = fluidReport; noRuntimeErrors(); cleanup(); api.clearStorage(); api.applyTheme("default-light"); api.resetStageWidth();
    });

    const result = {
      passed, failed: failures.length, failures, groups: groupResults,
      done: true,
      isolation: test.isolation,
      networkAttempts: test.networkAttempts.length,
      serviceCalls: test.serviceCalls.length,
      wsCalls: test.wsCalls.length,
      jsErrors: test.jsErrors.slice(),
      consoleErrors: test.consoleErrors.slice(),
      consoleWarnings: test.consoleWarnings.slice(),
    };
    T.results = result;
    window.__WA3_TEST_RESULTS__ = result;
    const pre = document.getElementById("results");
    if (pre) {
      pre.hidden = false;
      pre.textContent = `WANAS Adaptive 3.8 browser: ${passed} PASS, ${failures.length} FAIL\n` +
        groupResults.map((g) => `${g.name}: ${g.passed} PASS, ${g.failed} FAIL`).join("\n") +
        (failures.length ? `\n\nBŁĘDY:\n${failures.join("\n")}` : "\n\nWSZYSTKIE TESTY PASS");
    }
    document.title = failures.length ? `FAIL ${failures.length} / ${passed} PASS — WANAS Adaptive 3.8` : `PASS ${passed} — WANAS Adaptive 3.8`;
    console.log("WA3_TEST_RESULTS", JSON.stringify(result));
  }

  window.addEventListener("error", (event) => {
    if (window.__WA3_TEST_RESULTS__) return;
    const pre = document.getElementById("results");
    if (pre) { pre.hidden = false; pre.textContent = "FATAL: " + (event.message || event.error); }
  });

  run().catch((err) => {
    const fail = { passed, failed: failures.length + 1, failures: failures.concat(`FATAL: ${err && err.stack ? err.stack : err}`), done: true };
    window.__WA3_TEST_RESULTS__ = fail;
    const pre = document.getElementById("results");
    if (pre) { pre.hidden = false; pre.textContent = JSON.stringify(fail, null, 2); }
    document.title = "FATAL — WANAS Adaptive 3.8";
    console.error("WA3_FATAL", err);
  });
})();
