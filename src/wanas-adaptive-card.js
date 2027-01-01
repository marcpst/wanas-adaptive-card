/* WANAS Adaptive Card 3.8.22
 * Independent Lovelace card for WANAS 355V XF, built from scratch for Home Assistant 2026.12.2.
 * Theme tokens only, native HA components with HTML fallbacks, mock-only tests.
 * No imports, no network, no direct Modbus, no automatic device writes.
 * License: MIT (see LICENSE). Credits: see README.md and THIRD_PARTY_NOTICES.md.
 */
(function () {
  "use strict";

  const VERSION = "3.8.22";
  const SCHEMA_VERSION = 4;
  const CARD_TYPE = "wanas-adaptive-v3-card";
  const EDITOR_TYPE = "wanas-adaptive-v3-card-editor";
  const DOMAIN = "wanas";
  const DAY_END = 1440;
  const SCHEDULE_STEP = 15;
  const ZONE_IDS = Object.freeze([1, 2, 3, 4, 5]);
  const ALL_DAY_KEYS = Object.freeze([0, 1, 2, 3, 4, 5, 6]);
  const DAY_DEFS = Object.freeze([
    { key: 1, short: "Pn", label: "Poniedziałek" },
    { key: 2, short: "Wt", label: "Wtorek" },
    { key: 3, short: "Śr", label: "Środa" },
    { key: 4, short: "Cz", label: "Czwartek" },
    { key: 5, short: "Pt", label: "Piątek" },
    { key: 6, short: "So", label: "Sobota" },
    { key: 0, short: "Nd", label: "Niedziela" },
  ]);
  const DAY_LABEL_BY_KEY = Object.freeze(Object.fromEntries(DAY_DEFS.map((d) => [d.key, d.label])));
  const SPEED_LABELS = Object.freeze({ 0: "Postój", 1: "Pusty dom", 2: "Praca", 3: "Wietrzenie" });
  const TILE_FORMATS = Object.freeze(["auto", "number", "integer", "decimal1", "decimal2", "text", "boolean", "speed"]);
  const TILE_VARIANTS = Object.freeze(["default", "outlined", "elevated", "flat"]);
  const TILE_TOKENS = Object.freeze(["primary", "accent", "success", "warning", "error", "info"]);
  const TELEMETRY_HISTORY_HOURS = 24;
  const TELEMETRY_HISTORY_REFRESH_MS = 5 * 60 * 1000;
  const HEAT_RECOVERY_MIN_DELTA_K = 3;
  const HEAT_RECOVERY_TEMP_KEYS = Object.freeze(["outdoor_temp", "extract_temp", "supply_temp"]);
  const EFFICIENCY_GAUGE_TICKS = 24;
  const EFFICIENCY_GAUGE_START_DEG = 135;
  const EFFICIENCY_GAUGE_SWEEP_DEG = 270;
  const HEAT_RECOVERY_GATE_KEYS = Object.freeze(["summer_bypass", "heater", "primary_heater", "cooler", "frost_protection", "ghe", "humidifier"]);
  const ACTIVE_FUNCTION_SETTING_KEYS = Object.freeze(["heater_mode", "cooler_mode", "vacation_mode", "fireplace_mode", "party_mode"]);
  const TILE_TOKEN_VARS = Object.freeze({
    primary: "--primary-color",
    accent: "--accent-color",
    success: "--success-color",
    warning: "--warning-color",
    error: "--error-color",
    info: "--info-color",
  });
  const DOMAIN_GROUPS = Object.freeze({
    monitoring: "Monitoring",
    extra: "Czujniki dodatkowe",
    schedule: "Harmonogram i zegar",
    status: "Statusy i błędy",
    switches: "Sterowanie — przełączniki",
    numbers: "Sterowanie — wartości nastaw",
  });

  function isObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
  function clone(value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function esc(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function parseInteger(value) {
    if (typeof value === "number") return Number.isInteger(value) ? value : null;
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) return Number(value.trim());
    return null;
  }
  function parseNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string" && value.trim() !== "") {
      const n = Number(value.trim().replace(",", "."));
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }
  function snakeToTitle(text) {
    return String(text || "").replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  }

  // ---------------------------------------------------------------------------
  // Entity registry metadata (all 69 WANAS integration registry keys)
  // ---------------------------------------------------------------------------
  const SETTING_TILE_LABELS = Object.freeze({
    ghe_mode: "GWC",
    summer_bypass_mode: "Bypass letni",
    humidifier_mode: "Nawilżacz",
    zone_damper_mode: "Przepustnica strefowa",
    heater_mode: "Nagrzewnica",
    cooler_mode: "Chłodzenie",
    vacation_mode: "Urlop",
    fireplace_mode: "Kominek",
    party_mode: "Impreza",
    speed1_airflow: "Bieg 1",
    speed2_airflow: "Bieg 2",
    speed3_airflow: "Bieg 3",
    manual_fan_speed: "Ręczny bieg wentylatora",
    manual_comfort_temp: "Ręczna temperatura komfortu",
  });
  const HEADER_SHORTCUTS = Object.freeze([
    Object.freeze({ key: "cooler_mode", fallbackIcon: "mdi:snowflake" }),
    Object.freeze({ key: "fireplace_mode", fallbackIcon: "mdi:fireplace" }),
  ]);
  const HEADER_NAV_PILLS = Object.freeze([
    Object.freeze({ section: "schedule", label: "Harmonogram", icon: "mdi:calendar-month" }),
    Object.freeze({ section: "settings", label: "Ustawienia", icon: "mdi:cog-outline" }),
  ]);
  const ENTITY_META = Object.freeze({
    supply_airflow: { label: "Przepływ nawiewu", group: "monitoring" },
    extract_airflow: { label: "Przepływ wywiewu", group: "monitoring" },
    supply_fan_speed: { label: "Bieg nawiewu", group: "monitoring" },
    extract_fan_speed: { label: "Bieg wywiewu", group: "monitoring" },
    outdoor_temp: { label: "Temperatura zewnętrzna", group: "monitoring" },
    exhaust_temp: { label: "Temperatura wyrzutu", group: "monitoring" },
    supply_temp: { label: "Temperatura nawiewu", group: "monitoring" },
    extract_temp: { label: "Temperatura wywiewu", group: "monitoring" },
    extra_temp: { label: "Dodatkowa temperatura", group: "monitoring" },
    filter_wear_status: { label: "Zużycie filtra", group: "monitoring" },
    // Opcjonalne czujniki dodatkowe: sekcja extraGroups ukrywa je bez wartości,
    // a brak sprzętu nie może być raportowany jako awaria wymaganej encji.
    extsen_th_humidity_livingroom: { label: "Wilgotność salonu", group: "extra", optional: true, legacyKey: "ext_humidity_livingroom" },
    extsen_th_humidity_bathroom1: { label: "Wilgotność łazienki 1", group: "extra", optional: true, legacyKey: "ext_humidity_bathroom1" },
    extsen_th_humidity_bathroom2: { label: "Wilgotność łazienki 2", group: "extra", optional: true, legacyKey: "ext_humidity_bathroom2" },
    extsen_co2th_co2_dayzone: { label: "CO₂ strefa dzienna", group: "extra", optional: true, legacyKey: "ext_co2_dayzone" },
    extsen_co2th_co2_nightzone: { label: "CO₂ strefa nocna", group: "extra", optional: true, legacyKey: "ext_co2_nightzone" },
    extsen_co2th_humidity_dayzone: { label: "Wilgotność strefy dziennej", group: "extra", optional: true, legacyKey: "ext_humidity_dayzone" },
    extsen_co2th_humidity_nightzone: { label: "Wilgotność strefy nocnej", group: "extra", optional: true, legacyKey: "ext_humidity_nightzone" },
    extsen_th_temp_livingroom: { label: "Temperatura salonu", group: "extra", optional: true, legacyKey: "ext_temp_livingroom" },
    extsen_th_temp_bathroom1: { label: "Temperatura łazienki 1", group: "extra", optional: true, legacyKey: "ext_temp_bathroom1" },
    extsen_th_temp_bathroom2: { label: "Temperatura łazienki 2", group: "extra", optional: true, legacyKey: "ext_temp_bathroom2" },
    extsen_co2th_temp_dayzone: { label: "Temperatura strefy dziennej", group: "extra", optional: true, legacyKey: "ext_temp_dayzone" },
    extsen_co2th_temp_nightzone: { label: "Temperatura strefy nocnej", group: "extra", optional: true, legacyKey: "ext_temp_nightzone" },
    weekly_schedule: { label: "Harmonogram tygodniowy", group: "schedule" },
    weekly_schedule_day: { label: "Dzień tygodnia", group: "schedule" },
    ghe_mode: { label: "Funkcja GWC", group: "switches" },
    summer_bypass_mode: { label: "Funkcja bypassu letniego", group: "switches" },
    humidifier_mode: { label: "Funkcja nawilżacza", group: "switches" },
    zone_damper_mode: { label: "Funkcja przepustnicy strefowej", group: "switches" },
    heater_mode: { label: "Funkcja nagrzewnicy", group: "numbers" },
    cooler_mode: { label: "Funkcja chłodzenia", group: "numbers" },
    vacation_mode: { label: "Funkcja urlop", group: "numbers" },
    fireplace_mode: { label: "Funkcja kominek", group: "numbers" },
    party_mode: { label: "Funkcja impreza", group: "numbers" },
    speed1_airflow: { label: "Przepływ biegu 1", group: "numbers" },
    speed2_airflow: { label: "Przepływ biegu 2", group: "numbers" },
    speed3_airflow: { label: "Przepływ biegu 3", group: "numbers" },
    manual_fan_speed: { label: "Ręczny bieg wentylatora", group: "numbers" },
    manual_comfort_temp: { label: "Ręczna temperatura komfortu", group: "numbers" },
    ghe: { label: "GWC", group: "status" },
    summer_bypass: { label: "Bypass letni", group: "status" },
    humidifier: { label: "Nawilżacz", group: "status" },
    heater: { label: "Nagrzewnica", group: "status" },
    cooler: { label: "Chłodzenie", group: "status" },
    vacation: { label: "Urlop", group: "status" },
    frost_protection: { label: "Antyzamarzanie", group: "status" },
    primary_heater: { label: "Nagrzewnica pierwotna", group: "status" },
    zone_damper: { label: "Przepustnica strefowa", group: "status" },
    connection_status: { label: "Status połączenia", group: "status" },
    extract_fan_error: { label: "Błąd wentylatora wywiewu", group: "status" },
    supply_fan_error: { label: "Błąd wentylatora nawiewu", group: "status" },
    outdoor_temp_sensor_error: { label: "Błąd czujnika temperatury zewnętrznej", group: "status" },
    extract_temp_sensor_error: { label: "Błąd czujnika temperatury wywiewu", group: "status" },
    supply_temp_sensor_error: { label: "Błąd czujnika temperatury nawiewu", group: "status" },
    exhaust_temp_sensor_error: { label: "Błąd czujnika temperatury wyrzutu", group: "status" },
    humidifier_temp_sensor_error: { label: "Błąd czujnika temperatury nawilżacza", group: "status" },
    extra_outdoor_temp_sensor_error: { label: "Błąd dodatkowego czujnika temperatury zewnętrznej", group: "status" },
    extra_supply_temp_sensor_error: { label: "Błąd dodatkowego czujnika temperatury nawiewu", group: "status" },
    extract_air_pressure_sensor_error: { label: "Błąd czujnika ciśnienia powietrza wywiewu", group: "status" },
    supply_air_pressure_sensor_error: { label: "Błąd czujnika ciśnienia powietrza nawiewu", group: "status" },
    humidifier_func_enabled: { label: "Funkcja nawilżacza aktywna", group: "status" },
    xf_func_enabled: { label: "Funkcja XF aktywna", group: "status" },
    ghe_func_enabled: { label: "Funkcja GWC aktywna", group: "status" },
    cooler_func_enabled: { label: "Funkcja chłodzenia aktywna", group: "status" },
    heater_func_enabled: { label: "Funkcja nagrzewnicy aktywna", group: "status" },
    zone_damper_func_enabled: { label: "Funkcja przepustnicy strefowej aktywna", group: "status" },
    extra_supply_temp_enabled: { label: "Dodatkowa temperatura nawiewu aktywna", group: "status" },
    extra_outdoor_temp_enabled: { label: "Dodatkowa temperatura zewnętrzna aktywna", group: "status" },
    device_date: { label: "Data urządzenia", group: "schedule" },
    device_time: { label: "Czas urządzenia", group: "schedule" },
  });

  const LEGACY_TO_KEY = Object.freeze({
    ext_humidity_livingroom: "extsen_th_humidity_livingroom",
    ext_humidity_bathroom1: "extsen_th_humidity_bathroom1",
    ext_humidity_bathroom2: "extsen_th_humidity_bathroom2",
    ext_co2_dayzone: "extsen_co2th_co2_dayzone",
    ext_co2_nightzone: "extsen_co2th_co2_nightzone",
    ext_humidity_dayzone: "extsen_co2th_humidity_dayzone",
    ext_humidity_nightzone: "extsen_co2th_humidity_nightzone",
    ext_temp_livingroom: "extsen_th_temp_livingroom",
    ext_temp_bathroom1: "extsen_th_temp_bathroom1",
    ext_temp_bathroom2: "extsen_th_temp_bathroom2",
    ext_temp_dayzone: "extsen_co2th_temp_dayzone",
    ext_temp_nightzone: "extsen_co2th_temp_nightzone",
  });
  const LEGACY_KEYS = Object.freeze(Object.keys(ENTITY_META).concat(Object.keys(LEGACY_TO_KEY)));

  const LEGACY_DEFAULT_TILE_DEFS = Object.freeze([
    { id: "tile_supply_fan_speed", entity_key: "supply_fan_speed", label: "Bieg nawiewu", icon: "mdi:fan", format: "speed", helper: "Rzeczywisty" },
    { id: "tile_extract_fan_speed", entity_key: "extract_fan_speed", label: "Bieg wywiewu", icon: "mdi:fan", format: "speed", helper: "Rzeczywisty" },
    { id: "tile_supply_airflow", entity_key: "supply_airflow", label: "Przepływ nawiewu", icon: "mdi:weather-windy", format: "auto", helper: "Odczyt centrali" },
    { id: "tile_extract_airflow", entity_key: "extract_airflow", label: "Przepływ wywiewu", icon: "mdi:weather-windy", format: "auto", helper: "Odczyt centrali" },
    { id: "tile_outdoor_temp", entity_key: "outdoor_temp", label: "Temperatura zewnętrzna", icon: "mdi:thermometer", format: "auto", helper: "" },
    { id: "tile_supply_temp", entity_key: "supply_temp", label: "Temperatura nawiewu", icon: "mdi:thermometer", format: "auto", helper: "" },
    { id: "tile_extract_temp", entity_key: "extract_temp", label: "Temperatura wywiewu", icon: "mdi:thermometer", format: "auto", helper: "" },
    { id: "tile_exhaust_temp", entity_key: "exhaust_temp", label: "Temperatura wyrzutu", icon: "mdi:thermometer", format: "auto", helper: "" },
    { id: "tile_extra_temp", entity_key: "extra_temp", label: "Dodatkowa temperatura", icon: "mdi:thermometer", format: "auto", helper: "" },
    { id: "tile_filter_wear_status", entity_key: "filter_wear_status", label: "Zużycie filtra", icon: "mdi:air-filter", format: "auto", helper: "" },
  ]);
  const LEGACY_DEFAULT_TILE_IDS = Object.freeze(new Set(LEGACY_DEFAULT_TILE_DEFS.map((t) => t.id)));

  const DIAGRAM_ITEM_DEFAULTS = Object.freeze({
    outdoor_temp: { x: 17.5, y: 17, size: 44, show: true, label_x: 0, label_y: 0 },
    extract_temp: { x: 17.5, y: 83, size: 44, show: true, label_x: 0, label_y: 0 },
    exhaust_temp: { x: 82.5, y: 17, size: 44, show: true, label_x: 0, label_y: 0 },
    supply_temp: { x: 82.5, y: 83, size: 44, show: true, label_x: 0, label_y: 0 },
    supply_fan: { x: 57, y: 64, size: 44, show: true, label_x: 0, label_y: 0 },
    extract_fan: { x: 57, y: 36, size: 44, show: true, label_x: 0, label_y: 0 },
    supply_speed: { x: 71.5, y: 59, size: 32, show: true, label_x: 0, label_y: 0 },
    extract_speed: { x: 71.5, y: 41, size: 32, show: true, label_x: 0, label_y: 0 },
    supply_flow: { x: 89, y: 59.5, size: 34, show: "auto", label_x: 0, label_y: 0 },
    extract_flow: { x: 89, y: 40.5, size: 34, show: "auto", label_x: 0, label_y: 0 },
    extra_supply_temp: { x: 50, y: 90, size: 32, show: "auto", label: false, label_x: 0, label_y: 0 },
    extra_outdoor_temp: { x: 50, y: 10, size: 32, show: "auto", label: false, label_x: 0, label_y: 0 },
  });
  const DIAGRAM_ITEM_IDS = Object.freeze(Object.keys(DIAGRAM_ITEM_DEFAULTS));
  const DIAGRAM_ITEM_LABELS = Object.freeze({
    outdoor_temp: "Temperatura zewnętrzna",
    extract_temp: "Temperatura wywiewu",
    exhaust_temp: "Temperatura wyrzutu",
    supply_temp: "Temperatura nawiewu",
    supply_fan: "Wentylator nawiewny",
    extract_fan: "Wentylator wywiewny",
    supply_speed: "Bieg nawiewu",
    extract_speed: "Bieg wywiewu",
    supply_flow: "Przepływ nawiewu",
    extract_flow: "Przepływ wywiewu",
    extra_supply_temp: "Dodatkowa temperatura nawiewu",
    extra_outdoor_temp: "Dodatkowa temperatura zewnętrzna",
  });
  const DIAGRAM_SCALED_ITEM_IDS = Object.freeze(new Set(["outdoor_temp", "extract_temp", "exhaust_temp", "supply_temp", "supply_speed", "extract_speed", "supply_flow", "extract_flow", "extra_supply_temp", "extra_outdoor_temp"]));
  function diagramItemScale(id, size) {
    if (!DIAGRAM_SCALED_ITEM_IDS.has(id)) return null;
    const base = DIAGRAM_ITEM_DEFAULTS[id]?.size;
    const value = Number(size);
    if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(value) || value <= 0) return null;
    return Math.round((value / base) * 10000) / 10000;
  }
  function diagramLabelOffset(value, scale) {
    const offset = Number(value) || 0;
    const s = Number(scale);
    if (!Number.isFinite(s) || s <= 0) return Math.round(offset * 10000) / 10000;
    return Math.round((offset / s) * 10000) / 10000;
  }
  // Zakresy ekranów z natywnego warunku Lovelace "screen" (HA Frontend 20261125.5):
  // mobile [0,768), tablet [768,1024), desktop [1024,1280), wide [1280,+inf).
  // Klucze są wyłącznie zgodnymi wstecz nazwami opcjonalnych nadpisań konfiguracji; domyślny układ karty jest płynny/intrinsic.
  const HA_SCREEN_BREAKPOINTS = Object.freeze({
    mobile: Object.freeze({ min: 0, max: 767, query: "(min-width: 0px) and (max-width: 767px)", label: "Mobile (0–767 px)" }),
    tablet: Object.freeze({ min: 768, max: 1023, query: "(min-width: 768px) and (max-width: 1023px)", label: "Tablet (768–1023 px)" }),
    desktop: Object.freeze({ min: 1024, max: 1279, query: "(min-width: 1024px) and (max-width: 1279px)", label: "Desktop (1024–1279 px)" }),
    wide: Object.freeze({ min: 1280, max: null, query: "(min-width: 1280px)", label: "Wide (≥1280 px)" }),
  });
  const DIAGRAM_BREAKPOINTS = Object.freeze(Object.keys(HA_SCREEN_BREAKPOINTS));
  const DIAGRAM_IMAGE_FITS = Object.freeze(["contain", "cover", "fill"]);
  // PNG guards remain structural safety limits (malformed/decompression-bomb dimensions), not file-size caps.
  const DIAGRAM_PNG_MAX_SIDE = 8192;
  const DIAGRAM_PNG_MAX_PIXELS = 16777216;
  const DIAGRAM_EMBED_PREFIXES = Object.freeze({ svg: "data:image/svg+xml;base64,", png: "data:image/png;base64," });
  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  const SVG_FORBIDDEN_TAGS = Object.freeze(["script", "foreignobject", "iframe", "object", "embed", "audio", "video", "canvas", "link", "meta", "base", "handler", "listener", "animate", "animatemotion", "animatetransform", "set", "discard", "feimage", "image"]);
  const FUNCTION_TILE_KEYS = Object.freeze(["filter_wear_status", "summer_bypass", "frost_protection", "primary_heater", "vacation", "ghe", "humidifier", "heater", "cooler", "zone_damper"]);
  const FUNCTION_TILE_LABELS = Object.freeze({
    filter_wear_status: "Zużycie filtra",
    summer_bypass: "Bypass letni",
    frost_protection: "Antyzamarzanie",
    primary_heater: "Nagrzewnica pierwotna",
    vacation: "Urlop",
    ghe: "GWC",
    humidifier: "Nawilżacz",
    heater: "Nagrzewnica",
    cooler: "Chłodzenie",
    zone_damper: "Przepustnica strefowa",
  });
  const FUNCTION_TILE_HELPERS = Object.freeze({
    filter_wear_status: "Pozostały czas wkładu filtra",
    summer_bypass: "Funkcja bypassu letniego",
    frost_protection: "Ochrona wymiennika przed zamarzaniem",
    primary_heater: "Nagrzewanie wstępne powietrza",
    vacation: "Tryb urlopowy",
    ghe: "Gruntowy wymiennik ciepła",
    humidifier: "Nawilżanie powietrza",
    heater: "Nagrzewnica wtórna",
    cooler: "Chłodzenie powietrza",
    zone_damper: "Przepustnica strefowa",
  });
  const FUNCTION_TILE_VARIANTS = Object.freeze(["default", "outlined", "flat", "accent"]);
  const FUNCTION_TILE_ICON_POSITIONS = Object.freeze(["top", "start", "end"]);
  const FUNCTION_TILE_CONTENT_ALIGNS = Object.freeze(["start", "center", "end"]);
  const FUNCTION_TILE_GRID_ALIGNS = Object.freeze(["stretch", "start", "center", "end"]);
  const LEGACY_FUNCTION_TILE_APPEARANCE = Object.freeze({
    height: "auto", min_height: 104, padding_x: 8, padding_y: 12, border_radius: null,
    icon_size: 22, icon_container_size: 40, icon_position: "top", label_size: 12.5,
    value_size: 12, helper_size: 11, content_align: "center",
  });
  const PREVIOUS_FUNCTION_TILE_APPEARANCE = Object.freeze({
    height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null,
    icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 14,
    value_size: 12, helper_size: 11, content_align: "start",
  });
  const PREVIOUS_FUNCTION_TILE_APPEARANCE_3811 = Object.freeze({
    height: "auto", min_height: 56, padding_x: 8, padding_y: 8, border_radius: null,
    icon_size: 18, icon_container_size: 40, icon_position: "start", label_size: 12,
    value_size: 16, helper_size: 11, content_align: "start",
  });

  function defaultDiagramAnimations() {
    return {
      enabled: true,
      supply_fan: { enabled: true, speed: 1 },
      extract_fan: { enabled: true, speed: 1 },
    };
  }

  function defaultDiagramConfig() {
    const elements = {};
    for (const id of DIAGRAM_ITEM_IDS) elements[id] = Object.assign({ label: true, label_x: 0, label_y: 0 }, DIAGRAM_ITEM_DEFAULTS[id]);
    return {
      image: { mode: "default", url: "", filename: "", width: "100%", max_height: 260, aspect_ratio: "3 / 2", fit: "contain" },
      elements,
      labels: { show: true },
      animations: defaultDiagramAnimations(),
      responsive: { mobile: {}, tablet: {}, desktop: {}, wide: {} },
    };
  }

  function defaultFunctionTileItem(key, index = 0) {
    return {
      visible: true,
      order: FUNCTION_TILE_KEYS.indexOf(key) >= 0 ? FUNCTION_TILE_KEYS.indexOf(key) + 1 : index + 1,
      icon: true,
      label: true,
      value: true,
      helper: false,
      helper_text: FUNCTION_TILE_HELPERS[key] || "",
      variant: "default",
    };
  }

  function defaultFunctionTilesConfig() {
    const items = {};
    FUNCTION_TILE_KEYS.forEach((key, index) => { items[key] = defaultFunctionTileItem(key, index); });
    return {
      layout: {
        columns: "auto",
        auto_fit: true,
        gap_x: 12,
        gap_y: 12,
        align: "stretch",
        min_width: 146,
        responsive: { mobile: {}, tablet: {}, desktop: {}, wide: {} },
      },
      appearance: {
        height: "auto",
        min_height: 56,
        padding_x: 8,
        padding_y: 8,
        border_radius: null,
        icon_size: 18,
        icon_container_size: 40,
        icon_position: "start",
        label_size: 14,
        value_size: 19,
        helper_size: 11,
        content_align: "start",
      },
      items,
    };
  }

  function normalizeDiagramCoord(value, fallback, label, warnings) {
    let n = NaN;
    if (typeof value === "number") n = value;
    else if (typeof value === "string" && /^\s*\d+(?:\.\d+)?\s*%?\s*$/.test(value)) n = Number(value.replace("%", "").trim());
    if (!Number.isFinite(n)) {
      if (value !== undefined) warnings.push(`${label}: oczekiwano liczby 0–100; użyto ${fallback}.`);
      return fallback;
    }
    if (n < 0 || n > 100) {
      warnings.push(`${label}: wartość ${n} poza zakresem 0–100; ograniczono.`);
      return clamp(n, 0, 100);
    }
    return Math.round(n * 100) / 100;
  }

  function normalizeDiagramSize(value, fallback, label, warnings) {
    const n = typeof value === "number" ? value : (typeof value === "string" && /^\s*\d+(?:\.\d+)?\s*(?:px)?\s*$/.test(value) ? Number(value.replace("px", "").trim()) : NaN);
    if (!Number.isFinite(n)) {
      if (value !== undefined) warnings.push(`${label}: oczekiwano liczby pikseli 24–96; użyto ${fallback}.`);
      return fallback;
    }
    if (n < 24 || n > 96) {
      warnings.push(`${label}: rozmiar ${n} poza zakresem 24–96 px; ograniczono.`);
      return clamp(Math.round(n), 24, 96);
    }
    return Math.round(n);
  }

  function normalizeDiagramWidth(value, warnings) {
    if (value === undefined) return "100%";
    if (typeof value === "number" && Number.isFinite(value)) {
      if (value < 20 || value > 100) warnings.push(`unit_diagram.image.width: wartość ${value} poza zakresem 20–100%; ograniczono.`);
      return `${clamp(value, 20, 100)}%`;
    }
    if (typeof value === "string") {
      const m = /^\s*(\d+(?:\.\d+)?)\s*(%|px)\s*$/.exec(value);
      if (m) {
        const n = Number(m[1]);
        if (m[2] === "%") {
          if (n < 20 || n > 100) warnings.push(`unit_diagram.image.width: wartość ${n}% poza zakresem 20–100%; ograniczono.`);
          return `${clamp(n, 20, 100)}%`;
        }
        if (n < 80 || n > 1600) warnings.push(`unit_diagram.image.width: wartość ${n}px poza zakresem 80–1600 px; ograniczono.`);
        return `${clamp(n, 80, 1600)}px`;
      }
    }
    warnings.push("unit_diagram.image.width: oczekiwano wartości % lub px; użyto 100%.");
    return "100%";
  }

  function normalizeDiagramMaxHeight(value, warnings) {
    if (value === undefined) return 260;
    const n = typeof value === "number" ? value : (typeof value === "string" && /^\s*\d+(?:\.\d+)?\s*(?:px)?\s*$/.test(value) ? Number(value.replace("px", "").trim()) : NaN);
    if (!Number.isFinite(n)) { warnings.push("unit_diagram.image.max_height: oczekiwano liczby px; użyto 260."); return 260; }
    if (n < 80 || n > 800) warnings.push(`unit_diagram.image.max_height: wartość ${n}px poza zakresem 80–800 px; ograniczono.`);
    return clamp(Math.round(n), 80, 800);
  }

  function normalizeDiagramAspect(value, fallback, warnings) {
    if (value === undefined) return fallback;
    if (typeof value === "string" && value.trim().toLowerCase() === "auto") return "auto";
    let w = NaN; let h = NaN;
    if (typeof value === "number" && Number.isFinite(value)) { w = value; h = 1; }
    else if (typeof value === "string") {
      const m = /^\s*(\d+(?:\.\d+)?)\s*(?:\/|:)\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
      if (m) { w = Number(m[1]); h = Number(m[2]); }
    }
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      warnings.push(`unit_diagram.image.aspect_ratio: oczekiwano "auto" lub proporcji np. "3 / 2"; użyto ${fallback}.`);
      return fallback;
    }
    const ratio = w / h;
    if (ratio < 0.4 || ratio > 4) {
      warnings.push("unit_diagram.image.aspect_ratio: proporcja poza zakresem 0.4–4; użyto domyślnej.");
      return fallback;
    }
    return `${w} / ${h}`;
  }

  function formatBytes(bytes) {
    const n = Math.max(0, Number(bytes) || 0);
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2).replace(".", ",")} MiB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1).replace(".", ",")} KiB`;
    return `${Math.round(n)} B`;
  }

  function sanitizeGraphicFilename(name, fallback = "grafika") {
    const base = String(name === undefined || name === null ? "" : name).split(/[\\/]/).pop() || "";
    const clean = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim().slice(0, 120);
    return clean || fallback;
  }

  function graphicExtension(name) {
    const m = /\.([A-Za-z0-9]+)$/.exec(String(name || ""));
    return m ? m[1].toLowerCase() : "";
  }

  function isByteArray(value) {
    return !!value && (value instanceof Uint8Array || Object.prototype.toString.call(value) === "[object Uint8Array]");
  }

  function bytesToBase64(bytes) {
    if (typeof btoa !== "function") throw new Error("Brak mechanizmu base64 w środowisku.");
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(binary);
  }

  function base64ToBytes(text) {
    if (typeof atob !== "function" || typeof text !== "string" || !text || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
    try {
      const binary = atob(text);
      const out = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
      return out;
    } catch (_err) {
      return null;
    }
  }

  let pngCrcTable = null;
  function pngCrc32(bytes, start, length) {
    if (!pngCrcTable) {
      pngCrcTable = new Uint32Array(256);
      for (let n = 0; n < 256; n += 1) {
        let c = n;
        for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        pngCrcTable[n] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = start; i < start + length; i += 1) crc = pngCrcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function readPngU32(bytes, offset) {
    return (((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0);
  }

  function validatePngBytes(bytes) {
    const pngPrefix = "Nieprawidłowy plik PNG:";
    if (!isByteArray(bytes) || bytes.length < 33) return { ok: false, error: `${pngPrefix} plik jest zbyt krótki lub uszkodzony.` };
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < signature.length; i += 1) if (bytes[i] !== signature[i]) return { ok: false, error: `${pngPrefix} brak poprawnej sygnatury PNG.` };
    let offset = 8;
    let width = 0;
    let height = 0;
    let sawIhdr = false;
    let sawIdat = false;
    let sawIend = false;
    while (offset < bytes.length) {
      if (bytes.length - offset < 12) return { ok: false, error: `${pngPrefix} ucięta struktura chunków.` };
      const length = readPngU32(bytes, offset);
      if (length > 0x7fffffff || length > bytes.length - offset - 12) return { ok: false, error: `${pngPrefix} chunk wykracza poza rozmiar pliku.` };
      const typeBytes = bytes.subarray(offset + 4, offset + 8);
      let type = "";
      for (let i = 0; i < 4; i += 1) {
        const c = typeBytes[i];
        if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122))) return { ok: false, error: `${pngPrefix} nieprawidłowy typ chunka.` };
        type += String.fromCharCode(c);
      }
      const crcStored = readPngU32(bytes, offset + 8 + length);
      const crcCalc = pngCrc32(bytes, offset + 4, 4 + length);
      if (crcStored !== crcCalc) return { ok: false, error: `${pngPrefix} błędna suma kontrolna CRC chunka ${type}.` };
      const dataStart = offset + 8;
      if (!sawIhdr) {
        if (type !== "IHDR" || length !== 13) return { ok: false, error: `${pngPrefix} pierwszy chunk musi być nagłówkiem IHDR.` };
        width = readPngU32(bytes, dataStart);
        height = readPngU32(bytes, dataStart + 4);
        const bitDepth = bytes[dataStart + 8];
        const colorType = bytes[dataStart + 9];
        const compression = bytes[dataStart + 10];
        const filter = bytes[dataStart + 11];
        const interlace = bytes[dataStart + 12];
        const allowedDepths = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
        if (!allowedDepths[colorType] || !allowedDepths[colorType].includes(bitDepth) || compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) {
          return { ok: false, error: `${pngPrefix} nieprawidłowe parametry nagłówka IHDR.` };
        }
        if (width < 1 || height < 1 || width > DIAGRAM_PNG_MAX_SIDE || height > DIAGRAM_PNG_MAX_SIDE || width * height > DIAGRAM_PNG_MAX_PIXELS) {
          return { ok: false, error: `${pngPrefix} wymiary ${width}×${height} px przekraczają dozwolony limit.` };
        }
        sawIhdr = true;
      } else if (type === "IHDR") {
        return { ok: false, error: `${pngPrefix} zduplikowany nagłówek IHDR.` };
      }
      if (type === "IDAT") sawIdat = true;
      offset += 12 + length;
      if (type === "IEND") {
        if (length !== 0) return { ok: false, error: `${pngPrefix} nieprawidłowy chunk IEND.` };
        sawIend = true;
        break;
      }
    }
    if (!sawIhdr || !sawIdat || !sawIend) return { ok: false, error: `${pngPrefix} brak wymaganych chunków IHDR, IDAT lub IEND.` };
    if (offset !== bytes.length) return { ok: false, error: `${pngPrefix} nieoczekiwane dane po chunku IEND.` };
    return { ok: true, mime: "image/png", width, height };
  }

  function validateSvgCss(css) {
    const text = String(css || "");
    if (/\\/.test(text)) return "niedozwolone sekwencje ucieczki w CSS";
    if (/@import|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|behavior\s*:|-moz-binding/i.test(text)) return "niedozwolone wyrażenie CSS";
    const rest = text.replace(/url\s*\(\s*(?:["']?#[A-Za-z_][\w:.-]*["']?)\s*\)/gi, "");
    if (/url\s*\(/i.test(rest)) return "odwołanie url() musi wskazywać lokalny fragment #id";
    return "";
  }

  function validateSvgAttributeValue(value, isStyle) {
    const text = String(value === undefined || value === null ? "" : value);
    if (isStyle) return validateSvgCss(text);
    if (/\\/.test(text)) return "niedozwolone sekwencje ucieczki";
    if (/javascript\s*:|vbscript\s*:|data\s*:|@import|expression\s*\(|behavior\s*:|-moz-binding/i.test(text)) return "niedozwolona wartość atrybutu";
    const rest = text.replace(/url\s*\(\s*(?:["']?#[A-Za-z_][\w:.-]*["']?)\s*\)/gi, "");
    if (/url\s*\(/i.test(rest)) return "odwołanie url() musi wskazywać lokalny fragment #id";
    return "";
  }

  function validateSvgBytes(bytes) {
    const svgPrefix = "Nieprawidłowy plik SVG:";
    if (typeof DOMParser === "undefined" || typeof TextDecoder === "undefined") return { ok: false, error: `${svgPrefix} walidacja XML SVG nie jest dostępna w tym środowisku.` };
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (_err) { return { ok: false, error: `${svgPrefix} plik nie jest poprawnie zakodowanym tekstem UTF-8.` }; }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    if (!text.trim()) return { ok: false, error: `${svgPrefix} plik jest pusty.` };
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) return { ok: false, error: `${svgPrefix} deklaracje DOCTYPE i ENTITY są niedozwolone.` };
    if (/<\?xml-stylesheet\b/i.test(text)) return { ok: false, error: `${svgPrefix} instrukcje xml-stylesheet są niedozwolone.` };
    let doc;
    try { doc = new DOMParser().parseFromString(text, "image/svg+xml"); } catch (_err) { return { ok: false, error: `${svgPrefix} nie można przetworzyć dokumentu XML.` }; }
    if (!doc || !doc.documentElement || doc.documentElement.localName.toLowerCase() === "parsererror" || doc.querySelector("parsererror")) return { ok: false, error: `${svgPrefix} nieprawidłowa struktura XML.` };
    for (const node of Array.from(doc.childNodes || [])) {
      if (node.nodeType === 7 && String(node.target || "").toLowerCase() !== "xml") return { ok: false, error: `${svgPrefix} instrukcje przetwarzania XML są niedozwolone.` };
      if (node.nodeType === 10) return { ok: false, error: `${svgPrefix} deklaracje typu dokumentu są niedozwolone.` };
    }
    const root = doc.documentElement;
    if (root.localName.toLowerCase() !== "svg" || root.namespaceURI !== SVG_NAMESPACE) return { ok: false, error: `${svgPrefix} elementem głównym musi być <svg> w przestrzeni nazw SVG.` };
    const elements = [root].concat(Array.from(root.querySelectorAll("*")));
    for (const el of elements) {
      const tag = el.localName.toLowerCase();
      if (el.namespaceURI !== SVG_NAMESPACE) return { ok: false, error: `${svgPrefix} element <${tag}> pochodzi spoza przestrzeni nazw SVG.` };
      if (SVG_FORBIDDEN_TAGS.includes(tag)) return { ok: false, error: `${svgPrefix} element <${tag}> jest niedozwolony w grafice centrali.` };
      if (tag === "style") {
        const cssError = validateSvgCss(el.textContent || "");
        if (cssError) return { ok: false, error: `${svgPrefix} styl <style>: ${cssError}.` };
      }
      for (const attr of Array.from(el.attributes || [])) {
        const name = String(attr.name || "").toLowerCase();
        const local = String(attr.localName || attr.name || "").toLowerCase();
        if (name === "xmlns" || name.startsWith("xmlns:")) continue;
        if (name === "xml:base") return { ok: false, error: `${svgPrefix} atrybut xml:base jest niedozwolony.` };
        if (local.startsWith("on")) return { ok: false, error: `${svgPrefix} atrybut zdarzenia ${attr.name} jest niedozwolony.` };
        if (local === "href") {
          const href = String(attr.value || "").trim();
          if (!/^#[A-Za-z_][\w:.-]*$/.test(href)) return { ok: false, error: `${svgPrefix} odwołanie href musi wskazywać lokalny identyfikator #id.` };
          continue;
        }
        const valueError = validateSvgAttributeValue(attr.value, local === "style");
        if (valueError) return { ok: false, error: `${svgPrefix} atrybut ${attr.name}: ${valueError}.` };
      }
    }
    return { ok: true, mime: "image/svg+xml", width: null, height: null };
  }

  function validateGraphicBytes(bytes, filename) {
    const name = sanitizeGraphicFilename(filename);
    const ext = graphicExtension(name);
    if (!["svg", "png"].includes(ext)) return { ok: false, error: `Nieobsługiwany typ pliku „${name}”. Wybierz plik SVG lub PNG.` };
    if (!isByteArray(bytes) || bytes.length === 0) return { ok: false, error: `Plik „${name}” jest pusty.` };
    const validated = ext === "png" ? validatePngBytes(bytes) : validateSvgBytes(bytes);
    if (!validated.ok) return validated;
    let encoded;
    try { encoded = bytesToBase64(bytes); } catch (err) { return { ok: false, error: `Nie udało się przygotować grafiki „${name}”: ${err && err.message ? err.message : "błąd kodowania"}.` }; }
    return {
      ok: true, filename: name, ext, mime: validated.mime, kindLabel: ext === "png" ? "PNG" : "SVG",
      bytes: bytes.length, width: validated.width, height: validated.height,
      dataUri: `${DIAGRAM_EMBED_PREFIXES[ext]}${encoded}`,
    };
  }

  const embeddedGraphicCache = new Map();
  function validateEmbeddedGraphicDataUri(uri) {
    if (typeof uri !== "string") return { ok: false, error: "osadzona grafika musi być tekstem data URI." };
    if (embeddedGraphicCache.has(uri)) return embeddedGraphicCache.get(uri);
    let result;
    let ext = "";
    let prefix = "";
    if (uri.startsWith(DIAGRAM_EMBED_PREFIXES.png)) { ext = "png"; prefix = DIAGRAM_EMBED_PREFIXES.png; }
    else if (uri.startsWith(DIAGRAM_EMBED_PREFIXES.svg)) { ext = "svg"; prefix = DIAGRAM_EMBED_PREFIXES.svg; }
    if (!ext) {
      result = { ok: false, error: "osadzona grafika musi używać base64 image/svg+xml lub image/png." };
    } else {
      const b64 = uri.slice(prefix.length);
      if (!b64) {
        result = { ok: false, error: "osadzona grafika ma nieprawidłowy zapis base64." };
      } else {
        const bytes = base64ToBytes(b64);
        if (!bytes) result = { ok: false, error: "osadzona grafika ma nieprawidłowy zapis base64." };
        else {
          const validated = ext === "png" ? validatePngBytes(bytes) : validateSvgBytes(bytes);
          result = validated.ok
            ? { ok: true, ext, mime: validated.mime, bytes: bytes.length, width: validated.width, height: validated.height }
            : { ok: false, error: validated.error };
        }
      }
    }
    if (embeddedGraphicCache.size >= 8) embeddedGraphicCache.clear();
    embeddedGraphicCache.set(uri, result);
    return result;
  }

  function normalizeDiagramImage(raw, warnings) {
    const fallback = defaultDiagramConfig().image;
    if (raw === undefined) return fallback;
    if (!isObject(raw)) { warnings.push("unit_diagram.image powinno być obiektem; użyto domyślnej grafiki."); return fallback; }
    const known = ["mode", "url", "filename", "width", "max_height", "aspect_ratio", "fit"];
    for (const key of Object.keys(raw)) if (!known.includes(key)) warnings.push(`unit_diagram.image: nieznane pole ${key}; zignorowano.`);
    let mode = "default";
    if (raw.mode !== undefined) {
      if (raw.mode === "default" || raw.mode === "custom") mode = raw.mode;
      else warnings.push("unit_diagram.image.mode: dozwolone wartości to default i custom; użyto default.");
    }
    let filename = "";
    if (raw.filename !== undefined && raw.filename !== null) {
      if (typeof raw.filename === "string") filename = sanitizeGraphicFilename(raw.filename, "");
      else warnings.push("unit_diagram.image.filename powinno być tekstem; zignorowano.");
    }
    let url = "";
    if (raw.url !== undefined && raw.url !== null && raw.url !== "") {
      if (typeof raw.url !== "string") warnings.push("unit_diagram.image.url powinno być tekstem; zignorowano.");
      else {
        const candidate = raw.url.trim();
        if (candidate.startsWith("data:")) {
          const embedded = validateEmbeddedGraphicDataUri(candidate);
          if (embedded.ok) {
            url = candidate;
            if (raw.mode === undefined) mode = "custom";
            if (!filename) filename = embedded.ext === "png" ? "grafika.png" : "grafika.svg";
            else if (graphicExtension(filename) !== embedded.ext) filename = `${filename}.${embedded.ext}`;
          } else {
            warnings.push(`unit_diagram.image.url: ${embedded.error} Użyto domyślnej grafiki.`);
          }
        } else {
          const safe = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+\.(?:svg|png)(?:\?[A-Za-z0-9._~=&%/-]*)?$/i.test(candidate) && !candidate.includes("..") && !candidate.startsWith("//");
          if (safe) {
            url = candidate;
            if (raw.mode === undefined) mode = "custom";
            if (!filename) {
              const leaf = candidate.split("?")[0].split("/").pop() || "";
              filename = sanitizeGraphicFilename(leaf, "grafika");
            }
          } else {
            warnings.push("unit_diagram.image.url: dozwolone są wyłącznie lokalne pliki SVG/PNG (np. /local/wanas/unit.svg) lub zwalidowana osadzona grafika data:image/...;base64, bez http(s) i ścieżek z ..; użyto domyślnej grafiki.");
          }
        }
      }
    }
    if (mode === "custom" && !url) {
      warnings.push("unit_diagram.image: tryb custom wymaga poprawnego url lub osadzonej grafiki SVG/PNG; użyto domyślnej grafiki.");
      mode = "default";
      filename = "";
    }
    if (!url) filename = "";
    return {
      mode, url, filename,
      width: normalizeDiagramWidth(raw.width, warnings),
      max_height: normalizeDiagramMaxHeight(raw.max_height, warnings),
      aspect_ratio: normalizeDiagramAspect(raw.aspect_ratio, mode === "custom" ? "auto" : "3 / 2", warnings),
      fit: DIAGRAM_IMAGE_FITS.includes(raw.fit) ? raw.fit : (raw.fit === undefined ? "contain" : (warnings.push("unit_diagram.image.fit: dozwolone contain, cover, fill; użyto contain."), "contain")),
    };
  }

  function normalizeDiagramLabelOffset(value, fallback, label, warnings) {
    if (value === undefined) return fallback;
    let n = NaN;
    if (typeof value === "number") n = value;
    else if (typeof value === "string" && /^\s*-?\d+(?:\.\d+)?\s*(?:px)?\s*$/.test(value)) n = Number(value.replace("px", "").trim());
    if (!Number.isFinite(n)) { warnings.push(`${label}: oczekiwano liczby -50–50 px; użyto ${fallback}.`); return fallback; }
    if (n < -50 || n > 50) { warnings.push(`${label}: wartość ${n} poza zakresem -50–50 px; ograniczono.`); return clamp(Math.round(n), -50, 50); }
    return Math.round(n * 10) / 10;
  }

  function normalizeDiagramElements(raw, baseElements, prefix, warnings, allowVisibility) {
    const elements = clone(baseElements);
    if (raw === undefined) return elements;
    if (!isObject(raw)) { warnings.push(`${prefix} powinno być obiektem; zignorowano.`); return elements; }
    for (const [id, itemRaw] of Object.entries(raw)) {
      if (!DIAGRAM_ITEM_DEFAULTS[id]) { warnings.push(`${prefix}.${id}: nieznany element diagramu; pominięto.`); continue; }
      if (!isObject(itemRaw)) { warnings.push(`${prefix}.${id} powinno być obiektem; pominięto.`); continue; }
      const item = elements[id];
      const label = `${prefix}.${id}`;
      if (itemRaw.x !== undefined) item.x = normalizeDiagramCoord(itemRaw.x, item.x, `${label}.x`, warnings);
      if (itemRaw.y !== undefined) item.y = normalizeDiagramCoord(itemRaw.y, item.y, `${label}.y`, warnings);
      if (itemRaw.size !== undefined) item.size = normalizeDiagramSize(itemRaw.size, item.size, `${label}.size`, warnings);
      if (allowVisibility) {
        if (itemRaw.show === true || itemRaw.show === false || itemRaw.show === "auto") item.show = itemRaw.show;
        else if (itemRaw.show !== undefined) warnings.push(`${label}.show: oczekiwano true, false lub "auto"; zignorowano.`);
        if (itemRaw.label !== undefined) {
          if (typeof itemRaw.label === "boolean") item.label = itemRaw.label;
          else warnings.push(`${label}.label: oczekiwano true/false; zignorowano.`);
        }
        if (itemRaw.label_x !== undefined) item.label_x = normalizeDiagramLabelOffset(itemRaw.label_x, item.label_x, `${label}.label_x`, warnings);
        if (itemRaw.label_y !== undefined) item.label_y = normalizeDiagramLabelOffset(itemRaw.label_y, item.label_y, `${label}.label_y`, warnings);
      } else {
        for (const key of ["show", "label", "label_x", "label_y"]) if (itemRaw[key] !== undefined) warnings.push(`${label}.${key}: widoczność/etykiety i ich przesunięcie konfiguruj globalnie w unit_diagram.elements; pominięto.`);
      }
    }
    return elements;
  }

  function normalizeDiagramFanAnimation(raw, fallback, prefix, warnings) {
    const out = clone(fallback);
    if (raw === undefined) return out;
    if (!isObject(raw)) { warnings.push(`${prefix} powinno być obiektem; zignorowano.`); return out; }
    for (const key of Object.keys(raw)) if (!["enabled", "speed"].includes(key)) warnings.push(`${prefix}: nieznane pole ${key}; zignorowano.`);
    if (raw.enabled !== undefined) {
      if (typeof raw.enabled === "boolean") out.enabled = raw.enabled;
      else warnings.push(`${prefix}.enabled: oczekiwano true/false; zignorowano.`);
    }
    if (raw.speed !== undefined) {
      const n = parseNumber(raw.speed);
      if (n === null) warnings.push(`${prefix}.speed: oczekiwano liczby 0.25–4; zignorowano.`);
      else {
        if (n < 0.25 || n > 4) warnings.push(`${prefix}.speed: wartość ${n} poza zakresem 0.25–4; ograniczono.`);
        out.speed = Math.round(clamp(n, 0.25, 4) * 100) / 100;
      }
    }
    return out;
  }

  function normalizeDiagramAnimations(raw, warnings) {
    const base = defaultDiagramAnimations();
    if (raw === undefined) return base;
    if (!isObject(raw)) { warnings.push("unit_diagram.animations powinno być obiektem; zignorowano."); return base; }
    for (const key of Object.keys(raw)) if (!["enabled", "supply_fan", "extract_fan"].includes(key)) warnings.push(`unit_diagram.animations: nieznane pole ${key}; zignorowano.`);
    if (raw.enabled !== undefined) {
      if (typeof raw.enabled === "boolean") base.enabled = raw.enabled;
      else warnings.push("unit_diagram.animations.enabled: oczekiwano true/false; zignorowano.");
    }
    base.supply_fan = normalizeDiagramFanAnimation(raw.supply_fan, base.supply_fan, "unit_diagram.animations.supply_fan", warnings);
    base.extract_fan = normalizeDiagramFanAnimation(raw.extract_fan, base.extract_fan, "unit_diagram.animations.extract_fan", warnings);
    return base;
  }

  function normalizeDiagramConfig(raw, warnings) {
    const base = defaultDiagramConfig();
    if (raw === undefined) return base;
    if (!isObject(raw)) { warnings.push("Pole unit_diagram powinno być obiektem; użyto domyślnej grafiki i pozycji."); return base; }
    const known = ["image", "elements", "labels", "animations", "responsive"];
    for (const key of Object.keys(raw)) if (!known.includes(key)) warnings.push(`unit_diagram: nieznane pole ${key}; zignorowano.`);
    base.image = normalizeDiagramImage(raw.image, warnings);
    base.elements = normalizeDiagramElements(raw.elements, base.elements, "unit_diagram.elements", warnings, true);
    if (raw.labels !== undefined) {
      if (isObject(raw.labels)) {
        if (raw.labels.show !== undefined) {
          if (typeof raw.labels.show === "boolean") base.labels.show = raw.labels.show;
          else warnings.push("unit_diagram.labels.show: oczekiwano true/false; zignorowano.");
        }
        for (const key of Object.keys(raw.labels)) if (key !== "show") warnings.push(`unit_diagram.labels: nieznane pole ${key}; zignorowano.`);
      } else warnings.push("unit_diagram.labels powinno być obiektem; zignorowano.");
    }
    base.animations = normalizeDiagramAnimations(raw.animations, warnings);
    if (raw.responsive !== undefined) {
      if (!isObject(raw.responsive)) warnings.push("unit_diagram.responsive powinno być obiektem; zignorowano.");
      else {
        for (const [bp, bpRaw] of Object.entries(raw.responsive)) {
          if (!DIAGRAM_BREAKPOINTS.includes(bp)) { warnings.push(`unit_diagram.responsive.${bp}: nieznany breakpoint (dozwolone: mobile, tablet, desktop, wide); pominięto.`); continue; }
          if (!isObject(bpRaw)) { warnings.push(`unit_diagram.responsive.${bp} powinno być obiektem; pominięto.`); continue; }
          const overrides = {};
          for (const [id, itemRaw] of Object.entries(bpRaw)) {
            if (!DIAGRAM_ITEM_DEFAULTS[id]) { warnings.push(`unit_diagram.responsive.${bp}.${id}: nieznany element; pominięto.`); continue; }
            if (!isObject(itemRaw)) { warnings.push(`unit_diagram.responsive.${bp}.${id} powinno być obiektem; pominięto.`); continue; }
            const ov = {};
            for (const key of Object.keys(itemRaw)) if (!["x", "y", "size"].includes(key)) warnings.push(`unit_diagram.responsive.${bp}.${id}.${key}: dozwolone są tylko x, y, size; pominięto.`);
            if (itemRaw.x !== undefined) ov.x = normalizeDiagramCoord(itemRaw.x, base.elements[id].x, `unit_diagram.responsive.${bp}.${id}.x`, warnings);
            if (itemRaw.y !== undefined) ov.y = normalizeDiagramCoord(itemRaw.y, base.elements[id].y, `unit_diagram.responsive.${bp}.${id}.y`, warnings);
            if (itemRaw.size !== undefined) ov.size = normalizeDiagramSize(itemRaw.size, base.elements[id].size, `unit_diagram.responsive.${bp}.${id}.size`, warnings);
            if (Object.keys(ov).length) overrides[id] = ov;
          }
          base.responsive[bp] = overrides;
        }
      }
    }
    return base;
  }

  function normalizeBoundedNumber(value, fallback, min, max, label, warnings, integer = false) {
    if (value === undefined) return fallback;
    const n = parseNumber(value);
    if (n === null) { warnings.push(`${label}: oczekiwano liczby ${min}–${max}; użyto ${fallback}.`); return fallback; }
    if (n < min || n > max) warnings.push(`${label}: wartość ${n} poza zakresem ${min}–${max}; ograniczono.`);
    const clamped = clamp(n, min, max);
    return integer ? Math.round(clamped) : Math.round(clamped * 100) / 100;
  }

  function normalizeTileColumns(value, fallback, label, warnings) {
    if (value === undefined || value === null || value === "") return fallback;
    if (value === "auto") return "auto";
    const raw = typeof value === "number" ? String(value) : (typeof value === "string" ? value.trim() : "");
    if (/^\d+$/.test(raw)) {
      const n = Number(raw);
      if (n < 1 || n > 6) warnings.push(`${label}: liczba kolumn ${n} poza zakresem 1–6; ograniczono.`);
      return clamp(Math.round(n), 1, 6);
    }
    warnings.push(`${label}: oczekiwano "auto" lub liczby całkowitej 1–6; zignorowano.`);
    return fallback;
  }

  // Starsze dashboardy zapisują pełny blok domyślnych wyglądów z 3.7/3.8.2.
  // Dokładne dopasowanie dostaje nowy wygląd natywny; każda własna wartość pozostaje bez zmian.
  function matchesFunctionTileAppearance(value, template) {
    const keys = Object.keys(template);
    return Object.keys(value).length === keys.length && keys.every((key) => value[key] === template[key]);
  }

  function isLegacyFunctionTileAppearance(value) {
    if (!isObject(value)) return false;
    return matchesFunctionTileAppearance(value, LEGACY_FUNCTION_TILE_APPEARANCE) || matchesFunctionTileAppearance(value, PREVIOUS_FUNCTION_TILE_APPEARANCE) || matchesFunctionTileAppearance(value, PREVIOUS_FUNCTION_TILE_APPEARANCE_3811);
  }

  function normalizeFunctionTilesConfig(raw, warnings) {
    const base = defaultFunctionTilesConfig();
    if (raw === undefined) return base;
    if (!isObject(raw)) { warnings.push("Pole function_tiles powinno być obiektem; użyto wartości domyślnych."); return base; }
    for (const key of Object.keys(raw)) if (!["layout", "appearance", "items"].includes(key)) warnings.push(`function_tiles: nieznane pole ${key}; zignorowano.`);
    if (raw.layout !== undefined) {
      if (isObject(raw.layout)) {
        for (const key of Object.keys(raw.layout)) if (!["columns", "auto_fit", "gap_x", "gap_y", "align", "min_width", "responsive"].includes(key)) warnings.push(`function_tiles.layout: nieznane pole ${key}; zignorowano.`);
        if (raw.layout.columns !== undefined) base.layout.columns = normalizeTileColumns(raw.layout.columns, base.layout.columns, "function_tiles.layout.columns", warnings);
        if (raw.layout.auto_fit !== undefined) {
          if (typeof raw.layout.auto_fit === "boolean") base.layout.auto_fit = raw.layout.auto_fit;
          else warnings.push("function_tiles.layout.auto_fit: oczekiwano true/false; zignorowano.");
        }
        if (raw.layout.gap_x !== undefined) base.layout.gap_x = normalizeBoundedNumber(raw.layout.gap_x, base.layout.gap_x, 0, 48, "function_tiles.layout.gap_x", warnings);
        if (raw.layout.gap_y !== undefined) base.layout.gap_y = normalizeBoundedNumber(raw.layout.gap_y, base.layout.gap_y, 0, 48, "function_tiles.layout.gap_y", warnings);
        if (raw.layout.align !== undefined) {
          if (FUNCTION_TILE_GRID_ALIGNS.includes(raw.layout.align)) base.layout.align = raw.layout.align;
          else warnings.push("function_tiles.layout.align: dozwolone stretch, start, center, end; zignorowano.");
        }
        if (raw.layout.min_width !== undefined) base.layout.min_width = normalizeBoundedNumber(raw.layout.min_width, base.layout.min_width, 60, 600, "function_tiles.layout.min_width", warnings);
        if (raw.layout.responsive !== undefined) {
          if (isObject(raw.layout.responsive)) {
            for (const [bp, bpRaw] of Object.entries(raw.layout.responsive)) {
              if (!DIAGRAM_BREAKPOINTS.includes(bp)) { warnings.push(`function_tiles.layout.responsive.${bp}: nieznany breakpoint; pominięto.`); continue; }
              if (!isObject(bpRaw)) { warnings.push(`function_tiles.layout.responsive.${bp} powinno być obiektem; pominięto.`); continue; }
              for (const key of Object.keys(bpRaw)) if (key !== "columns") warnings.push(`function_tiles.layout.responsive.${bp}.${key}: dozwolone jest tylko columns; pominięto.`);
              if (bpRaw.columns !== undefined) {
                const col = normalizeTileColumns(bpRaw.columns, undefined, `function_tiles.layout.responsive.${bp}.columns`, warnings);
                if (col !== undefined) base.layout.responsive[bp] = { columns: col };
              }
            }
          } else warnings.push("function_tiles.layout.responsive powinno być obiektem; zignorowano.");
        }
      } else warnings.push("function_tiles.layout powinno być obiektem; zignorowano.");
    }
    if (raw.appearance !== undefined && !isLegacyFunctionTileAppearance(raw.appearance)) {
      if (isObject(raw.appearance)) {
        const knownAppearance = ["height", "min_height", "padding_x", "padding_y", "border_radius", "icon_size", "icon_container_size", "icon_position", "label_size", "value_size", "helper_size", "content_align"];
        for (const key of Object.keys(raw.appearance)) if (!knownAppearance.includes(key)) warnings.push(`function_tiles.appearance: nieznane pole ${key}; zignorowano.`);
        const a = raw.appearance;
        if (a.height !== undefined) {
          if (a.height === "auto" || a.height === null || a.height === "") base.appearance.height = "auto";
          else {
            const n = parseNumber(a.height);
            if (n === null) warnings.push("function_tiles.appearance.height: oczekiwano \"auto\" lub liczby 60–400 px; zignorowano.");
            else {
              if (n < 60 || n > 400) warnings.push(`function_tiles.appearance.height: wartość ${n} poza zakresem 60–400; ograniczono.`);
              base.appearance.height = Math.round(clamp(n, 60, 400));
            }
          }
        }
        if (a.min_height !== undefined) base.appearance.min_height = normalizeBoundedNumber(a.min_height, base.appearance.min_height, 44, 400, "function_tiles.appearance.min_height", warnings, true);
        if (a.padding_x !== undefined) base.appearance.padding_x = normalizeBoundedNumber(a.padding_x, base.appearance.padding_x, 0, 40, "function_tiles.appearance.padding_x", warnings);
        if (a.padding_y !== undefined) base.appearance.padding_y = normalizeBoundedNumber(a.padding_y, base.appearance.padding_y, 0, 40, "function_tiles.appearance.padding_y", warnings);
        if (a.border_radius !== undefined) {
          if (a.border_radius === null || a.border_radius === "") base.appearance.border_radius = null;
          else {
            const n = parseNumber(a.border_radius);
            if (n === null) warnings.push("function_tiles.appearance.border_radius: oczekiwano liczby 0–48 lub pustej wartości; zignorowano.");
            else {
              if (n < 0 || n > 48) warnings.push(`function_tiles.appearance.border_radius: wartość ${n} poza zakresem 0–48; ograniczono.`);
              base.appearance.border_radius = Math.round(clamp(n, 0, 48));
            }
          }
        }
        if (a.icon_size !== undefined) base.appearance.icon_size = normalizeBoundedNumber(a.icon_size, base.appearance.icon_size, 12, 64, "function_tiles.appearance.icon_size", warnings);
        if (a.icon_container_size !== undefined) base.appearance.icon_container_size = normalizeBoundedNumber(a.icon_container_size, base.appearance.icon_container_size, 24, 96, "function_tiles.appearance.icon_container_size", warnings);
        if (a.icon_position !== undefined) {
          if (FUNCTION_TILE_ICON_POSITIONS.includes(a.icon_position)) base.appearance.icon_position = a.icon_position;
          else warnings.push("function_tiles.appearance.icon_position: dozwolone top, start, end; zignorowano.");
        }
        if (a.label_size !== undefined) base.appearance.label_size = normalizeBoundedNumber(a.label_size, base.appearance.label_size, 9, 28, "function_tiles.appearance.label_size", warnings);
        if (a.value_size !== undefined) base.appearance.value_size = normalizeBoundedNumber(a.value_size, base.appearance.value_size, 9, 28, "function_tiles.appearance.value_size", warnings);
        if (a.helper_size !== undefined) base.appearance.helper_size = normalizeBoundedNumber(a.helper_size, base.appearance.helper_size, 8, 24, "function_tiles.appearance.helper_size", warnings);
        if (a.content_align !== undefined) {
          if (FUNCTION_TILE_CONTENT_ALIGNS.includes(a.content_align)) base.appearance.content_align = a.content_align;
          else warnings.push("function_tiles.appearance.content_align: dozwolone start, center, end; zignorowano.");
        }
      } else warnings.push("function_tiles.appearance powinno być obiektem; zignorowano.");
    }
    if (raw.items !== undefined) {
      if (isObject(raw.items)) {
        for (const [key, itemRaw] of Object.entries(raw.items)) {
          if (!FUNCTION_TILE_KEYS.includes(key)) { warnings.push(`function_tiles.items.${key}: nieznany kafelek; pominięto.`); continue; }
          if (!isObject(itemRaw)) { warnings.push(`function_tiles.items.${key} powinno być obiektem; pominięto.`); continue; }
          const item = base.items[key];
          const label = `function_tiles.items.${key}`;
          for (const field of Object.keys(itemRaw)) if (!["visible", "order", "icon", "label", "value", "helper", "helper_text", "variant"].includes(field)) warnings.push(`${label}.${field}: nieznane pole; zignorowano.`);
          for (const field of ["visible", "icon", "label", "value", "helper"]) {
            if (itemRaw[field] !== undefined) {
              if (typeof itemRaw[field] === "boolean") item[field] = itemRaw[field];
              else warnings.push(`${label}.${field}: oczekiwano true/false; zignorowano.`);
            }
          }
          if (itemRaw.order !== undefined) item.order = normalizeBoundedNumber(itemRaw.order, item.order, 1, 100, `${label}.order`, warnings, true);
          if (itemRaw.helper_text !== undefined) {
            if (typeof itemRaw.helper_text === "string") item.helper_text = itemRaw.helper_text;
            else warnings.push(`${label}.helper_text: oczekiwano tekstu; zignorowano.`);
          }
          if (itemRaw.variant !== undefined) {
            if (FUNCTION_TILE_VARIANTS.includes(itemRaw.variant)) item.variant = itemRaw.variant;
            else warnings.push(`${label}.variant: dozwolone ${FUNCTION_TILE_VARIANTS.join(", ")}; zignorowano.`);
          }
        }
      } else warnings.push("function_tiles.items powinno być obiektem; zignorowano.");
    }
    return base;
  }

  function scaleFanDuration(duration, speed) {
    if (!Number.isFinite(speed) || speed === 1) return duration;
    const seconds = parseFloat(duration);
    if (!Number.isFinite(seconds)) return duration;
    return `${Math.round((seconds / speed) * 100) / 100}s`;
  }

  function diagramAspectNumber(aspect) {
    if (typeof aspect !== "string" || aspect === "auto") return null;
    const m = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(aspect);
    if (!m) return null;
    const w = Number(m[1]); const h = Number(m[2]);
    return w > 0 && h > 0 ? w / h : null;
  }

  function normalizeTileBackground(raw, warnings, label) {
    const bg = { mode: "theme", token: "primary", color: "", gradient_from: "accent", gradient_to: "info", gradient_angle: 135, intensity: 28 };
    if (raw === undefined) return bg;
    if (!isObject(raw)) { warnings.push(`${label}: background powinno być obiektem; użyto motywu.`); return bg; }
    if (["theme", "token", "color", "gradient"].includes(raw.mode)) bg.mode = raw.mode;
    else if (raw.mode !== undefined) warnings.push(`${label}: nieznany background.mode; użyto theme.`);
    if (TILE_TOKENS.includes(raw.token)) bg.token = raw.token;
    else if (raw.token !== undefined) warnings.push(`${label}: nieznany background.token; użyto primary.`);
    if (typeof raw.color === "string") bg.color = raw.color.trim();
    if (typeof raw.gradient_from === "string") bg.gradient_from = raw.gradient_from.trim();
    if (typeof raw.gradient_to === "string") bg.gradient_to = raw.gradient_to.trim();
    if (raw.gradient_angle !== undefined && Number.isFinite(Number(raw.gradient_angle))) bg.gradient_angle = clamp(Number(raw.gradient_angle), 0, 360);
    if (raw.intensity !== undefined && Number.isFinite(Number(raw.intensity))) bg.intensity = clamp(Number(raw.intensity), 0, 100);
    return bg;
  }

  function normalizeTile(raw, index, warnings, usedIds) {
    const label = `tiles[${index}]`;
    if (!isObject(raw)) { warnings.push(`${label} powinno być obiektem; pominięto.`); return null; }
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `tile-${index + 1}`;
    if (usedIds.has(id)) { let n = 2; while (usedIds.has(`${id}-${n}`)) n += 1; warnings.push(`${label}: zduplikowany id ${id}; zmieniono na ${id}-${n}.`); id = `${id}-${n}`; }
    usedIds.add(id);
    let entityKey = typeof raw.entity_key === "string" && raw.entity_key.trim() ? raw.entity_key.trim() : "";
    let entity = typeof raw.entity === "string" ? raw.entity.trim() : "";
    if (entity && !/^[a-z_]+\.[a-z0-9_]+$/.test(entity)) { warnings.push(`${label}: nieprawidłowy identyfikator encji; zignorowano.`); entity = ""; }
    const format = TILE_FORMATS.includes(raw.format) ? raw.format : "auto";
    if (raw.format !== undefined && !TILE_FORMATS.includes(raw.format)) warnings.push(`${label}: nieznany format; użyto auto.`);
    const variant = TILE_VARIANTS.includes(raw.variant) ? raw.variant : "default";
    if (raw.variant !== undefined && !TILE_VARIANTS.includes(raw.variant)) warnings.push(`${label}: nieznany wariant; użyto default.`);
    const unit = raw.unit === null ? null : (typeof raw.unit === "string" ? raw.unit.trim() : "");
    return {
      id, visible: typeof raw.visible === "boolean" ? raw.visible : true,
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : index + 1,
      entity_key: entityKey, entity, attribute: typeof raw.attribute === "string" && raw.attribute.trim() ? raw.attribute.trim() : "state",
      label: typeof raw.label === "string" ? raw.label : (entityKey && ENTITY_META[entityKey] ? ENTITY_META[entityKey].label : "Kafelek"),
      unit, icon: typeof raw.icon === "string" && raw.icon.trim() ? raw.icon.trim() : "mdi:gauge",
      format, helper: typeof raw.helper === "string" ? raw.helper : "",
      background: normalizeTileBackground(raw.background, warnings, label), variant,
    };
  }

  function normalizeTiles(rawTiles, warnings) {
    if (!Array.isArray(rawTiles)) return [];
    const used = new Set();
    return rawTiles.map((tile, index) => normalizeTile(tile, index, warnings, used)).filter(Boolean);
  }

  function isLegacyDefaultTile(tile) {
    const def = LEGACY_DEFAULT_TILE_DEFS.find((d) => d.id === tile.id);
    if (!def) return false;
    return tile.entity_key === def.entity_key && !tile.entity && tile.label === def.label && tile.icon === def.icon &&
      tile.format === def.format && tile.helper === def.helper && tile.visible !== false &&
      tile.attribute === "state" && tile.unit === "" && tile.variant === "default" &&
      tile.background.mode === "theme";
  }

  function defaultSections() {
    return {
      diagram: true, status: true, schedule: true, settings: true,
      extraSensors: true, customTiles: true, diagnostics: false,
    };
  }

  function normalizeSections(raw, fromSchema) {
    const sections = defaultSections();
    if (!isObject(raw)) return sections;
    if (fromSchema >= 3 && (raw.diagram !== undefined || raw.status !== undefined || raw.settings !== undefined || raw.extraSensors !== undefined || raw.customTiles !== undefined || raw.diagnostics !== undefined || raw.schedule !== undefined)) {
      for (const key of Object.keys(sections)) {
        if (raw[key] === undefined) continue;
        if (typeof raw[key] === "boolean") sections[key] = raw[key];
        else if (isObject(raw[key]) && typeof raw[key].enabled === "boolean") sections[key] = raw[key].enabled;
      }
      const legacyStatus = raw.status || raw.monitoring;
      if (isObject(legacyStatus) && typeof legacyStatus.enabled === "boolean") sections.status = legacyStatus.enabled;
      if (isObject(raw.controls) && typeof raw.controls.enabled === "boolean") sections.settings = raw.controls.enabled;
      if (isObject(raw.diagnostics) && typeof raw.diagnostics.enabled === "boolean") sections.diagnostics = raw.diagnostics.enabled;
      return sections;
    }
    const getEnabled = (key, fallback) => (isObject(raw[key]) && typeof raw[key].enabled === "boolean" ? raw[key].enabled : fallback);
    sections.diagram = getEnabled("diagram", true);
    const statusEnabled = raw.status !== undefined ? getEnabled("status", true) : getEnabled("monitoring", true);
    sections.status = statusEnabled;
    sections.schedule = getEnabled("schedule", true);
    sections.settings = getEnabled("controls", true);
    sections.extraSensors = true;
    sections.customTiles = true;
    sections.diagnostics = getEnabled("diagnostics", false);
    return sections;
  }

  function defaultConfig() {
    return {
      type: `custom:${CARD_TYPE}`, schema_version: SCHEMA_VERSION, name: "", device: "", device_id: "",
      sections: defaultSections(), entities: {}, tiles: [], diagnostics: { stale_after_minutes: 15 },
      unit_diagram: defaultDiagramConfig(), function_tiles: defaultFunctionTilesConfig(),
    };
  }

  function normalizeConfig(raw) {
    const warnings = [];
    const errors = [];
    if (!isObject(raw)) return { ok: false, errors: ["Konfiguracja karty musi być obiektem."], warnings, raw: {}, effective: defaultConfig(), fromSchema: SCHEMA_VERSION };
    const input = clone(raw);
    const fromSchema = input.schema_version === undefined ? 3 : Number(input.schema_version);
    if (![1, 2, 3, 4].includes(fromSchema)) errors.push(`Nieobsługiwana wersja schematu ${String(input.schema_version)}; karta obsługuje schema_version 1–4.`);
    const knownTop = ["type", "schema_version", "name", "device", "device_id", "entities", "tiles", "sections", "diagnostics", "layout", "responsive", "theme", "appearance", "unit_diagram", "function_tiles"];
    for (const key of Object.keys(input)) if (!knownTop.includes(key)) warnings.push(`Nieznane pole konfiguracji: ${key} (zachowane w YAML).`);
    if (fromSchema >= 3 && input.type !== undefined && input.type !== `custom:${CARD_TYPE}`) {
      warnings.push(`Pole type: oczekiwano custom:${CARD_TYPE}; zachowano w YAML, ale karta rejestruje się wyłącznie jako custom:${CARD_TYPE}.`);
    }
    if (input.name !== undefined && typeof input.name !== "string") warnings.push("Pole name powinno być tekstem; zignorowano.");
    let device = "";
    if (typeof input.device === "string") device = input.device.trim();
    else if (input.device !== undefined && input.device !== null) warnings.push("Pole device powinno być tekstem.");
    let deviceId = "";
    if (typeof input.device_id === "string") deviceId = input.device_id.trim();
    else if (input.device_id !== undefined && input.device_id !== null) warnings.push("Pole device_id powinno być tekstem.");
    const entities = {};
    if (input.entities !== undefined) {
      if (!isObject(input.entities)) warnings.push("Pole entities powinno być obiektem; zignorowano.");
      else {
        for (const [key, value] of Object.entries(input.entities)) {
          if (value === null || value === "") entities[key] = null;
          else if (typeof value === "string" && /^[a-z_]+\.[a-z0-9_]+$/.test(value.trim())) entities[key] = value.trim();
          else warnings.push(`entities.${key}: oczekiwano identyfikatora encji, null lub pustego ciągu; zignorowano.`);
        }
      }
    }
    const tiles = normalizeTiles(input.tiles, warnings);
    const unitDiagram = normalizeDiagramConfig(input.unit_diagram, warnings);
    const functionTiles = normalizeFunctionTilesConfig(input.function_tiles, warnings);
    const sectionsRaw = input.sections !== undefined ? input.sections : null;
    if (sectionsRaw !== null && !isObject(sectionsRaw)) warnings.push("Pole sections powinno być obiektem; użyto wartości domyślnych.");
    const sections = normalizeSections(isObject(sectionsRaw) ? sectionsRaw : null, fromSchema);
    let stale = 15;
    if (input.diagnostics !== undefined) {
      if (!isObject(input.diagnostics)) warnings.push("Pole diagnostics powinno być obiektem; użyto domyślnych.");
      else {
        if (input.diagnostics.stale_after_minutes !== undefined) {
          const n = Number(input.diagnostics.stale_after_minutes);
          if (Number.isFinite(n) && n > 0) stale = n; else warnings.push("diagnostics.stale_after_minutes powinno być liczbą > 0; użyto 15.");
        }
        if (typeof input.diagnostics.enabled === "boolean") sections.diagnostics = input.diagnostics.enabled;
      }
    }
    if (isObject(sectionsRaw) && isObject(sectionsRaw.diagnostics) && typeof sectionsRaw.diagnostics.enabled === "boolean") sections.diagnostics = sectionsRaw.diagnostics.enabled;
    const effective = {
      type: `custom:${CARD_TYPE}`, schema_version: SCHEMA_VERSION, name: typeof input.name === "string" ? input.name : "",
      device: device || deviceId, device_id: deviceId || device,
      sections, entities, tiles, unit_diagram: unitDiagram, function_tiles: functionTiles,
      customTiles: tiles.filter((t) => t.visible !== false && !isLegacyDefaultTile(t)).sort((a, b) => (a.order - b.order) || a.id.localeCompare(b.id)),
      diagnostics: { stale_after_minutes: stale, enabled: !!sections.diagnostics },
      legacy: { fromSchema, rawSections: sectionsRaw, hasLayout: isObject(input.layout), hasAppearance: isObject(input.appearance), hasTheme: isObject(input.theme), hasResponsive: isObject(input.responsive) },
    };
    if (errors.length) return { ok: false, errors, warnings, raw: input, effective, fromSchema };
    return { ok: true, errors: [], warnings, raw: input, effective, fromSchema };
  }

  // ---------------------------------------------------------------------------
  // WANAS target and entity registry resolution
  // ---------------------------------------------------------------------------
  function wanasDeviceIdentifier(device) {
    if (!isObject(device) || !Array.isArray(device.identifiers)) return null;
    for (const pair of device.identifiers) {
      if (Array.isArray(pair) && pair[0] === DOMAIN && pair[1]) return String(pair[1]);
    }
    return null;
  }

  function resolveTarget(hass, config) {
    const devices = hass && isObject(hass.devices) ? hass.devices : {};
    const entities = hass && isObject(hass.entities) ? hass.entities : {};
    const explicit = typeof config?.device === "string" ? config.device.trim() : (typeof config?.device_id === "string" ? config.device_id.trim() : "");
    const wanasDevices = Object.entries(devices).filter(([, dev]) => wanasDeviceIdentifier(dev) !== null);
    let deviceEntry = null;
    if (explicit) {
      if (devices[explicit]) deviceEntry = [explicit, devices[explicit]];
      else {
        const found = wanasDevices.find(([id, dev]) => id === explicit || wanasDeviceIdentifier(dev) === explicit);
        if (found) deviceEntry = found;
      }
    } else if (wanasDevices.length === 1) deviceEntry = wanasDevices[0];
    const device = deviceEntry ? deviceEntry[1] : null;
    let deviceRegistryId = deviceEntry ? deviceEntry[0] : (explicit || "");
    const integrationDeviceId = device ? wanasDeviceIdentifier(device) : null;
    let effectiveDeviceId = deviceRegistryId;

    const entityRegistryEntries = Object.values(entities).filter((entry) => isObject(entry) && typeof entry.entity_id === "string" && entry.entity_id);
    const registeredWanasDeviceIds = new Set();
    for (const entry of entityRegistryEntries) {
      if (entry.platform === DOMAIN && typeof entry.device_id === "string" && entry.device_id && typeof entry.translation_key === "string" && Object.prototype.hasOwnProperty.call(ENTITY_META, entry.translation_key)) {
        registeredWanasDeviceIds.add(entry.device_id);
      }
    }
    if (!effectiveDeviceId && !explicit && wanasDevices.length === 0 && registeredWanasDeviceIds.size === 1) {
      effectiveDeviceId = Array.from(registeredWanasDeviceIds)[0];
    }
    if (!deviceRegistryId && effectiveDeviceId) deviceRegistryId = effectiveDeviceId;

    // HA's presentation entity registry exposes the role key as translation_key.
    // Resolve only entries belonging to the selected WANAS device; never guess IDs from states.
    const collected = {};
    if (effectiveDeviceId) {
      for (const entry of entityRegistryEntries) {
        if (entry.platform !== DOMAIN || entry.device_id !== effectiveDeviceId) continue;
        const key = entry.translation_key;
        if (typeof key !== "string" || !Object.prototype.hasOwnProperty.call(ENTITY_META, key)) continue;
        if (!collected[key]) collected[key] = entry.entity_id;
      }
    }

    // Explicit config.entities mappings always take precedence, including null/empty disable and legacy keys.
    const overridden = {};
    if (isObject(config?.entities)) {
      for (const [legacyKey, value] of Object.entries(config.entities)) {
        const key = ENTITY_META[legacyKey] ? legacyKey : (LEGACY_TO_KEY[legacyKey] || legacyKey);
        if (value === null || value === "") overridden[key] = null;
        else if (typeof value === "string") overridden[key] = value.trim();
      }
    }
    const entityMap = Object.assign({}, collected, overridden);
    const mappingSources = {};
    const mapping = { registry: 0, overrides: 0, disabled: 0, missing: 0, total: 0 };
    for (const key of Object.keys(ENTITY_META)) {
      if (Object.prototype.hasOwnProperty.call(overridden, key)) {
        if (overridden[key]) { mappingSources[key] = "override"; mapping.overrides += 1; }
        else { mappingSources[key] = "disabled"; mapping.disabled += 1; }
      } else if (collected[key]) { mappingSources[key] = "registry"; mapping.registry += 1; }
      else { mappingSources[key] = "unmapped"; mapping.missing += 1; }
      mapping.total += 1;
    }

    const scheduleEntity = entityMap.weekly_schedule || null;
    let serviceDeviceId = deviceRegistryId;
    if (!serviceDeviceId && scheduleEntity && entities[scheduleEntity] && typeof entities[scheduleEntity].device_id === "string") serviceDeviceId = entities[scheduleEntity].device_id;
    if (!serviceDeviceId) {
      const ids = new Set();
      for (const eid of Object.values(entityMap)) if (eid && entities[eid]?.device_id) ids.add(entities[eid].device_id);
      if (ids.size === 1) serviceDeviceId = Array.from(ids)[0];
    }
    let error = "";
    if (explicit && !deviceEntry && Object.keys(devices).length && wanasDevices.length) {
      const matchesEntityDevice = Object.values(entities).some((e) => isObject(e) && e.device_id === explicit);
      if (!matchesEntityDevice) error = `Nie znaleziono urządzenia WANAS o identyfikatorze ${explicit}.`;
    }
    if (!deviceEntry && !explicit && (wanasDevices.length > 1 || (wanasDevices.length === 0 && registeredWanasDeviceIds.size > 1))) error = "Wykryto wiele urządzeń WANAS — wskaż urządzenie w konfiguracji karty.";
    const deviceMeta = (value) => (typeof value === "string" ? value.trim() : "");
    return {
      device: device ? {
        id: deviceRegistryId, name: device.name_by_user || device.name || "WANAS", identifiers: device.identifiers,
        manufacturer: deviceMeta(device.manufacturer), model: deviceMeta(device.model), sw_version: deviceMeta(device.sw_version), serial_number: deviceMeta(device.serial_number),
      } : null,
      deviceRegistryId, integrationDeviceId, serviceDeviceId: serviceDeviceId || "", entityMap, mappingSources, mapping, error,
      scheduleEntity,
    };
  }

  function readEntity(hass, entityId) {
    if (!entityId) return { entityId: null, exists: false, status: "missing", state: null, attributes: {}, display: "Brak encji" };
    const obj = hass && hass.states ? hass.states[entityId] : null;
    if (!obj) return { entityId, exists: false, status: "missing", state: null, attributes: {}, display: "Brak encji" };
    const state = obj.state;
    const status = state === "unavailable" ? "unavailable" : state === "unknown" ? "unknown" : "ok";
    return { entityId, exists: true, status, state, attributes: isObject(obj.attributes) ? obj.attributes : {}, raw: obj };
  }

  function entityDisplay(hass, rec, opts = {}) {
    if (!rec || !rec.exists) return "Brak encji";
    if (rec.status === "unavailable") return "Niedostępny";
    if (rec.status === "unknown") return "Nieznany";
    const domain = String(rec.entityId || "").split(".")[0];
    if (opts.kind === "filter") {
      const n = Number(rec.state);
      if (Number.isFinite(n)) return `${n % 1 === 0 ? n : formatNumber(n, 1)} d.`;
    }
    if (typeof hass?.formatEntityState === "function" && opts.useHaFormat !== false) {
      try {
        const formatted = hass.formatEntityState(rec.raw || { entity_id: rec.entityId, state: rec.state, attributes: rec.attributes });
        if (typeof formatted === "string" && formatted.trim()) return formatted;
      } catch (_err) { /* fall through */ }
    }
    if (domain === "binary_sensor" || domain === "switch") {
      if (rec.state === "on") return opts.kind === "connection" ? "połączono" : "włączone";
      if (rec.state === "off") return opts.kind === "connection" ? "rozłączono" : "wyłączone";
    }
    const unit = rec.attributes.unit_of_measurement;
    if (unit && !opts.hideUnit) return `${rec.state} ${unit}`;
    if (domain === "number" && rec.attributes.unit_of_measurement && !opts.hideUnit) return `${rec.state} ${rec.attributes.unit_of_measurement}`;
    return String(rec.state);
  }

  function formatNumber(value, decimals = 1, locale = "pl-PL") {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    try { return new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: decimals }).format(n); }
    catch (_err) { return n.toFixed(decimals).replace(".", ","); }
  }

  const NUMERIC_DATE_FORMATS = Object.freeze(["language", "system", "DMY", "MDY", "YMD"]);

  // Odwzorowanie algorytmu HA Frontend 20261125.5 (formatDateShort): hass nie udostępnia
  // publicznego formatera daty liczbowej, więc używamy Intl i publicznych preferencji hass.locale.
  function formatNumericDate(rec, hass) {
    if (!rec || !rec.exists) return "—";
    if (rec.status === "unavailable") return "Niedostępny";
    if (rec.status === "unknown") return "Nieznany";
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(rec.state || ""));
    if (!match) return entityDisplay(hass, rec, { useHaFormat: false });
    const year = Number(match[1]); const month = Number(match[2]); const day = Number(match[3]);
    const probe = new Date(year, month - 1, day);
    if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) return entityDisplay(hass, rec, { useHaFormat: false });
    const loc = isObject(hass && hass.locale) ? hass.locale : {};
    const language = loc.language || (hass && hass.language) || "en";
    const requested = NUMERIC_DATE_FORMATS.includes(loc.date_format) ? loc.date_format : "language";
    try {
      const intlLocale = requested === "system" ? undefined : language;
      const base = new Intl.DateTimeFormat(intlLocale, { year: "numeric", month: "numeric", day: "numeric" });
      if (requested === "language" || requested === "system") return base.format(probe);
      const parts = base.formatToParts(probe);
      const find = (type) => (parts.find((part) => part.type === type) || {}).value || "";
      const separator = find("literal");
      const dayPart = find("day"); const monthPart = find("month"); const yearPart = find("year");
      const lastLiteral = parts.length && parts[parts.length - 1].type === "literal" ? parts[parts.length - 1].value : "";
      const trailing = language === "bg" && requested === "YMD" ? "" : lastLiteral;
      if (requested === "DMY") return `${dayPart}${separator}${monthPart}${separator}${yearPart}${trailing}`;
      if (requested === "MDY") return `${monthPart}${separator}${dayPart}${separator}${yearPart}${trailing}`;
      return `${yearPart}${separator}${monthPart}${separator}${dayPart}${trailing}`;
    } catch (_err) {
      return entityDisplay(hass, rec, { useHaFormat: false });
    }
  }

  function readTelemetryTemperature(rec) {
    if (!rec || !rec.exists) return { ok: false, reason: "temperature-missing", reasonLabel: "Brak danych temperatury" };
    if (rec.status !== "ok") return { ok: false, reason: "temperature-status", reasonLabel: "Brak odczytu temperatury" };
    if (rec.attributes.device_class !== "temperature" || rec.attributes.unit_of_measurement !== "°C") return { ok: false, reason: "temperature-unit", reasonLabel: "Nieobsługiwane dane temperatury" };
    const value = parseNumber(rec.state);
    if (value === null) return { ok: false, reason: "temperature-value", reasonLabel: "Nieprawidłowa temperatura" };
    return { ok: true, value };
  }

  function computeDeltaT(records) {
    const supplyRec = records && records.supply_temp;
    const outdoorRec = records && records.outdoor_temp;
    const sourceEntityIds = [supplyRec?.exists ? supplyRec.entityId : null, outdoorRec?.exists ? outdoorRec.entityId : null];
    const unavailable = (failure) => ({ available: false, value: null, unit: "°C", temperatures: { supply: null, outdoor: null }, reason: failure.reason, reasonLabel: failure.reasonLabel, sourceEntityIds });
    const supply = readTelemetryTemperature(supplyRec);
    if (!supply.ok) return unavailable(supply);
    const outdoor = readTelemetryTemperature(outdoorRec);
    if (!outdoor.ok) return unavailable(outdoor);
    let value = Math.round((supply.value - outdoor.value) * 1000) / 1000;
    if (Object.is(value, -0)) value = 0;
    return { available: true, value, unit: "°C", temperatures: { supply: supply.value, outdoor: outdoor.value }, reason: null, reasonLabel: "", sourceEntityIds };
  }

  function formatDeltaTemperature(value, locale = "pl-PL") {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    const rounded = Math.round(n * 10) / 10;
    if (rounded === 0) return "0";
    const text = formatNumber(Math.abs(rounded), 1, locale);
    return rounded > 0 ? `+${text}` : `-${text}`;
  }

  function parseHistorySamples(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const sample of list) {
      if (!isObject(sample)) continue;
      const value = parseNumber(sample.s !== undefined ? sample.s : sample.state);
      if (value === null) continue;
      const rawTime = sample.lu !== undefined ? sample.lu : (sample.last_updated !== undefined ? sample.last_updated : sample.last_changed);
      let time = null;
      if (typeof rawTime === "number" && Number.isFinite(rawTime)) time = rawTime > 1e11 ? rawTime : rawTime * 1000;
      else if (typeof rawTime === "string" && rawTime.trim()) {
        const numeric = parseNumber(rawTime);
        if (numeric !== null) time = numeric > 1e11 ? numeric : numeric * 1000;
        else time = Date.parse(rawTime);
      }
      if (!Number.isFinite(time)) continue;
      out.push({ t: time, value });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // Łączy obserwacje obu encji po czasie (step-hold), bez interpolacji ani syntetycznych próbek.
  function buildDeltaHistory(data, supplyId, outdoorId) {
    if (!isObject(data) || !supplyId || !outdoorId) return [];
    const supply = parseHistorySamples(data[supplyId]);
    const outdoor = parseHistorySamples(data[outdoorId]);
    if (!supply.length || !outdoor.length) return [];
    const events = supply.map((x) => ({ t: x.t, source: "supply", value: x.value })).concat(outdoor.map((x) => ({ t: x.t, source: "outdoor", value: x.value })));
    events.sort((a, b) => a.t - b.t || (a.source === b.source ? 0 : a.source === "supply" ? -1 : 1));
    const points = [];
    let supplyValue = null; let outdoorValue = null; let previous = null;
    let i = 0;
    while (i < events.length) {
      const t = events[i].t;
      while (i < events.length && events[i].t === t) {
        if (events[i].source === "supply") supplyValue = events[i].value; else outdoorValue = events[i].value;
        i += 1;
      }
      if (supplyValue === null || outdoorValue === null) continue;
      let delta = Math.round((supplyValue - outdoorValue) * 1000) / 1000;
      if (Object.is(delta, -0)) delta = 0;
      if (previous === null || delta !== previous) { points.push(delta); previous = delta; }
    }
    return points;
  }

  // Ten sam wzorzec ścieżki i obszaru co natywny custom:halcyon-sensor-card (SensorCard._html).
  function buildDeltaGraphPath(values) {
    const pts = Array.isArray(values) ? values.filter((v) => Number.isFinite(v)) : [];
    if (pts.length < 2) return { path: "", area: "", points: pts.length };
    const lo = Math.min(...pts); const hi = Math.max(...pts); const span = hi - lo;
    const xy = pts.map((v, i) => [(i / (pts.length - 1)) * 100, span ? 36 - ((v - lo) / span) * 30 - 3 : 20]);
    const path = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");
    return { path, area: `${path} L100 40 L0 40 Z`, points: pts.length };
  }

  function computeHeatRecovery(records) {
    const unavailable = (reason, reasonLabel, extra = {}) => ({
      available: false, value: null, reason, reasonLabel, temperatures: { outdoor: null, extract: null, supply: null }, deltaK: null, ...extra,
    });
    const connection = records.connection_status;
    if (!connection || !connection.exists || connection.status !== "ok" || connection.state !== "on") return unavailable("offline", "Brak połączenia");
    for (const key of HEAT_RECOVERY_GATE_KEYS) {
      const gate = records[key];
      if (!gate || !gate.exists || gate.status !== "ok" || (gate.state !== "on" && gate.state !== "off")) return unavailable("mode", "Brak danych trybu pracy");
      if (gate.state === "on") return unavailable(key === "summer_bypass" ? "bypass" : "function", key === "summer_bypass" ? "Bypass otwarty" : "Aktywna funkcja dodatkowa");
    }
    for (const key of ["supply_fan_speed", "extract_fan_speed"]) {
      const fan = records[key];
      const speed = fan && fan.exists && fan.status === "ok" ? parseNumber(fan.state) : null;
      if (speed === null) return unavailable("airflow-data", "Brak danych nadmuchu");
      if (speed <= 0) return unavailable("airflow", "Brak nadmuchu");
    }
    const temperatures = {};
    for (const key of HEAT_RECOVERY_TEMP_KEYS) {
      const rec = records[key];
      if (!rec || !rec.exists) return unavailable("temperature-missing", "Brak danych temperatury");
      if (rec.status !== "ok") return unavailable("temperature-status", "Brak odczytu temperatury");
      if (rec.attributes.device_class !== "temperature" || rec.attributes.unit_of_measurement !== "°C") return unavailable("temperature-unit", "Nieobsługiwane dane temperatury");
      const value = parseNumber(rec.state);
      if (value === null) return unavailable("temperature-value", "Nieprawidłowa temperatura");
      temperatures[key] = value;
    }
    const { outdoor_temp: outdoor, extract_temp: extract, supply_temp: supply } = temperatures;
    const deltaK = Math.round((extract - outdoor) * 1000) / 1000;
    if (Math.abs(deltaK) < HEAT_RECOVERY_MIN_DELTA_K) return unavailable("delta", `ΔT < ${HEAT_RECOVERY_MIN_DELTA_K} K`, { temperatures, deltaK });
    const rawEfficiency = ((supply - outdoor) / deltaK) * 100;
    if (!Number.isFinite(rawEfficiency)) return unavailable("invalid", "Nieprawidłowe dane", { temperatures, deltaK });
    const value = Math.round(clamp(rawEfficiency, 0, 100) * 10) / 10;
    return { available: true, value, reason: null, reasonLabel: "", temperatures, deltaK, rawValue: rawEfficiency };
  }

  // ---------------------------------------------------------------------------
  // Schedule model, validation and minimal payloads
  // ---------------------------------------------------------------------------
  function parseClockMinutes(text) {
    if (typeof text !== "string") return null;
    const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
    if (!m) return null;
    const h = Number(m[1]); const min = Number(m[2]);
    if (h < 0 || h > 24 || min < 0 || min > 59) return null;
    if (h === 24 && min !== 0) return null;
    return h * 60 + min;
  }

  function minutesToClockDisplay(minutes, timeFormat = "24") {
    let total = Math.round(Number(minutes));
    if (!Number.isFinite(total)) return "—";
    if (total === DAY_END) total = 0;
    total = ((total % DAY_END) + DAY_END) % DAY_END;
    const h = Math.floor(total / 60); const m = total % 60;
    if (String(timeFormat) === "12") {
      const period = h >= 12 ? "PM" : "AM";
      const hour = h % 12 || 12;
      return `${String(hour).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
    }
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function padTimePart(value, width = 2) {
    return String(value).padStart(width, "0");
  }

  function parseDeviceTimeState(raw) {
    if (typeof raw !== "string" && typeof raw !== "number") return { ok: false };
    const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(raw).trim());
    if (!match) return { ok: false };
    const hours = Number(match[1]); const minutes = Number(match[2]); const seconds = Number(match[3] || 0);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || !Number.isInteger(seconds) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) return { ok: false };
    const hh = padTimePart(hours); const mm = padTimePart(minutes);
    return { ok: true, hours, minutes, seconds, text: `${hh}:${mm}`, serviceTime: `${hh}:${mm}:${padTimePart(seconds)}` };
  }

  function validateDeviceTimeFields(hourValue, minuteValue) {
    const parsePart = (raw, min, max) => {
      const text = typeof raw === "number" ? String(raw) : String(raw === undefined || raw === null ? "" : raw).trim();
      if (!/^\d{1,2}$/.test(text)) return { ok: false, reason: "format" };
      const value = Number(text);
      if (!Number.isInteger(value)) return { ok: false, reason: "format" };
      if (value < min || value > max) return { ok: false, reason: "range" };
      return { ok: true, value };
    };
    const hour = parsePart(hourValue, 0, 23);
    if (!hour.ok) return { ok: false, field: "hour", error: hour.reason === "range" ? "Godziny muszą mieścić się w zakresie 00–23." : "Godziny muszą być liczbą całkowitą zapisaną cyframi (00–23)." };
    const minute = parsePart(minuteValue, 0, 59);
    if (!minute.ok) return { ok: false, field: "minute", error: minute.reason === "range" ? "Minuty muszą mieścić się w zakresie 00–59." : "Minuty muszą być liczbą całkowitą zapisaną cyframi (00–59)." };
    const hh = padTimePart(hour.value); const mm = padTimePart(minute.value);
    return { ok: true, hours: hour.value, minutes: minute.value, text: `${hh}:${mm}`, serviceTime: `${hh}:${mm}:00` };
  }

  function parseScheduleDay(dayDef, rawDay) {
    const problems = [];
    const zones = [];
    if (!isObject(rawDay)) return { key: dayDef.key, short: dayDef.short, label: dayDef.label, zones: [], zoneCount: 0, available: false, complete: false, problems: [`Brak danych dnia: ${dayDef.label}`] };
    for (const zoneId of ZONE_IDS) {
      const raw = rawDay[String(zoneId)];
      if (!isObject(raw)) { problems.push(`${dayDef.label}: brak strefy ${zoneId}`); continue; }
      const start = parseClockMinutes(raw.start);
      const speed = parseInteger(raw.speed);
      const comfort = parseInteger(raw.comfort_temp);
      const zProblems = [];
      if (start === null) zProblems.push(`nieprawidłowy początek (${String(raw.start ?? "—")})`);
      if (speed === null || speed < 0 || speed > 3) zProblems.push(`wydajność poza zakresem 0–3 (${String(raw.speed ?? "—")})`);
      if (comfort === null || comfort < 10 || comfort > 30) zProblems.push(`temperatura poza zakresem 10–30 °C (${String(raw.comfort_temp ?? "—")})`);
      if (zProblems.length) problems.push(`${dayDef.label}, okres ${zoneId}: ${zProblems.join(", ")}`);
      zones.push({ zoneId, start, startText: typeof raw.start === "string" ? raw.start : String(raw.start ?? ""), speed, comfortTemp: comfort, valid: zProblems.length === 0 });
    }
    for (let i = 0; i < zones.length; i += 1) {
      zones[i].end = i + 1 < zones.length ? zones[i + 1].start : DAY_END;
    }
    let complete = false;
    if (zones.length === ZONE_IDS.length && zones.every((z) => z.start !== null && z.speed !== null && z.comfortTemp !== null)) {
      const starts = {}; const zoneValues = {};
      for (const z of zones) { starts[z.zoneId] = z.start; zoneValues[z.zoneId] = { speed: z.speed, comfortTemp: z.comfortTemp }; }
      const validation = validateDayValues(starts, zoneValues);
      if (!validation.valid) problems.push(...validation.errors.map((msg) => `${dayDef.label}: ${msg}`));
      complete = validation.valid;
    }
    return { key: dayDef.key, short: dayDef.short, label: dayDef.label, zones, zoneCount: zones.length, available: zones.length > 0, complete, problems };
  }

  function parseSchedule(hass, entityId) {
    const rec = readEntity(hass, entityId);
    if (!rec.exists) return { available: false, reason: "missing", days: [], complete: false, editable: false, problems: ["Brak encji harmonogramu."], entityId: entityId || null };
    if (rec.status === "unavailable") return { available: false, reason: "unavailable", days: [], complete: false, editable: false, problems: ["Encja harmonogramu jest niedostępna."], entityId };
    if (rec.status === "unknown") return { available: false, reason: "unknown", days: [], complete: false, editable: false, problems: ["Stan harmonogramu jest nieznany."], entityId };
    const attrs = rec.attributes;
    const days = DAY_DEFS.map((def) => parseScheduleDay(def, attrs[String(def.key)]));
    const available = days.some((day) => day.available);
    const complete = days.every((day) => day.complete);
    const problems = days.flatMap((day) => day.problems);
    return { available, reason: available ? null : "empty", days, complete, editable: available && complete, problems: available ? problems : ["Brak danych okresów w atrybutach harmonogramu."], lastUpdated: rec.raw?.last_updated || null, entityId };
  }

  function validateDayValues(starts, zones) {
    const errors = []; const fieldErrors = {};
    const add = (field, msg) => { errors.push(msg); if (!fieldErrors[field]) fieldErrors[field] = msg; };
    if (!isObject(starts) || !isObject(zones)) return { valid: false, errors: ["Brak danych harmonogramu."], fieldErrors };
    for (const zone of ZONE_IDS) {
      const start = starts[zone];
      if (!Number.isInteger(start) || start % SCHEDULE_STEP !== 0) add(`start-${zone}`, `Początek okresu ${zone} musi być wielokrotnością ${SCHEDULE_STEP} min.`);
      else if (zone === 1 && start !== 0) add("start-1", "Okres 1 musi zaczynać się o 00:00.");
      else if (zone > 1) {
        const minStart = (zone - 1) * SCHEDULE_STEP;
        const maxStart = DAY_END - (6 - zone) * SCHEDULE_STEP;
        if (start < minStart || start > maxStart) add(`start-${zone}`, `Początek okresu ${zone} poza zakresem.`);
        if (Number.isInteger(starts[zone - 1]) && start - starts[zone - 1] < SCHEDULE_STEP) add(`start-${zone}`, `Okresy ${zone - 1} i ${zone} muszą być oddalone o co najmniej ${SCHEDULE_STEP} min.`);
      }
      const z = zones[zone];
      const speed = z ? z.speed : null;
      if (!Number.isInteger(speed) || speed < 0 || speed > 3) add(`speed-${zone}`, `Wydajność okresu ${zone} musi być liczbą całkowitą 0–3 (0 = postój).`);
      const temp = z ? z.comfortTemp : null;
      if (!Number.isInteger(temp) || temp < 10 || temp > 30) add(`temp-${zone}`, `Temperatura okresu ${zone} musi być liczbą całkowitą 10–30 °C.`);
    }
    if (Number.isInteger(starts[5]) && DAY_END - starts[5] < SCHEDULE_STEP && !fieldErrors["start-5"]) add("start-5", "Ostatni okres musi mieć co najmniej 15 minut.");
    return { valid: errors.length === 0, errors, fieldErrors };
  }

  function scheduleDayBaselineKey(day) {
    if (!day || !day.complete || !Array.isArray(day.zones) || day.zones.length !== ZONE_IDS.length) return null;
    return ZONE_IDS.map((zone) => {
      const z = day.zones.find((item) => item.zoneId === zone);
      return z ? `${zone}:${z.start}:${z.speed}:${z.comfortTemp}` : `${zone}:?`;
    }).join("|");
  }

  function draftBaselineKey(draft) {
    if (!isObject(draft) || !isObject(draft.starts) || !isObject(draft.zones)) return null;
    for (const zone of ZONE_IDS) {
      if (!draft.zones[zone] || !Number.isFinite(Number(draft.starts[zone]))) return null;
    }
    return ZONE_IDS.map((zone) => `${zone}:${Number(draft.starts[zone])}:${draft.zones[zone].speed}:${draft.zones[zone].comfortTemp}`).join("|");
  }

  function scheduleComparableKey(schedule) {
    if (!schedule || !Array.isArray(schedule.days)) return "";
    return ALL_DAY_KEYS.map((key) => {
      const day = schedule.days.find((d) => d.key === key);
      return `${key}:${scheduleDayBaselineKey(day) || "incomplete"}`;
    }).join("||");
  }

  function dayToDraft(day) {
    if (!day || !day.complete || day.zones.length !== ZONE_IDS.length) return null;
    const starts = {}; const zones = {};
    for (const zone of ZONE_IDS) {
      const z = day.zones.find((item) => item.zoneId === zone);
      starts[zone] = z.start;
      zones[zone] = { speed: z.speed, comfortTemp: z.comfortTemp };
    }
    starts[1] = 0;
    return { starts, zones, baseKey: scheduleDayBaselineKey(day) };
  }

  function cloneDraft(draft) { return draft ? clone(draft) : null; }

  function validateDraft(draft) {
    if (!isObject(draft) || !isObject(draft.starts) || !isObject(draft.zones)) return { valid: false, errors: ["Brak szkicu harmonogramu."], fieldErrors: {} };
    return validateDayValues(draft.starts, draft.zones);
  }

  function periodBounds(draft, zone) {
    if (!draft || !ZONE_IDS.includes(zone)) return null;
    const starts = draft.starts;
    const axisMin = (zone - 1) * SCHEDULE_STEP;
    const axisMax = DAY_END - (5 - zone) * SCHEDULE_STEP;
    let startMin; let startMax; let endMin; let endMax;
    if (zone === 1) { startMin = 0; startMax = 0; }
    else { startMin = starts[zone - 1] + SCHEDULE_STEP; startMax = (zone < 5 ? starts[zone + 1] : DAY_END) - SCHEDULE_STEP; }
    if (zone === 5) { endMin = DAY_END; endMax = DAY_END; }
    else { endMin = starts[zone] + SCHEDULE_STEP; endMax = (zone + 2 <= 5 ? starts[zone + 2] - SCHEDULE_STEP : DAY_END - SCHEDULE_STEP); }
    return { startMin, startMax, endMin, endMax, axisMin, axisMax, start: starts[zone], end: zone < 5 ? starts[zone + 1] : DAY_END, startEnabled: zone > 1, endEnabled: zone < 5 };
  }

  function applyPeriodDraft(draft, zone, start, end) {
    const next = cloneDraft(draft);
    if (!next || !ZONE_IDS.includes(zone)) return { ok: false, error: "Nieprawidłowy okres.", draft: next };
    start = Number(start); end = Number(end);
    if (!Number.isInteger(start) || !Number.isInteger(end) || start % SCHEDULE_STEP !== 0 || end % SCHEDULE_STEP !== 0) return { ok: false, error: "Czas musi być podany w krokach co 15 minut.", draft: next };
    if (end - start < SCHEDULE_STEP) return { ok: false, error: "Koniec okresu musi być co najmniej 15 minut po początku.", draft: next };
    const bounds = periodBounds(next, zone);
    if (!bounds) return { ok: false, error: "Nieprawidłowy okres.", draft: next };
    if (zone > 1 && (start < bounds.startMin || start > bounds.startMax)) return { ok: false, error: "Początek okresu koliduje z sąsiednim okresem.", draft: next };
    if (zone < 5 && (end < bounds.endMin || end > bounds.endMax)) return { ok: false, error: "Koniec okresu koliduje z sąsiednim okresem.", draft: next };
    if (zone > 1) next.starts[zone] = start;
    if (zone < 5) next.starts[zone + 1] = end;
    const validation = validateDraft(next);
    if (!validation.valid) return { ok: false, error: validation.errors[0] || "Nieprawidłowy harmonogram.", draft: next };
    return { ok: true, draft: next };
  }

  function diffDraft(day, draft) {
    const base = dayToDraft(day);
    const zoneDirty = {}; const changedBoundaries = []; const changedSpeeds = []; const changedTemps = [];
    if (!base || !draft) return { any: false, zoneDirty, changedBoundaries, changedSpeeds, changedTemps, fieldsCount: 0 };
    for (const zone of ZONE_IDS) {
      const startChanged = zone > 1 && draft.starts[zone] !== base.starts[zone];
      const endChanged = zone < 5 && draft.starts[zone + 1] !== base.starts[zone + 1];
      const speedChanged = draft.zones[zone]?.speed !== base.zones[zone].speed;
      const tempChanged = draft.zones[zone]?.comfortTemp !== base.zones[zone].comfortTemp;
      zoneDirty[zone] = { startChanged, endChanged, timeChanged: startChanged || endChanged, speedChanged, tempChanged, any: startChanged || endChanged || speedChanged || tempChanged };
      if (startChanged) changedBoundaries.push(zone);
      if (speedChanged) changedSpeeds.push(zone);
      if (tempChanged) changedTemps.push(zone);
    }
    const fieldsCount = changedBoundaries.length + changedSpeeds.length + changedTemps.length;
    return { any: fieldsCount > 0, zoneDirty, changedBoundaries, changedSpeeds, changedTemps, fieldsCount };
  }

  function computeServiceCalls(dayKey, day, draft) {
    const diff = diffDraft(day, draft);
    if (!diff.any) return [];
    const dayNum = parseInteger(dayKey);
    if (!Number.isInteger(dayNum)) return [];
    const validity = validateDraft(draft);
    if (!validity.valid) return [];
    const starts = draft.starts;
    const calls = new Map();
    const ensure = (zone) => {
      if (!calls.has(zone)) calls.set(zone, { day: dayNum, zone, data: { day: dayNum, zone } });
      return calls.get(zone);
    };
    const changed = new Set(diff.changedBoundaries);
    const timeCovered = new Set();
    for (let z = 2; z <= 5; z += 1) {
      if (!changed.has(z) || timeCovered.has(z)) continue;
      const call = ensure(z);
      call.data.start = starts[z];
      call.data.end = z < 5 ? starts[z + 1] : DAY_END;
      timeCovered.add(z);
      if (z < 5) timeCovered.add(z + 1);
    }
    for (const zone of ZONE_IDS) {
      const speed = diff.zoneDirty[zone].speedChanged;
      const temp = diff.zoneDirty[zone].tempChanged;
      if (!speed && !temp) continue;
      const call = ensure(zone);
      if (speed) call.data.speed = draft.zones[zone].speed;
      if (temp) call.data.temp = draft.zones[zone].comfortTemp;
    }
    return Array.from(calls.values()).sort((a, b) => a.zone - b.zone);
  }

  function simulateAdjustSchedule(zones, zoneNum, newStart, newEnd) {
    const starts = {};
    for (const z of ZONE_IDS) starts[z] = zones[z].start;
    if (zoneNum > 1) starts[zoneNum] = newStart;
    if (zoneNum < 5) starts[zoneNum + 1] = newEnd;
    for (let z = zoneNum - 1; z >= 1; z -= 1) {
      if (starts[z + 1] - starts[z] >= SCHEDULE_STEP) continue;
      starts[z] = starts[z + 1] - SCHEDULE_STEP;
    }
    starts[1] = 0;
    for (let z = zoneNum + 1; z <= 5; z += 1) {
      const previousEnd = starts[z];
      const nextStart = z === 5 ? DAY_END : starts[z + 1];
      if (nextStart - previousEnd >= SCHEDULE_STEP) continue;
      if (z < 5) starts[z + 1] = previousEnd + SCHEDULE_STEP;
    }
    starts[5] = Math.min(starts[5], DAY_END - SCHEDULE_STEP);
    for (let z = 4; z >= 1; z -= 1) {
      const maxStart = starts[z + 1] - SCHEDULE_STEP;
      if (starts[z] > maxStart) starts[z] = maxStart;
    }
    starts[1] = 0;
    return starts;
  }

  function applyServiceCallToDay(day, call) {
    const next = clone(day);
    const zone = Number(call.zone);
    if (!next.zones[zone]) return next;
    if (call.start !== undefined && call.end !== undefined) {
      const starts = {};
      for (const z of ZONE_IDS) starts[z] = next.zones[z].start;
      const adjusted = simulateAdjustSchedule(next.zones, zone, Number(call.start), Number(call.end));
      for (const z of ZONE_IDS) next.zones[z].start = adjusted[z];
    }
    if (call.speed !== undefined) next.zones[zone].speed = Number(call.speed);
    if (call.temp !== undefined) next.zones[zone].comfortTemp = Number(call.temp);
    return next;
  }

  function updateScheduleStateFromService(stateObj, call) {
    // Test-support helper: mirrors the integration result for a sequence of service calls.
    if (!stateObj || !isObject(stateObj.attributes)) return;
    const dayKey = String(call.day);
    const rawDay = stateObj.attributes[dayKey];
    if (!isObject(rawDay)) return;
    const zones = {};
    for (const z of ZONE_IDS) {
      const raw = rawDay[String(z)];
      zones[z] = { start: parseClockMinutes(raw?.start) ?? 0, speed: parseInteger(raw?.speed) ?? 0, comfortTemp: parseInteger(raw?.comfort_temp) ?? 10 };
    }
    const next = applyServiceCallToDay({ zones }, call);
    for (const z of ZONE_IDS) {
      const raw = rawDay[String(z)];
      if (!isObject(raw)) continue;
      raw.start = minutesToClockDisplay(next.zones[z].start, "24");
      if (z === 1) raw.start = "00:00";
      raw.speed = next.zones[z].speed;
      raw.comfort_temp = next.zones[z].comfortTemp;
    }
  }

  function expectedScheduleKey(schedule, drafts) {
    if (!schedule || !Array.isArray(schedule.days)) return "";
    const parts = [];
    for (const key of ALL_DAY_KEYS) {
      const day = schedule.days.find((d) => d.key === key);
      const baselineKey = scheduleDayBaselineKey(day);
      const draft = drafts && drafts[String(key)];
      if (!baselineKey) { parts.push(`${key}:incomplete`); continue; }
      if (!draft) { parts.push(`${key}:${baselineKey}`); continue; }
      const validation = validateDraft(draft);
      if (!validation.valid) { parts.push(`${key}:invalid`); continue; }
      parts.push(`${key}:${ZONE_IDS.map((z) => `${z}:${draft.starts[z]}:${draft.zones[z].speed}:${draft.zones[z].comfortTemp}`).join("|")}`);
    }
    return parts.join("||");
  }

  function draftSummary(schedule, drafts) {
    const summary = { hasChanges: false, anyDirty: false, anyConflict: false, anyInvalid: false, fieldsCount: 0, dirtyDays: [], calls: [], days: [] };
    if (!schedule || !Array.isArray(schedule.days)) return summary;
    for (const def of DAY_DEFS) {
      const day = schedule.days.find((d) => d.key === def.key);
      const baselineKey = scheduleDayBaselineKey(day);
      const draft = drafts && drafts[String(def.key)];
      if (!draft) { summary.days.push({ key: def.key, short: def.short, label: def.label, dirty: false, conflict: false, invalid: false, fieldsCount: 0, calls: [], diff: null }); continue; }
      const conflict = !baselineKey || draft.baseKey !== baselineKey;
      const validation = validateDraft(draft);
      const diff = baselineKey ? diffDraft(day, draft) : { any: true, fieldsCount: 0, zoneDirty: {}, changedBoundaries: [], changedSpeeds: [], changedTemps: [] };
      const dirty = !conflict && diff.any;
      const invalid = dirty && !validation.valid;
      const calls = dirty && !invalid ? computeServiceCalls(def.key, day, draft) : [];
      if (conflict) summary.anyConflict = true;
      if (dirty) summary.anyDirty = true;
      if (invalid) summary.anyInvalid = true;
      if (dirty) { summary.hasChanges = true; summary.fieldsCount += diff.fieldsCount; summary.calls.push(...calls); summary.dirtyDays.push({ key: def.key, short: def.short, label: def.label, fieldsCount: diff.fieldsCount }); }
      summary.days.push({ key: def.key, short: def.short, label: def.label, dirty, conflict, invalid, fieldsCount: diff.fieldsCount, calls, diff, validation, baseKey: draft.baseKey });
    }
    return summary;
  }

  // Expose internals for Node tests before DOM classes are defined.
  const internals = {
    VERSION, SCHEMA_VERSION, CARD_TYPE, EDITOR_TYPE, DOMAIN, DAY_END, SCHEDULE_STEP, ZONE_IDS, ALL_DAY_KEYS, DAY_DEFS, SPEED_LABELS,
    TILE_FORMATS, TILE_VARIANTS, TILE_TOKENS, TILE_TOKEN_VARS, ENTITY_META, SETTING_TILE_LABELS, LEGACY_TO_KEY, LEGACY_DEFAULT_TILE_DEFS,
    DIAGRAM_ITEM_DEFAULTS, DIAGRAM_ITEM_IDS, DIAGRAM_ITEM_LABELS, DIAGRAM_BREAKPOINTS, HA_SCREEN_BREAKPOINTS, DIAGRAM_IMAGE_FITS, DIAGRAM_SCALED_ITEM_IDS, diagramItemScale, diagramLabelOffset,
    HEADER_SHORTCUTS, HEADER_NAV_PILLS, HEAT_RECOVERY_MIN_DELTA_K, HEAT_RECOVERY_TEMP_KEYS, HEAT_RECOVERY_GATE_KEYS, EFFICIENCY_GAUGE_TICKS, EFFICIENCY_GAUGE_START_DEG, EFFICIENCY_GAUGE_SWEEP_DEG, ACTIVE_FUNCTION_SETTING_KEYS, computeHeatRecovery, parseDeviceTimeState, validateDeviceTimeFields,
    NUMERIC_DATE_FORMATS, formatNumericDate, TELEMETRY_HISTORY_HOURS, TELEMETRY_HISTORY_REFRESH_MS, computeDeltaT, formatDeltaTemperature, parseHistorySamples, buildDeltaHistory, buildDeltaGraphPath,
    DIAGRAM_PNG_MAX_SIDE, DIAGRAM_PNG_MAX_PIXELS, formatBytes, sanitizeGraphicFilename,
    validatePngBytes, validateSvgBytes, validateGraphicBytes, validateEmbeddedGraphicDataUri, base64ToBytes, bytesToBase64,
    defaultDiagramConfig, defaultDiagramAnimations, normalizeDiagramConfig, normalizeDiagramAnimations, diagramAspectNumber,
    FUNCTION_TILE_KEYS, FUNCTION_TILE_LABELS, FUNCTION_TILE_HELPERS, FUNCTION_TILE_VARIANTS, FUNCTION_TILE_ICON_POSITIONS, FUNCTION_TILE_CONTENT_ALIGNS, FUNCTION_TILE_GRID_ALIGNS,
    defaultFunctionTilesConfig, normalizeFunctionTilesConfig,
    normalizeConfig, defaultConfig, normalizeTiles, resolveTarget, readEntity, entityDisplay, formatNumber,
    parseClockMinutes, minutesToClockDisplay, parseSchedule, parseScheduleDay, validateDayValues, scheduleDayBaselineKey, scheduleComparableKey,
    dayToDraft, cloneDraft, validateDraft, periodBounds, applyPeriodDraft, diffDraft, computeServiceCalls,
    simulateAdjustSchedule, applyServiceCallToDay, updateScheduleStateFromService, expectedScheduleKey, draftSummary,
  };
  if (typeof window !== "undefined") window.WanasAdaptiveV3Card = { version: VERSION, schemaVersion: SCHEMA_VERSION, internals };

  // Stable identity attributes survive visual state/config changes. Generic data-wa3-* markers
  // identify structural siblings; volatile state/appearance markers are deliberately excluded.
  const WA3_MORPH_IDENTITY_ATTRS = Object.freeze(["id", "data-day", "data-focus"]);
  const WA3_MORPH_EXCLUDED_WA3_ATTRS = new Set([
    "data-wa3-native-bound", "data-wa3-online", "data-wa3-feedback", "data-wa3-image-mode",
    "data-wa3-content-align", "data-wa3-icon-position", "data-wa3-variant", "data-wa3-today",
    "data-wa3-fan-spinning", "data-wa3-fan-animation-speed", "data-wa3-flow-state",
  ]);
  const WA3_MORPH_RUNTIME_ATTRS = new Set(["data-wa3-native-bound"]);

  function wa3MorphIdentity(node) {
    if (!node || node.nodeType !== 1) return `#${node ? node.nodeName : "invalid"}`;
    const tag = String(node.localName || node.nodeName || "").toLowerCase();
    const identity = [];
    if (node.id) identity.push(`id=${node.id}`);
    for (const attr of Array.from(node.attributes || [])) {
      const name = attr.name;
      if (name === "id") continue;
      if (WA3_MORPH_IDENTITY_ATTRS.includes(name) || (name.startsWith("data-wa3-") && !WA3_MORPH_EXCLUDED_WA3_ATTRS.has(name))) {
        identity.push(`${name}=${attr.value}`);
      }
    }
    identity.sort();
    return identity.length ? `${tag}[${identity.join("&")}]` : tag;
  }

  function wa3MorphKeyedChildren(nodes) {
    const occurrences = new Map();
    return nodes.map((node) => {
      const base = wa3MorphIdentity(node);
      const index = occurrences.get(base) || 0;
      occurrences.set(base, index + 1);
      return `${base}@${index}`;
    });
  }

  function wa3MorphCompatible(live, desired) {
    if (!live || !desired || live.nodeType !== desired.nodeType) return false;
    if (live.nodeType !== 1) return true;
    return live.namespaceURI === desired.namespaceURI && live.localName === desired.localName;
  }

  function wa3MorphAttributes(live, desired) {
    for (const attr of Array.from(live.attributes || [])) {
      if (WA3_MORPH_RUNTIME_ATTRS.has(attr.name)) continue;
      if (!desired.hasAttribute(attr.name)) live.removeAttribute(attr.name);
    }
    for (const attr of Array.from(desired.attributes || [])) {
      if (live.getAttribute(attr.name) !== attr.value) live.setAttribute(attr.name, attr.value);
    }
  }

  function wa3MorphProperties(live, desired) {
    if (!live || live.nodeType !== 1) return;
    const tag = String(live.localName || "").toLowerCase();
    if (tag === "ha-switch") {
      const checked = desired.hasAttribute("checked");
      const disabled = desired.hasAttribute("disabled");
      if (!!live.checked !== checked) live.checked = checked;
      if (!!live.disabled !== disabled) live.disabled = disabled;
    } else if (tag === "input") {
      const type = String(desired.getAttribute("type") || "").toLowerCase();
      if (type === "checkbox") {
        const checked = desired.hasAttribute("checked");
        const disabled = desired.hasAttribute("disabled");
        if (live.checked !== checked) live.checked = checked;
        if (live.disabled !== disabled) live.disabled = disabled;
      } else if (desired.hasAttribute("value") && live.value !== desired.getAttribute("value")) {
        live.value = desired.getAttribute("value");
      }
    }
  }

  function wa3MorphChildren(liveParent, desiredParent) {
    const doc = liveParent.ownerDocument;
    const liveNodes = Array.from(liveParent.childNodes);
    const desiredNodes = Array.from(desiredParent.childNodes);
    const liveKeys = wa3MorphKeyedChildren(liveNodes);
    const desiredKeys = wa3MorphKeyedChildren(desiredNodes);
    const liveByKey = new Map(liveNodes.map((node, index) => [liveKeys[index], node]));
    const used = new Set();
    let cursor = liveParent.firstChild;
    for (let index = 0; index < desiredNodes.length; index += 1) {
      const desiredNode = desiredNodes[index];
      const candidate = liveByKey.get(desiredKeys[index]);
      const match = candidate && !used.has(candidate) && wa3MorphCompatible(candidate, desiredNode) ? candidate : null;
      if (match) {
        if (match !== cursor) liveParent.insertBefore(match, cursor);
        wa3MorphNode(match, desiredNode);
        used.add(match);
        cursor = match.nextSibling;
      } else {
        const inserted = doc.importNode(desiredNode, true);
        liveParent.insertBefore(inserted, cursor);
        used.add(inserted);
      }
    }
    for (const node of Array.from(liveParent.childNodes)) {
      if (!used.has(node)) liveParent.removeChild(node);
    }
  }

  function wa3MorphNode(live, desired) {
    if (live.nodeType !== 1) {
      if (live.nodeValue !== desired.nodeValue) live.nodeValue = desired.nodeValue;
      return;
    }
    wa3MorphAttributes(live, desired);
    wa3MorphChildren(live, desired);
    wa3MorphProperties(live, desired);
  }

  function patchWa3Root(root, html) {
    if (!root || typeof document === "undefined") return false;
    const template = document.createElement("template");
    template.innerHTML = String(html);
    const desired = template.content.firstElementChild;
    if (!desired) return false;
    const live = root.firstElementChild;
    if (live && root.childNodes.length === 1 && wa3MorphCompatible(live, desired)) {
      wa3MorphNode(live, desired);
    } else {
      const fragment = document.importNode(template.content, true);
      while (root.firstChild) root.removeChild(root.firstChild);
      root.appendChild(fragment);
    }
    return true;
  }

  const WA3_TYPE_TOKENS_CSS = `
    --wa3-font-body: var(--ha-font-family-body, sans-serif);
    --wa3-font-heading: var(--ha-font-family-heading, var(--wa3-font-body));
    --wa3-font-code: var(--ha-font-family-code, monospace);
    --wa3-fw-body: var(--ha-font-weight-body, 400);
    --wa3-fw-medium: var(--ha-font-weight-medium, 500);
    --wa3-fw-bold: var(--ha-font-weight-bold, 620);
    --wa3-lh-condensed: var(--ha-line-height-condensed, 1.2);
    --wa3-lh-normal: var(--ha-line-height-normal, 1.6);
    --wa3-fs-xs: var(--ha-font-size-xs, 10px);
    --wa3-fs-s: var(--ha-font-size-s, 12px);
    --wa3-fs-m: var(--ha-font-size-m, 14px);
    --wa3-fs-l: var(--ha-font-size-l, 16px);
    --wa3-fs-xl: var(--ha-font-size-xl, 20px);
    --wa3-fs-4xl: var(--ha-font-size-4xl, 32px);
    --wa3-fs-9: calc(var(--wa3-fs-xs) * 0.9);
    --wa3-fs-95: calc(var(--wa3-fs-xs) * 0.95);
    --wa3-fs-10: var(--wa3-fs-xs);
    --wa3-fs-105: calc(var(--wa3-fs-s) * 0.875);
    --wa3-fs-11: calc(var(--wa3-fs-xs) * 1.1);
    --wa3-fs-115: calc(var(--wa3-fs-xs) * 1.15);
    --wa3-fs-12: var(--wa3-fs-s);
    --wa3-fs-125: calc(var(--wa3-fs-s) * 1.0416666667);
    --wa3-fs-13: calc(var(--wa3-fs-m) * 0.9285714286);
    --wa3-fs-135: calc(var(--wa3-fs-m) * 0.9642857143);
    --wa3-fs-14: var(--wa3-fs-m);
    --wa3-fs-15: calc(var(--wa3-fs-m) * 1.0714285714);
    --wa3-fs-16: var(--wa3-fs-l);
    --wa3-fs-18: calc(var(--wa3-fs-l) * 1.125);
    --wa3-fs-20: var(--wa3-fs-xl);
    --wa3-fs-21: calc(var(--wa3-fs-xl) * 1.05);
    --wa3-fs-22: calc(var(--wa3-fs-xl) * 1.1);
    --wa3-fs-32: var(--wa3-fs-4xl);
  `;

  // WANAS owns this token contract. Halcyon is only an optional source of inherited values;
  // every role falls back to the existing Home Assistant tokens when it is absent.
  const WA3_ROLE_TOKENS_CSS = `
    --wa3-font-body-role: var(--halcyon-font, var(--wa3-font-body));
    --wa3-font-heading-role: var(--halcyon-font-display, var(--wa3-font-heading));
    --wa3-font-label-role: var(--halcyon-label-font, var(--wa3-font-body-role));
    --wa3-font-reading-role: var(--halcyon-number-font, var(--halcyon-font-display, var(--wa3-font-heading-role)));
    --wa3-font-reading-number-role: var(--halcyon-number-font, var(--halcyon-num-font, var(--wa3-font-body-role)));
    --wa3-font-meta-number-role: var(--halcyon-number-font, var(--halcyon-num-font, var(--wa3-font-body)));
    --wa3-weight-body-role: calc(var(--wa3-fw-body) + var(--halcyon-weight-shift, 0));
    --wa3-weight-medium-role: calc(var(--wa3-fw-medium) + var(--halcyon-weight-shift, 0));
    --wa3-weight-semibold-role: calc(var(--ha-font-weight-semibold, 600) + var(--halcyon-weight-shift, 0));
    --wa3-weight-bold-role: calc(var(--wa3-fw-bold) + var(--halcyon-weight-shift, 0));
    --wa3-weight-strong-role: calc(650 + var(--halcyon-weight-shift, 0));
    /* Readings on compact tiles: same cascade and fallback 650 as Halcyon shared .dd b rule. */
    --wa3-weight-tile-number-role: calc(var(--halcyon-number-weight, var(--halcyon-num-weight, 650)) + var(--halcyon-weight-shift, 0));
    /* A large standalone reading: Sensor .v reads only the global number override (fallback 600). */
    --wa3-weight-reading-role: calc(var(--halcyon-number-weight, 600) + var(--halcyon-weight-shift, 0));
    --wa3-weight-emphasis-role: calc(600 + var(--halcyon-weight-shift, 0));
    --wa3-surface-tile-role: var(--halcyon-surface-2, color-mix(in srgb, var(--primary-text-color, CanvasText) 6%, var(--ha-card-background, var(--card-background-color, Canvas))));
    --wa3-surface-raised-role: var(--halcyon-surface-3, var(--wa3-surface-tile-role));
    --wa3-surface-well-role: var(--halcyon-surface, color-mix(in srgb, var(--halcyon-text, var(--primary-text-color, CanvasText)) 8%, transparent));
    --wa3-text-primary-role: var(--halcyon-text, var(--primary-text-color, CanvasText));
    --wa3-text-secondary-role: var(--halcyon-text-2, var(--secondary-text-color, CanvasText));
    --wa3-text-muted-role: var(--halcyon-muted, var(--secondary-text-color, CanvasText));
    --wa3-text-strong-role: var(--halcyon-strong, var(--halcyon-text, var(--primary-text-color, CanvasText)));
    --wa3-accent-role: var(--halcyon-accent, var(--primary-color, CanvasText));
    --wa3-line-role: var(--halcyon-line, var(--divider-color, currentColor));
    --wa3-radius-card-role: var(--ha-card-border-radius, 12px);
    --wa3-radius-control-role: var(--ha-border-radius-md, 10px);
    --wa3-pill-role: calc(var(--halcyon-pill, 999px) * var(--halcyon-round, 1));
    --wa3-circle-role: var(--halcyon-circle, 50%);
    --wa3-tile-shadow-role: var(--halcyon-tile-shadow, none);
    --wa3-well-shadow-role: var(--halcyon-well-shadow, var(--halcyon-tile-shadow, none));
    --wa3-active-bg-role: var(--hx-g, none), var(--halcyon-on, var(--state-active-color, var(--primary-color, CanvasText)));
    --wa3-active-ink-role: var(--halcyon-on-ink, var(--halcyon-ink, var(--text-primary-color, CanvasText)));
    --wa3-active-shadow-role: var(--halcyon-on-shadow, none);
    --wa3-surface-dialog-role: var(--halcyon-dialog, var(--halcyon-surface, var(--ha-dialog-surface-background, var(--card-background-color, Canvas))));
  `;

  // Same optional gap transform Halcyon applies to its own card CSS: only fixed gaps >= 6px.
  // Fluid micro-spacing and component-owned geometry stay explicit.
  const scaleCardGaps = (css) => css.replace(/((?:^|[\s;{])(?:row-|column-)?gap:\s*)([0-9.]+px(?:\s+[0-9.]+px)?)(?=\s*[;}])/g, (match, key, value) => {
    const parts = value.split(/\s+/);
    return parts.every((part) => parseFloat(part) < 6) ? match : key + parts.map((part) => parseFloat(part) < 6 ? part : `calc(${part} * var(--halcyon-gap, 1))`).join(" ");
  });

  const CARD_CSS = scaleCardGaps(`
    :host {
      ${WA3_TYPE_TOKENS_CSS}
      ${WA3_ROLE_TOKENS_CSS}
      display: block; color: var(--wa3-text-primary-role); font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-14); font-weight: var(--wa3-weight-body-role); line-height: var(--wa3-lh-normal);
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button { font: inherit; }
    .wa3-root { display: block; container: wa3-card / inline-size; }
    .wa3-card {
      --wa3-tile-pad-y: calc(8px * var(--halcyon-pad, 1)); --wa3-tile-pad-x: calc(8px * var(--halcyon-pad, 1));
      --wa3-tile-gap: calc(10px * var(--halcyon-gap, 1)); --wa3-grid-gap: calc(12px * var(--halcyon-gap, 1)); --wa3-icon-circle: 40px;
      --wa3-card-pad: calc(22px * var(--halcyon-pad, 1));
      display: block; width: 100%; min-width: 0; padding: var(--wa3-card-pad); zoom: var(--halcyon-zoom, 1); overflow: hidden;
      background: var(--ha-card-background, var(--card-background-color, Canvas));
      color: var(--wa3-text-primary-role);
      border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, currentColor));
      border-radius: var(--wa3-radius-card-role);
      box-shadow: var(--ha-card-box-shadow, none);
      font-family: var(--wa3-font-body-role); font-weight: var(--wa3-weight-body-role);
    }
    .wa3-content { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--wa3-grid-gap); min-width: 0; }
    .wa3-card-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; min-width: 0; min-height: 48px; margin: 0 0 12px; }
    .wa3-card-title { margin: 0; min-width: 0; flex: 1 1 auto; color: var(--wa3-text-primary-role); font-family: var(--wa3-font-body-role); font-size: 21px; font-weight: var(--wa3-weight-strong-role); letter-spacing: -0.01em; line-height: 1.2; }
    .wa3-header-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; flex: 0 1 auto; margin-left: auto; min-width: 0; max-width: 100%; }
    .wa3-header-shortcut { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; min-width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: var(--wa3-circle-role); background: var(--halcyon-surface-2, color-mix(in srgb, var(--primary-color, CanvasText) 8%, var(--card-background-color, Canvas))); color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); cursor: pointer; transition: background-color .2s ease, color .2s ease, opacity .2s ease; }
    .wa3-header-shortcut .wa3-ico { width: 22px; height: 22px; --mdc-icon-size: 22px; }
    .wa3-header-shortcut .wa3-ico ha-icon, .wa3-header-shortcut .wa3-ico ha-state-icon { font-size: 22px; }
    .wa3-header-shortcut:hover:not(:disabled) { background: var(--wa3-surface-raised-role); color: var(--wa3-text-primary-role); }
    .wa3-header-shortcut[data-state="on"], .wa3-header-shortcut[data-state="on"]:hover:not(:disabled) { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); box-shadow: var(--wa3-active-shadow-role); }
    .wa3-header-shortcut:disabled { opacity: 0.5; cursor: not-allowed; }
    .wa3-muted { color: var(--wa3-text-muted-role); }
    .wa3-disabled { color: var(--disabled-text-color, var(--secondary-text-color, CanvasText)); }
    .wa3-ico { display: inline-flex; width: 24px; height: 24px; align-items: center; justify-content: center; flex: none; line-height: 0; vertical-align: middle; --mdc-icon-size: 24px; }
    .wa3-ico.small { width: 18px; height: 18px; --mdc-icon-size: 18px; }
    .wa3-ico.tiny { width: 15px; height: 15px; --mdc-icon-size: 15px; }
    .wa3-ico ha-icon, .wa3-ico ha-state-icon { display: inline-flex; align-items: center; justify-content: center; width: 1em; height: 1em; font-size: 24px; line-height: 1; color: currentColor; --mdc-icon-size: 1em; }
    .wa3-ico.small ha-icon, .wa3-ico.small ha-state-icon { font-size: 18px; }
    .wa3-ico.tiny ha-icon, .wa3-ico.tiny ha-state-icon { font-size: 15px; }
    .wa3-fallback-icon { display: inline-flex; align-items: center; justify-content: center; width: 1em; height: 1em; line-height: 0; color: currentColor; flex: none; }
    .wa3-fallback-icon svg { display: block; width: 100%; height: 100%; }
    .wa3-icon-circle { display: inline-flex; align-items: center; justify-content: center; width: var(--wa3-icon-circle, 40px); height: auto; aspect-ratio: 1 / 1; max-width: 100%; overflow: hidden; border-radius: var(--wa3-circle-role); flex: none; line-height: 0; background: var(--wa3-surface-well-role); color: var(--wa3-text-secondary-role); box-shadow: var(--wa3-well-shadow-role); }
    .wa3-icon-circle .wa3-ico { width: var(--wa3-tile-icon-size, 18px); height: var(--wa3-tile-icon-size, 18px); --mdc-icon-size: var(--wa3-tile-icon-size, 18px); }
    .wa3-icon-circle .wa3-ico ha-icon, .wa3-icon-circle .wa3-ico ha-state-icon { font-size: var(--wa3-tile-icon-size, 18px); }
    .wa3-more {
      display: inline-flex; align-items: center; gap: 5px; min-height: 44px; padding: calc(6px * var(--halcyon-pad, 1)) calc(8px * var(--halcyon-pad, 1)); margin: -6px 0;
      background: transparent; color: inherit; border: none; border-radius: var(--wa3-radius-control-role); cursor: pointer; text-align: inherit;
    }
    .wa3-more:hover { background: color-mix(in srgb, var(--wa3-text-primary-role) 8%, transparent); }
    .wa3-more:disabled { cursor: default; opacity: 0.72; }
    .wa3-more:focus-visible, button:focus-visible, [tabindex]:focus-visible, ha-switch:focus-visible, ha-slider:focus-visible {
      outline: 2px solid var(--primary-color, CanvasText); outline-offset: 2px;
    }
    .wa3-top-row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: clamp(2px, 1.3cqw, 8px); flex-wrap: wrap; row-gap: 4px; min-width: 0; padding: 0; margin: 0 0 var(--wa3-grid-gap); border-bottom: 0; font-size: var(--wa3-fs-13); }
    .wa3-connection-status { display: flex; align-items: center; flex: 0 0 auto; min-width: 0; }
    .wa3-top-date-time { display: flex; align-items: center; flex: 0 0 auto; flex-wrap: nowrap; gap: clamp(2px, 1.3cqw, 8px); justify-content: flex-end; min-width: 0; max-width: 100%; margin-left: auto; }
    .wa3-top-row .wa3-top-pill { display: inline-flex; align-items: center; gap: clamp(4px, 1.4cqw, 6px); height: 28px; min-height: 28px; min-width: 0; max-width: 100%; padding: 0 calc(clamp(3px, 2.1cqw, 11px) * var(--halcyon-pad, 1)); margin: 0; border: 0; border-radius: var(--wa3-pill-role); background: var(--halcyon-surface-2, color-mix(in srgb, var(--primary-color, CanvasText) 8%, var(--card-background-color, Canvas))); color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); font-size: clamp(var(--wa3-fs-10), 4.3cqw, var(--wa3-fs-13)); font-weight: var(--wa3-weight-body-role); line-height: var(--wa3-lh-condensed); white-space: nowrap; }
    .wa3-top-pill > .wa3-ico { display: none; }
    .wa3-top-row .wa3-top-pill:hover:not(:disabled) { background: var(--wa3-surface-raised-role); color: var(--wa3-text-primary-role); }
    .wa3-top-row .wa3-top-pill:disabled { cursor: default; opacity: 0.72; }
    .wa3-top-row .wa3-top-status { flex: 0 0 auto; margin-left: 0; padding-left: calc(clamp(3px, 2.1cqw, 11px) * var(--halcyon-pad, 1)); padding-right: calc(clamp(3px, 2.1cqw, 11px) * var(--halcyon-pad, 1)); font-size: clamp(var(--wa3-fs-10), 4.3cqw, var(--wa3-fs-13)); }
    .wa3-top-pill .wa3-status-value { font-size: var(--wa3-fs-13); line-height: var(--wa3-lh-condensed); }
    .wa3-top-pill > span[data-wa3-date], .wa3-top-pill > span[data-wa3-time] { flex: 0 0 auto; overflow: visible; text-overflow: clip; white-space: nowrap; line-height: var(--wa3-lh-condensed); font-variant-numeric: tabular-nums; text-align: center; }
    /* Reserve the width of a full date/time; unlike a fixed inline-size these are lower bounds, so text can never be clipped. */
    .wa3-top-pill > span[data-wa3-date] { min-inline-size: 11ch; }
    .wa3-top-pill > span[data-wa3-time] { min-inline-size: 6ch; }
    .wa3-top-pill .wa3-status-value { min-inline-size: 6.25em; text-align: center; }
    .wa3-top-status .wa3-status-value { min-inline-size: 0; font-size: inherit; }
    .wa3-status-dot { display: inline-block; width: clamp(4px, 1.4cqw, 6px); height: clamp(4px, 1.4cqw, 6px); flex: none; border-radius: 50%; background: var(--error-color, var(--state-icon-error-color, CanvasText)); }
    .wa3-top-status:not(.is-offline) .wa3-status-dot { background: var(--halcyon-green, var(--success-color, var(--state-active-color, var(--primary-color, CanvasText)))); }
    /* Connected status uses the neutral pill surface; only the dot carries the green state. */
    .wa3-top-status.is-offline { color: var(--error-color, var(--primary-text-color, CanvasText)); font-weight: var(--wa3-weight-medium-role); }
    .wa3-telemetry { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); grid-auto-rows: 1fr; align-items: stretch; gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); min-width: 0; margin: 0; }
    .wa3-telemetry-tile { position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 132px; overflow: hidden; container-type: inline-size; padding: calc(11px * var(--halcyon-pad, 1)) calc(13px * var(--halcyon-pad, 1)); border: 0; border-radius: calc(18px * var(--halcyon-round, 1)); background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); box-shadow: var(--wa3-tile-shadow-role); }
    .wa3-telemetry-name { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); font-size: var(--wa3-fs-14); font-weight: calc(500 + var(--halcyon-weight-shift, 0)); line-height: var(--wa3-lh-condensed); }
    .wa3-efficiency { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto; align-content: space-between; align-items: center; column-gap: clamp(4px, 2cqi, 6px); row-gap: 6px; }
    .wa3-efficiency .wa3-telemetry-name { grid-column: 1; grid-row: 1; align-self: start; }
    .wa3-efficiency-reading { grid-column: 1; grid-row: 2; align-self: end; display: inline-flex; align-items: baseline; gap: clamp(2px, 1cqi, 3px); color: var(--halcyon-text, var(--primary-text-color, CanvasText)); line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .wa3-efficiency-value { color: inherit; font-family: var(--wa3-font-reading-role); font-size: 30px; font-weight: var(--wa3-weight-reading-role); line-height: 1.1; letter-spacing: var(--halcyon-display-spacing, -0.02em); }
    .wa3-efficiency-unit { color: inherit; font-family: var(--wa3-font-reading-role); font-size: 15px; font-weight: calc(500 + var(--halcyon-weight-shift, 0)); opacity: 0.7; }
    .wa3-efficiency-gauge { grid-column: 2; grid-row: 1 / span 2; align-self: center; width: clamp(36px, 38cqi, 56px); aspect-ratio: 1; flex: none; color: var(--halcyon-accent, var(--primary-color, currentColor)); }
    .wa3-efficiency-gauge svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .wa3-gauge-tick { fill: none; stroke: currentColor; stroke-width: 5; stroke-linecap: round; stroke-opacity: 0.28; }
    .wa3-gauge-tick.is-on { stroke-opacity: 1; }
    .wa3-efficiency[data-state="unavailable"] .wa3-efficiency-gauge { color: var(--state-unavailable-color, var(--disabled-text-color, var(--secondary-text-color, CanvasText))); }
    .wa3-efficiency[data-state="unavailable"] .wa3-efficiency-reading { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); }
    .wa3-delta-tile { appearance: none; width: 100%; height: 100%; margin: 0; gap: 6px; padding-bottom: calc(28px * var(--halcyon-pad, 1)); text-align: left; cursor: pointer; transition: background-color 0.25s, color 0.25s, box-shadow 0.25s; }
    .wa3-delta-tile[data-action="more-info"]:hover { background: var(--wa3-surface-raised-role); }
    .wa3-delta-tile[data-action="more-info"]:active { transform: scale(0.98); }
    .wa3-delta-tile:disabled { cursor: default; }
    .wa3-delta-top { position: relative; z-index: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
    .wa3-delta-bubble { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: var(--wa3-circle-role); color: var(--wa3-accent-role); background: var(--wa3-surface-well-role); box-shadow: var(--wa3-well-shadow-role); }
    .wa3-delta-bubble .wa3-ico { width: 18px; height: 18px; --mdc-icon-size: 18px; }
    .wa3-delta-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); font-size: var(--wa3-fs-14); font-weight: calc(500 + var(--halcyon-weight-shift, 0)); line-height: var(--wa3-lh-condensed); }
    .wa3-delta-value { position: relative; z-index: 1; display: flex; align-items: baseline; gap: 3px; color: var(--halcyon-text, var(--primary-text-color, CanvasText)); font-family: var(--wa3-font-reading-role); font-size: 30px; font-weight: var(--wa3-weight-reading-role); letter-spacing: var(--halcyon-display-spacing, -0.02em); line-height: 1.1; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .wa3-delta-value small { margin-left: 1px; color: inherit; font-family: inherit; font-size: 15px; font-weight: calc(500 + var(--halcyon-weight-shift, 0)); opacity: 0.7; }
    .wa3-delta-tile[data-state="unavailable"] .wa3-delta-value { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); }
    .wa3-delta-graph { position: absolute; z-index: 0; left: 0; right: 0; bottom: 0; display: block; width: 100%; height: max(22px, min(38%, calc(100% - 96px))); pointer-events: none; }
    .wa3-delta-area { fill: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 18%, transparent); }
    .wa3-delta-line { fill: none; stroke: var(--halcyon-accent, var(--primary-color, CanvasText)); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .wa3-banner { display: flex; align-items: flex-start; gap: 8px; padding: calc(8px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); margin: 0; border-radius: var(--wa3-radius-control-role); border: 1px solid var(--wa3-line-role); background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); font-size: var(--wa3-fs-13); }
    .wa3-banner.error { border-color: var(--error-color, currentColor); background: color-mix(in srgb, var(--error-color, CanvasText) 12%, var(--card-background-color, Canvas)); }
    .wa3-banner.warn { border-color: var(--warning-color, currentColor); background: color-mix(in srgb, var(--warning-color, CanvasText) 12%, var(--card-background-color, Canvas)); }
    .wa3-banner.ok { border-color: var(--success-color, currentColor); background: color-mix(in srgb, var(--success-color, CanvasText) 12%, var(--card-background-color, Canvas)); }
    .wa3-metric { display: flex; flex-direction: column; justify-content: center; gap: 2px; min-width: 44px; min-height: 44px; max-width: 100%; padding: calc(4px * var(--halcyon-pad, 1)) calc(6px * var(--halcyon-pad, 1)); background: transparent; border: none; color: inherit; cursor: pointer; text-align: left; }
    .wa3-metric:disabled { cursor: default; }
    .wa3-metric-head { display: flex; align-items: center; gap: clamp(2px, 0.65cqw, 4px); color: var(--secondary-text-color, CanvasText); font-size: clamp(var(--wa3-fs-9), 2.5cqw, var(--wa3-fs-115)); line-height: var(--wa3-lh-condensed); }
    .wa3-metric-head > span:last-child { min-width: 0; overflow-wrap: break-word; text-wrap: balance; }
    .wa3-metric-head ha-state-icon, .wa3-metric-head ha-icon { color: var(--secondary-text-color, CanvasText); }
    .wa3-metric-value { color: var(--primary-text-color, CanvasText); font-size: clamp(var(--wa3-fs-12), 4.2cqw, var(--wa3-fs-16)); font-weight: var(--wa3-weight-bold-role); font-variant-numeric: tabular-nums; line-height: var(--wa3-lh-condensed); overflow-wrap: anywhere; }
    .wa3-metric-value.unavailable { color: var(--disabled-text-color, var(--secondary-text-color, CanvasText)); font-weight: var(--wa3-weight-medium-role); font-size: var(--wa3-fs-13); }
    .wa3-diagram { position: relative; min-width: 0; display: flex; justify-content: center; color: var(--secondary-text-color, CanvasText); padding: 0; margin: 0; }
    .wa3-diagram-stage { display: flex; justify-content: center; min-width: 0; width: 100%; }
    .wa3-diagram-frame { position: relative; max-width: 100%; border-radius: calc(var(--wa3-radius-card-role) + calc(6px * var(--halcyon-round, 1))); background: var(--wa3-surface-tile-role); border: 1px solid var(--wa3-line-role); box-shadow: var(--wa3-tile-shadow-role); }
    .wa3-diagram-frame.has-ratio { width: min(var(--wa3-image-width, 100%), calc(var(--wa3-image-max-height, 260px) * var(--wa3-image-ratio, 1.5))); aspect-ratio: var(--wa3-image-ratio-css, 3 / 2); }
    .wa3-diagram-frame.no-ratio { width: var(--wa3-image-width, 100%); }
    .wa3-diagram-art { position: relative; z-index: 1; width: 100%; height: 100%; border-radius: inherit; overflow: hidden; }
    .wa3-diagram-frame.no-ratio .wa3-diagram-art { height: auto; }
    .wa3-diagram-svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .wa3-diagram-frame.has-default { aspect-ratio: 3 / 2; }
    .wa3-diagram-frame.has-default .wa3-diagram-svg { width: 100%; height: 100%; aspect-ratio: 360 / 240; }
    .wa3-diagram-frame.no-ratio .wa3-diagram-svg { height: auto; max-height: var(--wa3-image-max-height, 260px); }
    .wa3-unit-image { display: block; width: 100%; height: 100%; object-fit: var(--wa3-image-fit, contain); object-position: center; }
    .wa3-diagram-frame.no-ratio .wa3-unit-image { height: auto; max-height: var(--wa3-image-max-height, 260px); object-fit: var(--wa3-image-fit, contain); }
    .wa3-diagram-plate { fill: color-mix(in srgb, var(--primary-color, CanvasText) 4%, var(--card-background-color, Canvas)); stroke: color-mix(in srgb, var(--divider-color, currentColor) 55%, transparent); stroke-width: 1; }
    .wa3-house { fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linejoin: round; stroke-dasharray: 5 5; opacity: 0.22; }
    .wa3-unit-casing { fill: var(--card-background-color, Canvas); stroke: currentColor; stroke-width: 1.8; }
    .wa3-unit-panel { fill: color-mix(in srgb, var(--primary-color, CanvasText) 5%, var(--card-background-color, Canvas)); stroke: var(--divider-color, currentColor); stroke-width: 1; }
    .wa3-unit-detail { fill: none; stroke: currentColor; stroke-width: 1.3; stroke-linecap: round; opacity: 0.72; }
    .wa3-core { fill: color-mix(in srgb, var(--info-color, var(--primary-color, CanvasText)) 10%, var(--card-background-color, Canvas)); stroke: currentColor; stroke-width: 1.2; opacity: 0.9; }
    .wa3-core-line { fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; opacity: 0.65; }
    .wa3-fan-seat { fill: color-mix(in srgb, var(--primary-color, CanvasText) 7%, var(--card-background-color, Canvas)); stroke: currentColor; stroke-width: 1.2; opacity: 0.65; }
    .wa3-stream-supply { color: var(--info-color, var(--primary-color, CanvasText)); }
    .wa3-stream-extract { color: var(--warning-color, var(--accent-color, var(--primary-color, CanvasText))); }
    .wa3-duct-base { fill: none; stroke: currentColor; stroke-width: 11; stroke-linecap: round; stroke-linejoin: round; opacity: 0.16; }
    .wa3-flow-line { fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 8 8; opacity: 0.98; }
    .wa3-flow-line.is-animating { animation: wa3-flow-dash var(--wa3-flow-duration, 1.25s) linear infinite; }
    .wa3-flow-arrow { fill: currentColor; stroke: none; }
    .wa3-diagram-overlay { position: absolute; inset: 0; z-index: 2; pointer-events: none; }
    .wa3-diagram-layer { position: absolute; inset: 0; pointer-events: none; }
    .wa3-diagram-item { position: absolute; left: var(--wa3-x, 50%); top: var(--wa3-y, 50%); transform: translate(-50%, -50%) scale(var(--wa3-item-scale, 1)); pointer-events: auto; }
    .wa3-diagram-item.wa3-metric { --wa3-metric-icon-size: clamp(12px, 5cqw, 18px); display: grid; grid-template-columns: auto minmax(min-content, 1fr); column-gap: clamp(2px, 0.98cqw, 4px); align-items: start; justify-items: stretch; width: max-content; max-width: min(28cqw, 132.6px); text-align: left; padding: calc(4px * var(--halcyon-pad, 1)) calc(6px * var(--halcyon-pad, 1)); background: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, Canvas)) 86%, transparent); border: 1px solid color-mix(in srgb, var(--divider-color, currentColor) 72%, transparent); border-radius: var(--wa3-radius-control-role); }
    .wa3-diagram-item.wa3-metric .wa3-metric-icon { display: inline-flex; align-items: flex-start; justify-content: center; width: var(--wa3-metric-icon-size); min-width: var(--wa3-metric-icon-size); height: var(--wa3-metric-icon-size); margin-top: 1px; color: var(--secondary-text-color, CanvasText); }
    .wa3-diagram-item.wa3-metric .wa3-metric-icon .wa3-ico { width: var(--wa3-metric-icon-size); height: var(--wa3-metric-icon-size); --mdc-icon-size: var(--wa3-metric-icon-size); }
    .wa3-diagram-item.wa3-metric .wa3-metric-icon ha-icon, .wa3-diagram-item.wa3-metric .wa3-metric-icon ha-state-icon { font-size: var(--wa3-metric-icon-size); }
    .wa3-diagram-item.wa3-metric .wa3-metric-body { display: flex; flex-direction: column; align-items: flex-start; gap: clamp(1px, 0.5cqw, 2px); min-width: 0; width: 100%; }
    .wa3-diagram-item.wa3-metric .wa3-metric-head { width: auto; max-width: 100%; justify-content: flex-start; text-align: left; }
    .wa3-diagram-item.wa3-metric .wa3-metric-value { width: auto; max-width: 100%; text-align: left; }
    .wa3-fan-button { display: inline-flex; align-items: center; justify-content: center; width: max(44px, var(--wa3-item-size, 48px)); height: max(44px, var(--wa3-item-size, 48px)); min-width: 44px; min-height: 44px; padding: 0; border: 0; border-radius: var(--wa3-circle-role); background: var(--wa3-surface-tile-role); color: var(--wa3-text-secondary-role); cursor: pointer; }
    .wa3-fan-button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
    .wa3-fan-button:disabled { cursor: default; opacity: 0.72; }
    .wa3-fan-rotor { display: inline-flex; align-items: center; justify-content: center; width: calc(var(--wa3-item-size, 48px) * 0.62); height: calc(var(--wa3-item-size, 48px) * 0.62); color: var(--state-icon-color, var(--secondary-text-color, CanvasText)); transform-origin: 50% 50%; }
    .wa3-fan-wheel { display: block; width: 100%; height: 100%; overflow: visible; }
    .wa3-fan-wheel .wa3-fan-blade { fill: currentColor; }
    .wa3-fan-wheel .wa3-fan-hub { fill: var(--card-background-color, Canvas); stroke: currentColor; stroke-width: 1.2; }
    .wa3-fan-rotor.is-spinning { animation: wa3-spin var(--wa3-fan-duration, 2s) linear infinite; transform-origin: 50% 50%; }
    .wa3-speed-badge { display: inline-flex; align-items: center; justify-content: center; min-width: clamp(26px, 7.68cqw, 28px); min-height: clamp(26px, 7.68cqw, 28px); padding: calc(2px * var(--halcyon-pad, 1)) calc(clamp(5px, 1.3cqw, 7px) * var(--halcyon-pad, 1)); border-radius: var(--wa3-pill-role); border: 1px solid color-mix(in srgb, var(--divider-color, currentColor) 72%, transparent); background: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, Canvas)) 90%, transparent); color: var(--primary-text-color, CanvasText); font-size: clamp(var(--wa3-fs-11), 3.06cqw, var(--wa3-fs-12)); font-weight: var(--wa3-weight-bold-role); line-height: var(--wa3-lh-condensed); font-variant-numeric: tabular-nums; white-space: nowrap; }
    .wa3-flow-badge, .wa3-extra-telemetry { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; max-width: 38%; min-width: 44px; height: clamp(30px, 8.6cqw, 44px); min-height: clamp(30px, 8.6cqw, 44px); padding: calc(clamp(2px, 0.82cqw, 3px) * var(--halcyon-pad, 1)) calc(clamp(5px, 0.98cqw, 6px) * var(--halcyon-pad, 1)); border-radius: var(--wa3-radius-control-role); border: 1px solid color-mix(in srgb, var(--divider-color, currentColor) 72%, transparent); background: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, Canvas)) 88%, transparent); color: var(--primary-text-color, CanvasText); text-align: center; line-height: var(--wa3-lh-condensed); }
    .wa3-diagram-label { transform: translate(var(--wa3-label-dx, 0px), var(--wa3-label-dy, 0px)); }
    .wa3-flow-badge .wa3-diagram-label, .wa3-extra-telemetry .wa3-diagram-label { color: var(--secondary-text-color, CanvasText); font-size: clamp(var(--wa3-fs-95), 2.61cqw, var(--wa3-fs-10)); line-height: var(--wa3-lh-condensed); }
    .wa3-flow-badge strong, .wa3-extra-telemetry .wa3-extra-value { color: var(--primary-text-color, CanvasText); font-size: var(--wa3-fs-115); font-weight: var(--wa3-weight-bold-role); font-variant-numeric: tabular-nums; line-height: var(--wa3-lh-condensed); overflow-wrap: anywhere; }
    .wa3-extra-telemetry { flex-direction: row; gap: 4px; white-space: nowrap; }
    .wa3-extra-telemetry .wa3-ico.tiny { width: 14px; height: 14px; --mdc-icon-size: 14px; }
    .wa3-extra-telemetry .wa3-extra-label { color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-10); line-height: var(--wa3-lh-condensed); }
    .wa3-labels-off .wa3-diagram-label, .wa3-item-label-off .wa3-diagram-label { display: none !important; }
    .wa3-animations-off .wa3-flow-line { animation: none !important; }
    .wa3-animations-off .wa3-fan-rotor { animation: none !important; }
    .wa3-section { display: flex; flex-direction: column; gap: var(--wa3-grid-gap); margin: 0; min-width: 0; }
    .wa3-section-head { display: flex; align-items: center; gap: 6px; margin: 0; padding-top: 0; color: var(--wa3-text-primary-role); font-family: var(--wa3-font-body-role); font-size: 17px; font-weight: var(--wa3-weight-strong-role); line-height: var(--wa3-lh-condensed); }
    .wa3-section-head .wa3-sec-ico { color: var(--secondary-text-color, CanvasText); }
    .wa3-section-title { min-width: 0; overflow-wrap: break-word; }
    .wa3-section-spacer { flex: 1 1 auto; min-width: 4px; }
    .wa3-section-body { display: flex; flex-direction: column; gap: var(--wa3-grid-gap); padding-top: 0; min-width: 0; }
    .wa3-section-collapsed > .wa3-section-body { display: none; }
    .wa3-switch-wrap { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 48px; min-height: 44px; padding: 0 2px; }
    .wa3-switch-wrap ha-switch { flex: none; display: inline-block; width: 48px; height: 28px; }
    .wa3-fallback-switch { appearance: none; -webkit-appearance: none; width: 46px; height: 26px; border-radius: var(--wa3-pill-role); border: 1px solid var(--divider-color, currentColor); background: color-mix(in srgb, var(--secondary-text-color, CanvasText) 28%, var(--card-background-color, Canvas)); position: relative; cursor: pointer; flex: none; }
    .wa3-fallback-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: var(--wa3-circle-role); background: var(--card-background-color, Canvas); border: 1px solid var(--divider-color, currentColor); transition: transform 0.18s ease; }
    .wa3-fallback-switch:checked { background: var(--primary-color, CanvasText); border-color: var(--primary-color, CanvasText); }
    .wa3-fallback-switch:checked::after { transform: translateX(20px); background: var(--text-primary-color, var(--card-background-color, Canvas)); }
    .wa3-fallback-switch:disabled { opacity: 0.5; cursor: not-allowed; }
    .wa3-status-grid { display: grid; grid-template-columns: var(--wa3-tile-cols-template, repeat(auto-fit, minmax(min(100%, 146px), 1fr))); gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); align-items: var(--wa3-tile-grid-align, stretch); min-width: 0; }
    .wa3-status-tile {
      display: flex; align-items: center; justify-content: flex-start; gap: var(--wa3-tile-gap, calc(10px * var(--halcyon-gap, 1))); min-width: 0; width: 100%; height: var(--wa3-tile-height, auto); min-height: var(--wa3-tile-min-height, 56px); padding: var(--wa3-tile-pad-y, calc(8px * var(--halcyon-pad, 1))) var(--wa3-tile-pad-x, calc(8px * var(--halcyon-pad, 1))); container-type: inline-size;
      background: var(--wa3-surface-tile-role);
      border: var(--halcyon-line-width, 1px) solid transparent; border-radius: var(--wa3-tile-radius, calc(16px * var(--halcyon-round, 1)));
      color: var(--wa3-text-primary-role); text-align: var(--wa3-tile-text-align, start); cursor: pointer; overflow: hidden; box-shadow: var(--wa3-tile-shadow-role); transition: background-color 0.25s, color 0.25s, box-shadow 0.25s;
    }
    .wa3-status-tile:active:not(:disabled) { transform: scale(0.98); }
    .wa3-status-tile:disabled { cursor: default; }
    .wa3-status-tile[data-state="unavailable"], .wa3-status-tile[data-state="unknown"], .wa3-status-tile[data-state="missing"] { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); }
    .wa3-status-tile[data-state="unavailable"] .wa3-tile-name, .wa3-status-tile[data-state="unknown"] .wa3-tile-name, .wa3-status-tile[data-state="missing"] .wa3-tile-name { color: inherit; }
    .wa3-status-tile[data-state="unavailable"] .wa3-icon-circle, .wa3-status-tile[data-state="unknown"] .wa3-icon-circle, .wa3-status-tile[data-state="missing"] .wa3-icon-circle { color: inherit; background: color-mix(in srgb, currentColor 8%, transparent); }
    .wa3-status-tile[data-wa3-icon-position="start"] { flex-direction: column; align-items: flex-start; justify-content: space-between; gap: 8px; }
    .wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-head { display: flex; flex-wrap: wrap; align-items: center; column-gap: 7px; row-gap: 2px; width: 100%; min-width: 0; max-width: 100%; }
    .wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-head .wa3-tile-name { flex: 1 1 0; width: auto; min-width: min-content; max-width: 100%; }
    .wa3-status-tile[data-wa3-icon-position="start"] .wa3-tile-copy { flex: 0 0 auto; justify-content: flex-start; width: 100%; padding-left: calc(3px * var(--halcyon-pad, 1)); }
    .wa3-status-tile[data-wa3-icon-position="top"] { flex-direction: column; align-items: center; justify-content: center; gap: var(--wa3-tile-gap, calc(6px * var(--halcyon-gap, 1))); }
    .wa3-status-tile[data-wa3-icon-position="top"] .wa3-tile-copy { flex: 0 1 auto; width: 100%; gap: var(--wa3-tile-copy-gap, 4px); }
    .wa3-status-tile[data-wa3-icon-position="end"] .wa3-icon-circle { order: 2; }
    .wa3-status-tile[data-wa3-icon-position="end"] .wa3-tile-copy { order: 1; }
    .wa3-status-tile[data-wa3-variant="outlined"] { background: transparent; border-color: var(--halcyon-accent, var(--primary-color, CanvasText)); }
    .wa3-status-tile[data-wa3-variant="outlined"]:hover { background: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 8%, transparent); }
    .wa3-status-tile[data-wa3-variant="flat"] { background: transparent; border-color: transparent; box-shadow: none; }
    .wa3-status-tile[data-wa3-variant="flat"]:hover { background: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 8%, transparent); }
    .wa3-status-tile[data-wa3-variant="accent"] { background: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 12%, var(--halcyon-surface-2, var(--ha-card-background, var(--card-background-color, Canvas)))); border-color: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 45%, transparent); }
    .wa3-status-tile[data-wa3-variant="accent"]:hover { background: color-mix(in srgb, var(--halcyon-accent, var(--primary-color, CanvasText)) 18%, var(--halcyon-surface-2, var(--ha-card-background, var(--card-background-color, Canvas)))); }
    .wa3-status-tile[data-state="on"] { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); border-color: transparent; box-shadow: var(--wa3-active-shadow-role); }
    .wa3-status-tile[data-state="on"] .wa3-icon-circle { background: color-mix(in srgb, currentColor 12%, transparent); color: inherit; }
    .wa3-status-tile[data-state="on"] .wa3-tile-name, .wa3-status-tile[data-state="on"] .wa3-tile-value, .wa3-status-tile[data-state="on"] .wa3-tile-helper, .wa3-status-tile[data-state="on"] .wa3-tile-unit { color: inherit; }
    .wa3-tile-copy { display: flex; flex-direction: column; align-items: var(--wa3-tile-copy-align, flex-start); justify-content: center; gap: var(--wa3-tile-copy-gap, 2px); min-width: 0; max-width: 100%; width: auto; flex: 1 1 auto; text-align: var(--wa3-tile-text-align, start); }
    .wa3-tile-name { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; width: 100%; min-width: 0; max-width: 100%; max-height: calc(2 * 1.25em); overflow: hidden; color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); font-family: var(--wa3-font-label-role); font-size: var(--wa3-tile-label-size, var(--ha-font-size-m, 14px)); font-weight: var(--wa3-weight-medium-role); line-height: 1.25; white-space: normal; overflow-wrap: normal; word-break: normal; hyphens: manual; text-overflow: clip; }
    .wa3-tile-value { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: var(--wa3-tile-copy-align, flex-start); gap: 3px; width: 100%; min-width: 0; max-width: 100%; color: var(--wa3-text-primary-role); line-height: 1.2; font-variant-numeric: tabular-nums; }
    .wa3-tile-value-number { min-width: 0; max-width: 100%; color: inherit; font-family: var(--wa3-font-reading-number-role); font-size: var(--wa3-tile-value-size, 19px); font-weight: var(--wa3-weight-tile-number-role); line-height: 1.2; letter-spacing: var(--halcyon-num-spacing, -0.01em); overflow-wrap: anywhere; }
    .wa3-tile-unit { flex: none; color: inherit; font-family: var(--wa3-font-reading-number-role); font-size: 12px; font-weight: calc(600 + var(--halcyon-weight-shift, 0)); line-height: 1.2; letter-spacing: var(--halcyon-num-spacing, -0.01em); opacity: 0.8; }
    .wa3-tile-helper { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); font-size: var(--wa3-tile-helper-size, var(--wa3-fs-11)); line-height: var(--wa3-lh-condensed); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    .wa3-tile-value.unavailable { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); }
    .wa3-tile-value.unavailable .wa3-tile-value-number { color: var(--halcyon-muted, var(--secondary-text-color, CanvasText)); }
    /* Halcyon Devices .dd b: tabular readings drop from 19 to 17 px when the card itself is 520 px or narrower. */
    @container wa3-card (max-width: 520px) { .wa3-tile-value-number { font-size: var(--wa3-tile-value-narrow-size, var(--wa3-tile-value-size, 19px)); } }
    .wa3-extra-groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr)); gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); }
    .wa3-extra-group { min-width: 0; }
    .wa3-extra-group-title { display: flex; align-items: center; gap: 4px; color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-11); line-height: var(--wa3-lh-condensed); margin-bottom: 4px; }
    .wa3-extra-row { display: flex; flex-wrap: wrap; gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); }
    .wa3-extra-chip { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 44px; min-width: 44px; padding: calc(4px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); border-radius: var(--wa3-pill-role); border: 0; background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); font-size: var(--wa3-fs-11); font-weight: var(--wa3-weight-emphasis-role); line-height: var(--wa3-lh-condensed); cursor: pointer; }
    .wa3-extra-chip .wa3-ico { width: 18px; height: 18px; --mdc-icon-size: 18px; }
    .wa3-extra-chip strong { font-weight: var(--wa3-weight-bold-role); }
    .wa3-schedule-board { container-type: inline-size; --wa3-schedule-head-bg: var(--wa3-surface-raised-role); display: flex; flex-direction: column; gap: var(--wa3-grid-gap); min-width: 0; overflow: visible; border: none; border-radius: 0; background: transparent; }
    .wa3-schedule-nav { position: relative; z-index: 1; display: flex; justify-content: center; align-items: center; width: 100%; min-width: 0; margin: 0; padding: calc(4px * var(--halcyon-pad, 1)) 0; border: none; border-radius: 0; background: transparent; overflow: visible; }
    .wa3-days { display: grid; grid-template-columns: minmax(2px, 1fr) repeat(7, minmax(0, 44px) minmax(2px, 1fr)); justify-items: center; align-items: center; column-gap: 0; row-gap: 0; width: 100%; min-width: 0; margin: 0; padding: 0; }
    .wa3-days > .wa3-day:nth-child(1) { grid-column: 2; }
    .wa3-days > .wa3-day:nth-child(2) { grid-column: 4; }
    .wa3-days > .wa3-day:nth-child(3) { grid-column: 6; }
    .wa3-days > .wa3-day:nth-child(4) { grid-column: 8; }
    .wa3-days > .wa3-day:nth-child(5) { grid-column: 10; }
    .wa3-days > .wa3-day:nth-child(6) { grid-column: 12; }
    .wa3-days > .wa3-day:nth-child(7) { grid-column: 14; }
    .wa3-day { position: relative; width: 100%; min-width: 0; max-width: none; height: auto; aspect-ratio: 1 / 1; margin: 0; padding: 0; border-radius: var(--wa3-circle-role); border: 0; background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); font-size: var(--wa3-fs-13); font-weight: var(--wa3-weight-emphasis-role); line-height: var(--wa3-lh-condensed); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: clamp(1px, 0.82cqw, 3px); }
    .wa3-day:hover { background: var(--wa3-surface-raised-role); }
    .wa3-day[aria-selected="true"] { background: var(--wa3-active-bg-role); border-color: transparent; color: var(--wa3-active-ink-role); box-shadow: var(--wa3-active-shadow-role); }
    .wa3-day.is-today::after { content: ""; position: absolute; left: 50%; bottom: -4px; width: 8px; height: 2px; border-radius: var(--wa3-pill-role); background: var(--wa3-accent-role); transform: translateX(-50%); pointer-events: none; }
    .wa3-day:focus-visible { outline-offset: 2px; }
    .wa3-day:disabled { opacity: 0.55; cursor: not-allowed; }
    .wa3-schedule-board > .wa3-empty, .wa3-schedule-board > .wa3-banner { margin: 0; }
    .wa3-schedule-panel > .wa3-banner { margin: calc(8px * var(--halcyon-pad, 1)); }
    .wa3-schedule-error { display: flex; align-items: center; gap: 6px; margin-top: 0; padding: calc(6px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); border-radius: var(--wa3-radius-control-role); border: 1px solid color-mix(in srgb, var(--error-color, currentColor) 55%, transparent); background: color-mix(in srgb, var(--error-color, CanvasText) 8%, var(--card-background-color, Canvas)); color: var(--error-color, CanvasText); font-size: var(--wa3-fs-125); line-height: var(--wa3-lh-normal); }
    .wa3-schedule-panel { min-width: 0; }
    .wa3-schedule-wrap { border: 1px solid var(--wa3-line-role); border-radius: var(--wa3-radius-card-role); background: var(--wa3-surface-tile-role); box-shadow: var(--wa3-tile-shadow-role); color: var(--wa3-text-primary-role); overflow: hidden; }
    .wa3-schedule-table { width: 100%; border-collapse: collapse; table-layout: fixed; background: transparent; color: var(--wa3-text-primary-role); }
    .wa3-schedule-table col.wa3-col-period { width: 50%; }
    .wa3-schedule-table col.wa3-col-speed { width: 25%; }
    .wa3-schedule-table col.wa3-col-temp { width: 25%; }
    .wa3-schedule-table thead th { background: var(--wa3-schedule-head-bg); color: var(--wa3-text-primary-role); padding: calc(8px * var(--halcyon-pad, 1)) calc(4px * var(--halcyon-pad, 1)); text-align: center; font-weight: var(--wa3-weight-emphasis-role); font-size: var(--wa3-fs-15); line-height: var(--wa3-lh-condensed); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wa3-schedule-table tbody td { padding: 0; border: 0; vertical-align: middle; }
    .wa3-schedule-table tbody .wa3-schedule-cell { width: 100%; }
    .wa3-schedule-table tbody td:last-child .wa3-schedule-cell { border-right: none; }
    .wa3-schedule-table tbody tr:last-child .wa3-schedule-cell { border-bottom: none; }
    .wa3-schedule-table { max-width: 100%; min-width: 0; }
    .wa3-schedule-table th, .wa3-schedule-table td { min-width: 0; overflow: hidden; }
    .wa3-schedule-cell { max-width: 100%; margin: 0; }
    .wa3-sr-only { position: absolute !important; width: 1px !important; height: 1px !important; padding: 0 !important; margin: -1px !important; overflow: hidden !important; clip: rect(0, 0, 0, 0) !important; white-space: nowrap !important; border: 0 !important; }
    .wa3-settings-note { margin-top: 0; font-size: var(--wa3-fs-12); }
    .wa3-schedule-grid { display: grid; grid-template-columns: 2fr 1fr 1fr; width: 100%; }
    .wa3-schedule-th { background: var(--wa3-surface-raised-role); color: var(--wa3-text-primary-role); padding: calc(8px * var(--halcyon-pad, 1)) calc(4px * var(--halcyon-pad, 1)); text-align: center; font-weight: var(--wa3-weight-emphasis-role); font-size: var(--wa3-fs-15); line-height: var(--wa3-lh-condensed); }
    .wa3-schedule-row { display: contents; }
    .wa3-schedule-cell { min-width: 0; min-height: 44px; padding: calc(12px * var(--halcyon-pad, 1)) calc(6px * var(--halcyon-pad, 1)); border: none; border-top: 1px solid var(--wa3-line-role); border-right: 1px solid var(--wa3-line-role); background: transparent; color: var(--wa3-text-primary-role); font-size: var(--wa3-fs-15); font-weight: var(--wa3-weight-emphasis-role); line-height: var(--wa3-lh-condensed); text-align: center; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: clamp(2px, 0.82cqw, 4px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .wa3-schedule-cell:nth-child(3n) { border-right: none; }
    .wa3-schedule-cell:hover:not(:disabled) { background: var(--wa3-surface-raised-role); }
    .wa3-schedule-cell:disabled { cursor: not-allowed; color: var(--disabled-text-color, var(--secondary-text-color, CanvasText)); }
    /* Both states are driven by the schedule board's own inline-size, not the viewport. */
    @container (max-width: 307px) {
      .wa3-days { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; column-gap: calc(4px * var(--halcyon-gap, 1)); row-gap: calc(6px * var(--halcyon-gap, 1)); width: 100%; max-width: calc(176px + 12px * var(--halcyon-gap, 1)); margin-inline: auto; }
      .wa3-days > .wa3-day { flex: 0 0 min(44px, calc(25% - calc(4px * var(--halcyon-gap, 1)) * 0.75)); width: auto; height: auto; aspect-ratio: 1 / 1; }
    }
    @container (max-width: 260px) {
      .wa3-schedule-table, .wa3-schedule-table tbody { display: block; width: 100%; }
      .wa3-schedule-table colgroup, .wa3-schedule-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .wa3-schedule-table tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
      .wa3-schedule-table tbody td { display: block; min-width: 0; overflow: visible; }
      .wa3-schedule-table tbody td:first-child { grid-column: 1 / -1; }
      .wa3-schedule-table tbody td:first-child .wa3-schedule-cell { border-right: none; }
      .wa3-schedule-cell[data-wa3-cell-label]::before { content: attr(data-wa3-cell-label); flex: none; color: var(--wa3-text-muted-role); font-size: var(--wa3-fs-10); font-weight: var(--wa3-weight-medium-role); }
    }
    .wa3-settings-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); }
    .wa3-setting-tile { display: flex; flex-direction: column; gap: calc(8px * var(--halcyon-gap, 1)); min-width: 0; padding: calc(12px * var(--halcyon-pad, 1)); border-radius: calc(20px * var(--halcyon-round, 1)); border: 0; background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); box-shadow: var(--wa3-tile-shadow-role); }
    .wa3-setting-number { appearance: none; -webkit-appearance: none; width: 100%; font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .wa3-setting-number:hover:not(:disabled) { background: var(--wa3-surface-raised-role); }
    .wa3-setting-number:disabled { cursor: not-allowed; opacity: 0.62; }
    .wa3-setting-top { display: flex; align-items: center; gap: calc(12px * var(--halcyon-gap, 1)); min-width: 0; flex: 1 1 auto; }
    .wa3-setting-icon-btn { flex: none; width: 44px; height: 44px; min-width: 44px; min-height: 44px; display: inline-flex; align-items: center; justify-content: center; line-height: 0; border-radius: var(--wa3-circle-role); border: 0; background: var(--wa3-surface-well-role); color: var(--wa3-text-secondary-role); box-shadow: var(--wa3-well-shadow-role); cursor: pointer; padding: 0; }
    .wa3-setting-icon-btn .wa3-ico { margin: 0; flex: none; }
    .wa3-setting-icon-btn:hover:not(:disabled) { background: var(--wa3-surface-raised-role); color: var(--wa3-text-primary-role); }
    .wa3-setting-tile[data-state="on"], .wa3-setting-tile[data-active="true"] { background: var(--wa3-active-bg-role); color: var(--wa3-active-ink-role); border-color: transparent; box-shadow: var(--wa3-active-shadow-role); }
    .wa3-setting-number[data-active="true"]:hover:not(:disabled) { background: var(--wa3-active-bg-role); }
    .wa3-setting-tile[data-state="on"] .wa3-setting-name, .wa3-setting-tile[data-state="on"] .wa3-setting-value, .wa3-setting-tile[data-active="true"] .wa3-setting-name, .wa3-setting-tile[data-active="true"] .wa3-setting-value { color: inherit; }
    .wa3-setting-icon-btn[aria-pressed="true"], .wa3-setting-icon-btn[aria-checked="true"], .wa3-setting-tile[data-state="on"] .wa3-setting-icon-btn, .wa3-setting-tile[data-active="true"] .wa3-setting-icon-btn { background: color-mix(in srgb, currentColor 12%, transparent); color: inherit; }
    .wa3-setting-icon-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .wa3-setting-info-btn { flex: 1 1 auto; min-width: 0; min-height: 44px; padding: 0; background: transparent; border: none; color: inherit; text-align: left; cursor: pointer; display: flex; flex-direction: column; justify-content: center; gap: 2px; }
    .wa3-setting-info-btn:disabled { cursor: default; }
    .wa3-setting-name { color: var(--wa3-text-primary-role); font-size: var(--wa3-fs-14); line-height: var(--wa3-lh-condensed); overflow-wrap: break-word; }
    .wa3-setting-value { color: var(--wa3-text-muted-role); font-size: var(--wa3-fs-12); line-height: var(--wa3-lh-condensed); overflow-wrap: anywhere; }
    .wa3-setting-value.unavailable { color: var(--wa3-text-muted-role); opacity: 0.72; }
    .wa3-setting-number .wa3-setting-info-btn { cursor: inherit; }
    .wa3-custom-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); }
    .wa3-custom-tile { display: flex; flex-direction: column; gap: 3px; min-width: 0; padding: calc(10px * var(--halcyon-pad, 1)); border-radius: calc(20px * var(--halcyon-round, 1)); border: 0; background: var(--wa3-surface-tile-role); color: var(--wa3-text-primary-role); box-shadow: var(--wa3-tile-shadow-role); text-align: left; cursor: pointer; }
    .wa3-custom-tile.variant-outlined { background: transparent; border: 1px solid var(--wa3-accent-role); box-shadow: none; }
    .wa3-custom-tile.variant-elevated { background: var(--wa3-surface-raised-role); box-shadow: var(--wa3-tile-shadow-role); }
    .wa3-custom-tile.variant-flat { background: transparent; border-color: transparent; box-shadow: none; }
    .wa3-custom-head { display: flex; align-items: center; gap: 5px; color: var(--wa3-text-muted-role); font-size: var(--wa3-fs-12); line-height: var(--wa3-lh-condensed); }
    .wa3-custom-value { color: var(--wa3-text-primary-role); font-family: var(--wa3-font-reading-role); font-size: var(--wa3-fs-21); font-weight: var(--wa3-weight-reading-role); line-height: 1.1; letter-spacing: var(--halcyon-display-spacing, -0.02em); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .wa3-custom-helper { color: var(--wa3-text-muted-role); font-size: var(--wa3-fs-11); line-height: var(--wa3-lh-condensed); }
    .wa3-error-list { display: grid; gap: var(--wa3-grid-gap) var(--wa3-compat-gap-x, var(--wa3-grid-gap)); }
    .wa3-error-item { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: calc(6px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); border-radius: var(--wa3-radius-control-role); border: 1px solid var(--error-color, currentColor); background: color-mix(in srgb, var(--error-color, CanvasText) 10%, var(--card-background-color, Canvas)); color: var(--primary-text-color, CanvasText); text-align: left; cursor: pointer; }
    .wa3-error-item ha-state-icon, .wa3-error-item ha-icon, .wa3-error-item .wa3-fallback-icon { color: var(--state-icon-error-color, var(--error-color, CanvasText)); }
    .wa3-diagnostics-section { min-width: 0; }
    .wa3-diagnostics {
      --wa3-diag-bg: var(--wa3-surface-tile-role);
      --wa3-diag-hover: var(--wa3-surface-raised-role);
      --wa3-diag-rule: var(--wa3-line-role);
      --wa3-diag-muted: var(--wa3-text-muted-role);
      --wa3-diag-value: var(--wa3-text-primary-role);
      --wa3-diag-strong: var(--wa3-text-strong-role);
      --wa3-diag-chevron-bg: var(--wa3-surface-raised-role);
      --wa3-diag-well-bg: var(--wa3-surface-well-role);
      --wa3-diag-well-ink: var(--wa3-text-secondary-role);
      --wa3-diag-radius: calc(18px * var(--halcyon-round, 1));
      --wa3-diag-radius-sm: calc(var(--wa3-diag-radius) * 0.55);
      --wa3-diag-shadow: var(--wa3-tile-shadow-role);
      --wa3-diag-well-shadow: var(--wa3-well-shadow-role);
      --wa3-diag-focus: var(--wa3-accent-role);
      min-width: 0; border-radius: var(--wa3-diag-radius); background: var(--wa3-diag-bg); box-shadow: var(--wa3-diag-shadow);
    }
    .wa3-diag-summary {
      display: flex; align-items: center; gap: calc(11px * var(--halcyon-gap, 1)); min-height: 64px;
      padding: calc(10px * var(--halcyon-pad, 1)) calc(12px * var(--halcyon-pad, 1));
      border: 0; border-radius: var(--wa3-diag-radius);
      background: var(--wa3-diag-bg); color: var(--wa3-diag-strong);
      font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-16); font-weight: var(--wa3-weight-emphasis-role); line-height: var(--wa3-lh-condensed);
      list-style: none; cursor: pointer; transition: background-color 0.2s ease, color 0.2s ease;
    }
    .wa3-diag-summary:hover { background: var(--wa3-diag-hover); }
    .wa3-diag-summary::-webkit-details-marker { display: none; }
    .wa3-diag-summary:focus-visible { outline: 2px solid var(--wa3-diag-focus); outline-offset: 2px; }
    .wa3-diag-summary-title { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
    .wa3-diag-chevron { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 28px; height: 28px; margin-left: auto; border-radius: var(--wa3-circle-role); background: var(--wa3-diag-chevron-bg); color: var(--wa3-diag-strong); box-shadow: var(--wa3-diag-well-shadow); line-height: 0; transition: transform 0.2s ease; }
    .wa3-diagnostics[open] > .wa3-diag-summary { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
    .wa3-diagnostics[open] > .wa3-diag-summary .wa3-diag-chevron { transform: rotate(180deg); }
    .wa3-diag-body { min-width: 0; }
    .wa3-diagnostics[open] > .wa3-diag-body { animation: wa3-diag-reveal 0.22s ease-out; }
    .wa3-diag-well { background: var(--wa3-diag-well-bg); color: var(--wa3-diag-well-ink); box-shadow: var(--wa3-diag-well-shadow); }
    .wa3-diag-panel { display: flex; flex-direction: column; gap: var(--wa3-grid-gap); min-width: 0; padding: calc(13px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)) calc(11px * var(--halcyon-pad, 1)); border: 0; border-radius: 0 0 var(--wa3-diag-radius) var(--wa3-diag-radius); background: var(--wa3-diag-bg); color: var(--wa3-diag-muted); font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-12); line-height: 1.45; overflow: hidden; }
    .wa3-diag-group { display: flex; flex-direction: column; gap: var(--wa3-grid-gap); min-width: 0; }
    .wa3-diag-group + .wa3-diag-group { border-top: 1px solid var(--wa3-diag-rule); }
    .wa3-diag-group-title { margin: 0; padding: 0 calc(6px * var(--halcyon-pad, 1)); color: var(--wa3-diag-strong); font-family: var(--wa3-font-label-role); font-size: var(--wa3-fs-10); font-weight: var(--wa3-weight-emphasis-role); line-height: var(--wa3-lh-condensed); letter-spacing: var(--halcyon-label-spacing, normal); text-transform: var(--halcyon-label-case, none); overflow-wrap: anywhere; }
    .wa3-diag-rows { display: flex; flex-direction: column; gap: var(--wa3-grid-gap); min-width: 0; }
    .wa3-diag-row { display: flex; flex-direction: column; align-items: stretch; gap: 2px; width: 100%; min-width: 0; margin: 0; padding: calc(4px * var(--halcyon-pad, 1)) calc(6px * var(--halcyon-pad, 1)); border: 0; border-radius: var(--wa3-diag-radius-sm); background: transparent; color: var(--wa3-diag-muted); font: inherit; line-height: inherit; text-align: left; }
    .wa3-diag-key { display: block; width: 100%; max-width: 100%; min-width: 0; color: var(--wa3-diag-muted); font-family: var(--wa3-font-label-role); font-size: var(--wa3-fs-10); font-weight: var(--wa3-weight-medium-role); line-height: 1.45; letter-spacing: var(--halcyon-label-spacing, normal); text-transform: uppercase; overflow-wrap: anywhere; }
    .wa3-diag-value { display: block; width: 100%; max-width: 100%; min-width: 0; color: var(--wa3-diag-value); font-family: var(--wa3-font-meta-number-role); font-size: var(--wa3-fs-12); font-weight: calc(var(--halcyon-num-weight, var(--wa3-fw-bold)) + var(--halcyon-weight-shift, 0)); font-variant-numeric: tabular-nums; line-height: 1.45; letter-spacing: var(--halcyon-num-spacing, normal); overflow-wrap: anywhere; white-space: normal; }
    .wa3-diag-row[data-tone="danger"] .wa3-diag-value { color: var(--wa3-diag-strong); font-weight: var(--wa3-weight-emphasis-role); }
    .wa3-diag-row[data-tone="ok"] .wa3-diag-value { color: var(--success-color, var(--state-active-color, var(--wa3-diag-value))); }
    .wa3-diag-row[data-tone="warn"] .wa3-diag-value { color: var(--warning-color, var(--wa3-diag-value)); }
    .wa3-diag-row[data-tone="muted"] .wa3-diag-value { color: var(--wa3-diag-muted); font-weight: var(--wa3-weight-body-role); }
    .wa3-diag-row[data-empty="true"] .wa3-diag-value { color: var(--wa3-diag-muted); font-weight: var(--wa3-weight-body-role); }
    .wa3-empty { padding: calc(8px * var(--halcyon-pad, 1)) 0; color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-13); }
    .wa3-fatal { padding: calc(12px * var(--halcyon-pad, 1)); border: 1px solid var(--error-color, currentColor); border-radius: var(--wa3-radius-card-role); background: color-mix(in srgb, var(--error-color, CanvasText) 12%, var(--card-background-color, Canvas)); color: var(--primary-text-color, CanvasText); }
    .wa3-fatal ul { margin: 6px 0 0; padding-left: 18px; }
    @keyframes wa3-diag-reveal { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
    @keyframes wa3-flow-dash { to { stroke-dashoffset: -32; } }
    @keyframes wa3-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) {
      .wa3-root *, .wa3-root *::before, .wa3-root *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
    }
  `);

  const MODAL_CSS = scaleCardGaps(`
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button { font: inherit; }
    .wa3-modal-content {
      ${WA3_TYPE_TOKENS_CSS}
      ${WA3_ROLE_TOKENS_CSS}
      display: flex; flex-direction: column; gap: 18px; padding: calc(16px * var(--halcyon-pad, 1)) calc(4px * var(--halcyon-pad, 1)) calc(8px * var(--halcyon-pad, 1)); color: var(--primary-text-color, CanvasText); font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-14); font-weight: var(--wa3-weight-body-role); line-height: var(--wa3-lh-normal); text-align: center;
    }
    .wa3-modal-value { color: var(--wa3-text-primary-role); font-family: var(--wa3-font-reading-role); font-size: var(--wa3-fs-32); font-weight: var(--wa3-weight-reading-role); line-height: 1.1; letter-spacing: var(--halcyon-display-spacing, -0.02em); font-variant-numeric: tabular-nums; text-align: center; overflow-wrap: anywhere; }
    .wa3-modal-number-field { display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-13); line-height: var(--wa3-lh-condensed); }
    .wa3-modal-number { width: 116px; min-height: 44px; padding: calc(6px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); border: 1px solid var(--divider-color, currentColor); border-radius: var(--wa3-radius-control-role); background: var(--input-fill-color, color-mix(in srgb, var(--primary-color, CanvasText) 6%, var(--card-background-color, Canvas))); color: var(--primary-text-color, CanvasText); font: inherit; font-size: var(--wa3-fs-16); font-weight: var(--wa3-weight-bold-role); line-height: var(--wa3-lh-condensed); text-align: center; font-variant-numeric: tabular-nums; }
    .wa3-modal-number:focus-visible { outline: 2px solid var(--primary-color, CanvasText); outline-offset: 2px; }
    .wa3-time-fields { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; max-width: 240px; min-width: 0; margin: 0 auto; }
    .wa3-time-field { flex: 1 1 0; width: 0; max-width: 92px; min-width: 0; height: 56px; display: flex; flex-direction: column; align-items: stretch; justify-content: center; gap: 1px; padding: calc(5px * var(--halcyon-pad, 1)) calc(10px * var(--halcyon-pad, 1)); border: 1px solid var(--divider-color, currentColor); border-radius: var(--wa3-radius-control-role); background: var(--input-fill-color, color-mix(in srgb, var(--primary-color, CanvasText) 6%, var(--card-background-color, Canvas))); color: var(--primary-text-color, CanvasText); cursor: text; }
    .wa3-time-field:focus-within { outline: 2px solid var(--primary-color, CanvasText); outline-offset: 2px; }
    .wa3-time-field.is-invalid { border-color: var(--error-color, CanvasText); }
    .wa3-time-label { color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-11); font-weight: var(--wa3-weight-medium-role); line-height: var(--wa3-lh-condensed); pointer-events: none; }
    .wa3-time-input { display: block; width: 100%; min-width: 0; height: 28px; padding: 0; margin: 0; border: 0; outline: 0; background: transparent; color: var(--primary-text-color, CanvasText); font: inherit; font-size: var(--wa3-fs-20); font-weight: var(--wa3-weight-bold-role); line-height: 28px; text-align: left; font-variant-numeric: tabular-nums; appearance: textfield; -moz-appearance: textfield; }
    .wa3-time-input::-webkit-inner-spin-button, .wa3-time-input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    .wa3-time-separator { flex: none; width: 12px; text-align: center; color: var(--primary-text-color, CanvasText); font-size: var(--wa3-fs-22); font-weight: var(--wa3-weight-bold-role); line-height: 1; }
    .wa3-modal-slider { display: flex; justify-content: center; align-items: center; min-height: 240px; padding: calc(8px * var(--halcyon-pad, 1)) 0; }
    .wa3-modal-slider ha-slider { width: 100px; height: 240px; }
    .wa3-modal-slider input[type="range"].wa3-vrange { writing-mode: vertical-lr; direction: rtl; width: 56px; height: 240px; min-height: 240px; accent-color: var(--primary-color, CanvasText); cursor: pointer; }
    .wa3-modal-timeline { padding: calc(4px * var(--halcyon-pad, 1)) 0; }
    .wa3-vslider-area { display: flex; justify-content: center; align-items: center; gap: 12px; min-height: 240px; padding: calc(8px * var(--halcyon-pad, 1)) 0; }
    .wa3-vslider-wrap { display: flex; justify-content: center; align-items: center; height: 240px; }
    .wa3-vslider, ha-slider.wa3-vslider { width: 100px; height: 240px; }
    input.wa3-vrange { writing-mode: vertical-lr; direction: rtl; width: 56px; height: 240px; min-height: 240px; accent-color: var(--primary-color, CanvasText); cursor: pointer; }
    .wa3-vslider-scale { display: flex; flex-direction: column; justify-content: space-between; height: 240px; color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-12); font-variant-numeric: tabular-nums; }
    .wa3-period-area { padding: calc(4px * var(--halcyon-pad, 1)) 0; }
    .wa3-modal-close:focus-visible { outline: 2px solid var(--primary-color, CanvasText); outline-offset: 2px; }
    .wa3-modal-error { color: var(--error-color, CanvasText); font-size: var(--wa3-fs-13); text-align: center; min-height: 18px; }
    .wa3-modal-fallback {
      ${WA3_TYPE_TOKENS_CSS}
      ${WA3_ROLE_TOKENS_CSS}
      font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-14); font-weight: var(--wa3-weight-body-role); line-height: var(--wa3-lh-normal);
      position: fixed; inset: 0; z-index: 2147483000; display: flex; align-items: center; justify-content: center; padding: calc(16px * var(--halcyon-pad, 1)); background: color-mix(in srgb, var(--primary-background-color, Canvas) 72%, transparent); }
    .wa3-modal-panel { width: min(100%, 400px); max-height: calc(100vh - 32px); overflow: auto; background: var(--wa3-surface-dialog-role); color: var(--wa3-text-primary-role); border: 1px solid var(--wa3-line-role); border-radius: var(--ha-dialog-border-radius, var(--wa3-radius-card-role)); box-shadow: var(--ha-card-box-shadow, none); padding: calc(18px * var(--halcyon-pad, 1)); position: relative; }
    .wa3-modal-head { display: flex; align-items: flex-start; gap: 10px; padding-right: 36px; text-align: left; }
    .wa3-modal-head-text { min-width: 0; }
    .wa3-modal-subtitle { color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-13); line-height: var(--wa3-lh-normal); }
    .wa3-modal-title { color: var(--wa3-text-primary-role); font-family: var(--wa3-font-heading-role); font-size: var(--wa3-fs-22); font-weight: var(--wa3-weight-strong-role); line-height: var(--wa3-lh-condensed); letter-spacing: var(--halcyon-display-spacing, -0.02em); }
    .wa3-modal-close { position: absolute; top: 8px; right: 8px; width: 44px; height: 44px; display: grid; place-items: center; border: none; border-radius: var(--wa3-circle-role); background: transparent; color: var(--primary-text-color, CanvasText); cursor: pointer; font-size: 22px; line-height: 1; }
    .wa3-modal-close:hover { background: color-mix(in srgb, var(--wa3-text-primary-role) 10%, transparent); }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `);

  const PERIOD_CSS = scaleCardGaps(`
    :host {
      ${WA3_TYPE_TOKENS_CSS}
      ${WA3_ROLE_TOKENS_CSS}
      display: block; color: var(--primary-text-color, CanvasText); font-family: var(--wa3-font-body-role); font-size: var(--wa3-fs-12); font-weight: var(--wa3-weight-body-role); line-height: var(--wa3-lh-normal);
    }
    * { box-sizing: border-box; }
    .wrap { padding: 0 calc(16px * var(--halcyon-pad, 1)); }
    .labels { position: relative; height: 34px; color: var(--secondary-text-color, CanvasText); font-size: var(--wa3-fs-12); }
    .label { position: absolute; top: 0; transform: translateX(-50%); white-space: nowrap; }
    .tick { position: absolute; top: 18px; width: 1px; height: 10px; background: var(--divider-color, currentColor); }
    .timeline { position: relative; height: 52px; touch-action: none; user-select: none; --wa3-pct-start: 0%; --wa3-pct-end: 100%; }
    .track { position: absolute; left: 0; right: 0; top: 22px; height: 8px; border-radius: calc(4px * var(--halcyon-round, 1)); background: var(--divider-color, currentColor); }
    .range { position: absolute; top: 22px; height: 8px; border-radius: calc(4px * var(--halcyon-round, 1)); background: var(--primary-color, CanvasText); left: var(--wa3-pct-start); width: calc(var(--wa3-pct-end) - var(--wa3-pct-start)); }
    .handle { position: absolute; top: 14px; width: 24px; height: 24px; margin-left: -12px; border: 2px solid var(--primary-text-color, CanvasText); border-radius: var(--wa3-circle-role); background: var(--primary-color, CanvasText); touch-action: none; cursor: grab; padding: 0; }
    .handle:active { cursor: grabbing; }
    .handle:focus-visible { outline: 2px solid var(--primary-color, CanvasText); outline-offset: 3px; }
    .handle.disabled { background: var(--disabled-text-color, CanvasText); border-color: var(--disabled-text-color, CanvasText); cursor: not-allowed; }
    .handle::after { content: ""; position: absolute; inset: -10px; }
    .handle.end { background: var(--primary-color, CanvasText); }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `);

  // ---------------------------------------------------------------------------
  // UI helpers: native components with safe HTML fallbacks
  // ---------------------------------------------------------------------------
  function hasCustomElement(tag) {
    return typeof customElements !== "undefined" && typeof customElements.get === "function" && !!customElements.get(tag);
  }

  const FALLBACK_ICON_BODIES = {
    fan: '<circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 9.8c0-3 1-5 2.7-5 1.5 0 2.3 1.4 1.6 2.8-.5 1-1.8 1.8-4.3 2.2Zm2.2 2.2c3 0 5 1 5 2.7 0 1.5-1.4 2.3-2.8 1.6-1-.5-1.8-1.8-2.2-4.3Zm-2.2 2.2c0 3-1 5-2.7 5-1.5 0-2.3-1.4-1.6-2.8.5-1 1.8-1.8 4.3-2.2Zm-2.2-2.2c-3 0-5-1-5-2.7 0-1.5 1.4-2.3 2.8-1.6 1 .5 1.8 1.8 2.2 4.3Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>',
    thermometer: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="17" r="1.7" fill="currentColor"/>',
    filter: '<path d="M4 5h16l-6 8v5l-4 2v-7L4 5Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
    bypass: '<path d="M4 7h8a4 4 0 0 1 4 4v6m0 0-3-3m3 3 3-3M20 17h-8a4 4 0 0 1-4-4V7m0 0L5 10m3-3L5 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    frost: '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M9 5l3 2 3-2M9 19l3-2 3 2M4.7 11l3.1-1.2L7 6.6m12.3 4.4-3.1-1.2L17 6.6M4.7 13l3.1 1.2L7 17.4m12.3-4.4-3.1 1.2L17 17.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
    heater: '<rect x="4" y="6" width="16" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 9v6M12 9v6M16 9v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    cooling: '<path d="M12 3v18M5 7l14 10M19 7 5 17M8 4l4 2 4-2M8 20l4-2 4 2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    vacation: '<rect x="5" y="7" width="14" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 7V5h6v2M9 11h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 3v4M16 3v4M4 10h16M8 14h2M14 14h2M8 17h2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    clock: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    wifi: '<path d="M4 9a12 12 0 0 1 16 0M7 12.5a7.5 7.5 0 0 1 10 0M10 16a3 3 0 0 1 4 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>',
    "wifi-off": '<path d="M4 5l16 14M4 9a12 12 0 0 1 4-2.5M10 8.5c2.5-.4 5 .4 6.8 2M7 12.5c1.2-1 2.8-1.5 4.5-1.4M10 16c.8-.8 2.3-.9 3.2-.1" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="19" r="1.1" fill="currentColor"/>',
    gear: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    router: '<rect x="5" y="8" width="14" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5.5 12 2l4 3.5M8 12h8M8 15h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
    alert: '<path d="M12 4 21 19H3L12 4Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 9v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1" fill="currentColor"/>',
    info: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 11v5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="8" r="1" fill="currentColor"/>',
    stethoscope: '<path d="M6 3v5a4 4 0 0 0 8 0V3M6 5H4.5M14 5h1.5M10 12v2.5a4.5 4.5 0 0 0 9 0V12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="19" cy="10" r="2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    generic: '<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  };

  function fallbackIconKind(iconName) {
    const n = String(iconName || "").toLowerCase();
    if (n.includes("fan") || n.includes("wind")) return "fan";
    if (n.includes("thermometer")) return "thermometer";
    if (n.includes("air-filter")) return "filter";
    if (n.includes("arrow-decision") || n.includes("swap")) return "bypass";
    if (n.includes("snowflake")) return "frost";
    if (n.includes("radiator") || n.includes("fire")) return "heater";
    if (n.includes("bag-suitcase")) return "vacation";
    if (n.includes("calendar")) return "calendar";
    if (n.includes("clock")) return "clock";
    if (n.includes("wifi-off")) return "wifi-off";
    if (n.includes("wifi") || n.includes("connection")) return "wifi";
    if (n.includes("cog") || n.includes("settings")) return "gear";
    if (n.includes("router")) return "router";
    if (n.includes("alert") || n.includes("error")) return "alert";
    if (n.includes("information")) return "info";
    if (n.includes("stethoscope")) return "stethoscope";
    if (n.includes("chevron-down") || n.includes("chevron-up")) return "chevron-down";
    if (n.includes("snow") || n.includes("cool")) return "cooling";
    return "generic";
  }

  function fallbackIconSvg(iconName) {
    const body = FALLBACK_ICON_BODIES[fallbackIconKind(iconName)] || FALLBACK_ICON_BODIES.generic;
    return `<svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">${body}</svg>`;
  }

  function iconHtml(iconName, className = "") {
    const safeIcon = esc(iconName || "mdi:gauge");
    const cls = className ? ` ${className}` : "";
    if (hasCustomElement("ha-icon")) return `<ha-icon class="${cls.trim()}" icon="${safeIcon}" aria-hidden="true"></ha-icon>`;
    return `<span class="wa3-fallback-icon${cls}" aria-hidden="true">${fallbackIconSvg(iconName)}</span>`;
  }

  function icoWrap(iconName, size = "", extraClass = "") {
    const cls = `wa3-ico${size ? ` ${size}` : ""}${extraClass ? ` ${extraClass}` : ""}`;
    return `<span class="${cls}">${iconHtml(iconName)}</span>`;
  }

  const FAN_ROTOR_SVG = `<svg class="wa3-fan-wheel" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="wa3-fan-blade" d="M12 10.2c-.2-3 .6-5.6 2.4-6.4 1.7-.8 3 .5 2.7 2.3-.3 1.8-2.3 3.4-5.1 4.1Z"/><path class="wa3-fan-blade" d="M12 10.2c-.2-3 .6-5.6 2.4-6.4 1.7-.8 3 .5 2.7 2.3-.3 1.8-2.3 3.4-5.1 4.1Z" transform="rotate(90 12 12)"/><path class="wa3-fan-blade" d="M12 10.2c-.2-3 .6-5.6 2.4-6.4 1.7-.8 3 .5 2.7 2.3-.3 1.8-2.3 3.4-5.1 4.1Z" transform="rotate(180 12 12)"/><path class="wa3-fan-blade" d="M12 10.2c-.2-3 .6-5.6 2.4-6.4 1.7-.8 3 .5 2.7 2.3-.3 1.8-2.3 3.4-5.1 4.1Z" transform="rotate(270 12 12)"/><circle class="wa3-fan-hub" cx="12" cy="12" r="2.1"/></svg>`;

  const DEFAULT_ENTITY_ICONS = Object.freeze({
    filter_wear_status: "mdi:air-filter", summer_bypass: "mdi:arrow-decision", frost_protection: "mdi:snowflake-alert",
    primary_heater: "mdi:radiator", vacation: "mdi:bag-suitcase", cooler: "mdi:snowflake", heater: "mdi:radiator",
    ghe: "mdi:waves-arrow-up", humidifier: "mdi:air-humidifier", zone_damper: "mdi:pipe-valve",
    supply_airflow: "mdi:weather-windy", extract_airflow: "mdi:weather-windy",
    supply_fan_speed: "mdi:fan", extract_fan_speed: "mdi:fan",
    outdoor_temp: "mdi:thermometer", exhaust_temp: "mdi:thermometer", supply_temp: "mdi:thermometer", extract_temp: "mdi:thermometer", extra_temp: "mdi:thermometer",
    connection_status: "mdi:wifi", ghe_mode: "mdi:waves-arrow-up", summer_bypass_mode: "mdi:arrow-decision",
    humidifier_mode: "mdi:air-humidifier", zone_damper_mode: "mdi:pipe-valve", heater_mode: "mdi:radiator",
    cooler_mode: "mdi:snowflake", vacation_mode: "mdi:bag-suitcase", fireplace_mode: "mdi:fireplace", party_mode: "mdi:glass-cocktail",
    speed1_airflow: "mdi:fan-speed-1", speed2_airflow: "mdi:fan-speed-2", speed3_airflow: "mdi:fan-speed-3", manual_fan_speed: "mdi:fan-speed-2",
    manual_comfort_temp: "mdi:thermometer", device_date: "mdi:calendar-clock", device_time: "mdi:clock-outline",
  });

  function entityRegistryName(hass, entityId, fallback) {
    if (!hass || !isObject(hass.entities) || !entityId) return fallback;
    const entry = hass.entities[entityId];
    if (isObject(entry)) {
      if (typeof entry.name === "string" && entry.name.trim()) return entry.name.trim();
      if (typeof entry.original_name === "string" && entry.original_name.trim()) return entry.original_name.trim();
    }
    return fallback;
  }

  function friendlyName(hass, key, rec, fallback) {
    const byRegistry = entityRegistryName(hass, rec?.entityId, null);
    if (byRegistry) return byRegistry;
    const rawName = rec?.attributes?.friendly_name;
    if (typeof rawName === "string" && rawName.trim()) {
      let name = rawName.trim();
      name = name.replace(/^Wanas\s+\S+\s+\S+\s+/i, "").replace(/^Wanas\s+355V\s+XF\s+/i, "");
      if (name) return name;
    }
    return fallback || (ENTITY_META[key] ? ENTITY_META[key].label : snakeToTitle(key));
  }

  function tileStateAttr(rec, isError = false) {
    if (!rec || !rec.exists) return "missing";
    if (rec.status !== "ok") return rec.status;
    if (isError) return rec.state === "on" ? "error" : "off";
    if (rec.state === "on") return "on";
    if (rec.state === "off") return "off";
    return "ok";
  }

  function functionValueText(hass, key, rec) {
    if (!rec || !rec.exists) return "Brak encji";
    if (rec.status !== "ok") return entityDisplay(hass, rec);
    if (key === "filter_wear_status") {
      const formatted = entityDisplay(hass, rec, { kind: "filter" });
      return formatted;
    }
    if (rec.state === "on" || rec.state === "off") {
      return entityDisplay(hass, rec);
    }
    return entityDisplay(hass, rec);
  }

  // ---------------------------------------------------------------------------
  // Model builder
  // ---------------------------------------------------------------------------
  function buildModel(hass, normalized) {
    const cfg = normalized.effective;
    const target = resolveTarget(hass, cfg);
    const states = hass && isObject(hass.states) ? hass.states : {};
    const records = {};
    for (const key of Object.keys(ENTITY_META)) {
      const eid = target.entityMap[key] || null;
      records[key] = readEntity(hass, eid);
    }
    const rec = (key) => records[key];
    const okOn = (key) => rec(key) && rec(key).exists && rec(key).status === "ok" && rec(key).state === "on";
    const connection = rec("connection_status");
    const online = !!(connection && connection.exists && connection.status === "ok" && connection.state === "on");
    const connectionText = connection && connection.exists && connection.status === "ok"
      ? (connection.state === "on" ? "Połączono" : "rozłączono")
      : connection && connection.status === "unavailable" ? "niedostępny"
      : connection && connection.status === "unknown" ? "nieznany" : "brak połączenia";
    const connectionState = connection && connection.exists && connection.status === "ok" ? (connection.state === "on" ? "on" : "off") : (connection ? connection.status : "missing");
    const connectionEntity = connection?.entityId || target.entityMap.connection_status || null;
    const deviceName = target.device?.name || "WANAS";

    // header
    const dateRec = rec("device_date");
    const timeRec = rec("device_time");
    const dateText = formatNumericDate(dateRec, hass);
    const timeText = timeRec && timeRec.exists && timeRec.status === "ok" ? entityDisplay(hass, timeRec) : (timeRec && timeRec.exists ? entityDisplay(hass, timeRec) : "—");
    const heatRecovery = computeHeatRecovery(records);
    const deltaT = computeDeltaT(records);

    // diagram
    const extraOutdoorOn = okOn("extra_outdoor_temp_enabled");
    const extraSupplyOn = okOn("extra_supply_temp_enabled");
    const xfOn = okOn("xf_func_enabled");
    const outdoorTileRec = extraOutdoorOn ? rec("extra_temp") : rec("outdoor_temp");
    const supplyTileRec = extraSupplyOn ? rec("extra_temp") : rec("supply_temp");
    const outdoorTileKey = extraOutdoorOn ? "extra_temp" : "outdoor_temp";
    const supplyTileKey = extraSupplyOn ? "extra_temp" : "supply_temp";
    const metricFor = (key, tileRec, labelKey) => {
      const label = friendlyName(hass, labelKey, rec(labelKey), ENTITY_META[labelKey]?.label || "");
      const valueRec = tileRec;
      const unavailable = !valueRec || !valueRec.exists || valueRec.status !== "ok";
      return {
        key, entityId: valueRec?.entityId || null, label, icon: (valueRec?.attributes?.icon) || DEFAULT_ENTITY_ICONS[labelKey] || "mdi:thermometer",
        valueText: unavailable ? (!valueRec || !valueRec.exists ? "Brak encji" : entityDisplay(hass, valueRec)) : entityDisplay(hass, valueRec),
        unavailable, state: tileStateAttr(valueRec), status: valueRec?.status || "missing",
      };
    };
    const diagram = {
      online, xfOn, extraOutdoorOn, extraSupplyOn,
      outdoor: metricFor("outdoor", outdoorTileRec, "outdoor_temp"),
      extract: metricFor("extract", rec("extract_temp"), "extract_temp"),
      exhaust: metricFor("exhaust", rec("exhaust_temp"), "exhaust_temp"),
      supply: metricFor("supply", supplyTileRec, "supply_temp"),
      fanSupply: metricFor("fanSupply", rec("supply_fan_speed"), "supply_fan_speed"),
      fanExtract: metricFor("fanExtract", rec("extract_fan_speed"), "extract_fan_speed"),
      extraSupply: metricFor("extraSupply", rec("supply_temp"), "supply_temp"),
      extraOutdoor: metricFor("extraOutdoor", rec("outdoor_temp"), "outdoor_temp"),
    };
    function airflowState(fanRec, flowRec, isOnline) {
      const fan = fanRec && fanRec.exists && fanRec.status === "ok" ? parseInteger(fanRec.state) : null;
      const flow = flowRec && flowRec.exists && flowRec.status === "ok" ? parseNumber(flowRec.state) : null;
      if (!isOnline) return { moving: false, spinning: fan !== null && fan > 0 ? false : false, fan, flow, reason: "offline", duration: "2s", fanDuration: "2s" };
      const spinning = fan !== null && fan > 0 && fan <= 3;
      const fanDuration = fan === 1 ? "3.2s" : fan === 2 ? "2.0s" : fan === 3 ? "1.2s" : "2s";
      if (fan === null && flow === null) return { moving: false, spinning: false, fan: null, flow: null, reason: "insufficient", duration: "2s", fanDuration };
      if (fan === 0) return { moving: false, spinning: false, fan, flow, reason: flow !== null && flow > 0 ? "conflict" : "fan-stopped", duration: "2s", fanDuration };
      if (flow === 0) return { moving: false, spinning, fan, flow, reason: fan > 0 ? "conflict" : "no-flow", duration: "2s", fanDuration };
      if (fan > 0 && flow > 0) return { moving: true, spinning, fan, flow, reason: "fan+flow", duration: fanDuration, fanDuration };
      if (fan > 0 && flow === null) return { moving: false, spinning, fan, flow, reason: "fan", duration: "2s", fanDuration };
      if (flow > 0 && fan === null) return { moving: false, spinning: false, fan, flow, reason: "flow", duration: "2s", fanDuration };
      return { moving: false, spinning, fan, flow, reason: "insufficient", duration: fanDuration, fanDuration };
    }
    const supplyFlow = rec("supply_airflow");
    const extractFlow = rec("extract_airflow");
    diagram.supplyMotion = airflowState(rec("supply_fan_speed"), supplyFlow, online);
    diagram.extractMotion = airflowState(rec("extract_fan_speed"), extractFlow, online);
    diagram.supplyFlowText = xfOn && supplyFlow && supplyFlow.exists && supplyFlow.status === "ok" ? entityDisplay(hass, supplyFlow, { hideUnit: false }) : "";
    diagram.extractFlowText = xfOn && extractFlow && extractFlow.exists && extractFlow.status === "ok" ? entityDisplay(hass, extractFlow, { hideUnit: false }) : "";
    const flowMetricFor = (key, flowRec, motion) => ({
      key, entityId: flowRec?.entityId || null,
      label: friendlyName(hass, key, flowRec, ENTITY_META[key]?.label || ""),
      icon: (flowRec?.attributes?.icon) || DEFAULT_ENTITY_ICONS[key] || "mdi:weather-windy",
      valueText: flowRec && flowRec.exists ? entityDisplay(hass, flowRec) : "Brak encji",
      unavailable: !flowRec || !flowRec.exists || flowRec.status !== "ok",
      status: flowRec?.status || "missing", motion,
    });
    diagram.supplyFlow = flowMetricFor("supply_airflow", supplyFlow, diagram.supplyMotion);
    diagram.extractFlow = flowMetricFor("extract_airflow", extractFlow, diagram.extractMotion);
    const animCfg = cfg.unit_diagram.animations;
    const supplyAnimCfg = animCfg.supply_fan || { enabled: true, speed: 1 };
    const extractAnimCfg = animCfg.extract_fan || { enabled: true, speed: 1 };
    diagram.animationsEnabled = animCfg.enabled !== false;
    diagram.supplyAnimation = {
      enabled: diagram.animationsEnabled && supplyAnimCfg.enabled !== false,
      speed: supplyAnimCfg.speed,
      duration: scaleFanDuration(diagram.supplyMotion.fanDuration, supplyAnimCfg.speed),
    };
    diagram.extractAnimation = {
      enabled: diagram.animationsEnabled && extractAnimCfg.enabled !== false,
      speed: extractAnimCfg.speed,
      duration: scaleFanDuration(diagram.extractMotion.fanDuration, extractAnimCfg.speed),
    };

    // function tiles
    const functionDefs = [
      { key: "filter_wear_status", kind: "filter" },
      { key: "summer_bypass", kind: "binary" },
      { key: "frost_protection", kind: "binary" },
      { key: "primary_heater", kind: "binary" },
      { key: "vacation", kind: "binary" },
      { key: "ghe", kind: "binary", flag: "ghe_func_enabled" },
      { key: "humidifier", kind: "binary", flag: "humidifier_func_enabled" },
      { key: "heater", kind: "binary", flag: "heater_func_enabled" },
      { key: "cooler", kind: "binary", flag: "cooler_func_enabled" },
      { key: "zone_damper", kind: "binary", flag: "zone_damper_func_enabled" },
    ].filter((item) => !item.flag || okOn(item.flag));
    const ftCfg = cfg.function_tiles;
    const functionTiles = functionDefs.map((item) => {
      const r = rec(item.key);
      const icon = (r?.attributes?.icon) || DEFAULT_ENTITY_ICONS[item.key] || "mdi:gauge";
      const tc = (ftCfg.items && ftCfg.items[item.key]) || defaultFunctionTileItem(item.key);
      if (tc.visible === false) return null;
      return {
        key: item.key, kind: item.kind, entityId: r?.entityId || target.entityMap[item.key] || null,
        label: friendlyName(hass, item.key, r, ENTITY_META[item.key]?.label || snakeToTitle(item.key)),
        icon, state: tileStateAttr(r, false), status: r?.status || "missing", exists: !!r?.exists,
        valueText: functionValueText(hass, item.key, r), unavailable: !r || !r.exists || r.status !== "ok",
        order: tc.order, showIcon: tc.icon !== false, showLabel: tc.label !== false, showValue: tc.value !== false,
        showHelper: tc.helper === true, helperText: typeof tc.helper_text === "string" ? tc.helper_text : "", variant: tc.variant || "default",
      };
    }).filter(Boolean).sort((a, b) => (a.order - b.order) || (FUNCTION_TILE_KEYS.indexOf(a.key) - FUNCTION_TILE_KEYS.indexOf(b.key)));

    // errors
    const errorKeys = Object.keys(ENTITY_META).filter((key) => key.endsWith("_error") || key.includes("sensor_error"));
    const errors = [];
    for (const key of errorKeys) {
      const r = rec(key);
      if (!r || !r.exists || r.status !== "ok" || r.state !== "on") continue;
      errors.push({ key, entityId: r.entityId, label: friendlyName(hass, key, r, ENTITY_META[key]?.label || snakeToTitle(key)), icon: r.attributes?.icon || "mdi:alert-circle", state: "error" });
    }

    // extra sensors
    const extraGroupDefs = [
      { label: "Salon", items: ["extsen_th_temp_livingroom", "extsen_th_humidity_livingroom"] },
      { label: "Łazienka 1", items: ["extsen_th_temp_bathroom1", "extsen_th_humidity_bathroom1"] },
      { label: "Łazienka 2", items: ["extsen_th_temp_bathroom2", "extsen_th_humidity_bathroom2"] },
      { label: "Strefa dzienna", items: ["extsen_co2th_temp_dayzone", "extsen_co2th_humidity_dayzone", "extsen_co2th_co2_dayzone"] },
      { label: "Strefa nocna", items: ["extsen_co2th_temp_nightzone", "extsen_co2th_humidity_nightzone", "extsen_co2th_co2_nightzone"] },
    ];
    const extraGroups = extraGroupDefs.map((group) => ({
      label: group.label,
      items: group.items.map((key) => {
        const r = rec(key);
        if (!r || !r.exists || r.status !== "ok") return null;
        return { key, entityId: r.entityId, icon: r.attributes?.icon || (key.includes("humidity") ? "mdi:water-percent" : key.includes("co2") ? "mdi:molecule-co2" : "mdi:thermometer"), valueText: entityDisplay(hass, r), label: friendlyName(hass, key, r, ENTITY_META[key]?.label || key) };
      }).filter(Boolean),
    })).filter((g) => g.items.length > 0);
    const extraSensorsAvailable = extraGroups.length > 0;

    // settings tiles
    const settingDefs = [
      { key: "ghe_mode", type: "switch", flag: "ghe_func_enabled" },
      { key: "summer_bypass_mode", type: "switch" },
      { key: "humidifier_mode", type: "switch", flag: "humidifier_func_enabled" },
      { key: "zone_damper_mode", type: "switch", flag: "zone_damper_func_enabled" },
      { key: "party_mode", type: "number" },
      { key: "fireplace_mode", type: "number" },
      { key: "vacation_mode", type: "number" },
      { key: "heater_mode", type: "number", flag: "heater_func_enabled" },
      { key: "cooler_mode", type: "number", flag: "cooler_func_enabled" },
      { key: "speed1_airflow", type: "number" },
      { key: "speed2_airflow", type: "number" },
      { key: "speed3_airflow", type: "number" },
      { key: "manual_fan_speed", type: "number" },
      { key: "manual_comfort_temp", type: "number" },
    ].filter((item) => !item.flag || okOn(item.flag));
    const settings = settingDefs.map((item) => {
      const r = rec(item.key);
      const attrs = r?.attributes || {};
      const min = Number.isFinite(Number(attrs.min)) ? Number(attrs.min) : (item.key === "manual_fan_speed" ? 0 : item.key === "manual_comfort_temp" ? 10 : 0);
      const max = Number.isFinite(Number(attrs.max)) ? Number(attrs.max) : (item.key === "manual_fan_speed" ? 3 : item.key === "manual_comfort_temp" ? 30 : 100);
      const step = Number.isFinite(Number(attrs.step)) && Number(attrs.step) > 0 ? Number(attrs.step) : 1;
      const numeric = r && r.exists && r.status === "ok" ? parseNumber(r.state) : null;
      const active = item.type === "switch"
        ? (!(!r || !r.exists || r.status !== "ok") && r.state === "on")
        : (ACTIVE_FUNCTION_SETTING_KEYS.includes(item.key) && numeric !== null && numeric > 0);
      return {
        key: item.key, type: item.type, active, entityId: r?.entityId || target.entityMap[item.key] || null,
        label: SETTING_TILE_LABELS[item.key] || friendlyName(hass, item.key, r, ENTITY_META[item.key]?.label || snakeToTitle(item.key)),
        icon: (r?.attributes?.icon) || DEFAULT_ENTITY_ICONS[item.key] || (item.type === "switch" ? "mdi:toggle-switch-outline" : "mdi:tune-variant"),
        status: r?.status || "missing", exists: !!r?.exists, state: r?.state ?? null,
        stateAttr: tileStateAttr(r, false),
        valueText: r && r.exists ? entityDisplay(hass, r) : "Brak encji",
        unavailable: !r || !r.exists || r.status !== "ok",
        min, max, step, numeric, unit: attrs.unit_of_measurement || "", attribute: attrs.attribute || "",
      };
    });

    // custom tiles (legacy 2.0 values preserved; rendered only when custom)
    const customTiles = cfg.customTiles.map((tile) => {
      let entityId = tile.entity || "";
      if (!entityId && tile.entity_key) {
        const key = ENTITY_META[tile.entity_key] ? tile.entity_key : (LEGACY_TO_KEY[tile.entity_key] || tile.entity_key);
        entityId = target.entityMap[key] || "";
      }
      const r = readEntity(hass, entityId);
      let rawValue = null;
      if (r.exists && r.status === "ok") {
        if (tile.attribute && tile.attribute !== "state") rawValue = isObject(r.attributes) ? r.attributes[tile.attribute] : null;
        else rawValue = r.state;
      }
      const valueText = (() => {
        if (!r.exists) return "Brak encji";
        if (r.status === "unavailable") return "Niedostępny";
        if (r.status === "unknown") return "Nieznany";
        if (rawValue === null || rawValue === undefined) return "Brak atrybutu";
        const fmt = tile.format;
        if (fmt === "boolean" || fmt === "speed") {
          if (fmt === "speed") { const n = parseInteger(rawValue); if (Number.isInteger(n) && SPEED_LABELS[n]) return `${n} — ${SPEED_LABELS[n]}`; }
          if (rawValue === true || rawValue === "on" || rawValue === "True" || rawValue === "true") return "włączone";
          if (rawValue === false || rawValue === "off" || rawValue === "False" || rawValue === "false") return "wyłączone";
        }
        if (fmt === "text") return String(rawValue);
        const n = parseNumber(rawValue);
        if (fmt !== "auto" && n !== null) {
          let text;
          if (fmt === "integer") text = formatNumber(Math.round(n), 0);
          else if (fmt === "decimal1") text = formatNumber(n, 1);
          else if (fmt === "decimal2") text = formatNumber(n, 2);
          else text = formatNumber(n, 3);
          const u = tile.unit === null ? "" : (tile.unit || r.attributes?.unit_of_measurement || "");
          return u ? `${text} ${u}` : text;
        }
        const base = entityDisplay(hass, r);
        if (tile.unit === null) return String(base).replace(/\s*\S+$/, "") || base;
        if (typeof tile.unit === "string" && tile.unit.trim()) {
          const u = tile.unit.trim();
          return u ? `${r.state} ${u}` : base;
        }
        return base;
      })();
      return { ...tile, entityId: entityId || null, label: tile.label || friendlyName(hass, tile.entity_key, r, "Kafelek"), icon: tile.icon || "mdi:gauge", valueText, exists: !!r.exists, status: r.status, unavailable: !r.exists || r.status !== "ok", helper: tile.helper || "", stateAttr: tileStateAttr(r) };
    }).filter((tile) => tile.visible !== false);

    // schedule
    const schedule = parseSchedule(hass, target.entityMap.weekly_schedule || null);
    const scheduleEntity = schedule.entityId;

    // diagnostics — rozróżniamy stan encji, opcjonalność i potwierdzoną świeżość
    const staleMinutes = Math.max(1, Number(cfg.diagnostics?.stale_after_minutes) || 15);
    const thresholdMs = staleMinutes * 60 * 1000;
    const now = Date.now();
    const configWarnings = normalized.warnings || [];
    const configErrors = normalized.errors || [];
    const device = target.device || null;
    const limitations = [
      { key: "auto-mode", title: "Tryb automatyczny", description: "Integracja WANAS 0.2.1 nie udostępnia potwierdzonego rejestru ani usługi pozwalającej zweryfikować ten tryb. Wartość 0 oznacza postój, nie Auto." },
      { key: "schedule", title: "Harmonogram", description: "Integracja obsługuje stałe 5 okresów harmonogramu; dodawanie i usuwanie okresów nie jest dostępne." },
      { key: "service-registers", title: "Zapis parametrów serwisowych", description: "Bezpośredni zapis rejestrów Modbus i parametrów serwisowych nie jest dostępny w interfejsie karty. Karta używa wyłącznie publicznych encji i usług Home Assistant." },
    ];
    const unsupported = limitations.map((item) => `${item.title} — ${item.description}`);
    const textValue = (value) => (typeof value === "string" ? value.trim() : (value === null || value === undefined ? "" : String(value).trim()));
    const connectionRec = rec("connection_status");
    const connectionAttrs = connectionRec && connectionRec.exists ? (connectionRec.attributes || {}) : {};
    const lastErrorText = connectionRec && connectionRec.exists ? textValue(connectionAttrs.last_error) : "";
    const reconnectRaw = connectionRec && connectionRec.exists ? connectionAttrs.reconnect_attempts : undefined;
    const reconnectNumber = reconnectRaw === null || reconnectRaw === undefined || reconnectRaw === "" ? NaN : Number(reconnectRaw);
    const reconnectAttempts = Number.isFinite(reconnectNumber) ? reconnectNumber : null;
    const connectionAttrError = lastErrorText.length > 0 || (reconnectAttempts !== null && reconnectAttempts > 0);
    let communicationStatus = "MISSING";
    let communicationReason = "brak wymaganej encji connection_status";
    if (connectionRec && connectionRec.exists) {
      if (connectionRec.status === "unavailable") { communicationStatus = "UNAVAILABLE"; communicationReason = "encja connection_status jest niedostępna"; }
      else if (connectionRec.status === "unknown") { communicationStatus = "UNKNOWN"; communicationReason = "stan connection_status jest nieznany"; }
      else if (connectionRec.status === "ok") {
        if (connectionRec.state === "on") {
          if (connectionAttrError) { communicationStatus = "COMMUNICATION ERROR"; communicationReason = "connection_status=on, ale last_error lub reconnect_attempts wskazują błąd"; }
          else { communicationStatus = "OK"; communicationReason = "connection_status=on"; }
        } else if (connectionRec.state === "off") { communicationStatus = "COMMUNICATION ERROR"; communicationReason = "connection_status=off"; }
        else { communicationStatus = "UNKNOWN"; communicationReason = `nieoczekiwany stan connection_status: ${connectionRec.state}`; }
      }
    }
    const communication = {
      status: communicationStatus, state: connectionState, online, entityId: connectionEntity,
      lastError: lastErrorText || null, reconnectAttempts, reason: communicationReason,
      warningLabel: communicationStatus === "COMMUNICATION ERROR" ? (connectionState === "off" ? "Brak połączenia z urządzeniem" : "Błąd komunikacji z urządzeniem") : "",
    };

    // Świeżość oceniamy wyłącznie po heartbeacie device_time (zmienia się co minutę)
    // i tylko gdy komunikacja jest potwierdzona. Wartości stabilne nie są "stale".
    const heartbeatRec = rec("device_time");
    const heartbeatLabel = friendlyName(hass, "device_time", heartbeatRec, ENTITY_META.device_time?.label || "Czas urządzenia");
    const heartbeatState = heartbeatRec && heartbeatRec.exists ? heartbeatRec.status : "missing";
    let heartbeatStatus = heartbeatState === "ok" ? "UNKNOWN" : heartbeatState === "unavailable" ? "UNAVAILABLE" : heartbeatState === "unknown" ? "UNKNOWN" : "MISSING";
    let heartbeatReason = heartbeatState === "missing" ? "brak wymaganej encji device_time" : `device_time: ${heartbeatState}`;
    let heartbeatReliable = false;
    let heartbeatAgeMinutes = null;
    let heartbeatLastUpdated = null;
    if (heartbeatRec && heartbeatRec.exists && heartbeatRec.status === "ok") {
      const heartbeatRaw = heartbeatRec.raw?.last_updated;
      const heartbeatMs = heartbeatRaw ? Date.parse(heartbeatRaw) : NaN;
      if (Number.isFinite(heartbeatMs)) {
        const ageMs = Math.max(0, now - heartbeatMs);
        heartbeatAgeMinutes = Math.round(ageMs / 60000);
        heartbeatLastUpdated = heartbeatRaw;
        if (communicationStatus === "OK") {
          heartbeatReliable = true;
          if (ageMs > thresholdMs) { heartbeatStatus = "STALE"; heartbeatReason = `heartbeat device_time starszy niż ${staleMinutes} min`; }
          else { heartbeatStatus = "OK"; heartbeatReason = "heartbeat aktualny"; }
        } else { heartbeatStatus = "UNKNOWN"; heartbeatReason = `bez oceny świeżości — komunikacja: ${communicationStatus}`; }
      } else { heartbeatStatus = "UNKNOWN"; heartbeatReason = "brak poprawnego znacznika last_updated"; }
    }
    const heartbeat = {
      status: heartbeatStatus, source: "device_time", entityId: heartbeatRec?.entityId || null, label: heartbeatLabel,
      stateStatus: heartbeatState, reliable: heartbeatReliable, ageMinutes: heartbeatAgeMinutes,
      lastUpdated: heartbeatLastUpdated, thresholdMinutes: staleMinutes, reason: heartbeatReason,
    };

    const missing = []; const unavailable = []; const unknown = []; const optional = []; const stale = [];
    const entities = [];
    for (const [key, meta] of Object.entries(ENTITY_META)) {
      const r = records[key];
      const label = friendlyName(hass, key, r, meta.label || snakeToTitle(key));
      const isOptional = !!meta.optional;
      const mappingSource = target.mappingSources?.[key] || "unmapped";
      const unmapped = mappingSource === "unmapped";
      const disabled = mappingSource === "disabled";
      const stateStatus = (unmapped || disabled || !r.entityId || !r.exists) ? "missing" : r.status;
      const entityId = unmapped || disabled ? null : (r.entityId || target.entityMap[key] || null);
      let status = "OK";
      let reason = "";
      if (unmapped) {
        status = "MISSING"; reason = "brak mapowania roli w rejestrze HA";
        missing.push({ key, label, entityId, status, reason, mappingSource });
      } else if (isOptional) {
        if (stateStatus !== "ok") {
          status = "OPTIONAL";
          reason = disabled ? "opcjonalna rola wyłączona w konfiguracji" : stateStatus === "missing" ? "opcjonalna encja nie istnieje" : stateStatus === "unavailable" ? "opcjonalna encja niedostępna" : "opcjonalna encja bez wartości";
          optional.push({ key, label, entityId, stateStatus, reason, status: "OPTIONAL", mappingSource });
        }
      } else if (stateStatus === "missing") {
        status = "MISSING"; reason = disabled ? "rola wyłączona w konfiguracji YAML" : "brak wymaganej encji";
        missing.push({ key, label, entityId, status, reason, mappingSource });
      } else if (stateStatus === "unavailable") {
        status = "UNAVAILABLE"; reason = "encja niedostępna";
        unavailable.push({ key, label, entityId, status, mappingSource });
      } else if (stateStatus === "unknown") {
        status = "UNKNOWN"; reason = "stan encji nieznany";
        unknown.push({ key, label, entityId, status, mappingSource });
      } else if (key === "device_time" && heartbeat.reliable && heartbeat.status === "STALE") {
        status = "STALE"; reason = heartbeat.reason;
        stale.push({ key, label, entityId, ageMinutes: heartbeat.ageMinutes, status, mappingSource });
      }
      entities.push({ key, label, entityId, optional: isOptional, required: !isOptional, stateStatus, status, reason, mappingSource });
    }
    const statusCounts = { OK: 0, UNKNOWN: 0, UNAVAILABLE: 0, MISSING: 0, OPTIONAL: 0, STALE: 0 };
    for (const item of entities) statusCounts[item.status] += 1;
    const requiredEntities = entities.filter((item) => item.required);
    const optionalEntities = entities.filter((item) => item.optional);
    const requiredTotal = requiredEntities.length;
    const optionalTotal = optionalEntities.length;
    const requiredReadable = requiredEntities.filter((item) => item.status === "OK").length;
    const optionalReadable = optionalEntities.filter((item) => item.status === "OK").length;
    const readableEntities = requiredReadable + optionalReadable;
    const totalEntities = entities.length;
    const mapping = Object.assign({ registry: 0, overrides: 0, disabled: 0, missing: 0, total: totalEntities }, target.mapping || {});
    const communicationError = communication.status === "COMMUNICATION ERROR" ? 1 : 0;
    const classifications = {
      OK: statusCounts.OK, UNKNOWN: statusCounts.UNKNOWN, UNAVAILABLE: statusCounts.UNAVAILABLE, MISSING: statusCounts.MISSING,
      OPTIONAL: statusCounts.OPTIONAL, STALE: statusCounts.STALE, "COMMUNICATION ERROR": communicationError, UNSUPPORTED: unsupported.length,
    };
    const integrationState = (configErrors.length || target.error) ? "error" : ((device || mapping.registry > 0 || mapping.overrides > 0 || readableEntities > 0) ? "detected" : "missing");
    const integrationText = integrationState === "error" ? "Błąd konfiguracji" : integrationState === "detected" ? "Wykryta" : "Nie wykryto";
    const integrationTone = integrationState === "error" ? "danger" : integrationState === "detected" ? "ok" : "muted";
    const validationText = configErrors.length ? "Błędy" : configWarnings.length ? "Ostrzeżenia" : "Poprawna";
    const validationTone = configErrors.length ? "danger" : configWarnings.length ? "warn" : "ok";
    const readoutTone = communication.status === "COMMUNICATION ERROR" ? "danger" : (requiredReadable === 0 ? "danger" : (requiredReadable < requiredTotal || communication.status !== "OK" || stale.length > 0 ? "warn" : "ok"));
    const communicationTone = communication.status === "COMMUNICATION ERROR" ? "danger" : communication.status === "OK" ? "ok" : "warn";
    const heartbeatTone = heartbeat.status === "OK" ? "ok" : (heartbeat.status === "STALE" || heartbeat.status === "MISSING" || heartbeat.status === "UNAVAILABLE") ? "warn" : "neutral";
    const countTone = (count, badTone = "warn") => (count > 0 ? badTone : "ok");
    const reconnectText = reconnectAttempts === null ? "" : String(Math.trunc(reconnectAttempts));
    const heartbeatText = heartbeat.status === "OK" || heartbeat.status === "STALE" ? `${heartbeat.status} · ${heartbeat.ageMinutes} min` : `${heartbeat.status} — ${heartbeat.reason}`;
    const deviceInfo = {
      name: textValue(device?.name), manufacturer: textValue(device?.manufacturer), model: textValue(device?.model),
      firmware: textValue(device?.sw_version), serial: textValue(device?.serial_number), deviceId: textValue(target.deviceRegistryId),
    };
    // HA's presentation registries do not expose the config-entry manifest version, and the
    // micpub integration does not publish one in its entities or device metadata. Never infer it.
    const integrationVersion = "Niedostępna";
    const softwareInfo = { cardVersion: VERSION, integrationVersion, integrationVersionSource: "unavailable" };
    const deviceTiles = [
      { key: "device-name", label: "Nazwa urządzenia", icon: "mdi:devices", value: deviceInfo.name },
      { key: "manufacturer", label: "Producent", icon: "mdi:factory", value: deviceInfo.manufacturer },
      { key: "model", label: "Model", icon: "mdi:information-outline", value: deviceInfo.model },
      { key: "firmware", label: "Firmware", icon: "mdi:chip", value: deviceInfo.firmware },
      { key: "serial", label: "Numer seryjny", icon: "mdi:identifier", value: deviceInfo.serial },
      { key: "device-id", label: "Identyfikator urządzenia", icon: "mdi:card-account-details-outline", value: deviceInfo.deviceId },
    ].map((tile) => ({ ...tile, tone: tile.value ? "neutral" : "muted" }));
    const communicationTiles = [
      { key: "connection", label: "Status połączenia", icon: online ? "mdi:wifi" : "mdi:wifi-off", value: connectionText, tone: communicationTone },
      { key: "communication-status", label: "Klasyfikacja komunikacji", icon: "mdi:lan-connect", value: communication.status, tone: communicationTone },
      { key: "heartbeat", label: "Heartbeat", icon: "mdi:heart-pulse", value: heartbeatText, tone: heartbeatTone },
      { key: "last-error", label: "Ostatni błąd połączenia", icon: "mdi:alert-outline", value: lastErrorText, tone: lastErrorText ? "warn" : "neutral" },
      { key: "reconnect-attempts", label: "Liczba ponownych prób połączenia", icon: "mdi:refresh", value: reconnectText, tone: reconnectAttempts !== null && reconnectAttempts > 0 ? "warn" : "neutral" },
      { key: "integration", label: "Integracja WANAS", icon: "mdi:router-wireless", value: integrationText, tone: integrationTone },
      { key: "readouts", label: "Odczyt danych", icon: "mdi:database-check-outline", value: `${requiredReadable}/${requiredTotal}`, tone: readoutTone },
      { key: "stale-threshold", label: "Próg świeżości heartbeat", icon: "mdi:clock-outline", value: String(staleMinutes), unit: "min", tone: "neutral" },
    ];
    const softwareTiles = [
      { key: "card-version", label: "Wersja karty", icon: "mdi:tag-outline", value: softwareInfo.cardVersion, tone: "neutral" },
      { key: "integration-version", label: "Wersja integracji WANAS", icon: "mdi:puzzle-outline", value: softwareInfo.integrationVersion, tone: "muted" },
    ];
    const entityTiles = [
      { key: "validation", label: "Walidacja konfiguracji", icon: "mdi:check-decagram-outline", value: validationText, tone: validationTone },
      { key: "missing", label: "Brakujące encje", icon: "mdi:database-alert-outline", value: String(missing.length), tone: countTone(missing.length) },
      { key: "unavailable", label: "Niedostępne encje", icon: "mdi:cloud-off-outline", value: String(unavailable.length), tone: countTone(unavailable.length) },
      { key: "unknown", label: "Nieznane wartości", icon: "mdi:help-circle-outline", value: String(unknown.length), tone: countTone(unknown.length) },
      { key: "stale", label: "Nieaktualne odczyty", icon: "mdi:clock-alert-outline", value: String(stale.length), tone: countTone(stale.length) },
      { key: "optional", label: "Opcjonalne encje bez wartości", icon: "mdi:information-outline", value: String(optional.length), tone: optional.length ? "info" : "ok" },
      { key: "mapping-registry", label: "Mapowanie z rejestru HA", icon: "mdi:database-check-outline", value: String(mapping.registry), tone: mapping.registry > 0 ? (mapping.missing ? "warn" : "ok") : "neutral" },
      { key: "mapping-overrides", label: "Jawne nadpisania YAML", icon: "mdi:form-textbox", value: String(mapping.overrides), tone: mapping.overrides ? "info" : "neutral" },
      { key: "mapping-disabled", label: "Wyłączone role (YAML null)", icon: "mdi:eye-off-outline", value: String(mapping.disabled), tone: mapping.disabled ? "info" : "neutral" },
      { key: "mapping-missing", label: "Brakujące mapowania", icon: "mdi:map-marker-alert-outline", value: String(mapping.missing), tone: mapping.missing ? "warn" : "ok" },
    ];
    const warningTiles = [
      { key: "device-errors", label: "Aktywne błędy", icon: "mdi:alert-circle-outline", value: String(errors.length), tone: countTone(errors.length, "danger") },
      { key: "warnings", label: "Ostrzeżenia konfiguracji", icon: "mdi:alert-outline", value: String(configWarnings.length), tone: countTone(configWarnings.length) },
      { key: "config-errors", label: "Błędy konfiguracji", icon: "mdi:alert-octagon-outline", value: String(configErrors.length), tone: countTone(configErrors.length, "danger") },
      { key: "unsupported", label: "Ograniczenia integracji", icon: "mdi:information-outline", value: String(limitations.length), tone: "neutral" },
    ];
    const notices = [];
    errors.forEach((err) => notices.push({ key: `device-error-${err.key}`, severity: "danger", icon: "mdi:alert-circle", label: err.label, helper: err.entityId ? `Aktywny błąd urządzenia · ${err.entityId}` : "Aktywny błąd urządzenia" }));
    if (target.error) notices.push({ key: "target-error", severity: "danger", icon: "mdi:alert-circle-outline", label: "Błąd wyboru urządzenia", helper: target.error });
    configErrors.forEach((message, index) => notices.push({ key: `config-error-${index}`, severity: "danger", icon: "mdi:alert-octagon-outline", label: "Błąd konfiguracji", helper: String(message) }));
    configWarnings.forEach((message, index) => notices.push({ key: `config-warning-${index}`, severity: "warn", icon: "mdi:alert-outline", label: "Ostrzeżenie konfiguracji", helper: String(message) }));
    if (communication.status === "COMMUNICATION ERROR") notices.push({ key: "connection", severity: "danger", status: "COMMUNICATION ERROR", icon: "mdi:wifi-off", label: communication.warningLabel, helper: `COMMUNICATION ERROR · Status połączenia: ${connectionText}. Ostatni błąd połączenia: ${lastErrorText || "—"}; liczba ponownych prób: ${reconnectAttempts === null ? "—" : reconnectText}.` });
    missing.forEach((item) => notices.push({ key: `missing-${item.key}`, severity: "warn", status: "MISSING", icon: "mdi:database-alert-outline", label: item.label, helper: `MISSING · Brakująca encja · ${item.entityId || "—"}` }));
    unavailable.forEach((item) => notices.push({ key: `unavailable-${item.key}`, severity: "warn", status: "UNAVAILABLE", icon: "mdi:cloud-off-outline", label: item.label, helper: `UNAVAILABLE · Niedostępna encja · ${item.entityId || "—"}` }));
    unknown.forEach((item) => notices.push({ key: `unknown-${item.key}`, severity: "warn", status: "UNKNOWN", icon: "mdi:help-circle-outline", label: item.label, helper: `UNKNOWN · Nieznana wartość · ${item.entityId || "—"}` }));
    optional.forEach((item) => notices.push({ key: `optional-${item.key}`, severity: "info", status: "OPTIONAL", icon: "mdi:information-outline", label: item.label, helper: `OPTIONAL · Opcjonalna encja bez wartości (${item.stateStatus}) · ${item.entityId || "—"}` }));
    stale.forEach((item) => notices.push({ key: `stale-${item.key}`, severity: "warn", status: "STALE", icon: "mdi:clock-alert-outline", label: item.label, helper: `STALE · Nieaktualny odczyt · ${item.ageMinutes} min · ${item.entityId || "—"}` }));
    const hasProblems = !!(errors.length || configErrors.length || configWarnings.length || target.error || communication.status !== "OK" || missing.length || unavailable.length || unknown.length || stale.length);
    if (!hasProblems) notices.push({ key: "no-issues", severity: "ok", status: "OK", icon: "mdi:check-circle-outline", label: "Brak błędów i ostrzeżeń", helper: "Komunikacja działa poprawnie, a wymagane encje są dostępne." });
    unsupported.forEach((message, index) => notices.push({ key: `unsupported-${index + 1}`, severity: "info", status: "UNSUPPORTED", icon: "mdi:information-outline", label: "Ograniczenie integracji", helper: String(message) }));
    const activeErrorCount = errors.length + configErrors.length + communicationError + (target.error ? 1 : 0);
    const communicationSummaryText = communication.status === "OK"
      ? "OK — połączenie działa poprawnie"
      : communication.status === "COMMUNICATION ERROR"
        ? `COMMUNICATION ERROR — ${communication.warningLabel || "błąd komunikacji"}`
        : `${communication.status} — ${communication.reason}`;
    const requiredSummaryText = requiredReadable === requiredTotal && stale.length === 0
      ? `${requiredReadable}/${requiredTotal} — wymagane encje są dostępne`
      : `${requiredReadable}/${requiredTotal} — wymagane encje wymagają uwagi`;
    const issuesSummaryText = activeErrorCount || configWarnings.length
      ? `Błędy: ${activeErrorCount} · Ostrzeżenia: ${configWarnings.length}`
      : "Brak aktywnych błędów i ostrzeżeń";
    let overallMessage = "Komunikacja działa poprawnie, a wymagane encje są dostępne.";
    if (hasProblems) {
      if (communication.status !== "OK") overallMessage = communication.status === "COMMUNICATION ERROR" ? "Wykryto błąd komunikacji — sprawdź szczegóły połączenia." : "Stan komunikacji nie jest potwierdzony — sprawdź szczegóły połączenia.";
      else if (requiredReadable < requiredTotal || stale.length > 0) overallMessage = `Komunikacja działa poprawnie, ale wymagane encje wymagają uwagi (${requiredReadable}/${requiredTotal}).`;
      else overallMessage = "Komunikacja i wymagane encje działają poprawnie, ale wykryto aktywne błędy lub ostrzeżenia.";
    }
    const overall = { healthy: !hasProblems, communication: communicationSummaryText, requiredEntities: requiredSummaryText, issues: issuesSummaryText, message: overallMessage };
    const summaryTiles = [
      { key: "summary-communication", label: "Stan komunikacji", icon: "mdi:lan-connect", value: communicationSummaryText, tone: communicationTone },
      { key: "summary-required", label: "Stan wymaganych encji", icon: "mdi:database-check-outline", value: requiredSummaryText, tone: readoutTone },
      { key: "summary-issues", label: "Błędy i ostrzeżenia", icon: "mdi:alert-circle-outline", value: issuesSummaryText, tone: activeErrorCount ? "danger" : configWarnings.length ? "warn" : "ok" },
      { key: "summary-message", label: "Podsumowanie", icon: "mdi:check-circle-outline", value: overallMessage, tone: !hasProblems ? "ok" : activeErrorCount ? "danger" : "warn" },
    ];
    const diagnostics = {
      entities, communication, heartbeat, freshness: { status: heartbeat.status, reliable: heartbeat.reliable, source: heartbeat.source, thresholdMinutes: staleMinutes, ageMinutes: heartbeat.ageMinutes },
      classifications, missing, unavailable, unknown, optional, stale, warnings: configWarnings, configErrors, unsupported, limitations, staleMinutes, deviceInfo, software: softwareInfo, mapping,
      summary: {
        readable: readableEntities, requiredReadable, optionalReadable, total: totalEntities, requiredTotal, optionalTotal,
        mappingRegistry: mapping.registry, mappingOverrides: mapping.overrides, mappingDisabled: mapping.disabled, mappingMissing: mapping.missing,
        missing: missing.length, unavailable: unavailable.length, unknown: unknown.length, optional: optional.length, stale: stale.length,
        communicationError, unsupported: unsupported.length, cardVersion: softwareInfo.cardVersion, integrationVersion: softwareInfo.integrationVersion,
      },
      overall,
      groups: [
        { key: "device", title: "Informacje o urządzeniu", tiles: deviceTiles },
        { key: "communication", title: "Komunikacja i połączenie", tiles: communicationTiles },
        { key: "software", title: "Wersje oprogramowania", tiles: softwareTiles },
        { key: "entity-diagnostics", title: "Walidacja i dostępność encji", tiles: entityTiles },
        { key: "warnings-limitations", title: "Ostrzeżenia i ograniczenia integracji", tiles: warningTiles },
        { key: "summary", title: "Podsumowanie diagnostyki", tiles: summaryTiles },
      ],
      notices,
    };

    return {
      config: cfg, rawConfig: normalized.raw, fromSchema: normalized.fromSchema, target, records, rec, online, connectionText, connectionState, connectionEntity,
      deviceName, locale: (hass && hass.locale && hass.locale.language) || (hass && hass.language) || "pl-PL", timeFormat: (hass && hass.locale && String(hass.locale.time_format) === "12") ? "12" : "24", heatRecovery, deltaT, header: { title: cfg.name || "", dateText, dateEntity: dateRec?.entityId || target.entityMap.device_date || null, timeText, timeEntity: timeRec?.entityId || target.entityMap.device_time || null },
      diagram, functionTiles, errors, extraGroups, extraSensorsAvailable, settings, customTiles, schedule, diagnostics,
      sections: cfg.sections,
    };
  }

  // Keep backward-compatible alias used by tests only.
  internals.buildModel = buildModel;
  internals.fallbackIconKind = fallbackIconKind;

  // ---------------------------------------------------------------------------
  // Accessible dual-handle period editor (custom element, theme-token styled)
  // ---------------------------------------------------------------------------
  class WanasV3PeriodEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.min = 0; this.max = 1440; this.start = 0; this.end = 1440;
      this.startMin = 0; this.startMax = 1440; this.endMin = 0; this.endMax = 1440;
      this.startEnabled = true; this.endEnabled = true;
      this.axisMin = 0; this.axisMax = 1440; this.timeFormat = "24";
      this._drag = null;
      this._boundMove = (e) => this._onPointerMove(e);
      this._boundUp = (e) => this._onPointerUp(e);
      this._rendered = false;
      this.onChange = null;
    }
    connectedCallback() { this._ensureRender(); this._update(); }
    configure(opts) {
      for (const key of ["min", "max", "start", "end", "startMin", "startMax", "endMin", "endMax", "startEnabled", "endEnabled", "axisMin", "axisMax", "timeFormat"]) {
        if (opts[key] !== undefined) this[key] = opts[key];
      }
      if (typeof opts.onChange === "function") this.onChange = opts.onChange;
      this._ensureRender();
      this._renderLabels();
      this._update();
    }
    _ensureRender() {
      if (this._rendered) return;
      this._rendered = true;
      this.shadowRoot.innerHTML = `
        <style>${PERIOD_CSS}</style>
        <div class="wrap">
          <div class="labels" aria-hidden="true"></div>
          <div class="timeline" data-timeline>
            <div class="track"></div>
            <div class="range"></div>
            <button type="button" class="handle start" data-handle="start" role="slider" aria-label="Początek okresu"></button>
            <button type="button" class="handle end" data-handle="end" role="slider" aria-label="Koniec okresu"></button>
          </div>
        </div>`;
      this._timeline = this.shadowRoot.querySelector("[data-timeline]");
      this._range = this.shadowRoot.querySelector(".range");
      this._startEl = this.shadowRoot.querySelector('[data-handle="start"]');
      this._endEl = this.shadowRoot.querySelector('[data-handle="end"]');
      this._labelsEl = this.shadowRoot.querySelector(".labels");
      this._startEl.addEventListener("pointerdown", (e) => this._onPointerDown(e, "start"));
      this._endEl.addEventListener("pointerdown", (e) => this._onPointerDown(e, "end"));
      this._startEl.addEventListener("keydown", (e) => this._onKeyDown(e, "start"));
      this._endEl.addEventListener("keydown", (e) => this._onKeyDown(e, "end"));
      this._renderLabels();
    }
    _renderLabels() {
      if (!this._labelsEl) return;
      const min = Number(this.axisMin); const max = Number(this.axisMax);
      const span = Math.max(1, max - min);
      const values = new Set([min, max]);
      const first = Math.ceil(min / 360) * 360;
      for (let v = first; v <= max; v += 360) values.add(v);
      const sorted = Array.from(values).filter((v) => v >= min && v <= max).sort((a, b) => a - b);
      this._labelsEl.innerHTML = sorted.map((v) => {
        const pct = clamp(((v - min) / span) * 100, 0, 100);
        const text = minutesToClockDisplay(v, this.timeFormat);
        return `<span class="label" style="left:${pct}%">${esc(text)}</span><span class="tick" style="left:${pct}%"></span>`;
      }).join("");
    }
    _pct(value) {
      const min = Number(this.axisMin); const max = Number(this.axisMax);
      return clamp(((Number(value) - min) / Math.max(1, max - min)) * 100, 0, 100);
    }
    _clampValue(handle, value) {
      const snapped = Math.round(Number(value) / SCHEDULE_STEP) * SCHEDULE_STEP;
      if (handle === "start") {
        const min = Math.max(Number(this.startMin), Number(this.min), 0);
        const max = Math.min(Number(this.startMax), Number(this.end) - SCHEDULE_STEP);
        return clamp(snapped, min, Math.max(min, max));
      }
      const min = Math.max(Number(this.endMin), Number(this.start) + SCHEDULE_STEP);
      const max = Math.min(Number(this.endMax), Number(this.max), DAY_END);
      return clamp(snapped, Math.min(max, min), max);
    }
    _update() {
      this._ensureRender();
      const sPct = this._pct(this.start); const ePct = this._pct(this.end);
      this._range.style.left = `${sPct}%`;
      this._range.style.width = `${Math.max(0, ePct - sPct)}%`;
      this._startEl.style.left = `${sPct}%`;
      this._endEl.style.left = `${ePct}%`;
      this._startEl.classList.toggle("disabled", !this.startEnabled);
      this._endEl.classList.toggle("disabled", !this.endEnabled);
      this._startEl.tabIndex = this.startEnabled ? 0 : -1;
      this._endEl.tabIndex = this.endEnabled ? 0 : -1;
      this._startEl.setAttribute("aria-disabled", this.startEnabled ? "false" : "true");
      this._endEl.setAttribute("aria-disabled", this.endEnabled ? "false" : "true");
      this._startEl.setAttribute("aria-valuemin", String(this.startMin));
      this._startEl.setAttribute("aria-valuemax", String(Math.min(this.startMax, this.end - SCHEDULE_STEP)));
      this._startEl.setAttribute("aria-valuenow", String(this.start));
      this._startEl.setAttribute("aria-valuetext", minutesToClockDisplay(this.start, this.timeFormat));
      this._endEl.setAttribute("aria-valuemin", String(Math.max(this.endMin, this.start + SCHEDULE_STEP)));
      this._endEl.setAttribute("aria-valuemax", String(this.endMax));
      this._endEl.setAttribute("aria-valuenow", String(this.end));
      this._endEl.setAttribute("aria-valuetext", minutesToClockDisplay(this.end, this.timeFormat));
    }
    _emitChange() {
      this._update();
      this.dispatchEvent(new CustomEvent("wa3-change", { detail: { start: this.start, end: this.end }, bubbles: true, composed: true }));
      if (typeof this.onChange === "function") this.onChange(this.start, this.end);
    }
    _emitCommit() {
      this._update();
      this.dispatchEvent(new CustomEvent("wa3-commit", { detail: { start: this.start, end: this.end }, bubbles: true, composed: true }));
    }
    _setHandle(handle, value) {
      const next = this._clampValue(handle, value);
      if (handle === "start") {
        if (next === this.start) return false;
        this.start = next;
      } else {
        if (next === this.end) return false;
        this.end = next;
      }
      this._emitChange();
      return true;
    }
    _onPointerDown(event, handle) {
      if ((handle === "start" && !this.startEnabled) || (handle === "end" && !this.endEnabled)) return;
      event.preventDefault();
      try { event.currentTarget.focus({ preventScroll: true }); } catch (_err) { /* ignore */ }
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch (_err) { /* ignore */ }
      this._drag = { handle, pointerId: event.pointerId, changed: false };
      window.addEventListener("pointermove", this._boundMove);
      window.addEventListener("pointerup", this._boundUp);
      window.addEventListener("pointercancel", this._boundUp);
    }
    _onPointerMove(event) {
      if (!this._drag) return;
      if (event.pointerId !== undefined && this._drag.pointerId !== undefined && event.pointerId !== this._drag.pointerId) return;
      const rect = this._timeline.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const value = this.axisMin + ratio * (this.axisMax - this.axisMin);
      if (this._setHandle(this._drag.handle, value)) this._drag.changed = true;
    }
    _onPointerUp(event) {
      if (!this._drag) return;
      if (event.pointerId !== undefined && this._drag.pointerId !== undefined && event.pointerId !== this._drag.pointerId) return;
      const drag = this._drag;
      this._drag = null;
      window.removeEventListener("pointermove", this._boundMove);
      window.removeEventListener("pointerup", this._boundUp);
      window.removeEventListener("pointercancel", this._boundUp);
      if (drag.changed && event.type !== "pointercancel") this._emitCommit();
    }
    _onKeyDown(event, handle) {
      if ((handle === "start" && !this.startEnabled) || (handle === "end" && !this.endEnabled)) return;
      const current = handle === "start" ? this.start : this.end;
      let next = null;
      if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = current - SCHEDULE_STEP;
      else if (event.key === "ArrowRight" || event.key === "ArrowUp") next = current + SCHEDULE_STEP;
      else if (event.key === "PageDown") next = current - 60;
      else if (event.key === "PageUp") next = current + 60;
      else if (event.key === "Home") next = handle === "start" ? Math.max(this.startMin, this.min) : Math.max(this.endMin, this.start + SCHEDULE_STEP);
      else if (event.key === "End") next = handle === "start" ? Math.min(this.startMax, this.end - SCHEDULE_STEP) : Math.min(this.endMax, this.max, DAY_END);
      if (next === null) return;
      event.preventDefault();
      if (this._setHandle(handle, next)) this._emitCommit();
    }
    focusActiveHandle() {
      this._ensureRender();
      const el = this.endEnabled ? this._endEl : (this.startEnabled ? this._startEl : null);
      if (el) { try { el.focus({ preventScroll: true }); } catch (_err) { /* ignore */ } }
    }
  }
  if (typeof customElements !== "undefined" && !customElements.get("wanas-v3-period-editor")) customElements.define("wanas-v3-period-editor", WanasV3PeriodEditor);
  internals.WanasV3PeriodEditor = WanasV3PeriodEditor;

  // ---------------------------------------------------------------------------
  // Main card element
  // ---------------------------------------------------------------------------
  class WanasAdaptiveV3Card extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `<style>${CARD_CSS}</style><div id="root"></div>`;
      this._root = this.shadowRoot.getElementById("root");
      this._rawConfig = null;
      this._normalized = null;
      this._hass = null;
      this._model = null;
      this._connected = false;
      this._signature = "";
      this._selectedDay = new Date().getDay();
      this._ui = {
        deviceKey: null, activeSection: null, diagnosticsOpen: false, extraSensorsOpen: true,
        scheduleError: "", feedback: null,
        busy: false, activeNumber: null,
      };
      this._numberQueue = { running: false, key: null, pending: null, lastSentValue: null };
      this._modal = null;
      this._listenersBound = false;
      this._needsRender = false;
      this._interacting = false;
      this._windowPointerUp = null;
      this._focusAfterRender = null;
      this._telemetryHistory = { key: null, points: [], loading: false, at: 0, requestId: 0 };
    }

    get hass() { return this._hass; }
    set hass(hass) {
      this._hass = hass || null;
      if (!this._connected || !this._normalized) return;
      if (this._interacting) { this._needsRender = true; return; }
      this._render();
    }

    getConfig() {
      if (this._normalized && isObject(this._normalized.raw)) return clone(this._normalized.raw);
      return isObject(this._rawConfig) ? clone(this._rawConfig) : {};
    }

    setConfig(config) {
      this._rawConfig = isObject(config) ? clone(config) : config;
      this._normalized = normalizeConfig(config);
      this._signature = "";
      this._ui.scheduleError = "";
      this._ui.feedback = null;
      this._ui.busy = false;
      this._ui.diagnosticsOpen = false;
      this._ui.deviceKey = null;
      this._numberQueue = { running: false, key: null, pending: null, lastSentValue: null };
      this._closeModal(false);
      if (this._connected && this._hass) this._render(true);
    }

    getCardSize() { return 12; }

    connectedCallback() {
      this._connected = true;
      this._attachListeners();
      if (this._hass && this._normalized) this._render(true);
    }

    disconnectedCallback() {
      this._connected = false;
      if (this._telemetryHistory) { this._telemetryHistory.requestId += 1; this._telemetryHistory.loading = false; }
      this._closeModal(false);
      this._detachWindowPointer();
    }

    _detachWindowPointer() {
      if (this._windowPointerUp) {
        window.removeEventListener("pointerup", this._windowPointerUp);
        window.removeEventListener("pointercancel", this._windowPointerUp);
        this._windowPointerUp = null;
      }
    }

    _attachListeners() {
      if (this._listenersBound) return;
      this._listenersBound = true;
      this._root.addEventListener("click", (event) => this._onClick(event));
      this._root.addEventListener("change", (event) => this._onChange(event));
      this._root.addEventListener("keydown", (event) => this._onKeyDown(event));
      this._root.addEventListener("pointerdown", (event) => {
        const target = event.target;
        if (target && target.closest && target.closest("ha-slider, input[type=range]")) {
          this._interacting = true;
          this._detachWindowPointer();
          this._windowPointerUp = () => {
            this._interacting = false;
            this._detachWindowPointer();
            if (this._needsRender) { this._needsRender = false; this._render(); }
          };
          window.addEventListener("pointerup", this._windowPointerUp);
          window.addEventListener("pointercancel", this._windowPointerUp);
        }
      }, true);
    }

    _prefsKey(deviceKey, name) { return `wanas_adaptive_v3_${deviceKey || "default"}_${name}`; }

    _ensureUiState(model) {
      const deviceKey = model.target.deviceRegistryId || model.target.device?.id || "default";
      if (this._ui.deviceKey === deviceKey) return;
      this._ui.deviceKey = deviceKey;
      this._ui.diagnosticsOpen = false;
      const read = (name, fallback) => {
        try {
          const raw = window.localStorage ? window.localStorage.getItem(this._prefsKey(deviceKey, name)) : null;
          if (raw === "true") return true;
          if (raw === "false") return false;
          return fallback;
        } catch (_err) { return fallback; }
      };
      this._ui.extraSensorsOpen = read("extraSensorsOpen", true);
      let activeSection = null;
      try {
        const raw = window.localStorage ? window.localStorage.getItem(this._prefsKey(deviceKey, "activeSection")) : null;
        if (raw === "settings" || raw === "schedule") activeSection = raw;
      } catch (_err) { /* ignore storage errors */ }
      this._ui.activeSection = activeSection;
    }

    _writePref(name, value) {
      const raw = typeof value === "string" ? value : (value ? "true" : "false");
      try {
        if (window.localStorage) window.localStorage.setItem(this._prefsKey(this._ui.deviceKey, name), raw);
      } catch (_err) { /* ignore storage errors */ }
    }

    _relevantSignatureData(model) {
      const states = {};
      const h = this._hass || {};
      const ids = new Set();
      for (const r of Object.values(model.records)) if (r.entityId) ids.add(r.entityId);
      for (const tile of model.customTiles || []) if (tile.entityId) ids.add(tile.entityId);
      const rawStates = isObject(h.states) ? h.states : {};
      for (const id of ids) {
        const s = rawStates[id];
        if (!s) { states[id] = null; continue; }
        states[id] = { state: s.state, attributes: s.attributes, last_updated: s.last_updated };
      }
      const entities = {};
      if (isObject(h.entities)) {
        for (const id of ids) if (h.entities[id]) entities[id] = { entity_id: id, device_id: h.entities[id].device_id, name: h.entities[id].name, platform: h.entities[id].platform, translation_key: h.entities[id].translation_key, hidden_by: h.entities[id].hidden_by };
      }
      const devices = {};
      if (model.target.deviceRegistryId && isObject(h.devices) && h.devices[model.target.deviceRegistryId]) devices[model.target.deviceRegistryId] = h.devices[model.target.deviceRegistryId];
      return JSON.stringify({
        config: this._normalized.raw, version: VERSION,
        selectedDay: this._selectedDay, todayKey: this._todayKey(),
        ui: { activeSection: this._ui.activeSection, diagnosticsOpen: this._ui.diagnosticsOpen, extraSensorsOpen: this._ui.extraSensorsOpen, busy: this._ui.busy, scheduleError: this._ui.scheduleError, feedback: this._ui.feedback, deviceKey: this._ui.deviceKey },
        states, entities, devices, language: h.language || h.locale?.language || "",
        locale: { language: h.locale?.language || "", number_format: h.locale?.number_format || "", date_format: h.locale?.date_format || "", time_format: h.locale?.time_format || "", time_zone: h.locale?.time_zone || "" },
      });
    }

    _render(force = false) {
      if (!this._normalized || !this._hass) return;
      const norm = this._normalized;
      if (!norm.ok) {
        const sig = JSON.stringify({ fatal: norm.errors, warnings: norm.warnings, raw: norm.raw });
        if (!force && sig === this._signature) return;
        this._signature = sig;
        patchWa3Root(this._root, `<div class="wa3-root"><div class="wa3-fatal" role="alert"><strong>Nie można wyrenderować karty WANAS Adaptive ${VERSION.split(".").slice(0, 2).join(".")} (custom:${CARD_TYPE})</strong><ul>${norm.errors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div></div>`);
        return;
      }
      const model = buildModel(this._hass, norm);
      this._model = model;
      this._syncTelemetryHistory(model);
      model.deltaT.history = this._deltaHistorySeries(model);
      this._ensureUiState(model);
      const sig = this._relevantSignatureData(model);
      if (!force && sig === this._signature) return;
      this._signature = sig;
      const active = this.shadowRoot.activeElement;
      const pendingFocus = this._focusAfterRender;
      this._focusAfterRender = null;
      const focusKey = pendingFocus || (active && active.dataset ? active.dataset.focus : null);
      this.dataset.wa3Version = VERSION;
      this.dataset.wa3Online = model.online ? "true" : "false";
      this.dataset.wa3Device = model.target.deviceRegistryId || "";
      patchWa3Root(this._root, this._renderHtml(model));
      this._bindNativeControls(model);
      this._syncActiveDayVisibility();
      if (focusKey) {
        const target = this._root.querySelector(`[data-focus="${focusKey}"]`);
        if (target && typeof target.focus === "function") { try { target.focus({ preventScroll: true }); } catch (_err) { /* ignore */ } }
      }
    }

    _syncActiveDayVisibility() {
      if (!this._root || typeof this._root.querySelector !== "function") return;
      const nav = this._root.querySelector("[data-wa3-schedule-nav]");
      const active = this._root.querySelector('.wa3-day[aria-selected="true"]');
      if (!nav || !active || typeof nav.getBoundingClientRect !== "function" || typeof active.getBoundingClientRect !== "function") return;
      const navRect = nav.getBoundingClientRect();
      const tabRect = active.getBoundingClientRect();
      if (!navRect.width || !tabRect.width) return;
      if (tabRect.left < navRect.left) nav.scrollLeft = Math.max(0, nav.scrollLeft - (navRect.left - tabRect.left) - 4);
      else if (tabRect.right > navRect.right) nav.scrollLeft += (tabRect.right - navRect.right) + 4;
    }

    _bindNativeControls(model) {
      if (!this._root || !this._root.querySelectorAll) return;
      void model;
      this._root.querySelectorAll("ha-switch[data-wa3-section-switch]").forEach((el) => {
        if (el.dataset.wa3NativeBound) return;
        el.dataset.wa3NativeBound = "1";
        el.addEventListener("change", (event) => {
          if (typeof event.stopPropagation === "function") event.stopPropagation();
          this._onSectionSwitch(el.dataset.wa3SectionSwitch, !!el.checked);
        });
      });
      this._root.querySelectorAll("details[data-wa3-diagnostics-details]").forEach((el) => {
        if (el.dataset.wa3NativeBound) return;
        el.dataset.wa3NativeBound = "1";
        el.addEventListener("click", (event) => {
          const summary = event.target && event.target.closest ? event.target.closest("summary") : null;
          if (!summary || summary.parentElement !== el) return;
          this._ui.diagnosticsOpen = !el.open;
        });
        el.addEventListener("toggle", () => {
          const open = !!el.open;
          if (this._ui.diagnosticsOpen !== open) this._ui.diagnosticsOpen = open;
        });
      });
    }

    _renderHtml(model) {
      const sections = model.sections;
      const writable = model.online && !model.target.error && !this._ui.busy;
      const banners = [];
      if (model.target.error) banners.push(`<div class="wa3-banner error" role="alert">${icoWrap("mdi:alert-circle-outline", "small")}<span>${esc(model.target.error)}</span></div>`);
      if (!model.online) banners.push(`<div class="wa3-banner warn" role="status" data-wa3-offline-note>${icoWrap("mdi:wifi-off", "small")}<span>Brak potwierdzonego połączenia z centralą — sterowanie i edycja harmonogramu są wyłączone.</span></div>`);
      if (this._ui.feedback) {
        const fb = this._ui.feedback;
        const kind = ["ok", "error", "warn", "info"].includes(fb.kind) ? fb.kind : "info";
        banners.push(`<div class="wa3-banner ${kind}" role="${kind === "error" ? "alert" : "status"}" data-wa3-feedback="${kind}">${icoWrap(kind === "ok" ? "mdi:check-circle-outline" : kind === "error" ? "mdi:alert-circle-outline" : "mdi:information-outline", "small")}<span><strong>${esc(fb.title || "")}</strong>${fb.text ? ` ${esc(fb.text)}` : ""}</span></div>`);
      }
      const ftConfig = model.config.function_tiles || defaultFunctionTilesConfig();
      const ftGapDefaults = defaultFunctionTilesConfig().layout;
      const configGapX = ftConfig.layout.gap_x; const configGapY = ftConfig.layout.gap_y;
      // Saved 8/8 layout values were the old built-in default, not a custom override: let them inherit the canonical 12px Halcyon-scaled token.
      const legacyDefaultGap = configGapX === 8 && configGapY === 8;
      const canonicalGap = legacyDefaultGap || (configGapX === ftGapDefaults.gap_x && configGapY === ftGapDefaults.gap_y);
      const tileGapStyle = canonicalGap ? ""
        : configGapX === configGapY ? `--wa3-grid-gap:${configGapX}px;`
        : `--wa3-grid-gap:${configGapY}px;--wa3-compat-gap-x:${configGapX}px;`;
      const parts = [];
      parts.push(`<div class="wa3-card" data-wa3-root data-wa3-online="${model.online ? "true" : "false"}"${tileGapStyle ? ` style="${esc(tileGapStyle)}"` : ""}>`);
      if (model.header.title) parts.push(`<div class="wa3-card-header" data-wa3-card-header><h2 class="wa3-card-title">${esc(model.header.title)}</h2>${this._renderHeaderActions(model, writable)}</div>`);
      else parts.push(`<div class="wa3-card-header" data-wa3-card-header>${this._renderHeaderActions(model, writable)}</div>`);
      parts.push(this._renderTopRow(model, writable));
      parts.push(`<div class="wa3-content" data-wa3-content>`);
      if (banners.length) parts.push(banners.join(""));
      if (model.errors.length) parts.push(this._renderErrors(model));
      if (sections.diagram) parts.push(this._renderDiagram(model));
      parts.push(this._renderTelemetry(model));
      if (sections.status) parts.push(this._renderFunctionTiles(model));
      if (sections.extraSensors && model.extraSensorsAvailable) parts.push(this._renderExtraSensors(model));
      if (sections.schedule && this._ui.activeSection === "schedule") parts.push(this._renderScheduleSection(model, writable));
      if (sections.settings && this._ui.activeSection === "settings") parts.push(this._renderSettings(model, writable));
      if (sections.customTiles && model.customTiles.length) parts.push(this._renderCustomTiles(model));
      if (sections.diagnostics) parts.push(this._renderDiagnostics(model));
      parts.push(`</div>`);
      parts.push(`</div>`);
      const rootClasses = ["wa3-root"];
      const diagramCfg = model.config.unit_diagram;
      if (!diagramCfg.labels.show) rootClasses.push("wa3-labels-off");
      if (!diagramCfg.animations.enabled) rootClasses.push("wa3-animations-off");
      return `<div class="${rootClasses.join(" ")}">${parts.join("")}</div>`;
    }

    _moreInfoButton(entityId, content, label, className = "wa3-more", disabled = false) {
      if (!entityId) return `<button type="button" class="${className}" disabled aria-label="${esc(label)}">${content}</button>`;
      return `<button type="button" class="${className}" data-action="more-info" data-entity="${esc(entityId)}" aria-label="${esc(label)}" ${disabled ? "disabled" : ""}>${content}</button>`;
    }

    _renderHeaderActions(model, writable) {
      const tiles = model.settings || [];
      const shortcuts = HEADER_SHORTCUTS.map((shortcut) => {
        const tile = tiles.find((item) => item.key === shortcut.key);
        const label = SETTING_TILE_LABELS[shortcut.key] || shortcut.key;
        const icon = (tile && tile.icon) || shortcut.fallbackIcon;
        const active = !!(tile && tile.type === "number" && tile.active === true);
        const state = active ? "on" : (tile && tile.unavailable ? "unavailable" : "off");
        const disabled = !writable || !tile || tile.type !== "number" || tile.unavailable || tile.numeric === null || !tile.entityId;
        const aria = tile ? `${tile.label}: ${tile.valueText}. Otwórz ustawienie.` : `${label}. Otwórz ustawienie.`;
        return `<button type="button" class="wa3-header-shortcut" data-action="open-setting-modal" data-key="${esc(shortcut.key)}" data-wa3-header-shortcut="${esc(shortcut.key)}" data-state="${state}" data-entity="${esc((tile && tile.entityId) || "")}" data-focus="header-${esc(shortcut.key)}" aria-haspopup="dialog" aria-label="${esc(aria)}" ${disabled ? "disabled" : ""}>${icoWrap(icon)}</button>`;
      }).join("");
      const activeSection = this && this._ui ? this._ui.activeSection : null;
      const sections = model.sections || {};
      const navPills = HEADER_NAV_PILLS.filter((pill) => sections[pill.section] !== false).map((pill) => {
        const active = activeSection === pill.section;
        return `<button type="button" class="wa3-header-shortcut" data-action="toggle-section" data-section="${esc(pill.section)}" data-wa3-header-nav="${esc(pill.section)}" data-state="${active ? "on" : "off"}" data-focus="header-nav-${esc(pill.section)}" aria-pressed="${active ? "true" : "false"}" aria-label="${esc(pill.label)}">${icoWrap(pill.icon)}</button>`;
      }).join("");
      return `<div class="wa3-header-actions" data-wa3-header-actions>${shortcuts}${navPills}</div>`;
    }

    _syncTelemetryHistory(model) {
      const delta = model && model.deltaT;
      const hass = this._hass;
      if (!this._connected || !delta || !delta.available || !hass || hass.connected !== true || typeof hass.callWS !== "function") return;
      const ids = delta.sourceEntityIds || [];
      if (ids.length !== 2 || ids.some((id) => !id)) return;
      const key = ids.join("|");
      if (!this._telemetryHistory || this._telemetryHistory.key !== key) this._telemetryHistory = { key, points: [], loading: false, at: 0, requestId: 0 };
      const history = this._telemetryHistory;
      const now = Date.now();
      if (history.loading || (history.at && now - history.at < TELEMETRY_HISTORY_REFRESH_MS)) return;
      history.loading = true;
      history.requestId += 1;
      const requestId = history.requestId;
      const start = new Date(now - TELEMETRY_HISTORY_HOURS * 3600 * 1000).toISOString();
      let request;
      try { request = hass.callWS({ type: "history/history_during_period", start_time: start, entity_ids: ids.slice(), minimal_response: true, no_attributes: true }); }
      catch (_err) { history.loading = false; history.at = now; return; }
      Promise.resolve(request).then((result) => {
        if (this._telemetryHistory !== history || history.requestId !== requestId || !this._connected) return;
        history.points = buildDeltaHistory(result, ids[0], ids[1]);
        history.loading = false;
        history.at = Date.now();
        this._render(true);
      }).catch(() => {
        if (this._telemetryHistory !== history || history.requestId !== requestId) return;
        history.loading = false;
        history.at = Date.now();
      });
    }

    _deltaHistorySeries(model) {
      const delta = model && model.deltaT;
      const ids = delta && delta.sourceEntityIds ? delta.sourceEntityIds : [];
      const history = this._telemetryHistory;
      const values = history && history.key === ids.join("|") ? history.points.slice() : [];
      if (delta && delta.available && values[values.length - 1] !== delta.value) values.push(delta.value);
      return values;
    }

    _renderTelemetry(model) {
      return `<section class="wa3-telemetry" data-wa3-telemetry aria-label="Wskaźniki temperaturowe">${this._renderEfficiency(model)}${this._renderDeltaT(model)}</section>`;
    }

    _renderEfficiency(model) {
      const hr = model.heatRecovery || { available: false, value: null, reason: "invalid", reasonLabel: "Brak danych" };
      const valueText = hr.available ? formatNumber(hr.value, 1, model.locale || "pl-PL") : "—";
      const progress = hr.available ? clamp(hr.value, 0, 100) : 0;
      const activeTicks = hr.available ? Math.round((progress / 100) * EFFICIENCY_GAUGE_TICKS) : 0;
      const ticks = Array.from({ length: EFFICIENCY_GAUGE_TICKS }, (_, index) => {
        const angle = (EFFICIENCY_GAUGE_START_DEG + (index * EFFICIENCY_GAUGE_SWEEP_DEG) / (EFFICIENCY_GAUGE_TICKS - 1)) * Math.PI / 180;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x1 = (50 + 31 * cos).toFixed(2);
        const y1 = (50 + 31 * sin).toFixed(2);
        const x2 = (50 + 41 * cos).toFixed(2);
        const y2 = (50 + 41 * sin).toFixed(2);
        return `<line class="wa3-gauge-tick${index < activeTicks ? " is-on" : ""}" data-wa3-gauge-tick="${index}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
      }).join("");
      const label = hr.available ? `Sprawność odzysku: ${valueText}% (wskaźnik temperaturowy)` : `Sprawność odzysku: brak wiarygodnego wyniku — ${hr.reasonLabel}`;
      return `<article class="wa3-telemetry-tile wa3-efficiency" data-wa3-telemetry-tile="efficiency" data-wa3-efficiency data-state="${hr.available ? "ok" : "unavailable"}"${hr.available ? "" : ` data-reason="${esc(hr.reason || "")}"`} data-value="${hr.available ? esc(String(hr.value)) : ""}" role="img" aria-label="${esc(label)}" title="${esc(label)}">
        <span class="wa3-telemetry-name">Sprawność odzysku</span>
        <span class="wa3-efficiency-reading"><span class="wa3-efficiency-value">${esc(valueText)}</span>${hr.available ? `<span class="wa3-efficiency-unit" aria-hidden="true">%</span>` : ""}</span>
        <span class="wa3-efficiency-gauge" data-wa3-efficiency-gauge aria-hidden="true"><svg viewBox="0 0 100 100" data-wa3-gauge data-active-ticks="${activeTicks}" data-tick-count="${EFFICIENCY_GAUGE_TICKS}" aria-hidden="true" focusable="false">${ticks}</svg></span>
      </article>`;
    }

    _renderDeltaT(model) {
      const delta = model.deltaT || { available: false, value: null, unit: "°C", reason: "temperature-missing", reasonLabel: "Brak danych temperatury", history: [], sourceEntityIds: [] };
      const valueText = delta.available ? formatDeltaTemperature(delta.value, model.locale || "pl-PL") : "—";
      const graph = buildDeltaGraphPath(delta.history || []);
      const supplyId = Array.isArray(delta.sourceEntityIds) ? (delta.sourceEntityIds[0] || "") : "";
      const supplyText = delta.available && delta.temperatures ? `${formatNumber(delta.temperatures.supply, 1, model.locale || "pl-PL")}${delta.unit}` : "";
      const outdoorText = delta.available && delta.temperatures ? `${formatNumber(delta.temperatures.outdoor, 1, model.locale || "pl-PL")}${delta.unit}` : "";
      const details = delta.available
        ? `ΔT: ${valueText}${delta.unit}. Nawiew ${supplyText}, powietrze zewnętrzne ${outdoorText}. Różnica temperatur nawiewu i powietrza zewnętrznego.`
        : `ΔT: brak danych — ${delta.reasonLabel}`;
      const label = supplyId ? `${details} Otwórz szczegóły temperatury nawiewu.` : details;
      const title = delta.available
        ? `ΔT = nawiew − zewnętrzna = ${supplyText} − ${outdoorText} = ${valueText}${delta.unit}.${supplyId ? " Otwórz szczegóły temperatury nawiewu." : ""}`
        : label;
      const actionAttrs = supplyId
        ? `data-action="more-info" data-entity="${esc(supplyId)}" aria-haspopup="dialog" aria-label="${esc(label)}" title="${esc(title)}"`
        : `disabled aria-label="${esc(label)}" title="${esc(title)}"`;
      return `<button type="button" class="wa3-telemetry-tile wa3-delta-tile" data-wa3-telemetry-tile="delta" data-wa3-delta-tile data-state="${delta.available ? "ok" : "unavailable"}" data-reason="${esc(delta.reason || "")}" data-value="${delta.available ? esc(String(delta.value)) : ""}" ${actionAttrs}>
        <span class="wa3-delta-top"><span class="wa3-delta-bubble" aria-hidden="true">${icoWrap("mdi:thermometer")}</span><span class="wa3-delta-name">ΔT</span></span>
        <span class="wa3-delta-value"><span data-wa3-delta-value>${esc(valueText)}</span>${delta.available ? `<small aria-hidden="true">${esc(delta.unit)}</small>` : ""}</span>
        ${graph.path ? `<svg class="wa3-delta-graph" data-wa3-delta-graph-svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="wa3-delta-area" d="${esc(graph.area)}"></path><path class="wa3-delta-line" d="${esc(graph.path)}" vector-effect="non-scaling-stroke"></path></svg>` : ""}
      </button>`;
    }

    _renderTopRow(model, writable) {
      const status = this._moreInfoButton(model.connectionEntity,
        `<span class="wa3-status-dot" data-wa3-connection-dot aria-hidden="true"></span><span class="wa3-status-value" data-wa3-connection>${esc(model.connectionText)}</span>`,
        `Status połączenia: ${model.connectionText}`, `wa3-more wa3-top-status wa3-top-pill${model.online ? "" : " is-offline"}`, !model.connectionEntity);
      const dateBtn = this._moreInfoButton(model.header.dateEntity,
        `${icoWrap("mdi:calendar-month", "small")}<span data-wa3-date>${esc(model.header.dateText)}</span>`,
        `Data urządzenia: ${model.header.dateText}`, "wa3-more wa3-top-pill", !model.header.dateEntity);
      const timeRec = model.records && model.records.device_time;
      const timeParsed = timeRec && timeRec.exists && timeRec.status === "ok" ? parseDeviceTimeState(timeRec.state) : { ok: false };
      const canEditTime = !!(writable && model.online && !model.target.error && model.header.timeEntity && timeParsed.ok);
      const timeLabel = `Czas urządzenia: ${model.header.timeText}${canEditTime ? ". Otwórz ustawienie." : ""}`;
      const timeBtn = `<button type="button" class="wa3-more wa3-top-pill wa3-time-button" data-action="open-time-modal" data-wa3-time-button data-entity="${esc(model.header.timeEntity || "")}" data-focus="top-time" aria-haspopup="dialog" aria-label="${esc(timeLabel)}" ${canEditTime ? "" : "disabled"}>${icoWrap("mdi:clock-outline", "small")}<span data-wa3-time>${esc(model.header.timeText)}</span></button>`;
      return `<div class="wa3-top-row" data-wa3-top-row><div class="wa3-connection-status" data-wa3-status>${status}</div><div class="wa3-top-date-time">${dateBtn}${timeBtn}</div></div>`;
    }

    _renderErrors(model) {
      return `<section class="wa3-section" data-wa3-errors><div class="wa3-section-head">${icoWrap("mdi:alert-circle", "", "wa3-sec-ico")}<span class="wa3-section-title">Wykryte błędy</span></div><div class="wa3-section-body"><div class="wa3-error-list">${model.errors.map((err) => `<button type="button" class="wa3-error-item" data-action="more-info" data-entity="${esc(err.entityId)}" data-focus="error-${esc(err.key)}">${icoWrap(err.icon)}<span>${esc(err.label)}</span></button>`).join("")}</div></div></section>`;
    }

    _diagramResponsiveCss(cfg) {
      const rules = [];
      for (const bp of DIAGRAM_BREAKPOINTS) {
        const overrides = cfg.responsive[bp] || {};
        for (const id of Object.keys(overrides)) {
          const ov = overrides[id];
          const decl = [];
          if (ov.x !== undefined) decl.push(`--wa3-x: ${ov.x}% !important;`);
          if (ov.y !== undefined) decl.push(`--wa3-y: ${ov.y}% !important;`);
          if (ov.size !== undefined) {
            decl.push(`--wa3-item-size: ${ov.size}px !important;`);
            const scale = diagramItemScale(id, ov.size);
            if (scale !== null) {
              decl.push(`--wa3-item-scale: ${scale} !important;`);
              const baseEl = cfg.elements[id] || {};
              decl.push(`--wa3-label-dx: ${diagramLabelOffset(baseEl.label_x || 0, scale)}px !important;`);
              decl.push(`--wa3-label-dy: ${diagramLabelOffset(baseEl.label_y || 0, scale)}px !important;`);
            }
          }
          if (decl.length) rules.push(`@media ${HA_SCREEN_BREAKPOINTS[bp].query} { .wa3-diagram-frame [data-wa3-item="${id}"] { ${decl.join(" ")} } }`);
        }
      }
      return rules.length ? `<style data-wa3-diagram-responsive>${rules.join("\n")}</style>` : "";
    }

    _renderDiagram(model) {
      const d = model.diagram;
      const cfg = model.config.unit_diagram;
      const animations = d.animationsEnabled !== false;
      const supplyAnimation = d.supplyAnimation || { enabled: animations, speed: 1, duration: d.supplyMotion.fanDuration || "2s" };
      const extractAnimation = d.extractAnimation || { enabled: animations, speed: 1, duration: d.extractMotion.fanDuration || "2s" };
      const supplyAnim = supplyAnimation.enabled && d.supplyMotion.moving ? " is-animating" : "";
      const extractAnim = extractAnimation.enabled && d.extractMotion.moving ? " is-animating" : "";
      const itemStyle = (id) => {
        const it = cfg.elements[id];
        const scale = diagramItemScale(id, it.size);
        const scaleDecl = scale === null ? "" : `--wa3-item-scale:${scale};`;
        const labelScale = scale === null ? 1 : scale;
        const labelDx = diagramLabelOffset(it.label_x || 0, labelScale);
        const labelDy = diagramLabelOffset(it.label_y || 0, labelScale);
        return `--wa3-x:${esc(String(it.x))}%;--wa3-y:${esc(String(it.y))}%;--wa3-item-size:${esc(String(it.size))}px;${scaleDecl}--wa3-label-dx:${esc(String(labelDx))}px;--wa3-label-dy:${esc(String(labelDy))}px;`;
      };
      const labelClass = (id) => (cfg.labels.show && cfg.elements[id].label !== false) ? "" : " wa3-item-label-off";
      const showItem = (id, autoVisible = true) => {
        const opt = cfg.elements[id].show;
        if (opt === false) return false;
        if (opt === "auto") return !!autoVisible;
        return true;
      };
      const metricButton = (id, key, metric) => {
        if (!showItem(id, true)) return "";
        const content = `<span class="wa3-metric-icon wa3-diagram-label" aria-hidden="true">${icoWrap(metric.icon, "small")}</span><span class="wa3-metric-body"><span class="wa3-metric-head wa3-diagram-label"><span>${esc(metric.label)}</span></span><span class="wa3-metric-value${metric.unavailable ? " unavailable" : ""}" data-wa3-metric="${esc(key)}">${esc(metric.valueText)}</span></span>`;
        const cls = `wa3-metric wa3-diagram-item${labelClass(id)}`;
        const common = `class="${cls}" data-wa3-item="${esc(id)}" data-wa3-layer="temperature" style="${itemStyle(id)}" data-focus="metric-${esc(key)}" aria-label="${esc(`${metric.label}: ${metric.valueText}`)}"`;
        if (!metric.entityId) return `<button type="button" ${common} disabled>${content}</button>`;
        return `<button type="button" ${common} data-action="more-info" data-entity="${esc(metric.entityId)}">${content}</button>`;
      };
      const extraButton = (id, overlayKey, metric, autoOn) => {
        if (!showItem(id, autoOn)) return "";
        const disabled = !metric.entityId;
        const attrs = `class="wa3-extra-telemetry wa3-diagram-item${labelClass(id)}" data-wa3-item="${esc(id)}" data-wa3-extra-overlay="${esc(overlayKey)}" data-wa3-layer="temperature" style="${itemStyle(id)}" aria-label="${esc(`${metric.label}: ${metric.valueText}`)}"`;
        return `<button type="button" ${attrs} ${disabled ? "disabled" : `data-action="more-info" data-entity="${esc(metric.entityId)}"`}>${icoWrap(metric.icon, "tiny")}<span class="wa3-extra-label wa3-diagram-label">${esc(metric.label)}</span><span class="wa3-extra-value">${esc(metric.valueText)}</span></button>`;
      };
      const rotorButton = (id, role, metric, motion, animation) => {
        if (!showItem(id, true)) return "";
        const spinning = animation.enabled && motion.spinning;
        const duration = animation.duration || motion.fanDuration || "2s";
        const content = `<span class="wa3-fan-rotor${spinning ? " is-spinning" : ""}" data-wa3-fan="${role}" data-wa3-fan-spinning="${spinning ? "true" : "false"}" data-wa3-fan-animation-speed="${esc(String(animation.speed))}" style="--wa3-fan-duration:${esc(duration)}">${FAN_ROTOR_SVG}</span>`;
        const cls = "wa3-fan-button wa3-diagram-item";
        const common = `class="${cls}" data-wa3-item="${esc(id)}" data-wa3-fan-overlay="${role}" data-wa3-layer="rotor" style="${itemStyle(id)}" aria-label="${esc(`${metric.label}: ${metric.valueText}`)}"`;
        if (!metric.entityId) return `<button type="button" ${common} disabled>${content}</button>`;
        return `<button type="button" ${common} data-action="more-info" data-entity="${esc(metric.entityId)}">${content}</button>`;
      };
      const speedBadge = (id, role, metric) => {
        if (!showItem(id, true)) return "";
        return `<span class="wa3-speed-badge wa3-diagram-item" data-wa3-item="${esc(id)}" data-wa3-layer="speed" data-wa3-fan-speed="${role}" style="${itemStyle(id)}" aria-label="${esc(`${metric.label}: ${metric.valueText}`)}" title="${esc(`${metric.label}: ${metric.valueText}`)}">${esc(metric.valueText)}</span>`;
      };
      const flowBadge = (id, role, metric) => {
        const opt = cfg.elements[id].show;
        const visible = opt === false ? false : (opt === "auto" ? !!(d.xfOn && !metric.unavailable) : true);
        const valueText = visible ? (opt === "auto" ? (role === "supply" ? d.supplyFlowText : d.extractFlowText) : metric.valueText) : "";
        return `<span class="wa3-flow-badge wa3-diagram-item${labelClass(id)}" data-wa3-item="${esc(id)}" data-wa3-layer="flow" style="${itemStyle(id)}" ${visible ? "" : "hidden"} aria-label="${esc(`${metric.label}: ${valueText || "ukryty"}`)}"><span class="wa3-diagram-label">Przepływ</span><strong data-wa3-flow-value="${role}" ${visible ? "" : "hidden"}>${esc(valueText)}</strong></span>`;
      };
      const legend = `<span class="wa3-sr-only" data-wa3-flow-state="supply:${esc(d.supplyMotion.reason)};extract:${esc(d.extractMotion.reason)}">Nawiew: ${esc(d.supplyMotion.reason)}; wywiew: ${esc(d.extractMotion.reason)}</span>`;
      const isCustomImage = cfg.image.mode === "custom";
      const defaultSvg = `<svg class="wa3-diagram-svg" width="360" height="240" viewBox="0 0 360 240" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(`Schemat przepływu powietrza. Powietrze zewnętrzne ${d.outdoor.valueText}, wywiew ${d.extract.valueText}, nawiew ${d.supply.valueText}, wyrzut ${d.exhaust.valueText}.`)}">
        <g data-wa3-layer="art-structure" class="wa3-diagram-structure">
          <rect class="wa3-diagram-plate" x="6" y="6" width="348" height="228" rx="22"></rect>
          <path class="wa3-house" d="M42 84 L180 28 L318 84 V216 H42 Z"></path>
          <g class="wa3-stream-supply" data-wa3-stream="supply">
            <path class="wa3-duct-base" d="M42 86.4 C78 86.4 88 86.4 112 86.4"></path>
            <path class="wa3-flow-line${supplyAnim}" data-wa3-flow="supply-in" style="--wa3-flow-duration:${esc(supplyAnimation.duration || d.supplyMotion.fanDuration || "2s")}" d="M42 86.4 C78 86.4 88 86.4 112 86.4"></path>
            <polygon class="wa3-flow-arrow" points="108,79.4 122,86.4 108,93.4"></polygon>
            <path class="wa3-duct-base" d="M248 153.6 C284 153.6 294 153.6 318 153.6"></path>
            <path class="wa3-flow-line${supplyAnim}" data-wa3-flow="supply-out" style="--wa3-flow-duration:${esc(supplyAnimation.duration || d.supplyMotion.fanDuration || "2s")}" d="M248 153.6 C284 153.6 294 153.6 318 153.6"></path>
            <polygon class="wa3-flow-arrow" points="308,146.6 324,153.6 308,160.6"></polygon>
          </g>
          <g class="wa3-stream-extract" data-wa3-stream="extract">
            <path class="wa3-duct-base" d="M42 153.6 C78 153.6 88 153.6 112 153.6"></path>
            <path class="wa3-flow-line${extractAnim}" data-wa3-flow="extract-in" style="--wa3-flow-duration:${esc(extractAnimation.duration || d.extractMotion.fanDuration || "2s")}" d="M42 153.6 C78 153.6 88 153.6 112 153.6"></path>
            <polygon class="wa3-flow-arrow" points="108,146.6 122,153.6 108,160.6"></polygon>
            <path class="wa3-duct-base" d="M248 86.4 C284 86.4 294 86.4 318 86.4"></path>
            <path class="wa3-flow-line${extractAnim}" data-wa3-flow="extract-out" style="--wa3-flow-duration:${esc(extractAnimation.duration || d.extractMotion.fanDuration || "2s")}" d="M248 86.4 C284 86.4 294 86.4 318 86.4"></path>
            <polygon class="wa3-flow-arrow" points="308,79.4 324,86.4 308,93.4"></polygon>
          </g>
          <g class="wa3-unit-body">
            <rect class="wa3-unit-casing" x="112" y="50" width="136" height="140" rx="20"></rect>
            <rect class="wa3-unit-panel" x="122" y="60" width="116" height="120" rx="13"></rect>
            <rect class="wa3-core" x="128" y="72" width="50" height="96" rx="10"></rect>
            <path class="wa3-core-line" d="M134 80 L172 160 M172 80 L134 160 M134 104 H172 M134 136 H172"></path>
            <path class="wa3-unit-detail" d="M132 66 H176 M132 174 H176"></path>
            <circle class="wa3-fan-seat" cx="205" cy="86.4" r="24"></circle>
            <circle class="wa3-fan-seat" cx="205" cy="153.6" r="24"></circle>
          </g>
        </g>
      </svg>`;
      const art = isCustomImage
        ? `<img class="wa3-unit-image" data-wa3-unit-image src="${esc(cfg.image.url)}" alt="" decoding="async" draggable="false">`
        : defaultSvg;
      const aspect = isCustomImage ? cfg.image.aspect_ratio : "3 / 2";
      const ratio = diagramAspectNumber(aspect);
      const frameStyle = `--wa3-image-width:${esc(cfg.image.width)};--wa3-image-max-height:${esc(String(cfg.image.max_height))}px;--wa3-image-fit:${esc(isCustomImage ? cfg.image.fit : "contain")};${ratio ? `--wa3-image-ratio:${ratio};--wa3-image-ratio-css:${esc(aspect)};` : ""}`;
      const frameClass = `${ratio ? "has-ratio" : "no-ratio"}${isCustomImage ? "" : " has-default"}`;
      const rotors = `${rotorButton("extract_fan", "extract", d.fanExtract, d.extractMotion, extractAnimation)}${rotorButton("supply_fan", "supply", d.fanSupply, d.supplyMotion, supplyAnimation)}`;
      const speeds = `${speedBadge("extract_speed", "extract", d.fanExtract)}${speedBadge("supply_speed", "supply", d.fanSupply)}`;
      const temperatures = `${metricButton("outdoor_temp", "outdoor", d.outdoor)}${metricButton("extract_temp", "extract", d.extract)}${metricButton("exhaust_temp", "exhaust", d.exhaust)}${metricButton("supply_temp", "supply", d.supply)}${extraButton("extra_supply_temp", "supply", d.extraSupply, d.extraSupplyOn)}${extraButton("extra_outdoor_temp", "outdoor", d.extraOutdoor, d.extraOutdoorOn)}`;
      const flows = `${flowBadge("extract_flow", "extract", d.extractFlow)}${flowBadge("supply_flow", "supply", d.supplyFlow)}`;
      const stageLabel = `Diagram centrali WANAS: powietrze zewnętrzne ${d.outdoor.valueText}, wywiew ${d.extract.valueText}, nawiew ${d.supply.valueText}, wyrzut ${d.exhaust.valueText}.`;
      return `<section class="wa3-section" data-wa3-diagram-section>${this._diagramResponsiveCss(cfg)}<div class="wa3-diagram" data-wa3-diagram data-wa3-image-mode="${esc(cfg.image.mode)}">
        <div class="wa3-diagram-stage">
          <div class="wa3-diagram-frame ${frameClass}" data-wa3-diagram-frame style="${frameStyle}" role="group" aria-label="${esc(stageLabel)}">
            <div class="wa3-diagram-art" data-wa3-layer="art">${art}</div>
            <div class="wa3-diagram-overlay" data-wa3-diagram-overlay>
              <div class="wa3-diagram-layer" data-wa3-layer="rotors">${rotors}</div>
              <div class="wa3-diagram-layer" data-wa3-layer="speeds">${speeds}</div>
              <div class="wa3-diagram-layer" data-wa3-layer="temperatures">${temperatures}</div>
              <div class="wa3-diagram-layer" data-wa3-layer="flows">${flows}</div>
            </div>
            ${legend}
          </div>
        </div>
      </div></section>`;
    }

    _tileGridTemplate(columns, autoFit, minWidth) {
      if (columns !== "auto") return `repeat(${columns}, minmax(0, 1fr))`;
      // The default 146 px column is expressed in the card's root type scale, so larger HA fonts also enlarge the minimum column.
      const minWidthCss = minWidth === 146 ? `${(146 / 14).toFixed(12)}em` : `${minWidth}px`;
      return `repeat(${autoFit ? "auto-fit" : "auto-fill"}, minmax(min(100%, ${minWidthCss}), 1fr))`;
    }

    _functionTilesResponsiveCss(cfg) {
      const rules = [];
      for (const bp of DIAGRAM_BREAKPOINTS) {
        const override = cfg.layout.responsive && cfg.layout.responsive[bp];
        if (!override || override.columns === undefined) continue;
        const template = this._tileGridTemplate(override.columns, cfg.layout.auto_fit, cfg.layout.min_width);
        rules.push(`@media ${HA_SCREEN_BREAKPOINTS[bp].query} { .wa3-status-grid { grid-template-columns: ${template} !important; } }`);
      }
      return rules.length ? `<style data-wa3-function-tiles-responsive>${rules.join("\n")}</style>` : "";
    }

    _renderFunctionTiles(model) {
      const ft = model.config.function_tiles;
      const layout = ft.layout;
      const app = ft.appearance;
      const defaults = defaultFunctionTilesConfig();
      const copyAlign = app.content_align === "start" ? "flex-start" : (app.content_align === "end" ? "flex-end" : "center");
      const themedFontSize = (value) => `calc(var(--ha-font-size-m, 14px) * ${Number((value / 14).toFixed(6))})`;
      // Defaults belong to the theme's spacing system. Explicit non-default px overrides stay literal.
      const themedLength = (value, fallback, token) => value === fallback ? `calc(${fallback}px * var(${token}, 1))` : `${value}px`;
      const labelSizeCss = app.label_size === defaults.appearance.label_size ? "var(--ha-font-size-m, 14px)" : themedFontSize(app.label_size);
      // Default compact readings use Halcyon Devices .dd b sizes: 19 px, and 17 px through the named card query at <=520 px.
      // An explicit non-default appearance.value_size remains a literal user override, as before.
      const valueSizeCss = app.value_size === defaults.appearance.value_size ? "19px" : themedFontSize(app.value_size);
      const styleParts = [
        `--wa3-tile-cols-template:${this._tileGridTemplate(layout.columns, layout.auto_fit, layout.min_width)};`,
        `--wa3-tile-grid-align:${layout.align};`, `--wa3-tile-min-width:${layout.min_width}px;`,
        `--wa3-tile-height:${app.height === "auto" ? "auto" : `${app.height}px`};`,
        `--wa3-tile-min-height:${app.min_height}px;`, `--wa3-tile-pad-x:${themedLength(app.padding_x, defaults.appearance.padding_x, "--halcyon-pad")};`, `--wa3-tile-pad-y:${themedLength(app.padding_y, defaults.appearance.padding_y, "--halcyon-pad")};`,
        `--wa3-icon-circle:${app.icon_container_size}px;`, `--wa3-tile-icon-size:${app.icon_size}px;`,
        `--wa3-tile-label-size:${labelSizeCss};`, `--wa3-tile-value-size:${valueSizeCss};`, `${app.value_size === defaults.appearance.value_size ? "--wa3-tile-value-narrow-size:17px;" : ""}` + `--wa3-tile-helper-size:${themedFontSize(app.helper_size)};`,
        `--wa3-tile-copy-align:${copyAlign};`, `--wa3-tile-text-align:${app.content_align};`,
      ];
      if (app.border_radius !== null && app.border_radius !== undefined) styleParts.push(`--wa3-tile-radius:${app.border_radius}px;`);
      const tiles = model.functionTiles.map((tile) => {
        const contentParts = [];
        const iconHtml = tile.showIcon !== false ? `<span class="wa3-icon-circle" data-wa3-icon-circle>${icoWrap(tile.icon)}</span>` : "";
        const labelHtml = tile.showLabel !== false ? `<span class="wa3-tile-name">${esc(tile.label)}</span>` : "";
        let valueHtml = "";
        if (tile.showValue !== false) {
          const numericUnit = /^([+-]?\d+(?:[.,]\d+)?)\s+(\S+)$/.exec(tile.valueText);
          const reading = numericUnit
            ? `<span class="wa3-tile-value-number">${esc(numericUnit[1])}</span> <span class="wa3-tile-unit">${esc(numericUnit[2])}</span>`
            : `<span class="wa3-tile-value-number">${esc(tile.valueText)}</span>`;
          valueHtml = `<span class="wa3-tile-value${tile.unavailable ? " unavailable" : ""}" data-wa3-function-value="${esc(tile.key)}">${reading}</span>`;
        }
        const helperHtml = tile.showHelper && tile.helperText ? `<span class="wa3-tile-helper" data-wa3-function-helper="${esc(tile.key)}">${esc(tile.helperText)}</span>` : "";
        const copyParts = [];
        if (app.icon_position === "start") {
          const headParts = [];
          if (iconHtml) headParts.push(iconHtml);
          if (labelHtml) headParts.push(labelHtml);
          if (headParts.length) contentParts.push(`<span class="wa3-tile-head">${headParts.join("")}</span>`);
          if (valueHtml) copyParts.push(valueHtml);
          if (helperHtml) copyParts.push(helperHtml);
        } else {
          if (iconHtml) contentParts.push(iconHtml);
          if (labelHtml) copyParts.push(labelHtml);
          if (valueHtml) copyParts.push(valueHtml);
          if (helperHtml) copyParts.push(helperHtml);
        }
        if (copyParts.length) contentParts.push(`<span class="wa3-tile-copy">${copyParts.join("")}</span>`);
        const content = contentParts.join("");
        const variant = FUNCTION_TILE_VARIANTS.includes(tile.variant) ? tile.variant : "default";
        const attrs = `data-wa3-icon-position="${esc(app.icon_position)}" data-wa3-variant="${esc(variant)}" data-wa3-content-align="${esc(app.content_align)}"`;
        const accessibleName = `${tile.label}: ${tile.valueText}${tile.showHelper && tile.helperText ? ` — ${tile.helperText}` : ""}`;
        if (!tile.entityId) return `<button type="button" class="wa3-status-tile" ${attrs} data-wa3-function="${esc(tile.key)}" data-state="${esc(tile.state)}" aria-label="${esc(accessibleName)}" title="${esc(accessibleName)}" disabled data-focus="function-${esc(tile.key)}">${content}</button>`;
        return `<button type="button" class="wa3-status-tile" ${attrs} data-wa3-function="${esc(tile.key)}" data-entity="${esc(tile.entityId)}" data-state="${esc(tile.state)}" data-action="more-info" aria-label="${esc(accessibleName)}" title="${esc(accessibleName)}" data-focus="function-${esc(tile.key)}">${content}</button>`;
      }).join("");
      return `<section class="wa3-section" data-wa3-function-tiles>${this._functionTilesResponsiveCss(ft)}<div class="wa3-status-grid" style="${esc(styleParts.join(""))}">${tiles}</div></section>`;
    }

    _sectionSwitch(name, checked, label, writable = true) {
      const attrs = `data-wa3-section-switch="${esc(name)}" data-focus="section-${esc(name)}" aria-label="${esc(label)}"`;
      if (hasCustomElement("ha-switch")) return `<div class="wa3-switch-wrap"><ha-switch ${attrs} ${checked ? "checked" : ""} ${writable ? "" : "disabled"}></ha-switch></div>`;
      return `<div class="wa3-switch-wrap"><input type="checkbox" class="wa3-fallback-switch" role="switch" ${attrs} ${checked ? "checked" : ""} ${writable ? "" : "disabled"}></div>`;
    }

    _renderExtraSensors(model) {
      const groups = model.extraGroups.map((group) => `<div class="wa3-extra-group" data-wa3-extra-group="${esc(group.label)}"><div class="wa3-extra-group-title">${esc(group.label)}</div><div class="wa3-extra-row">${group.items.map((item) => `<button type="button" class="wa3-extra-chip" data-action="more-info" data-entity="${esc(item.entityId)}" data-focus="extra-${esc(item.key)}" aria-label="${esc(`${item.label}: ${item.valueText}`)}">${icoWrap(item.icon, "tiny")}<span>${esc(item.valueText)}</span></button>`).join("")}</div></div>`).join("");
      return `<section class="wa3-section${this._ui.extraSensorsOpen ? "" : " wa3-section-collapsed"}" data-wa3-extra-sensors><div class="wa3-section-head">${icoWrap("mdi:router-wireless", "", "wa3-sec-ico")}<span class="wa3-section-title">Czujniki dodatkowe</span><span class="wa3-section-spacer"></span>${this._sectionSwitch("extraSensors", this._ui.extraSensorsOpen, "Rozwiń lub zwiń czujniki dodatkowe")}</div><div class="wa3-section-body"><div class="wa3-extra-groups">${groups}</div></div></section>`;
    }

    _renderCustomTiles(model) {
      const tiles = model.customTiles.map((tile) => `<button type="button" class="wa3-custom-tile variant-${esc(tile.variant || "default")}" data-wa3-custom-tile="${esc(tile.id)}" data-state="${esc(tile.stateAttr)}" ${tile.entityId ? `data-action="more-info" data-entity="${esc(tile.entityId)}"` : "disabled"} data-focus="custom-${esc(tile.id)}" aria-label="${esc(`${tile.label}: ${tile.valueText}`)}"><span class="wa3-custom-head">${icoWrap(tile.icon, "small")}<span>${esc(tile.label)}</span></span><span class="wa3-custom-value">${esc(tile.valueText)}</span>${tile.helper ? `<span class="wa3-custom-helper">${esc(tile.helper)}</span>` : ""}</button>`).join("");
      return `<section class="wa3-section" data-wa3-custom-tiles><div class="wa3-section-head">${icoWrap("mdi:view-grid-outline", "", "wa3-sec-ico")}<span class="wa3-section-title">Dodatkowe kafelki</span></div><div class="wa3-section-body"><div class="wa3-custom-grid">${tiles}</div></div></section>`;
    }

    _renderDiagnostics(model) {
      const diag = model.diagnostics;
      const open = !!this._ui.diagnosticsOpen;
      const rowFromTile = (tile) => {
        if (!tile) return null;
        const raw = tile.value === null || tile.value === undefined ? "" : String(tile.value).trim();
        const unit = tile.unit ? ` ${tile.unit}` : "";
        return { key: tile.key, label: tile.label, value: raw ? `${raw}${unit}` : "—", tone: tile.tone || "neutral", empty: !raw };
      };
      const detailRow = (key, label, value, tone = "warn") => {
        const raw = value === null || value === undefined ? "" : String(value).trim();
        return { key, label, value: raw || "—", tone, empty: !raw };
      };
      const groups = (diag.groups || []).map((group) => ({
        key: group.key,
        title: group.title,
        rows: (group.tiles || []).map(rowFromTile).filter(Boolean),
      }));
      const insertAfter = (groupKey, tileKey, rows) => {
        if (!rows.length) return;
        const group = groups.find((item) => item.key === groupKey);
        if (!group) return;
        const index = group.rows.findIndex((row) => row.key === tileKey);
        if (index < 0) group.rows.push(...rows);
        else group.rows.splice(index + 1, 0, ...rows);
      };
      insertAfter("entity-diagnostics", "missing", (diag.missing || []).map((item) => detailRow(`missing-${item.key}`, item.label, `missing · ${item.entityId || "—"}`, "warn")));
      insertAfter("entity-diagnostics", "unavailable", (diag.unavailable || []).map((item) => detailRow(`unavailable-${item.key}`, item.label, `unavailable · ${item.entityId || "—"}`, "warn")));
      insertAfter("entity-diagnostics", "unknown", (diag.unknown || []).map((item) => detailRow(`unknown-${item.key}`, item.label, `unknown · ${item.entityId || "—"}`, "warn")));
      insertAfter("entity-diagnostics", "stale", (diag.stale || []).map((item) => detailRow(`stale-${item.key}`, item.label, `stale · ${item.ageMinutes} min · ${item.entityId || "—"}`, "warn")));
      insertAfter("entity-diagnostics", "optional", (diag.optional || []).map((item) => detailRow(`optional-${item.key}`, item.label, `${item.stateStatus} · ${item.entityId || "—"}`, "info")));
      const activeErrorRows = (model.errors || []).map((err) => detailRow(`device-error-${err.key}`, err.label, `błąd urządzenia · ${err.entityId || "—"}`, "danger"));
      if (model.target && model.target.error) activeErrorRows.push(detailRow("target-error", "Błąd wyboru urządzenia", model.target.error, "danger"));
      insertAfter("warnings-limitations", "device-errors", activeErrorRows);
      insertAfter("warnings-limitations", "warnings", (diag.warnings || []).map((message, index) => detailRow(`config-warning-${index}`, `Ostrzeżenie konfiguracji ${index + 1}`, String(message), "warn")));
      insertAfter("warnings-limitations", "config-errors", (diag.configErrors || []).map((message, index) => detailRow(`config-error-${index}`, `Błąd konfiguracji ${index + 1}`, String(message), "danger")));
      insertAfter("warnings-limitations", "unsupported", (diag.limitations || []).map((item) => detailRow(`unsupported-${item.key}`, item.title, item.description, "info")));
      const rowHtml = (row) => `<div class="wa3-diag-row" data-wa3-diag-row="${esc(row.key)}" data-tone="${esc(row.tone || "neutral")}"${row.empty ? ' data-empty="true"' : ""}><span class="wa3-diag-key" data-wa3-diag-key>${esc(row.label)}</span><span class="wa3-diag-value" data-wa3-diag-value>${esc(row.value)}</span></div>`;
      const groupHtml = (group) => `<section class="wa3-diag-group" data-wa3-diag-group="${esc(group.key)}"><h4 class="wa3-diag-group-title">${esc(group.title)}</h4><div class="wa3-diag-rows" data-wa3-diag-rows>${group.rows.map(rowHtml).join("")}</div></section>`;
      return `<section class="wa3-section wa3-diagnostics-section" data-wa3-diagnostics><details class="wa3-diagnostics" data-wa3-diagnostics-details${open ? " open" : ""}><summary class="wa3-diag-summary" data-focus="diagnostics-summary"><span class="wa3-icon-circle wa3-diag-well" aria-hidden="true">${icoWrap("mdi:stethoscope")}</span><span class="wa3-diag-summary-title">Diagnostyka</span><span class="wa3-diag-chevron" aria-hidden="true">${icoWrap("mdi:chevron-down", "small")}</span></summary><div class="wa3-diag-body" data-wa3-diag-body><div class="wa3-diag-panel" role="group" aria-label="Diagnostyka" data-wa3-diag-panel>${groups.map(groupHtml).join("")}</div></div></details></section>`;
    }

    _todayKey() { return new Date().getDay(); }

    _renderScheduleSection(model, writable) {
      const schedule = model.schedule;
      const tf = model.timeFormat || "24";
      const selected = this._selectedDay;
      const todayKey = this._todayKey();
      const day = schedule.days.find((d) => d.key === selected) || null;
      const busy = this._ui.busy;
      const daysHtml = DAY_DEFS.map((def) => {
        const isSelected = def.key === selected;
        const isToday = def.key === todayKey;
        const cls = `wa3-day${isSelected ? " is-selected" : ""}${isToday ? " is-today" : ""}`;
        const aria = `${def.label}${isToday ? " — dziś" : ""}${isSelected ? ", wybrany" : ""}`;
        return `<button type="button" role="tab" class="${cls}" data-action="select-day" data-day="${def.key}"${isToday ? ' data-wa3-today="true" aria-current="date"' : ""} aria-selected="${isSelected ? "true" : "false"}" aria-controls="wa3-schedule-panel" aria-label="${esc(aria)}" ${schedule.available && !busy ? "" : "disabled"} data-focus="day-${def.key}">${esc(def.short)}</button>`;
      }).join("");

      let panel;
      if (!schedule.available) {
        const reason = schedule.reason === "missing" ? "Brak encji harmonogramu tygodniowego." : schedule.reason === "unavailable" ? "Encja harmonogramu jest niedostępna." : schedule.reason === "unknown" ? "Stan harmonogramu jest nieznany." : "Harmonogram nie zawiera danych.";
        panel = `<div class="wa3-empty" data-wa3-schedule-empty="${esc(schedule.reason || "empty")}">${esc(reason)} Edycja jest wyłączona.</div>`;
      } else if (!day) {
        panel = `<div class="wa3-empty">Brak danych wybranego dnia.</div>`;
      } else if (!day.available || !day.complete) {
        panel = `<div class="wa3-empty" data-wa3-schedule-day-incomplete>${esc(day.label)}: ${esc(day.problems.join(" ") || "niepełne dane harmonogramu.")} Edycja tego dnia jest wyłączona.</div>`;
      } else {
        const canEdit = !!(writable && schedule.complete && schedule.editable);
        const baseDay = dayToDraft(day);
        const rows = ZONE_IDS.map((zone) => {
          const start = baseDay.starts[zone];
          const end = zone < 5 ? baseDay.starts[zone + 1] : DAY_END;
          const speed = baseDay.zones[zone].speed;
          const temp = baseDay.zones[zone].comfortTemp;
          const cell = (field, text, aria, compactLabel = "") => `<button type="button" class="wa3-schedule-cell" data-action="edit-schedule" data-field="${field}" data-zone="${zone}" data-day="${selected}" data-wa3-schedule-cell="${field}"${compactLabel ? ` data-wa3-cell-label="${compactLabel}"` : ""} aria-label="${esc(aria)}" ${canEdit ? "" : "disabled"} data-focus="schedule-${selected}-${zone}-${field}" ${canEdit ? "" : "aria-disabled=\"true\""}>${esc(text)}</button>`;
          const periodText = `${minutesToClockDisplay(start, tf)} → ${minutesToClockDisplay(end, tf)}`;
          const speedText = `${speed}`;
          const tempText = `${temp}°C`;
          return `<tr data-wa3-schedule-row="${zone}" data-wa3-schedule-zone="${zone}"><td>${cell("time", periodText, `Okres ${zone}, godziny ${periodText.replace("→", "do")}. Zmień okres.`)}</td><td>${cell("speed", speedText, `Okres ${zone}, bieg ${speed}. Zmień bieg.`, "Bieg")}</td><td>${cell("temp", tempText, `Okres ${zone}, temperatura ${temp} stopni Celsjusza. Zmień temperaturę.`, "Temp.")}</td></tr>`;
        }).join("");
        panel = `<div id="wa3-schedule-panel" role="tabpanel" class="wa3-schedule-panel" data-wa3-schedule-day="${selected}">
          <div class="wa3-schedule-wrap"><table class="wa3-schedule-table" data-wa3-schedule-table><colgroup><col class="wa3-col-period"><col class="wa3-col-speed"><col class="wa3-col-temp"></colgroup><thead><tr><th scope="col">Okres</th><th scope="col">Bieg</th><th scope="col">Temp.</th></tr></thead><tbody>${rows}</tbody></table></div>
        </div>`;
      }
      const errorHtml = this._ui.scheduleError ? `<div class="wa3-schedule-error" role="alert" data-wa3-schedule-error>${icoWrap("mdi:alert-circle-outline", "small")}<span>${esc(this._ui.scheduleError)}</span></div>` : "";
      return `<section class="wa3-section" data-wa3-schedule-section><div class="wa3-section-head">${icoWrap("mdi:calendar-month", "", "wa3-sec-ico")}<span class="wa3-section-title">Harmonogram tygodniowy</span><span class="wa3-section-spacer"></span></div><div class="wa3-section-body"><div class="wa3-schedule-board" data-wa3-schedule-board><div class="wa3-schedule-nav" data-wa3-schedule-nav><div class="wa3-days" role="tablist" aria-label="Dni tygodnia">${daysHtml}</div></div>${panel}${errorHtml}</div></div></section>`;
    }

    _renderSettings(model, writable) {
      const busy = this._ui.busy;
      const tiles = model.settings.map((tile) => {
        const label = esc(tile.label);
        const valueSpan = `<span class="wa3-setting-value${tile.unavailable ? " unavailable" : ""}" data-wa3-setting-value="${esc(tile.key)}">${esc(tile.valueText)}</span>`;
        if (tile.type === "switch") {
          const disabled = !writable || tile.unavailable;
          const infoBtn = tile.entityId
            ? `<button type="button" class="wa3-setting-info-btn" data-action="more-info" data-entity="${esc(tile.entityId)}" data-focus="setting-info-${esc(tile.key)}" aria-label="${esc(`Szczegóły: ${tile.label}`)}"><span class="wa3-setting-name">${label}</span>${valueSpan}</button>`
            : `<button type="button" class="wa3-setting-info-btn" disabled><span class="wa3-setting-name">${label}</span>${valueSpan}</button>`;
          const on = tile.state === "on";
          const iconBtn = `<button type="button" class="wa3-setting-icon-btn" role="switch" aria-checked="${on ? "true" : "false"}" aria-label="${esc(`${on ? "Wyłącz" : "Włącz"}: ${tile.label}`)}" data-action="toggle-switch" data-key="${esc(tile.key)}" data-entity="${esc(tile.entityId || "")}" data-state="${esc(tile.stateAttr)}" ${disabled || !tile.entityId ? "disabled" : ""} data-focus="setting-${esc(tile.key)}">${icoWrap(tile.icon)}</button>`;
          return `<div class="wa3-setting-tile" data-wa3-setting="${esc(tile.key)}" data-setting-type="switch" data-state="${esc(tile.stateAttr)}" data-entity="${esc(tile.entityId || "")}"><div class="wa3-setting-top">${iconBtn}${infoBtn}</div></div>`;
        }
        const disabled = !writable || tile.unavailable || tile.numeric === null || !tile.entityId;
        const icon = `<span class="wa3-setting-icon-btn" aria-hidden="true">${icoWrap(tile.icon)}</span>`;
        const info = `<span class="wa3-setting-info-btn"><span class="wa3-setting-name">${label}</span>${valueSpan}</span>`;
        return `<button type="button" class="wa3-setting-tile wa3-setting-number" data-action="open-setting-modal" data-key="${esc(tile.key)}" data-wa3-setting="${esc(tile.key)}" data-setting-type="number" data-state="${esc(tile.stateAttr)}" data-active="${tile.active ? "true" : "false"}" data-entity="${esc(tile.entityId || "")}" data-focus="setting-${esc(tile.key)}" aria-haspopup="dialog" aria-label="${esc(`${tile.label}: ${tile.valueText}. Otwórz ustawienie.`)}" ${disabled ? "disabled" : ""}><span class="wa3-setting-top">${icon}${info}</span></button>`;
      }).join("");
      return `<section class="wa3-section" data-wa3-settings-section><div class="wa3-section-head">${icoWrap("mdi:cog-outline", "", "wa3-sec-ico")}<span class="wa3-section-title">Ustawienia</span><span class="wa3-section-spacer"></span></div><div class="wa3-section-body"><div class="wa3-settings-grid" data-wa3-settings-grid>${tiles}</div>${!model.online ? `<div class="wa3-muted wa3-settings-note">Brak połączenia — sterowanie wyłączone.</div>` : ""}</div></section>`;
    }

    _verticalSliderHtml({ title, min, max, step, value, initialText, scaleMin, scaleMax }) {
      const safeTitle = esc(title);
      const attrs = `min="${esc(String(min))}" max="${esc(String(max))}" step="${esc(String(step))}" value="${esc(String(value))}" aria-label="${safeTitle}" aria-orientation="vertical" aria-valuetext="${esc(initialText)}"`;
      const control = hasCustomElement("ha-slider")
        ? `<ha-slider class="wa3-vslider" orientation="vertical" size="l" ${attrs} accessible-label="${safeTitle}"></ha-slider>`
        : `<input type="range" class="wa3-vrange" ${attrs}>`;
      return `<div class="wa3-vslider-area"><div class="wa3-vslider-wrap">${control}</div><div class="wa3-vslider-scale" aria-hidden="true"><span>${esc(String(scaleMax))}</span><span>${esc(String(scaleMin))}</span></div></div>`;
    }

    _openModalShell({ title, subtitle, accessibleLabel, contentInner, triggerFocus, state }) {
      const abort = new AbortController();
      const m = {
        mode: "fallback", host: null, dialog: null, root: null, contentRoot: null, valueEl: null, errorEl: null, abort,
        triggerFocus, closing: false, ...state,
      };
      if (hasCustomElement("ha-adaptive-dialog")) {
        const dlg = document.createElement("ha-adaptive-dialog");
        m.mode = "native"; m.dialog = dlg;
        dlg.dataset.wa3Modal = "open";
        dlg.dataset.wa3ModalHost = "native";
        dlg.open = true;
        dlg.flexContent = true;
        dlg.type = "standard";
        dlg.width = "small";
        dlg.headerTitle = title;
        dlg.headerSubtitle = subtitle;
        dlg.headerSubtitlePosition = "above";
        dlg.accessibleLabel = accessibleLabel || title;
        dlg.innerHTML = `<style>${MODAL_CSS}</style>${contentInner}`;
        document.body.appendChild(dlg);
        m.contentRoot = dlg;
        this._modal = m;
        dlg.addEventListener("closed", () => {
          if (this._modal !== m || m.closing) return;
          this._closeModal(true);
        }, { signal: abort.signal });
      } else {
        const host = document.createElement("div");
        m.host = host;
        host.dataset.wa3Modal = "open";
        host.dataset.wa3ModalHost = "fallback";
        const shadow = host.attachShadow({ mode: "open" });
        shadow.innerHTML = `<style>${MODAL_CSS}</style><div class="wa3-modal-fallback" data-wa3-modal-backdrop><div class="wa3-modal-panel" role="dialog" aria-modal="true" aria-labelledby="wa3-modal-title" aria-describedby="wa3-modal-subtitle" data-wa3-modal-panel><div class="wa3-modal-head"><div class="wa3-modal-head-text"><div class="wa3-modal-subtitle" id="wa3-modal-subtitle">${esc(subtitle)}</div><div class="wa3-modal-title" id="wa3-modal-title">${esc(title)}</div></div><button type="button" class="wa3-modal-close" data-modal-action="cancel" aria-label="Zamknij" data-focus="modal-close">×</button></div>${contentInner}</div></div>`;
        document.body.appendChild(host);
        m.root = shadow;
        m.contentRoot = shadow;
        this._modal = m;
      }
      m.valueEl = m.contentRoot.querySelector("[data-wa3-modal-value]");
      m.errorEl = m.contentRoot.querySelector("[data-wa3-modal-error]");
      const onAction = (event) => {
        const btn = event.target && event.target.closest ? event.target.closest("[data-modal-action]") : null;
        if (!btn) return;
        event.preventDefault();
        const act = btn.dataset.modalAction;
        if (act === "close" || act === "cancel") this._closeModal(true);
      };
      m.contentRoot.addEventListener("click", onAction, { signal: abort.signal });
      if (m.mode === "fallback") {
        const backdrop = m.root.querySelector("[data-wa3-modal-backdrop]");
        backdrop.addEventListener("click", (event) => {
          if (event.target === backdrop) this._closeModal(true);
        }, { signal: abort.signal });
        const closeBtn = m.root.querySelector(".wa3-modal-close");
        closeBtn.addEventListener("click", (event) => { event.preventDefault(); this._closeModal(true); }, { signal: abort.signal });
      }
      const onKeyDown = (event) => {
        if (this._modal !== m) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          this._closeModal(true);
          return;
        }
        if (m.mode === "fallback" && event.key === "Tab") {
          const panel = m.root.querySelector("[data-wa3-modal-panel]");
          const focusables = Array.from(panel.querySelectorAll("button:not([disabled]), input:not([disabled]), ha-slider:not([disabled]), wanas-v3-period-editor")).filter((el) => !el.hasAttribute("hidden"));
          if (!focusables.length) return;
          const active = m.root.activeElement;
          let idx = focusables.indexOf(active);
          if (idx === -1 && active && active.getRootNode) {
            const hostEl = active.getRootNode().host;
            idx = focusables.indexOf(hostEl);
          }
          if (event.shiftKey) {
            if (idx <= 0) { event.preventDefault(); focusables[focusables.length - 1].focus(); }
          } else if (idx === -1 || idx === focusables.length - 1) {
            event.preventDefault(); focusables[0].focus();
          }
        }
      };
      document.addEventListener("keydown", onKeyDown, { capture: true, signal: abort.signal });
      this._bindModalControls(m);
      this._focusModalInitial(m);
      return m;
    }

    _modalError(m, text) {
      if (!m || !m.errorEl) return;
      m.errorEl.hidden = !text;
      m.errorEl.textContent = text || "";
    }

    _openScheduleModal(field, zone, trigger) {
      const model = this._model;
      if (!model || !model.online || model.target.error || this._ui.busy) return;
      if (!["speed", "temp", "time"].includes(field) || !ZONE_IDS.includes(zone)) return;
      if (this._modal) this._closeModal(false);
      if (this._ui.scheduleError) { this._ui.scheduleError = ""; this._render(true); }
      const dayKey = this._selectedDay;
      const day = model.schedule.days.find((d) => d.key === dayKey);
      if (!day || !day.complete || !day.available) return;
      const baselineKey = scheduleDayBaselineKey(day);
      const baseDraft = dayToDraft(day);
      if (!baselineKey || !baseDraft) return;
      const validation = validateDraft(baseDraft);
      if (!validation.valid) return;
      const tf = model.timeFormat || "24";
      const title = field === "speed" ? "Ustaw wydajność" : field === "temp" ? "Ustaw temperaturę" : "Ustaw okres";
      let bounds = null;
      let min; let max; let initial;
      if (field === "time") {
        bounds = periodBounds(baseDraft, zone);
        if (!bounds) return;
        initial = { start: bounds.start, end: bounds.end };
      } else if (field === "speed") {
        min = 0; max = 3; initial = baseDraft.zones[zone].speed;
      } else {
        min = 10; max = 30; initial = baseDraft.zones[zone].comfortTemp;
      }
      const fmt = field === "speed" ? (v) => String(v) : field === "temp" ? (v) => `${v}°C` : (s, e) => `${minutesToClockDisplay(s, tf)} → ${minutesToClockDisplay(e, tf)}`;
      const initialText = field === "time" ? fmt(initial.start, initial.end) : fmt(initial);
      const controlHtml = field === "time"
        ? `<div class="wa3-period-area"><wanas-v3-period-editor data-wa3-period-editor></wanas-v3-period-editor></div>`
        : this._verticalSliderHtml({ title, min, max, step: 1, value: initial, initialText, scaleMin: "min", scaleMax: String(max) });
      const contentInner = `<div class="wa3-modal-content" data-wa3-modal-content data-wa3-modal-kind="${field}" data-wa3-modal-zone="${zone}">
        <div class="wa3-modal-value" data-wa3-modal-value aria-live="polite">${esc(initialText)}</div>
        ${controlHtml}
        <div class="wa3-modal-error" data-wa3-modal-error role="alert" hidden></div>
      </div>`;
      const triggerFocus = trigger && trigger.dataset && trigger.dataset.focus ? trigger.dataset.focus : `schedule-${dayKey}-${zone}-${field}`;
      this._openModalShell({
        title, subtitle: "Harmonogram tygodniowy", accessibleLabel: `${title} — ${day.label}, okres ${zone}`,
        contentInner, triggerFocus,
        state: {
          modalType: "schedule", dayKey, zone, field, dayLabel: day.label, fmt,
          baselineKey, initial,
          persistedSig: field === "time" ? `time:${initial.start}:${initial.end}` : `${field}:${initial}`,
          expectedDraft: cloneDraft(baseDraft), knownBaselines: [baselineKey],
          saveRunning: false, pendingRequest: null, inFlightSig: null,
          current: field === "time" ? null : initial,
          periodStart: field === "time" ? initial.start : null,
          periodEnd: field === "time" ? initial.end : null,
          bounds, min, max, step: field === "time" ? null : 1,
        },
      });
    }

    _openSettingModal(key, trigger) {
      const model = this._model;
      if (!model || !model.online || model.target.error || this._ui.busy) return;
      const tile = (model.settings || []).find((s) => s.key === key);
      if (!tile || tile.type !== "number" || tile.unavailable || !tile.entityId || tile.numeric === null) return;
      if (this._modal) this._closeModal(false);
      const title = tile.label;
      const initial = tile.numeric;
      const fmt = (value) => this._formatSettingNumber(tile, value);
      const initialText = fmt(initial);
      const controlHtml = this._verticalSliderHtml({
        title, min: tile.min, max: tile.max, step: tile.step, value: initial, initialText,
        scaleMin: fmt(tile.min), scaleMax: fmt(tile.max),
      });
      const numberHtml = `<label class="wa3-modal-number-field"><span>Wartość</span><input type="number" class="wa3-modal-number" data-wa3-modal-number data-focus="modal-number" inputmode="decimal" min="${esc(String(tile.min))}" max="${esc(String(tile.max))}" step="${esc(String(tile.step))}" value="${esc(String(initial))}" aria-label="${esc(`${tile.label} — wartość liczbowa`)}"></label>`;
      const contentInner = `<div class="wa3-modal-content" data-wa3-modal-content data-wa3-modal-kind="setting" data-wa3-modal-setting="${esc(tile.key)}">
        <div class="wa3-modal-value" data-wa3-modal-value aria-live="polite">${esc(initialText)}</div>
        ${controlHtml}
        ${numberHtml}
        <div class="wa3-modal-error" data-wa3-modal-error role="alert" hidden></div>
      </div>`;
      const triggerFocus = trigger && trigger.dataset && trigger.dataset.focus ? trigger.dataset.focus : `setting-${key}`;
      this._openModalShell({
        title, subtitle: "Ustawienia", accessibleLabel: `${tile.label} — ustawienie WANAS`, contentInner, triggerFocus,
        state: { modalType: "setting", settingKey: tile.key, current: initial, initial, lastRequested: initial, min: tile.min, max: tile.max, step: tile.step, unit: tile.unit || "", fmt },
      });
    }

    _openTimeModal(trigger) {
      const model = this._model;
      if (!model || !model.online || model.target.error || this._ui.busy) return;
      const rec = model.records && model.records.device_time;
      const entityId = model.header.timeEntity || rec?.entityId || null;
      if (!entityId || !rec || !rec.exists || rec.status !== "ok") return;
      const parsed = parseDeviceTimeState(rec.state);
      if (!parsed.ok) return;
      if (this._modal) this._closeModal(false);
      const contentInner = `<div class="wa3-modal-content" data-wa3-modal-content data-wa3-modal-kind="time">
        <div class="wa3-modal-value" data-wa3-modal-value aria-live="polite">${esc(parsed.text)}</div>
        <div class="wa3-time-fields" role="group" aria-label="Ustaw czas urządzenia">
          <label class="wa3-time-field" data-wa3-time-field="hour"><span class="wa3-time-label" aria-hidden="true">hh</span><input type="number" class="wa3-time-input" data-wa3-time-hour data-focus="modal-time-hour" inputmode="numeric" min="0" max="23" step="1" value="${esc(padTimePart(parsed.hours))}" aria-label="Godziny (hh)" autocomplete="off"></label>
          <span class="wa3-time-separator" aria-hidden="true">:</span>
          <label class="wa3-time-field" data-wa3-time-field="minute"><span class="wa3-time-label" aria-hidden="true">mm</span><input type="number" class="wa3-time-input" data-wa3-time-minute data-focus="modal-time-minute" inputmode="numeric" min="0" max="59" step="1" value="${esc(padTimePart(parsed.minutes))}" aria-label="Minuty (mm)" autocomplete="off"></label>
        </div>
        <div class="wa3-modal-error" data-wa3-modal-error role="alert" hidden></div>
      </div>`;
      const triggerFocus = trigger && trigger.dataset && trigger.dataset.focus ? trigger.dataset.focus : "top-time";
      this._openModalShell({
        title: "Czas urządzenia", subtitle: "Ustawienia", accessibleLabel: "Czas urządzenia — ustawienie WANAS", contentInner, triggerFocus,
        state: { modalType: "time", timeEntityId: entityId, persistedSig: parsed.serviceTime, inFlightSig: null, pendingRequest: null, saveRunning: false },
      });
    }

    _normalizeModalValue(raw, m) {
      if (!Number.isFinite(raw)) return null;
      const step = Number(m.step) || 1;
      let value = raw;
      if (Number.isInteger(step) && step >= 1) value = Math.round(raw);
      else {
        const decimals = Math.min(8, Math.max(0, (String(step).split(".")[1] || "").length));
        value = Number(raw.toFixed(decimals));
      }
      if (Number.isFinite(m.min) && value < m.min) value = m.min;
      if (Number.isFinite(m.max) && value > m.max) value = m.max;
      return value;
    }

    _bindModalControls(m) {
      const root = m.contentRoot;
      const slider = root.querySelector("ha-slider.wa3-vslider, input.wa3-vrange");
      const numberInput = root.querySelector("[data-wa3-modal-number]");
      const nativeSlider = !!(slider && slider.tagName !== "INPUT");
      const paint = (value, updateNumber = true) => {
        if (m.valueEl) m.valueEl.textContent = m.fmt(value);
        if (slider) {
          m.syncing = true;
          try { if (m.mode === "native") { slider.value = value; } else { slider.value = String(value); } } catch (_err) { /* ignore */ }
          m.syncing = false;
          if (slider.setAttribute && slider.tagName === "INPUT") slider.setAttribute("aria-valuetext", m.fmt(value));
        }
        if (numberInput && updateNumber && String(numberInput.value) !== String(value)) numberInput.value = String(value);
      };
      const updateFromSlider = (event) => {
        if (m.syncing) return null;
        let raw;
        if (event && event.type === "value-changed" && event.detail && event.detail.value !== undefined) raw = Number(event.detail.value);
        else raw = Number(slider ? slider.value : NaN);
        if (!Number.isFinite(raw)) return null;
        const value = this._normalizeModalValue(raw, m);
        if (value === null) return null;
        m.current = value;
        paint(value, true);
        this._modalError(m, "");
        return value;
      };
      if (slider) {
        if (m.mode === "native") {
          try { slider.value = m.current; slider.min = m.min; slider.max = m.max; slider.step = m.step || 1; } catch (_err) { /* ignore */ }
        }
        const commitSlider = (value, requireNative) => {
          if (value === null) return;
          if (m.modalType === "setting") this._autoSaveSettingModal(m, value);
          else if (m.modalType === "schedule") {
            if (requireNative && !nativeSlider) return;
            this._queueScheduleModalSave(m);
          }
        };
        slider.addEventListener("input", (event) => { updateFromSlider(event); }, { signal: m.abort.signal });
        slider.addEventListener("change", (event) => {
          const value = updateFromSlider(event);
          commitSlider(value, false);
        }, { signal: m.abort.signal });
        slider.addEventListener("value-changed", (event) => {
          const value = updateFromSlider(event);
          commitSlider(value, true);
        }, { signal: m.abort.signal });
      }
      if (numberInput) {
        numberInput.addEventListener("input", () => {
          if (m.syncing) return;
          const raw = parseNumber(numberInput.value);
          if (raw === null) return;
          m.current = raw;
          if (m.valueEl) m.valueEl.textContent = m.fmt(raw);
          if (slider) {
            m.syncing = true;
            try { slider.value = m.mode === "native" ? raw : String(raw); } catch (_err) { /* ignore */ }
            m.syncing = false;
          }
          this._modalError(m, "");
        }, { signal: m.abort.signal });
        const commitNumberInput = () => {
          if (m.syncing) return;
          const raw = parseNumber(numberInput.value);
          if (raw === null) { this._modalError(m, "Wpisz poprawną wartość liczbową."); return; }
          m.current = raw;
          this._autoSaveSettingModal(m, raw);
        };
        numberInput.addEventListener("change", commitNumberInput, { signal: m.abort.signal });
        numberInput.addEventListener("keydown", (event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitNumberInput();
            numberInput.blur();
          }
        }, { signal: m.abort.signal });
      }
      const period = root.querySelector("wanas-v3-period-editor");
      if (period && m.bounds) {
        period.configure({
          min: 0, max: DAY_END,
          start: m.periodStart, end: m.periodEnd,
          startMin: m.bounds.startMin, startMax: m.bounds.startMax,
          endMin: m.bounds.endMin, endMax: m.bounds.endMax,
          axisMin: m.bounds.axisMin, axisMax: m.bounds.axisMax,
          startEnabled: m.bounds.startEnabled, endEnabled: m.bounds.endEnabled,
          timeFormat: (this._model && this._model.timeFormat) || "24",
          onChange: (start, end) => {
            m.periodStart = start; m.periodEnd = end;
            if (m.valueEl) m.valueEl.textContent = m.fmt(start, end);
            this._modalError(m, "");
          },
        });
        period.addEventListener("wa3-commit", (event) => {
          const detail = event && event.detail;
          if (detail && Number.isFinite(Number(detail.start)) && Number.isFinite(Number(detail.end))) {
            m.periodStart = Number(detail.start); m.periodEnd = Number(detail.end);
            if (m.valueEl) m.valueEl.textContent = m.fmt(m.periodStart, m.periodEnd);
          }
          if (m.modalType === "schedule") this._queueScheduleModalSave(m);
        }, { signal: m.abort.signal });
      }
      if (m.modalType === "time") this._bindTimeModalControls(m);
    }

    _timeModalInputs(m) {
      if (!m || !m.contentRoot) return null;
      const hour = m.contentRoot.querySelector("[data-wa3-time-hour]");
      const minute = m.contentRoot.querySelector("[data-wa3-time-minute]");
      return hour && minute ? { hour, minute } : null;
    }

    _setTimeFieldValidity(m, invalidField) {
      const inputs = this._timeModalInputs(m);
      if (!inputs) return;
      for (const field of ["hour", "minute"]) {
        const input = inputs[field];
        const wrap = input.closest ? input.closest(".wa3-time-field") : null;
        const invalid = field === invalidField;
        if (invalid) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
        if (wrap) wrap.classList.toggle("is-invalid", invalid);
      }
    }

    _bindTimeModalControls(m) {
      const inputs = this._timeModalInputs(m);
      if (!inputs) return;
      const signal = m.abort.signal;
      const onInput = () => {
        if (m.syncing) return;
        this._setTimeFieldValidity(m, null);
        this._modalError(m, "");
        const draft = validateDeviceTimeFields(inputs.hour.value, inputs.minute.value);
        if (draft.ok && m.valueEl) m.valueEl.textContent = draft.text;
      };
      for (const field of ["hour", "minute"]) {
        const input = inputs[field];
        input.addEventListener("input", onInput, { signal });
        input.addEventListener("change", () => this._autoSaveTimeModal(m), { signal });
        input.addEventListener("keydown", (event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          this._autoSaveTimeModal(m);
          input.blur();
        }, { signal });
      }
    }

    _autoSaveTimeModal(m) {
      if (!m || m.modalType !== "time" || m.closing) return;
      const inputs = this._timeModalInputs(m);
      if (!inputs) return;
      const validation = validateDeviceTimeFields(inputs.hour.value, inputs.minute.value);
      if (!validation.ok) {
        this._setTimeFieldValidity(m, validation.field);
        this._modalError(m, validation.error);
        return;
      }
      this._setTimeFieldValidity(m, null);
      this._modalError(m, "");
      m.syncing = true;
      try {
        inputs.hour.value = padTimePart(validation.hours);
        inputs.minute.value = padTimePart(validation.minutes);
      } finally { m.syncing = false; }
      if (m.valueEl) m.valueEl.textContent = validation.text;
      this._queueTimeModalSave(m, { sig: validation.serviceTime, hours: validation.hours, minutes: validation.minutes });
    }

    _resetOpenTimeModal(m, errorText) {
      if (!m || m.modalType !== "time" || m.closing) return;
      const model = this._normalized && this._hass ? buildModel(this._hass, this._normalized) : null;
      const rec = model && model.records ? model.records.device_time : null;
      const parsed = rec && rec.exists && rec.status === "ok" ? parseDeviceTimeState(rec.state) : { ok: false };
      const inputs = this._timeModalInputs(m);
      if (parsed.ok && inputs) {
        m.syncing = true;
        try {
          inputs.hour.value = padTimePart(parsed.hours);
          inputs.minute.value = padTimePart(parsed.minutes);
        } finally { m.syncing = false; }
        if (m.valueEl) m.valueEl.textContent = parsed.text;
      }
      this._setTimeFieldValidity(m, null);
      this._modalError(m, errorText || "");
    }

    _focusModalInitial(m) {
      try {
        if (m.mode === "fallback") {
          const period = m.contentRoot.querySelector("wanas-v3-period-editor");
          if (period && typeof period.focusActiveHandle === "function") { period.focusActiveHandle(); return; }
          const slider = m.contentRoot.querySelector("input.wa3-vrange");
          if (slider && typeof slider.focus === "function") { slider.focus({ preventScroll: true }); return; }
          const timeHour = m.contentRoot.querySelector("[data-wa3-time-hour]");
          if (timeHour && typeof timeHour.focus === "function") { timeHour.focus({ preventScroll: true }); return; }
          const first = m.contentRoot.querySelector("button, [tabindex]");
          if (first && typeof first.focus === "function") first.focus({ preventScroll: true });
        } else {
          const slider = m.dialog.querySelector("ha-slider.wa3-vslider");
          const timeHour = m.dialog.querySelector("[data-wa3-time-hour]");
          if (slider && typeof slider.focus === "function") { try { slider.focus({ preventScroll: true }); } catch (_err) { /* ignore */ } }
          else if (timeHour && typeof timeHour.focus === "function") { try { timeHour.focus({ preventScroll: true }); } catch (_err) { /* ignore */ } }
          else if (typeof m.dialog.focus === "function") { try { m.dialog.focus(); } catch (_err) { /* ignore */ } }
        }
      } catch (_err) { /* ignore focus errors */ }
    }

    _autoSaveSettingModal(m, rawValue) {
      if (!m || m.modalType !== "setting") return;
      const model = this._model;
      if (!model) return;
      const tile = (model.settings || []).find((s) => s.key === m.settingKey);
      if (!tile || tile.unavailable || !tile.entityId || tile.numeric === null) { this._modalError(m, "Brak aktualnego odczytu ustawienia."); return; }
      if (!(model.online && !model.target.error)) { this._modalError(m, "Brak potwierdzonego połączenia z centralą — zmiana jest wyłączona."); return; }
      const raw = Number(rawValue);
      if (!Number.isFinite(raw)) { this._modalError(m, "Wpisz poprawną wartość liczbową."); return; }
      const q = this._numberQueue;
      const queuedSameKey = q.running && q.key === tile.key;
      if (raw === tile.numeric && !queuedSameKey && m.lastRequested === raw) { this._modalError(m, ""); return; }
      const validation = this._validateSettingValue(tile, raw);
      if (!validation.ok) { this._modalError(m, validation.error); return; }
      const value = validation.value;
      if (m.lastRequested === value) { this._modalError(m, ""); return; }
      if (value === tile.numeric && !queuedSameKey) { m.lastRequested = value; this._modalError(m, ""); return; }
      m.lastRequested = value;
      this._modalError(m, "");
      void this._onNumberControlChange(tile.key, value);
    }

    _queueTimeModalSave(m, req) {
      if (!m || m.modalType !== "time" || !req) return;
      if (m.saveRunning) {
        if (req.sig === m.inFlightSig) m.pendingRequest = null;
        else m.pendingRequest = req;
        return;
      }
      if (req.sig === m.persistedSig) { this._modalError(m, ""); return; }
      m.pendingRequest = req;
      void this._runTimeModalSaveQueue(m);
    }

    async _sendTimeRequest(m, req) {
      const model = this._normalized && this._hass ? buildModel(this._hass, this._normalized) : null;
      if (!model || !model.online || model.target.error || !m.timeEntityId || typeof this._hass?.callService !== "function") {
        return { ok: false, error: "Brak potwierdzonego połączenia z centralą — zmiana jest wyłączona." };
      }
      const rec = model.records && model.records.device_time;
      if (!rec || !rec.exists || rec.status !== "ok") {
        return { ok: false, error: "Brak aktualnego odczytu czasu urządzenia." };
      }
      try {
        const timeoutMs = Math.max(1, Number(WanasAdaptiveV3Card._callTimeoutMs) || 8000);
        await this._withTimeout(Promise.resolve().then(() => this._hass.callService("time", "set_value", { entity_id: m.timeEntityId, time: req.sig })), timeoutMs, `Przekroczono limit czasu usługi (${timeoutMs} ms).`);
        return { ok: true };
      } catch (err) {
        const msg = err && err.message ? String(err.message) : (typeof err === "string" ? err : "Nieznany błąd usługi.");
        return { ok: false, error: `Nie udało się zapisać czasu: ${msg}` };
      }
    }

    async _runTimeModalSaveQueue(m) {
      if (!m || m.modalType !== "time" || m.saveRunning) return;
      m.saveRunning = true;
      this._ui.busy = true;
      this._ui.feedback = null;
      if (m.closing) this._focusAfterRender = m.triggerFocus || null;
      if (this._connected) this._render(true);
      try {
        while (m.pendingRequest) {
          const req = m.pendingRequest; m.pendingRequest = null;
          if (req.sig === m.persistedSig) continue;
          m.inFlightSig = req.sig;
          const result = await this._sendTimeRequest(m, req);
          m.inFlightSig = null;
          if (!result.ok) {
            m.pendingRequest = null;
            this._ui.feedback = { kind: "error", title: "Nie udało się zapisać czasu urządzenia", text: `Czas urządzenia: ${result.error}` };
            this._resetOpenTimeModal(m, result.error);
            if (this._connected) this._render(true);
            break;
          }
          m.persistedSig = req.sig;
          this._modalError(m, "");
          if (this._connected) this._render(true);
        }
      } finally {
        m.inFlightSig = null;
        m.saveRunning = false;
        this._ui.busy = false;
        if (m.closing) this._focusAfterRender = m.triggerFocus || null;
        if (this._connected) this._render(true);
      }
    }

    _scheduleRequestFor(m) {
      if (!m || m.modalType !== "schedule") return { ok: false, error: "Brak edytowanego okresu." };
      if (m.field === "time") {
        let start = Number(m.periodStart); let end = Number(m.periodEnd);
        if (m.zone === 1) start = 0;
        if (m.zone === 5) end = DAY_END;
        const base = m.expectedDraft ? cloneDraft(m.expectedDraft) : null;
        const res = base ? applyPeriodDraft(base, m.zone, start, end) : { ok: false, error: "Brak danych harmonogramu." };
        if (!res.ok) return { ok: false, error: res.error || "Nieprawidłowy okres." };
        const key = draftBaselineKey(res.draft);
        if (!key) return { ok: false, error: "Nieprawidłowy harmonogram." };
        return { ok: true, sig: `time:${start}:${end}`, args: { start, end }, nextDraft: res.draft, expectedBaselineKey: key };
      }
      const value = Number(m.current);
      const nextDraft = m.expectedDraft ? cloneDraft(m.expectedDraft) : null;
      if (!nextDraft || !nextDraft.zones[m.zone]) return { ok: false, error: "Brak danych harmonogramu." };
      if (m.field === "speed") {
        if (!Number.isInteger(value) || value < 0 || value > 3) return { ok: false, error: "Wydajność musi być liczbą całkowitą 0–3." };
        nextDraft.zones[m.zone].speed = value;
        const key = draftBaselineKey(nextDraft);
        if (!key) return { ok: false, error: "Nieprawidłowy harmonogram." };
        return { ok: true, sig: `speed:${value}`, args: { speed: value }, nextDraft, expectedBaselineKey: key };
      }
      if (!Number.isInteger(value) || value < 10 || value > 30) return { ok: false, error: "Temperatura musi być liczbą całkowitą 10–30 °C." };
      nextDraft.zones[m.zone].comfortTemp = value;
      const key = draftBaselineKey(nextDraft);
      if (!key) return { ok: false, error: "Nieprawidłowy harmonogram." };
      return { ok: true, sig: `temp:${value}`, args: { temp: value }, nextDraft, expectedBaselineKey: key };
    }

    _clearScheduleModalError(m) {
      this._modalError(m, "");
      if (this._ui.scheduleError) {
        this._ui.scheduleError = "";
        if (this._connected) this._render(true);
      }
    }

    _setScheduleModalError(m, text) {
      this._ui.scheduleError = text || "";
      this._modalError(m, text || "");
      if (this._connected) this._render(true);
    }

    _queueScheduleModalSave(m) {
      if (!m || m.modalType !== "schedule") return;
      const req = this._scheduleRequestFor(m);
      if (!req.ok) { this._setScheduleModalError(m, req.error); return; }
      if (m.saveRunning) {
        if (req.sig === m.inFlightSig) m.pendingRequest = null;
        else m.pendingRequest = req;
        return;
      }
      if (req.sig === m.persistedSig) { this._clearScheduleModalError(m); return; }
      m.pendingRequest = req;
      void this._runScheduleSaveQueue(m);
    }

    async _sendScheduleRequest(m, req) {
      const model = this._normalized && this._hass ? buildModel(this._hass, this._normalized) : null;
      if (!model || !model.online || model.target.error || !model.target.serviceDeviceId || typeof this._hass?.callService !== "function") {
        return { ok: false, error: "Nie można zapisać zmiany — brak połączenia lub identyfikatora urządzenia." };
      }
      const day = model.schedule.days.find((d) => d.key === m.dayKey);
      const actualKey = scheduleDayBaselineKey(day);
      const toleratedLag = Array.isArray(m.knownBaselines) && m.knownBaselines.includes(actualKey);
      if (!actualKey || (actualKey !== m.baselineKey && !toleratedLag)) {
        return { ok: false, error: "Harmonogram zmienił się w tle — zmiana nie została zapisana. Odczytaj aktualny harmonogram." };
      }
      const payload = { device_id: model.target.serviceDeviceId, day: m.dayKey, zone: m.zone, ...req.args };
      try {
        const timeoutMs = Math.max(1, Number(WanasAdaptiveV3Card._callTimeoutMs) || 8000);
        await this._withTimeout(Promise.resolve().then(() => this._hass.callService("wanas", "update_weekly_schedule_zone", payload)), timeoutMs, `Przekroczono limit czasu usługi (${timeoutMs} ms).`);
        return { ok: true };
      } catch (err) {
        const msg = err && err.message ? String(err.message) : (typeof err === "string" ? err : "Nieznany błąd usługi.");
        return { ok: false, error: `Nie udało się zapisać zmiany: ${msg}` };
      }
    }

    async _runScheduleSaveQueue(m) {
      if (!m || m.saveRunning) return;
      m.saveRunning = true;
      this._ui.busy = true;
      this._ui.scheduleError = "";
      if (m.closing) this._focusAfterRender = m.triggerFocus || null;
      if (this._connected) this._render(true);
      try {
        while (m.pendingRequest) {
          const req = m.pendingRequest; m.pendingRequest = null;
          if (req.sig === m.persistedSig) continue;
          m.inFlightSig = req.sig;
          const result = await this._sendScheduleRequest(m, req);
          m.inFlightSig = null;
          if (!result.ok) {
            this._ui.scheduleError = result.error;
            this._modalError(m, result.error);
            m.pendingRequest = null;
            if (this._connected) this._render(true);
            break;
          }
          m.baselineKey = req.expectedBaselineKey;
          if (!Array.isArray(m.knownBaselines)) m.knownBaselines = [];
          if (!m.knownBaselines.includes(req.expectedBaselineKey)) m.knownBaselines.push(req.expectedBaselineKey);
          m.persistedSig = req.sig;
          m.expectedDraft = req.nextDraft;
          this._ui.scheduleError = "";
          this._modalError(m, "");
          if (this._connected) this._render(true);
        }
      } finally {
        m.inFlightSig = null;
        m.saveRunning = false;
        this._ui.busy = false;
        if (m.closing) this._focusAfterRender = m.triggerFocus || null;
        if (this._connected) this._render(true);
      }
    }

    _closeModal(restoreFocus = false) {
      const m = this._modal;
      if (!m) return;
      const focusKey = m.triggerFocus;
      this._modal = null;
      m.closing = true;
      try { if (m.abort) m.abort.abort(); } catch (_err) { /* ignore */ }
      try {
        if (m.mode === "native" && m.dialog) {
          try { m.dialog.open = false; } catch (_err) { /* ignore */ }
          m.dialog.remove();
        } else if (m.host) {
          m.host.remove();
        }
      } catch (_err) { /* ignore */ }
      if (restoreFocus && focusKey) {
        const target = this._root ? this._root.querySelector(`[data-focus="${focusKey}"]`) : null;
        if (target && typeof target.focus === "function") { try { target.focus({ preventScroll: true }); } catch (_err) { /* ignore */ } }
      }
    }

    _withTimeout(promise, ms, message) {
      let timer = null;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message || "Przekroczono limit czasu operacji.")), Math.max(1, Number(ms) || 8000));
      });
      return Promise.race([Promise.resolve(promise), timeout]).finally(() => { if (timer) clearTimeout(timer); });
    }

    _writableNow() {
      const model = this._model;
      return !!(model && model.online && !model.target.error && !this._ui.busy);
    }

    _showMoreInfo(entityId) {
      if (!entityId) return;
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    }

    _onClick(event) {
      const el = event.target && event.target.closest ? event.target.closest("[data-action]") : null;
      if (!el || !this._root.contains(el)) return;
      if (el.disabled) return;
      const action = el.dataset.action;
      if (action === "more-info") {
        event.preventDefault();
        this._showMoreInfo(el.dataset.entity || "");
        return;
      }
      if (action === "toggle-section") {
        event.preventDefault();
        this._toggleSection(el.dataset.section);
        return;
      }
      if (action === "select-day") {
        const key = Number(el.dataset.day);
        if (!Number.isInteger(key) || !ALL_DAY_KEYS.includes(key)) return;
        if (this._ui.busy) return;
        this._selectedDay = key;
        this._ui.scheduleError = "";
        this._focusAfterRender = `day-${key}`;
        this._render(true);
        return;
      }
      if (action === "edit-schedule") {
        event.preventDefault();
        this._openScheduleModal(el.dataset.field, Number(el.dataset.zone), el);
        return;
      }
      if (action === "open-setting-modal") {
        event.preventDefault();
        this._openSettingModal(el.dataset.key, el);
        return;
      }
      if (action === "open-time-modal") {
        event.preventDefault();
        this._openTimeModal(el);
        return;
      }
      if (action === "toggle-switch") { event.preventDefault(); this._toggleSwitch(el.dataset.key); return; }
    }

    _onChange(event) {
      const target = event.target;
      if (!target || !target.matches) return;
      if (target.matches("input.wa3-fallback-switch[data-wa3-section-switch]")) {
        this._onSectionSwitch(target.dataset.wa3SectionSwitch, !!target.checked);
        return;
      }
      if (target.matches('ha-switch[data-wa3-section-switch]')) {
        this._onSectionSwitch(target.dataset.wa3SectionSwitch, !!target.checked);
        return;
      }
    }

    _formatSettingNumber(tile, value) {
      const n = Number(value);
      if (!tile || !Number.isFinite(n)) return "";
      if (tile.key === "manual_fan_speed") {
        if (n === 0) return "0 — postój";
        if (SPEED_LABELS[n]) return `${n} — ${SPEED_LABELS[n]}`;
        return String(n);
      }
      return tile.unit ? `${n} ${tile.unit}` : String(n);
    }

    _toggleSection(section) {
      if (section !== "settings" && section !== "schedule") return;
      const sections = this._model && this._model.sections;
      if (sections && sections[section] === false) return;
      const next = this._ui.activeSection === section ? null : section;
      this._ui.activeSection = next;
      this._writePref("activeSection", next || "");
      this._focusAfterRender = `header-nav-${section}`;
      this._render(true);
    }

    _onSectionSwitch(name, open) {
      if (this._ui.busy) return;
      const map = { extraSensors: "extraSensorsOpen" };
      if (!map[name]) return;
      this._ui[map[name]] = !!open;
      this._writePref(map[name], !!open);
      this._focusAfterRender = `section-${name}`;
      this._render(true);
    }

    _onKeyDown(event) {
      const target = event.target;
      if (!target || !target.closest) return;
      const deltaBtn = target.closest(".wa3-delta-tile[data-action='more-info']");
      if (deltaBtn && this._root && this._root.contains(deltaBtn) && !deltaBtn.disabled && (event.key === "Enter" || event.key === " " || event.key === "Spacebar")) {
        event.preventDefault();
        if (!event.repeat) this._showMoreInfo(deltaBtn.dataset.entity || "");
        return;
      }
      const dayBtn = target.closest(".wa3-day");
      if (!dayBtn || dayBtn.disabled) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const keys = DAY_DEFS.map((d) => d.key);
      let idx = keys.indexOf(this._selectedDay);
      if (event.key === "ArrowLeft") idx = (idx - 1 + keys.length) % keys.length;
      else if (event.key === "ArrowRight") idx = (idx + 1) % keys.length;
      else if (event.key === "Home") idx = 0;
      else if (event.key === "End") idx = keys.length - 1;
      const nextKey = keys[idx];
      this._selectedDay = nextKey;
      this._ui.scheduleError = "";
      this._focusAfterRender = `day-${nextKey}`;
      this._render(true);
    }

    async _toggleSwitch(key) {
      if (!this._writableNow()) return;
      const model = this._model;
      const tile = (model.settings || []).find((s) => s.key === key);
      if (!tile || tile.type !== "switch" || tile.unavailable || !tile.entityId) return;
      if (typeof this._hass?.callService !== "function") return;
      const nextOn = tile.state !== "on";
      const service = nextOn ? "turn_on" : "turn_off";
      this._ui.busy = true;
      this._ui.feedback = null;
      this._focusAfterRender = `setting-${key}`;
      this._render(true);
      try {
        const timeoutMs = Math.max(1, Number(WanasAdaptiveV3Card._callTimeoutMs) || 8000);
        await this._withTimeout(Promise.resolve().then(() => this._hass.callService("switch", service, { entity_id: tile.entityId })), timeoutMs, `Przekroczono limit czasu usługi (${timeoutMs} ms).`);
      } catch (err) {
        const msg = err && err.message ? String(err.message) : "Nieznany błąd usługi.";
        this._ui.feedback = { kind: "error", title: "Nie udało się zmienić ustawienia", text: `${tile.label}: ${msg}` };
      } finally {
        this._ui.busy = false;
        if (this._connected) this._render(true);
      }
    }

    _resetOpenSettingModal(tile, errorText) {
      const m = this._modal;
      if (!m || m.modalType !== "setting" || m.settingKey !== tile.key) return;
      const value = tile.numeric === null ? "" : tile.numeric;
      m.current = tile.numeric;
      m.lastRequested = tile.numeric;
      if (m.valueEl) m.valueEl.textContent = m.fmt ? m.fmt(value) : String(value);
      if (m.errorEl) { m.errorEl.hidden = !errorText; m.errorEl.textContent = errorText || ""; }
      const slider = m.contentRoot ? m.contentRoot.querySelector("ha-slider.wa3-vslider, input.wa3-vrange") : null;
      if (slider) {
        m.syncing = true;
        try { slider.value = m.mode === "native" ? value : String(value); } catch (_err) { /* ignore */ }
        m.syncing = false;
      }
      const numberInput = m.contentRoot ? m.contentRoot.querySelector("[data-wa3-modal-number]") : null;
      if (numberInput && value !== "") numberInput.value = String(value);
    }

    async _setNumberTile(tile, value) {
      if (!tile || !tile.entityId || typeof this._hass?.callService !== "function") return;
      const settingModalOpen = () => {
        const m = this._modal;
        return !!(m && m.modalType === "setting" && m.settingKey === tile.key && !m.closing);
      };
      this._ui.busy = true;
      this._ui.feedback = null;
      this._focusAfterRender = settingModalOpen() ? null : `setting-${tile.key}`;
      this._render(true);
      try {
        const timeoutMs = Math.max(1, Number(WanasAdaptiveV3Card._callTimeoutMs) || 8000);
        await this._withTimeout(Promise.resolve().then(() => this._hass.callService("number", "set_value", { entity_id: tile.entityId, value })), timeoutMs, `Przekroczono limit czasu usługi (${timeoutMs} ms).`);
        const m = this._modal;
        if (m && m.modalType === "setting" && m.settingKey === tile.key) {
          m.current = value;
          if (m.valueEl) m.valueEl.textContent = m.fmt(value);
          this._modalError(m, "");
        }
      } catch (err) {
        const msg = err && err.message ? String(err.message) : "Nieznany błąd usługi.";
        this._ui.feedback = { kind: "error", title: "Nie udało się zapisać ustawienia", text: `${tile.label}: ${msg}` };
        this._resetOpenSettingModal(tile, `${tile.label}: ${msg}`);
      } finally {
        this._ui.busy = false;
        this._focusAfterRender = settingModalOpen() ? null : `setting-${tile.key}`;
        if (this._connected) this._render(true);
      }
    }

    _validateSettingValue(tile, rawValue) {
      const value = Number(rawValue);
      if (!Number.isFinite(value)) return { ok: false, error: "Nieprawidłowa wartość ustawienia." };
      if (value < tile.min || value > tile.max) return { ok: false, error: `Wartość musi mieścić się w zakresie ${tile.min}–${tile.max}.` };
      if (tile.step > 0) {
        const steps = (value - tile.min) / tile.step;
        if (Math.abs(steps - Math.round(steps)) > 1e-6) return { ok: false, error: `Wartość musi być wielokrotnością kroku ${tile.step}.` };
      }
      return { ok: true, value };
    }

    async _runNumberQueue() {
      const q = this._numberQueue;
      if (q.running) return;
      q.running = true;
      try {
        while (q.pending) {
          const item = q.pending;
          q.pending = null;
          q.key = item.key;
          q.lastSentValue = item.value;
          const model = this._model;
          const tile = model && (model.settings || []).find((s) => s.key === item.key);
          if (!tile) break;
          await this._setNumberTile(tile, item.value);
        }
      } finally {
        q.running = false;
        q.key = null;
        q.lastSentValue = null;
      }
    }

    async _onNumberControlChange(key, rawValue) {
      const model = this._model;
      if (!model || !model.online || model.target.error) return;
      const tile = (model.settings || []).find((s) => s.key === key);
      if (!tile || tile.type !== "number" || tile.unavailable || !tile.entityId) return;
      const validation = this._validateSettingValue(tile, rawValue);
      if (!validation.ok) return;
      const value = validation.value;
      const q = this._numberQueue;
      if (q.running) {
        if (q.key === key) {
          q.pending = q.lastSentValue === value ? null : { key, value };
          return;
        }
        q.pending = { key, value };
        return;
      }
      if (tile.numeric === value) return;
      q.pending = { key, value };
      await this._runNumberQueue();
    }
  }

  WanasAdaptiveV3Card._callTimeoutMs = 8000;

  const EDITOR_CSS = `
    :host {
      ${WA3_TYPE_TOKENS_CSS}
      ${WA3_ROLE_TOKENS_CSS}
      display: block; color: var(--primary-text-color, CanvasText); font-family: var(--wa3-font-body-role); font-weight: var(--wa3-weight-body-role);
    }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .wa3-ed { display: flex; flex-direction: column; gap: 12px; padding: 14px; border: 1px solid var(--divider-color, currentColor); border-radius: var(--wa3-radius-card-role); background: var(--card-background-color, Canvas); min-width: 0; }
    .wa3-ed h3 { margin: 0; font-family: var(--ha-font-family-heading, inherit); font-size: var(--wa3-fs-16); font-weight: var(--wa3-weight-bold-role); }
    .wa3-ed p { margin: 0; color: var(--secondary-text-color, currentColor); font-size: var(--wa3-fs-13); }
    .wa3-ed label, .wa3-ed .wa3-ed-field { display: flex; flex-direction: column; gap: 4px; font-size: var(--wa3-fs-13); color: var(--secondary-text-color, currentColor); min-width: 0; }
    .wa3-ed input[type="text"], .wa3-ed input[type="number"], .wa3-ed input[type="url"], .wa3-ed select, .wa3-ed textarea { width: 100%; min-width: 0; font: inherit; color: var(--primary-text-color, CanvasText); background: var(--input-fill-color, transparent); border: 1px solid var(--divider-color, currentColor); border-radius: 8px; padding: 8px 10px; }
    .wa3-ed input[type="number"] { font-variant-numeric: tabular-nums; }
    .wa3-ed input[type="range"] { width: 100%; min-width: 0; height: 44px; margin: 0; padding: 0; accent-color: var(--primary-color, CanvasText); background: transparent; cursor: pointer; }
    .wa3-ed-range-row { display: flex; align-items: center; gap: 8px; min-width: 0; width: 100%; }
    .wa3-ed input.wa3-ed-range-number { flex: 0 0 82px; width: 82px; min-height: 44px; padding: 8px 8px; text-align: right; font-variant-numeric: tabular-nums; }
    .wa3-ed input[type="checkbox"] { width: 18px; height: 18px; margin: 0; flex: none; accent-color: var(--primary-color, CanvasText); }
    .wa3-ed textarea { min-height: 220px; font-family: var(--wa3-font-code); font-size: var(--wa3-fs-12); resize: vertical; }
    .wa3-ed textarea:focus-visible, .wa3-ed input:focus-visible, .wa3-ed select:focus-visible, .wa3-ed button:focus-visible, .wa3-ed summary:focus-visible { outline: 2px solid var(--primary-color, currentColor); outline-offset: 2px; }
    .wa3-ed-checks { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 6px 12px; }
    .wa3-ed-checks label, .wa3-ed label.wa3-ed-check { flex-direction: row; align-items: center; gap: 8px; color: var(--primary-text-color, CanvasText); font-size: var(--wa3-fs-13); min-width: 0; }
    .wa3-ed-check span { min-width: 0; overflow-wrap: anywhere; }
    .wa3-ed-sections { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .wa3-ed details.wa3-ed-section, .wa3-ed details.wa3-ed-item { border: 1px solid var(--divider-color, currentColor); border-radius: var(--wa3-radius-control-role); background: color-mix(in srgb, var(--primary-color, CanvasText) 3%, var(--card-background-color, Canvas)); min-width: 0; }
    .wa3-ed summary { cursor: pointer; padding: 10px 12px; font-weight: var(--wa3-weight-bold-role); font-size: var(--wa3-fs-135); color: var(--primary-text-color, CanvasText); line-height: var(--wa3-lh-condensed); overflow-wrap: anywhere; }
    .wa3-ed details[open] > summary { border-bottom: 1px solid var(--divider-color, currentColor); }
    .wa3-ed-section-body { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px; min-width: 0; }
    .wa3-ed-item > summary { padding: 8px 10px; font-weight: var(--wa3-weight-medium-role); font-size: var(--wa3-fs-13); }
    .wa3-ed-item .wa3-ed-section-body { padding: 8px 10px; }
    .wa3-ed-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 8px 12px; align-items: start; min-width: 0; }
    .wa3-ed-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .wa3-ed button { font: inherit; min-height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--divider-color, currentColor); background: transparent; color: var(--primary-text-color, CanvasText); cursor: pointer; }
    .wa3-ed button.primary { background: var(--primary-color, CanvasText); color: var(--text-primary-color, var(--primary-background-color, Canvas)); border-color: transparent; }
    .wa3-ed button:disabled { opacity: 0.5; cursor: not-allowed; }
    .wa3-ed-graphic-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-width: 0; }
    .wa3-ed-graphic-file-row { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; min-width: 0; }
    .wa3-ed-graphic-name { color: var(--primary-text-color, CanvasText); font-size: var(--wa3-fs-13); font-weight: var(--wa3-weight-medium-role); overflow-wrap: anywhere; }
    .wa3-ed-graphic-status { color: var(--success-color, var(--primary-text-color, CanvasText)); font-size: var(--wa3-fs-12); line-height: var(--wa3-lh-normal); overflow-wrap: anywhere; }
    .wa3-ed-note { color: var(--secondary-text-color, currentColor); font-size: var(--wa3-fs-12); line-height: var(--wa3-lh-normal); overflow-wrap: anywhere; }
    .wa3-ed-error { color: var(--error-color, currentColor); font-size: var(--wa3-fs-13); }
    .wa3-ed-badge-row { display: flex; flex-wrap: wrap; gap: 6px; }
    .wa3-ed-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: var(--wa3-pill-role); border: 1px solid var(--divider-color, currentColor); color: var(--secondary-text-color, currentColor); font-size: var(--wa3-fs-11); overflow-wrap: anywhere; }
    .wa3-ed-graphic-box { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px; border: 1px dashed var(--divider-color, currentColor); border-radius: var(--wa3-radius-control-role); background: color-mix(in srgb, var(--primary-color, CanvasText) 3%, var(--card-background-color, Canvas)); min-width: 0; }
    .wa3-ed-graphic-img { display: block; max-width: 100%; max-height: 150px; object-fit: contain; border-radius: 8px; }
    .wa3-ed-graphic-svg { display: block; width: 160px; max-width: 100%; height: auto; color: var(--secondary-text-color, CanvasText); }
    .wa3-ed-graphic-caption { color: var(--secondary-text-color, currentColor); font-size: var(--wa3-fs-12); text-align: center; overflow-wrap: anywhere; max-width: 100%; }
  `;

  class WanasAdaptiveV3CardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._raw = {};
      this._normalized = null;
      this._hass = null;
      this._renderedHass = false;
      this._built = false;
      this._error = "";
      this._graphicError = "";
      this._graphicStatus = "";
      this._graphicKey = undefined;
      this._graphicReadSeq = 0;
      this.shadowRoot.addEventListener("change", (event) => this._handleChange(event));
      this.shadowRoot.addEventListener("input", (event) => this._handleInput(event));
      this.shadowRoot.addEventListener("click", (event) => this._handleClick(event));
    }

    setConfig(config) {
      const nextRaw = isObject(config) ? clone(config) : {};
      const nextNorm = normalizeConfig(nextRaw);
      const nextKey = this._graphicKeyOf(nextNorm);
      if (this._graphicKey !== undefined && nextKey !== this._graphicKey) {
        this._graphicError = "";
        this._graphicStatus = "";
      }
      this._raw = nextRaw;
      this._normalized = nextNorm;
      this._graphicKey = nextKey;
      this._error = "";
      if (!this._built) this._render();
      else this._syncUI();
    }

    getConfig() { return clone(this._raw); }

    set hass(hass) {
      this._hass = hass || null;
      if (!this._renderedHass && this._hass) {
        this._renderedHass = true;
        if (this._built) this._syncUI();
      }
    }

    get hass() { return this._hass; }

    _graphicKeyOf(norm) {
      const image = norm && norm.effective && norm.effective.unit_diagram ? norm.effective.unit_diagram.image : null;
      if (!image || !image.url) return "default";
      return `${image.mode}|${image.filename || ""}|${image.url}`;
    }

    _emitConfig(next, options = {}) {
      const out = isObject(next) ? clone(next) : {};
      out.type = `custom:${CARD_TYPE}`;
      out.schema_version = SCHEMA_VERSION;
      const previousKey = this._graphicKey;
      this._raw = out;
      this._normalized = normalizeConfig(out);
      this._error = "";
      const nextKey = this._graphicKeyOf(this._normalized);
      if (nextKey !== previousKey && !options.keepGraphicMessage) {
        this._graphicError = "";
        this._graphicStatus = "";
      }
      this._graphicKey = nextKey;
      this._syncUI();
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: clone(out) }, bubbles: true, composed: true }));
    }

    _rawAt(path) {
      return path.split(".").reduce((obj, key) => (isObject(obj) ? obj[key] : undefined), this._raw);
    }

    _setAt(target, path, value) {
      const parts = path.split(".");
      let current = target;
      for (let i = 0; i < parts.length - 1; i += 1) {
        if (!isObject(current[parts[i]])) current[parts[i]] = {};
        current = current[parts[i]];
      }
      current[parts[parts.length - 1]] = value;
    }

    _deleteAt(target, path) {
      const parts = path.split(".");
      const stack = [];
      let current = target;
      for (let i = 0; i < parts.length - 1; i += 1) {
        if (!isObject(current[parts[i]])) return;
        stack.push([current, parts[i]]);
        current = current[parts[i]];
      }
      delete current[parts[parts.length - 1]];
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        const [parent, key] = stack[i];
        if (isObject(parent[key]) && Object.keys(parent[key]).length === 0) delete parent[key];
      }
    }

    _updatePath(path, value) {
      const next = isObject(this._raw) ? clone(this._raw) : {};
      this._setAt(next, path, value);
      this._emitConfig(next);
    }

    _removePath(path) {
      const next = isObject(this._raw) ? clone(this._raw) : {};
      this._deleteAt(next, path);
      this._emitConfig(next);
    }

    _setError(message) {
      this._error = message;
      const errEl = this.shadowRoot ? this.shadowRoot.querySelector("[data-ed-error]") : null;
      if (errEl) {
        errEl.hidden = !message;
        errEl.textContent = message || "";
      }
    }

    _setGraphicError(message) {
      this._graphicError = message || "";
      this._syncGraphicMeta();
    }

    _handleInput(event) {
      const target = event.target;
      if (!target || !target.matches) return;
      if (target.matches('input[type="range"][data-ed-path]')) {
        this._commitRangeControl(target);
        return;
      }
      if (target.matches('input.wa3-ed-range-number[data-ed-path]')) {
        const n = parseNumber(target.value);
        const row = target.closest ? target.closest(".wa3-ed-range-row") : null;
        const range = row && row.querySelector ? row.querySelector('input[type="range"]') : null;
        if (range && n !== null) {
          const min = parseNumber(range.min);
          const max = parseNumber(range.max);
          if (min === null || max === null || (n >= min && n <= max)) range.value = String(n);
        }
      }
    }

    _commitRangeControl(el) {
      const path = el.dataset.edPath;
      const value = parseNumber(el.value);
      if (!path || value === null) return;
      const current = parseNumber(this._rawAt(path));
      if (current !== null && Math.abs(current - value) < 1e-9) return;
      const next = isObject(this._raw) ? clone(this._raw) : {};
      this._setAt(next, path, value);
      this._emitConfig(next);
    }

    _handleChange(event) {
      const target = event.target;
      if (target && target.matches && target.matches("[data-ed-graphic-file]")) {
        const file = target.files && target.files[0];
        target.value = "";
        if (file) this._loadGraphicFile(file);
        return;
      }
      const el = target && target.closest ? target.closest("[data-ed-section],[data-ed-field],[data-ed-path]") : null;
      if (!el || !this.shadowRoot.contains(el)) return;
      if (el.matches('input[type="range"][data-ed-path]')) {
        this._commitRangeControl(el);
        return;
      }
      if (el.matches("[data-ed-section]")) {
        const next = isObject(this._raw) ? clone(this._raw) : {};
        if (!isObject(next.sections)) next.sections = {};
        next.sections[el.dataset.edSection] = !!el.checked;
        this._emitConfig(next);
        return;
      }
      if (el.dataset.edField === "name") {
        const next = isObject(this._raw) ? clone(this._raw) : {};
        const name = el.value.trim();
        if (name) next.name = name; else delete next.name;
        this._emitConfig(next);
        return;
      }
      if (el.dataset.edField === "device") {
        const next = isObject(this._raw) ? clone(this._raw) : {};
        if (el.value) { next.device = el.value; next.device_id = el.value; }
        else { delete next.device; delete next.device_id; }
        this._emitConfig(next);
        return;
      }
      const path = el.dataset.edPath;
      if (!path) return;
      const kind = el.dataset.edKind || "text";
      const rawText = typeof el.value === "string" ? el.value.trim() : "";
      if (kind === "bool") { this._updatePath(path, !!el.checked); return; }
      if (kind === "tri-state") {
        this._updatePath(path, el.value === "true" ? true : (el.value === "false" ? false : "auto"));
        return;
      }
      if (kind === "tile-columns") {
        if (el.value === "") this._removePath(path);
        else if (el.value === "auto") this._updatePath(path, "auto");
        else this._updatePath(path, Number(el.value));
        return;
      }
      if (kind === "optional-number") {
        if (rawText === "") { this._removePath(path); return; }
        const n = parseNumber(rawText);
        if (n !== null) this._updatePath(path, n);
        return;
      }
      if (kind === "auto-number") {
        if (rawText === "" || rawText.toLowerCase() === "auto") { this._updatePath(path, "auto"); return; }
        const n = parseNumber(rawText);
        if (n !== null) this._updatePath(path, n);
        return;
      }
      if (kind === "number") {
        let n = parseNumber(rawText);
        const rangeNumber = !!(el.matches && el.matches("input.wa3-ed-range-number"));
        if (n !== null && rangeNumber) {
          const min = parseNumber(el.min);
          const max = parseNumber(el.max);
          if (min !== null) n = Math.max(min, n);
          if (max !== null) n = Math.min(max, n);
        }
        if (n !== null) this._updatePath(path, n);
        else if (rangeNumber) this._syncUI();
        return;
      }
      if (kind === "helper-text") { this._updatePath(path, el.value); return; }
      if (kind === "select") { this._updatePath(path, el.value); return; }
      this._updatePath(path, rawText);
    }

    async _loadGraphicFile(file) {
      const seq = ++this._graphicReadSeq;
      let bytes;
      try {
        const buffer = await file.arrayBuffer();
        bytes = new Uint8Array(buffer);
      } catch (_err) {
        if (seq !== this._graphicReadSeq) return;
        this._graphicStatus = "";
        this._setGraphicError(`Nie udało się odczytać pliku „${sanitizeGraphicFilename(file && file.name)}”.`);
        return;
      }
      if (seq !== this._graphicReadSeq) return;
      const validated = validateGraphicBytes(bytes, file && file.name);
      if (!validated.ok) {
        this._graphicStatus = "";
        this._setGraphicError(validated.error);
        return;
      }
      const next = isObject(this._raw) ? clone(this._raw) : {};
      if (!isObject(next.unit_diagram)) next.unit_diagram = {};
      if (!isObject(next.unit_diagram.image)) next.unit_diagram.image = {};
      next.unit_diagram.image.mode = "custom";
      next.unit_diagram.image.url = validated.dataUri;
      next.unit_diagram.image.filename = validated.filename;
      this._graphicError = "";
      this._graphicStatus = `Wybrano plik „${validated.filename}” (${validated.kindLabel}, ${formatBytes(validated.bytes)}). Grafika została osadzona w konfiguracji karty.`;
      this._emitConfig(next, { keepGraphicMessage: true });
    }

    _clearGraphic() {
      const next = isObject(this._raw) ? clone(this._raw) : {};
      if (!isObject(next.unit_diagram) || !isObject(next.unit_diagram.image)) return;
      this._graphicReadSeq += 1;
      delete next.unit_diagram.image.url;
      delete next.unit_diagram.image.filename;
      next.unit_diagram.image.mode = "default";
      this._graphicError = "";
      this._graphicStatus = "Usunięto wybraną grafikę — przywrócono domyślny SVG.";
      this._emitConfig(next, { keepGraphicMessage: true });
    }

    _handleClick(event) {
      const target = event.target;
      const btn = target && target.closest ? target.closest("[data-ed-apply-json],[data-ed-reload],[data-ed-pick-graphic],[data-ed-clear-graphic]") : null;
      if (!btn || !this.shadowRoot.contains(btn)) return;
      if (btn.matches("[data-ed-pick-graphic]")) {
        const input = this.shadowRoot.querySelector("[data-ed-graphic-file]");
        if (input && typeof input.click === "function") input.click();
        return;
      }
      if (btn.matches("[data-ed-clear-graphic]")) {
        this._clearGraphic();
        return;
      }
      if (btn.matches("[data-ed-reload]")) {
        this._error = "";
        this._syncUI();
        return;
      }
      if (btn.matches("[data-ed-apply-json]")) {
        const ta = this.shadowRoot.querySelector("[data-ed-json]");
        let parsed;
        try {
          parsed = JSON.parse(ta ? ta.value : "");
        } catch (err) {
          this._setError(`Nieprawidłowy JSON: ${err.message}`);
          return;
        }
        if (!isObject(parsed)) {
          this._setError("Konfiguracja JSON musi być obiektem.");
          return;
        }
        this._emitConfig(parsed);
      }
    }

    _deviceOptionsHtml() {
      const raw = isObject(this._raw) ? this._raw : {};
      const devices = [];
      if (this._hass && isObject(this._hass.devices)) {
        for (const [id, dev] of Object.entries(this._hass.devices)) {
          if (wanasDeviceIdentifier(dev) === null) continue;
          devices.push({ id, name: dev.name || dev.name_by_user || id, integrationId: wanasDeviceIdentifier(dev) });
        }
      }
      const currentDevice = typeof raw.device === "string" ? raw.device : (typeof raw.device_id === "string" ? raw.device_id : "");
      return [`<option value="">Automatycznie (jedyne urządzenie WANAS)</option>`].concat(devices.map((d) => `<option value="${esc(d.id)}" ${currentDevice === d.id || currentDevice === d.integrationId ? "selected" : ""}>${esc(d.name)} (${esc(d.integrationId || d.id)})</option>`)).join("");
    }

    _syncDeviceOptions() {
      const select = this.shadowRoot ? this.shadowRoot.querySelector('[data-ed-field="device"]') : null;
      if (!select) return;
      const html = this._deviceOptionsHtml();
      if (this._deviceOptionsSignature !== html) {
        this._deviceOptionsSignature = html;
        select.innerHTML = html;
      }
    }

    _graphicPreviewHtml(image) {
      if (image && image.mode === "custom" && image.url) {
        const embedded = image.url.startsWith("data:");
        const filename = image.filename || (embedded ? (image.url.startsWith(DIAGRAM_EMBED_PREFIXES.png) ? "grafika.png" : "grafika.svg") : image.url.split("?")[0].split("/").pop());
        if (embedded) {
          const info = validateEmbeddedGraphicDataUri(image.url);
          const kind = image.url.startsWith(DIAGRAM_EMBED_PREFIXES.png) ? "PNG" : "SVG";
          const details = info.ok ? `${kind}, ${formatBytes(info.bytes)}` : kind;
          const caption = `${filename} — plik osadzony w konfiguracji (${details})`;
          return `<div class="wa3-ed-graphic-box" data-ed-graphic-box data-ed-graphic-kind="embedded"><img class="wa3-ed-graphic-img" data-ed-graphic-img src="${esc(image.url)}" alt="${esc(`Podgląd wybranej grafiki centrali: ${filename}`)}" decoding="async"><span class="wa3-ed-graphic-caption" data-ed-graphic-caption>${esc(caption)}</span></div>`;
        }
        return `<div class="wa3-ed-graphic-box" data-ed-graphic-box data-ed-graphic-kind="url"><img class="wa3-ed-graphic-img" data-ed-graphic-img src="${esc(image.url)}" alt="${esc(`Podgląd wybranej grafiki centrali: ${filename}`)}" decoding="async"><span class="wa3-ed-graphic-caption" data-ed-graphic-caption>${esc(`${filename} — lokalny adres: ${image.url}`)}</span></div>`;
      }
      return `<div class="wa3-ed-graphic-box" data-ed-graphic-box data-ed-graphic-kind="default" data-ed-graphic-default><svg class="wa3-ed-graphic-svg" viewBox="0 0 180 120" aria-hidden="true"><rect x="4" y="4" width="172" height="112" rx="12" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.45"></rect><path d="M28 60 H62 M152 60 H118 M62 44 V76 M118 44 V76" stroke="currentColor" stroke-width="2" opacity="0.6" fill="none"></path><rect x="66" y="28" width="48" height="64" rx="8" fill="none" stroke="currentColor" stroke-width="2"></rect><circle cx="90" cy="45" r="11" fill="none" stroke="currentColor" stroke-width="1.5"></circle><circle cx="90" cy="75" r="11" fill="none" stroke="currentColor" stroke-width="1.5"></circle></svg><span class="wa3-ed-graphic-caption">Grafika domyślna (wbudowany SVG centrali)</span></div>`;
    }

    _syncGraphicPreview() {
      if (!this.shadowRoot) return;
      const wrap = this.shadowRoot.querySelector("[data-ed-graphic-preview]");
      if (!wrap) return;
      const key = this._graphicKeyOf(this._normalized);
      if (this._graphicPreviewRenderedKey === key) return;
      const image = this._normalized && this._normalized.effective ? this._normalized.effective.unit_diagram.image : null;
      wrap.innerHTML = this._graphicPreviewHtml(image);
      this._graphicPreviewRenderedKey = key;
      const clearBtn = this.shadowRoot.querySelector("[data-ed-clear-graphic]");
      if (clearBtn) clearBtn.disabled = !this._hasStoredGraphic();
    }

    _hasStoredGraphic() {
      const rawImage = this._rawAt("unit_diagram.image.url");
      return typeof rawImage === "string" && rawImage.trim() !== "";
    }

    _syncGraphicMeta() {
      if (!this.shadowRoot) return;
      const image = this._normalized && this._normalized.effective ? this._normalized.effective.unit_diagram.image : null;
      const nameEl = this.shadowRoot.querySelector("[data-ed-graphic-name]");
      if (nameEl) {
        if (image && image.mode === "custom" && image.url) nameEl.textContent = `Wybrany plik: ${image.filename || "grafika"}`;
        else if (this._hasStoredGraphic()) nameEl.textContent = "Grafika domyślna — w konfiguracji pozostała niewykorzystana grafika.";
        else nameEl.textContent = "Nie wybrano pliku — używana jest grafika domyślna.";
      }
      const clearBtn = this.shadowRoot.querySelector("[data-ed-clear-graphic]");
      if (clearBtn) clearBtn.disabled = !this._hasStoredGraphic();
      const errorEl = this.shadowRoot.querySelector("[data-ed-graphic-error]");
      if (errorEl) {
        errorEl.hidden = !this._graphicError;
        errorEl.textContent = this._graphicError || "";
      }
      const statusEl = this.shadowRoot.querySelector("[data-ed-graphic-status]");
      if (statusEl) {
        statusEl.hidden = !this._graphicStatus;
        statusEl.textContent = this._graphicStatus || "";
      }
    }

    _syncUI() {
      if (!this._built || !this.shadowRoot) return;
      const raw = isObject(this._raw) ? this._raw : {};
      const norm = this._normalized || normalizeConfig(raw);
      const effective = norm.effective || defaultConfig();
      this._syncDeviceOptions();
      this.shadowRoot.querySelectorAll("[data-ed-section]").forEach((el) => {
        if (el.type === "checkbox") el.checked = !!(effective.sections && effective.sections[el.dataset.edSection]);
      });
      const nameInput = this.shadowRoot.querySelector('[data-ed-field="name"]');
      if (nameInput) nameInput.value = typeof effective.name === "string" ? effective.name : "";
      const resolvePath = (path) => path.split(".").reduce((obj, key) => (isObject(obj) ? obj[key] : undefined), effective);
      this.shadowRoot.querySelectorAll("[data-ed-path]").forEach((el) => {
        const path = el.dataset.edPath;
        if (!path) return;
        const value = resolvePath(path);
        const kind = el.dataset.edKind || "text";
        if (el.type === "checkbox") { el.checked = !!value; return; }
        const text = (kind === "optional-number" || value === undefined || value === null) ? "" : String(value);
        if (el.tagName === "SELECT") {
          if (el.value !== text) el.value = text;
        } else if (el.tagName === "TEXTAREA" || el.type === "range" || el.type === "number" || el.type === "text") {
          if (el.value !== text) el.value = text;
        }
      });
      this.shadowRoot.querySelectorAll("[data-ed-item-coords]").forEach((el) => {
        const item = effective.unit_diagram && effective.unit_diagram.elements ? effective.unit_diagram.elements[el.dataset.edItemCoords] : null;
        if (item) el.textContent = `(${item.x}%, ${item.y}%)`;
      });
      const warnEl = this.shadowRoot.querySelector("[data-ed-warnings]");
      if (warnEl) {
        const warning = (norm.warnings || []).join(" ");
        warnEl.hidden = !warning;
        warnEl.textContent = warning;
      }
      const configErrEl = this.shadowRoot.querySelector("[data-ed-config-errors]");
      if (configErrEl) {
        const message = (norm.errors || []).join(" ");
        configErrEl.hidden = !message;
        configErrEl.textContent = message;
      }
      const jsonEl = this.shadowRoot.querySelector("[data-ed-json]");
      if (jsonEl) {
        const text = JSON.stringify(raw, null, 2);
        if (jsonEl.value !== text) jsonEl.value = text;
      }
      const errEl = this.shadowRoot.querySelector("[data-ed-error]");
      if (errEl) {
        errEl.hidden = !this._error;
        errEl.textContent = this._error || "";
      }
      this._syncGraphicMeta();
      this._syncGraphicPreview();
    }

    _render() {
      if (!this.shadowRoot) return;
      const raw = isObject(this._raw) ? this._raw : {};
      const norm = this._normalized || normalizeConfig(raw);
      const effective = norm.effective || defaultConfig();
      const sections = effective.sections || defaultSections();
      const deviceOptions = this._deviceOptionsHtml();
      this._deviceOptionsSignature = deviceOptions;
      const rawAt = (path) => path.split(".").reduce((obj, key) => (isObject(obj) ? obj[key] : undefined), raw);
      const valAt = (path, fallback) => { const v = rawAt(path); return v === undefined ? fallback : v; };
      const textField = (label, path, value, opts = {}) => `<label class="wa3-ed-field"><span>${esc(label)}</span><input type="text" data-ed-path="${esc(path)}" data-ed-kind="${esc(opts.kind || "text")}" data-ed-control="${esc(opts.control || path)}" value="${esc(value === undefined || value === null ? "" : value)}" placeholder="${esc(opts.placeholder || "")}"></label>`;
      const numberField = (label, path, value, opts = {}) => `<label class="wa3-ed-field"><span>${esc(label)}</span><input type="number" data-ed-path="${esc(path)}" data-ed-kind="${esc(opts.kind || "number")}" data-ed-control="${esc(opts.control || path)}" value="${esc(value === undefined || value === null ? "" : value)}" min="${esc(opts.min === undefined ? "" : opts.min)}" max="${esc(opts.max === undefined ? "" : opts.max)}" step="${esc(opts.step === undefined ? "1" : opts.step)}" placeholder="${esc(opts.placeholder || "")}"></label>`;
      const rangeField = (label, path, value, opts = {}) => {
        const control = opts.control || path;
        const min = opts.min === undefined ? "" : opts.min;
        const max = opts.max === undefined ? "" : opts.max;
        const step = opts.step === undefined ? "1" : opts.step;
        const numeric = value === undefined || value === null ? "" : value;
        return `<div class="wa3-ed-field wa3-ed-range-field" data-ed-range-field><span>${esc(label)}</span><div class="wa3-ed-range-row"><input type="range" data-ed-path="${esc(path)}" data-ed-kind="number" data-ed-control="${esc(control)}" min="${esc(min)}" max="${esc(max)}" step="${esc(step)}" value="${esc(numeric)}" aria-label="${esc(label)}"><input type="number" class="wa3-ed-range-number" data-ed-path="${esc(path)}" data-ed-kind="number" data-ed-control="${esc(control)}-number" min="${esc(min)}" max="${esc(max)}" step="${esc(step)}" value="${esc(numeric)}" aria-label="${esc(`${label} — wartość liczbowa`)}" inputmode="decimal"></div></div>`;
      };
      const selectField = (label, path, value, options, opts = {}) => {
        const optionHtml = options.map((opt) => {
          const optValue = Array.isArray(opt) ? opt[0] : opt.value;
          const optLabel = Array.isArray(opt) ? opt[1] : opt.label;
          const selected = String(value) === String(optValue);
          return `<option value="${esc(optValue)}" ${selected ? "selected" : ""}>${esc(optLabel)}</option>`;
        }).join("");
        return `<label class="wa3-ed-field"><span>${esc(label)}</span><select data-ed-path="${esc(path)}" data-ed-kind="${esc(opts.kind || "select")}" data-ed-control="${esc(opts.control || path)}">${optionHtml}</select></label>`;
      };
      const checkField = (label, path, checked, opts = {}) => `<label class="wa3-ed-check"><input type="checkbox" data-ed-path="${esc(path)}" data-ed-kind="${esc(opts.kind || "bool")}" data-ed-control="${esc(opts.control || path)}" ${checked ? "checked" : ""}><span>${esc(label)}</span></label>`;

      const sectionLabels = { diagram: "Diagram przepływu", status: "Kafelki funkcji", schedule: "Harmonogram tygodniowy", settings: "Ustawienia", extraSensors: "Czujniki dodatkowe", customTiles: "Dodatkowe kafelki", diagnostics: "Diagnostyka" };
      const sectionChecks = Object.keys(sectionLabels).map((key) => `<label><input type="checkbox" data-ed-section="${key}" data-ed-control="section-${key}" ${sections[key] ? "checked" : ""}> <span>${esc(sectionLabels[key])}</span></label>`).join("");

      const diag = effective.unit_diagram;
      const image = diag.image;
      const graphicPreview = this._graphicPreviewHtml(image);
      this._graphicPreviewRenderedKey = this._graphicKeyOf(norm);
      const graphicNameText = image.mode === "custom" && image.url
        ? `Wybrany plik: ${image.filename || "grafika"}`
        : (this._hasStoredGraphic() ? "Grafika domyślna — w konfiguracji pozostała niewykorzystana grafika." : "Nie wybrano pliku — używana jest grafika domyślna.");

      const diagramSection = `<details class="wa3-ed-section" data-ed-section-block="diagram"><summary>3. Diagram centrali</summary><div class="wa3-ed-section-body">
        <input type="file" class="wa3-ed-file-input" data-ed-graphic-file data-ed-control="diagram-graphic-file" accept=".svg,.png,image/svg+xml,image/png" hidden>
        <div class="wa3-ed-graphic-controls">
          <button type="button" data-ed-pick-graphic data-ed-control="diagram-graphic-pick">Wybierz plik</button>
          <button type="button" data-ed-clear-graphic data-ed-control="diagram-graphic-clear" ${this._hasStoredGraphic() ? "" : "disabled"}>Usuń grafikę</button>
        </div>
        <div class="wa3-ed-graphic-file-row"><span class="wa3-ed-graphic-name" data-ed-graphic-name>${esc(graphicNameText)}</span></div>
        <div class="wa3-ed-error" data-ed-graphic-error role="alert" ${this._graphicError ? "" : "hidden"}>${esc(this._graphicError || "")}</div>
        <div class="wa3-ed-graphic-status" data-ed-graphic-status role="status" ${this._graphicStatus ? "" : "hidden"}>${esc(this._graphicStatus || "")}</div>
        <div data-ed-graphic-preview>${graphicPreview}</div>
        <div class="wa3-ed-grid">
          ${textField("Szerokość", "unit_diagram.image.width", valAt("unit_diagram.image.width", image.width), { control: "diagram-image-width", placeholder: "100% lub 480px" })}
          ${numberField("Maksymalna wysokość (px)", "unit_diagram.image.max_height", valAt("unit_diagram.image.max_height", image.max_height), { control: "diagram-image-max-height", min: 80, max: 800 })}
          ${textField("Proporcje", "unit_diagram.image.aspect_ratio", valAt("unit_diagram.image.aspect_ratio", image.aspect_ratio), { control: "diagram-image-aspect", placeholder: "auto lub 16 / 9" })}
          ${selectField("Dopasowanie grafiki", "unit_diagram.image.fit", image.fit, [["contain", "Contain — cała grafika"], ["cover", "Cover — wypełnij"], ["fill", "Fill — rozciągnij"]], { control: "diagram-image-fit" })}
        </div>
        <p class="wa3-ed-note">Home Assistant nie udostępnia bezpiecznego API zapisu plików do <code>/config/www/</code> z edytora karty (wymagałoby to add-onu lub zewnętrznego endpointu). Wybrany plik SVG lub PNG jest walidowany lokalnie (typ, poprawność, bezpieczeństwo SVG) i osadzany jako data URI w konfiguracji dashboardu — nie jest przesyłany na serwer i nie ma sztucznego limitu rozmiaru pliku. Grafika pozostaje po zapisie i ponownym otwarciu edytora, a konfiguracja rośnie o ok. 33% (base64); przy bardzo dużych plikach wygodniej użyć lokalnego adresu <code>/local/...</code>. Starsze konfiguracje z lokalnym adresem nadal działają i można je usunąć przyciskiem „Usuń grafikę”.</p>
      </div></details>`;

      const elementEditors = DIAGRAM_ITEM_IDS.map((id) => {
        const item = diag.elements[id];
        const label = DIAGRAM_ITEM_LABELS[id] || id;
        const base = `unit_diagram.elements.${id}`;
        return `<details class="wa3-ed-item" data-ed-item="${id}" data-ed-group="diagram-element"><summary>${esc(label)} <span class="wa3-ed-note" data-ed-item-coords="${id}">(${esc(String(item.x))}%, ${esc(String(item.y))}%)</span></summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">
          ${rangeField("Pozycja X (%)", `${base}.x`, item.x, { control: `diagram-element-${id}-x`, min: 0, max: 100, step: 0.1 })}
          ${rangeField("Pozycja Y (%)", `${base}.y`, item.y, { control: `diagram-element-${id}-y`, min: 0, max: 100, step: 0.1 })}
          ${rangeField("Rozmiar (px)", `${base}.size`, item.size, { control: `diagram-element-${id}-size`, min: 24, max: 96, step: 1 })}
          ${selectField("Widoczność", `${base}.show`, item.show, [["true", "Widoczny"], ["false", "Ukryty"], ["auto", "Auto (zależnie od flag/encje)"]], { control: `diagram-element-${id}-show`, kind: "tri-state" })}
          ${checkField("Etykieta widoczna", `${base}.label`, valAt(`${base}.label`, item.label), { control: `diagram-element-${id}-label` })}
          ${rangeField("Etykieta — przesunięcie X (px)", `${base}.label_x`, item.label_x, { control: `diagram-element-${id}-label-x`, min: -50, max: 50, step: 0.1 })}
          ${rangeField("Etykieta — przesunięcie Y (px)", `${base}.label_y`, item.label_y, { control: `diagram-element-${id}-label-y`, min: -50, max: 50, step: 0.1 })}
        </div></div></details>`;
      }).join("");
      const positionsSection = `<details class="wa3-ed-section" data-ed-section-block="positions"><summary>4. Pozycjonowanie elementów diagramu</summary><div class="wa3-ed-section-body">
        <p class="wa3-ed-note">Wszystkie 12 istniejących elementów diagramu: temperatury, wentylatory nawiewny/wywiewny, biegi, przepływy i nakładki dodatkowych czujników. Pozycje X/Y są względne (0–100%, krok suwaka 0,1%, pole liczbowe pozwala wpisać wartość z klawiatury), rozmiar 24–96 px, przesunięcie etykiety −50…50 px. Każdy suwak ma obok pole liczbowe z aktualną wartością; zmiana suwaka natychmiast emituje konfigurację do natywnego podglądu Lovelace. Kierunki przepływu i centralne elementy graficzne są częścią grafiki centrali (sekcja 3), a animowane linie wynikają z konfiguracji animacji (sekcja 6).</p>
        ${elementEditors}
      </div></details>`;

      const bpDefs = DIAGRAM_BREAKPOINTS.map((key) => ({ key, label: HA_SCREEN_BREAKPOINTS[key].label }));
      const responsiveEditors = bpDefs.map((bp) => {
        const rows = DIAGRAM_ITEM_IDS.map((id) => {
          const baseItem = diag.elements[id];
          const base = `unit_diagram.responsive.${bp.key}.${id}`;
          const rawX = rawAt(`${base}.x`), rawY = rawAt(`${base}.y`), rawSize = rawAt(`${base}.size`);
          return `<div class="wa3-ed-grid" data-ed-breakpoint-row="${bp.key}:${id}">
            ${numberField(`${DIAGRAM_ITEM_LABELS[id]} — X (%)`, `${base}.x`, rawX !== undefined ? rawX : "", { control: `diagram-responsive-${bp.key}-${id}-x`, kind: "optional-number", min: 0, max: 100, step: 0.1, placeholder: `Bazowo ${baseItem.x}` })}
            ${numberField("Y (%)", `${base}.y`, rawY !== undefined ? rawY : "", { control: `diagram-responsive-${bp.key}-${id}-y`, kind: "optional-number", min: 0, max: 100, step: 0.1, placeholder: `Bazowo ${baseItem.y}` })}
            ${numberField("Rozmiar (px)", `${base}.size`, rawSize !== undefined ? rawSize : "", { control: `diagram-responsive-${bp.key}-${id}-size`, kind: "optional-number", min: 24, max: 96, placeholder: `Bazowo ${baseItem.size}` })}
          </div>`;
        }).join("");
        return `<details class="wa3-ed-item" data-ed-breakpoint="${bp.key}"><summary>${esc(bp.label)}</summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">${rows}</div></div></details>`;
      }).join("");
      const responsiveSection = `<details class="wa3-ed-section" data-ed-section-block="diagram-responsive"><summary>5. Responsywność diagramu</summary><div class="wa3-ed-section-body">
        <p class="wa3-ed-note">Nadpisania są opcjonalne. Puste pole dziedziczy wartość bazową z sekcji 4; wpisz liczbę, aby nadpisać X/Y (0–100%) lub rozmiar (24–96 px) tylko na ekranie w danym natywnym zakresie HA (viewport: mobile 0–767, tablet 768–1023, desktop 1024–1279, wide ≥1280 px).</p>
        ${responsiveEditors}
      </div></details>`;

      const anim = diag.animations;
      const animationsSection = `<details class="wa3-ed-section" data-ed-section-block="animations"><summary>6. Animacje</summary><div class="wa3-ed-section-body">
        ${checkField("Animacje włączone", "unit_diagram.animations.enabled", valAt("unit_diagram.animations.enabled", anim.enabled), { control: "diagram-animations-enabled" })}
        <div class="wa3-ed-grid">
          ${checkField("Wentylator nawiewny — animacja", "unit_diagram.animations.supply_fan.enabled", valAt("unit_diagram.animations.supply_fan.enabled", anim.supply_fan.enabled), { control: "diagram-animation-supply-enabled" })}
          ${numberField("Wentylator nawiewny — prędkość (mnożnik)", "unit_diagram.animations.supply_fan.speed", valAt("unit_diagram.animations.supply_fan.speed", anim.supply_fan.speed), { control: "diagram-animation-supply-speed", min: 0.25, max: 4, step: 0.05 })}
          ${checkField("Wentylator wywiewny — animacja", "unit_diagram.animations.extract_fan.enabled", valAt("unit_diagram.animations.extract_fan.enabled", anim.extract_fan.enabled), { control: "diagram-animation-extract-enabled" })}
          ${numberField("Wentylator wywiewny — prędkość (mnożnik)", "unit_diagram.animations.extract_fan.speed", valAt("unit_diagram.animations.extract_fan.speed", anim.extract_fan.speed), { control: "diagram-animation-extract-speed", min: 0.25, max: 4, step: 0.05 })}
        </div>
        <p class="wa3-ed-note">Prędkość to mnożnik tempa wynikającego z rzeczywistego biegu (1 = standardowe tempo; większa wartość = szybszy obrót). Każdy wentylator można wyłączyć niezależnie; linie przepływu należą do swojego wentylatora. Preferencja <code>prefers-reduced-motion</code> zawsze wyłącza ruch. Teksty i wartości telemetryczne nigdy nie są animowane.</p>
      </div></details>`;

      const ft = effective.function_tiles;
      const layout = ft.layout;
      const app = ft.appearance;
      const columnOptions = [["auto", "Automatycznie"]]; for (let i = 1; i <= 6; i += 1) columnOptions.push([String(i), `${i} ${i === 1 ? "kolumna" : (i <= 4 ? "kolumny" : "kolumn")}`]);
      const respColumnOptions = [["", "Dziedzicz z ustawień bazowych"], ["auto", "Automatycznie"], ["1", "1 kolumna"], ["2", "2 kolumny"], ["3", "3 kolumny"], ["4", "4 kolumny"], ["5", "5 kolumn"], ["6", "6 kolumn"]];
      const tileBreakpoints = DIAGRAM_BREAKPOINTS.map((key) => ({ key, label: HA_SCREEN_BREAKPOINTS[key].label }));
      const layoutSection = `<details class="wa3-ed-section" data-ed-section-block="tiles-layout"><summary>7. Kafelki — układ</summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">
        ${selectField("Liczba kolumn", "function_tiles.layout.columns", valAt("function_tiles.layout.columns", layout.columns), columnOptions, { control: "tiles-columns", kind: "tile-columns" })}
        ${checkField("Automatyczne dopasowanie kolumn (auto-fit)", "function_tiles.layout.auto_fit", valAt("function_tiles.layout.auto_fit", layout.auto_fit), { control: "tiles-auto-fit" })}
        ${numberField("Odstęp poziomy (px)", "function_tiles.layout.gap_x", valAt("function_tiles.layout.gap_x", layout.gap_x), { control: "tiles-gap-x", min: 0, max: 48 })}
        ${numberField("Odstęp pionowy (px)", "function_tiles.layout.gap_y", valAt("function_tiles.layout.gap_y", layout.gap_y), { control: "tiles-gap-y", min: 0, max: 48 })}
        ${selectField("Wyrównanie kafelków w wierszu", "function_tiles.layout.align", layout.align, [["stretch", "Rozciągnij"], ["start", "Początek"], ["center", "Środek"], ["end", "Koniec"]], { control: "tiles-grid-align" })}
        ${numberField("Minimalna szerokość kafelka (px)", "function_tiles.layout.min_width", valAt("function_tiles.layout.min_width", layout.min_width), { control: "tiles-min-width", min: 60, max: 600 })}
        ${tileBreakpoints.map((bp) => {
          const path = `function_tiles.layout.responsive.${bp.key}.columns`;
          const rv = rawAt(path);
          return selectField(`Kolumny — ${bp.label}`, path, rv !== undefined ? rv : "", respColumnOptions, { control: `tiles-columns-${bp.key}`, kind: "tile-columns" });
        }).join("")}
      </div>
      <p class="wa3-ed-note">Domyślnie wszystkie szerokości dziedziczą wspólny układ. Nadpisania responsywne są opcjonalne; wybierz „Dziedzicz…”, aby usunąć nadpisanie. Siatka używa <code>minmax(0, 1fr)</code> / <code>min(100%, min_width)</code>, aby nie doprowadzić do poziomego overflow.</p>
      </div></details>`;

      const appearanceSection = `<details class="wa3-ed-section" data-ed-section-block="tiles-appearance"><summary>8. Kafelki — wygląd</summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">
        ${textField("Wysokość kafelka", "function_tiles.appearance.height", valAt("function_tiles.appearance.height", app.height), { control: "tiles-height", kind: "auto-number", placeholder: "auto lub np. 120" })}
        ${numberField("Minimalna wysokość (px)", "function_tiles.appearance.min_height", valAt("function_tiles.appearance.min_height", app.min_height), { control: "tiles-min-height", min: 44, max: 400 })}
        ${numberField("Padding poziomy (px)", "function_tiles.appearance.padding_x", valAt("function_tiles.appearance.padding_x", app.padding_x), { control: "tiles-padding-x", min: 0, max: 40 })}
        ${numberField("Padding pionowy (px)", "function_tiles.appearance.padding_y", valAt("function_tiles.appearance.padding_y", app.padding_y), { control: "tiles-padding-y", min: 0, max: 40 })}
        ${numberField("Zaokrąglenie narożników (px, puste = motyw)", "function_tiles.appearance.border_radius", rawAt("function_tiles.appearance.border_radius") !== undefined && rawAt("function_tiles.appearance.border_radius") !== null ? rawAt("function_tiles.appearance.border_radius") : "", { control: "tiles-border-radius", kind: "optional-number", min: 0, max: 48, placeholder: "motyw" })}
        ${numberField("Wielkość ikony (px)", "function_tiles.appearance.icon_size", valAt("function_tiles.appearance.icon_size", app.icon_size), { control: "tiles-icon-size", min: 12, max: 64 })}
        ${numberField("Wielkość kontenera ikony (px)", "function_tiles.appearance.icon_container_size", valAt("function_tiles.appearance.icon_container_size", app.icon_container_size), { control: "tiles-icon-container", min: 24, max: 96 })}
        ${selectField("Pozycja ikony", "function_tiles.appearance.icon_position", app.icon_position, [["top", "Góra"], ["start", "Początek (lewo)"], ["end", "Koniec (prawo)"]], { control: "tiles-icon-position" })}
        ${numberField("Wielkość nazwy (px)", "function_tiles.appearance.label_size", valAt("function_tiles.appearance.label_size", app.label_size), { control: "tiles-label-size", min: 9, max: 28, step: 0.5 })}
        ${numberField("Wielkość wartości (px)", "function_tiles.appearance.value_size", valAt("function_tiles.appearance.value_size", app.value_size), { control: "tiles-value-size", min: 9, max: 28, step: 0.5 })}
        ${numberField("Wielkość tekstu pomocniczego (px)", "function_tiles.appearance.helper_size", valAt("function_tiles.appearance.helper_size", app.helper_size), { control: "tiles-helper-size", min: 8, max: 24, step: 0.5 })}
        ${selectField("Wyrównanie treści", "function_tiles.appearance.content_align", app.content_align, [["start", "Początek"], ["center", "Środek"], ["end", "Koniec"]], { control: "tiles-content-align" })}
      </div>
      <p class="wa3-ed-note">Wszystkie kolory i powierzchnie pochodzą z tokenów aktywnego motywu Home Assistant; brak kolorów HEX/RGB/HSL i brak zależności od Halcyon. Zaokrąglenie puste oznacza token <code>--ha-card-border-radius</code>.</p>
      </div></details>`;

      const tileContentEditors = FUNCTION_TILE_KEYS.map((key) => {
        const item = ft.items[key];
        const base = `function_tiles.items.${key}`;
        const helperNote = ["ghe", "humidifier", "heater", "cooler", "zone_damper"].includes(key) ? " (kafelek warunkowy — widoczny tylko przy aktywnej fladze integracji)" : "";
        return `<details class="wa3-ed-item" data-ed-tile="${key}"><summary>${esc(FUNCTION_TILE_LABELS[key] || key)}${esc(helperNote)}</summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">
          ${checkField("Widoczny", `${base}.visible`, valAt(`${base}.visible`, item.visible), { control: `tiles-item-${key}-visible` })}
          ${numberField("Kolejność", `${base}.order`, valAt(`${base}.order`, item.order), { control: `tiles-item-${key}-order`, min: 1, max: 100 })}
          ${checkField("Ikona widoczna", `${base}.icon`, valAt(`${base}.icon`, item.icon), { control: `tiles-item-${key}-icon` })}
          ${checkField("Nazwa widoczna", `${base}.label`, valAt(`${base}.label`, item.label), { control: `tiles-item-${key}-label` })}
          ${checkField("Wartość widoczna", `${base}.value`, valAt(`${base}.value`, item.value), { control: `tiles-item-${key}-value` })}
          ${checkField("Tekst pomocniczy widoczny", `${base}.helper`, valAt(`${base}.helper`, item.helper), { control: `tiles-item-${key}-helper` })}
          ${textField("Treść tekstu pomocniczego", `${base}.helper_text`, valAt(`${base}.helper_text`, item.helper_text), { control: `tiles-item-${key}-helper-text`, kind: "helper-text" })}
          ${selectField("Wariant prezentacji", `${base}.variant`, item.variant, [["default", "Domyślny"], ["outlined", "Obrysowany"], ["flat", "Płaski"], ["accent", "Akcent"]], { control: `tiles-item-${key}-variant` })}
        </div></div></details>`;
      }).join("");
      const contentSection = `<details class="wa3-ed-section" data-ed-section-block="tiles-content"><summary>9. Kafelki — zawartość</summary><div class="wa3-ed-section-body">
        <p class="wa3-ed-note">Sześć podstawowych kafelków: Zużycie filtra, Bypass letni, Antyzamarzanie, Nagrzewnica pierwotna, Urlop, Chłodzenie; dodatkowo kafelki warunkowe GWC, Nawilżacz, Nagrzewnica, Przepustnica strefowa. Kolejność jest liczbą rosnąco. Mapowanie encji i logika more-info pozostają bez zmian.</p>
        ${tileContentEditors}
      </div></details>`;

      const advancedSection = `<details class="wa3-ed-section" data-ed-section-block="advanced"><summary>10. Zaawansowane</summary><div class="wa3-ed-section-body">
        <p class="wa3-ed-note">Edytor YAML/JSON jest dwukierunkowo zsynchronizowany z kontrolkami powyżej. Zmiana dowolnego pola zachowuje pozostałe, nieznane i starsze pola konfiguracji. „Zastosuj JSON” waliduje obiekt i emituje konfigurację z <code>type: custom:${CARD_TYPE}</code> oraz <code>schema_version: ${SCHEMA_VERSION}</code>. Migracja schema_version 1, 2 i 3 odbywa się w pamięci bez utraty danych; zapis edytora zawsze ustawia schema_version ${SCHEMA_VERSION}.</p>
        <label class="wa3-ed-field"><span>Konfiguracja JSON (YAML/JSON)</span><textarea class="wa3-ed-json" data-ed-json spellcheck="false">${esc(JSON.stringify(raw, null, 2))}</textarea></label>
        <div class="wa3-ed-error" data-ed-error role="alert" ${this._error ? "" : "hidden"}>${esc(this._error || "")}</div>
        <div class="wa3-ed-actions"><button type="button" class="primary" data-ed-apply-json>Zastosuj JSON</button><button type="button" data-ed-reload>Przywróć bieżącą konfigurację</button></div>
      </div></details>`;

      this.shadowRoot.innerHTML = `<style>${EDITOR_CSS}</style>
        <div class="wa3-ed" data-wa3-editor>
          <h3>WANAS Adaptive ${VERSION.split(".").slice(0, 2).join(".")} — konfiguracja</h3>
          <p>Edytor zmienia tylko konfigurację karty w dashboardzie. Nie zapisuje ustawień rekuperatora ani nie wywołuje usług WANAS. Zmiany są widoczne w natywnym edytorze Lovelace.</p>
          <div class="wa3-ed-badge-row"><span class="wa3-ed-badge">custom:${esc(CARD_TYPE)}</span><span class="wa3-ed-badge">schema_version ${SCHEMA_VERSION}</span><span class="wa3-ed-badge">karta ${VERSION}</span></div>
          <p class="wa3-ed-note" data-ed-warnings ${norm.warnings && norm.warnings.length ? "" : "hidden"}>${esc((norm.warnings || []).join(" "))}</p>
          <p class="wa3-ed-error" data-ed-config-errors role="alert" ${norm.errors && norm.errors.length ? "" : "hidden"}>${esc((norm.errors || []).join(" "))}</p>
          <div class="wa3-ed-sections">
            <details class="wa3-ed-section" data-ed-section-block="general" open><summary>1. Ogólne</summary><div class="wa3-ed-section-body"><div class="wa3-ed-grid">
              <label class="wa3-ed-field"><span>Tytuł karty</span><input type="text" data-ed-field="name" data-ed-control="general-name" value="${esc(typeof raw.name === "string" ? raw.name : "")}" placeholder="np. Rekuperacja"></label>
              <label class="wa3-ed-field"><span>Urządzenie WANAS</span><select data-ed-field="device" data-ed-control="general-device">${deviceOptions}</select></label>
            </div></div></details>
            <details class="wa3-ed-section" data-ed-section-block="sections" open><summary>2. Widoczność sekcji</summary><div class="wa3-ed-section-body"><div class="wa3-ed-checks">${sectionChecks}</div></div></details>
            ${diagramSection}
            ${positionsSection}
            ${responsiveSection}
            ${animationsSection}
            ${layoutSection}
            ${appearanceSection}
            ${contentSection}
            ${advancedSection}
          </div>
        </div>`;
      this._built = true;
    }
  }
  if (typeof customElements !== "undefined") {
    if (!customElements.get(CARD_TYPE)) customElements.define(CARD_TYPE, WanasAdaptiveV3Card);
    if (!customElements.get(EDITOR_TYPE)) customElements.define(EDITOR_TYPE, WanasAdaptiveV3CardEditor);
  }

  WanasAdaptiveV3Card.getConfigElement = async () => document.createElement(EDITOR_TYPE);
  WanasAdaptiveV3Card.getStubConfig = (hass) => {
    let device = "";
    if (hass && isObject(hass.devices)) {
      const wanasDevices = Object.entries(hass.devices).filter(([, dev]) => wanasDeviceIdentifier(dev) !== null);
      if (wanasDevices.length === 1) device = wanasDevices[0][0];
    }
    return { type: `custom:${CARD_TYPE}`, schema_version: SCHEMA_VERSION, name: "Rekuperacja", device, sections: defaultSections(), entities: {}, tiles: [], diagnostics: { stale_after_minutes: 15 }, unit_diagram: defaultDiagramConfig(), function_tiles: defaultFunctionTilesConfig() };
  };

  internals.WanasAdaptiveV3Card = WanasAdaptiveV3Card;
  internals.WanasAdaptiveV3CardEditor = WanasAdaptiveV3CardEditor;
  internals.buildModel = buildModel;
  internals.scaleFanDuration = scaleFanDuration;
  internals.iconHtml = iconHtml;
  internals.hasCustomElement = hasCustomElement;
  internals.fallbackIconSvg = fallbackIconSvg;
  internals.patchWa3Root = patchWa3Root;
  internals.wa3MorphNode = wa3MorphNode;
  internals.wa3MorphCompatible = wa3MorphCompatible;
  internals.WA3_MORPH_IDENTITY_ATTRS = WA3_MORPH_IDENTITY_ATTRS;
  internals.WA3_MORPH_EXCLUDED_WA3_ATTRS = WA3_MORPH_EXCLUDED_WA3_ATTRS;

  if (typeof window !== "undefined") {
    window.WanasAdaptiveV3Card = Object.assign(window.WanasAdaptiveV3Card || {}, {
      version: VERSION, schemaVersion: SCHEMA_VERSION, internals,
      CardElement: WanasAdaptiveV3Card, EditorElement: WanasAdaptiveV3CardEditor,
    });
    if (!Array.isArray(window.customCards)) window.customCards = [];
    if (!window.customCards.some((c) => c && c.type === CARD_TYPE)) {
      window.customCards.push({
        type: CARD_TYPE,
        name: "WANAS Adaptive 3.8",
        description: "Rekuperator WANAS 355V XF — interfejs z natywnymi komponentami Home Assistant, typografią i motywem HA, różnicową aktualizacją DOM oraz edytorem konfiguracji z wyborem grafiki.",
        preview: true,
        documentationURL: "https://github.com/marcpst/wanas-adaptive-card#readme",
      });
    }
  }
})();
