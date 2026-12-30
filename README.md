# WANAS Adaptive Card

A custom Home Assistant Lovelace card for WANAS ventilation units. It gives you a clear overview of your unit, its sensors and its weekly schedule, with quick access to settings, Cooling and Fireplace modes. The card is an independent frontend project that works with the original [WANAS Home Assistant Integration](https://github.com/micpub/homeassistant-wanas).

[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=marcpst&repository=wanas-adaptive-card&category=plugin)

## Screenshots

The screenshots below show the card in Home Assistant with the [Halcyon theme](https://github.com/M1ck0/halcyon). Without Halcyon, the card uses standard Home Assistant theme tokens.

<p><img src="docs/screenshots/basic.png" alt="WANAS Adaptive Card — main view" width="240" align="top"> <img src="docs/screenshots/settings.png" alt="WANAS Adaptive Card — Settings section" width="240" align="top"> <img src="docs/screenshots/schedule.png" alt="WANAS Adaptive Card — Weekly schedule" width="240" align="top"></p>

### Fan animation

<p><img src="docs/screenshots/fans.gif" alt="WANAS Adaptive Card with spinning ventilation fans" width="240" align="top"></p>

## Features

- **Main view** — current temperatures, fan speeds, airflows, heat-recovery efficiency and ΔT history at a glance.
- **Settings** — switch functions and adjust airflow speeds, comfort temperature and operating modes from one place.
- **Weekly schedule** — view and edit the weekly schedule directly from the card.
- **Cooling and Fireplace** — quick header buttons open the existing Cooling and Fireplace controls.
- **Other available functions** — bypass, ground heat exchanger (GWC), humidifier, zone damper, heater, vacation, party and manual fan controls, depending on what your unit and integration expose.
- **Visual editor** — configure the card, diagram layout, animations, tile visibility and appearance without writing YAML.
- **Theme support** — uses Home Assistant theme tokens, optionally adapts to Halcyon theme tokens, and has standard fallbacks.

### Theme and layout architecture

The card owns its visual role contract in `WA3_ROLE_TOKENS_CSS` (`src/wanas-adaptive-card.js`). A role reads an inherited Halcyon token when one is present; otherwise it resolves to a Home Assistant token or a native numeric fallback. Halcyon is not imported, detected at runtime or required, and no runtime or test dependency is added to the published card.

- **Typography** — card and section titles, status pills, large sensor readings, compact tile readings and their units follow the corresponding native Halcyon roles. The large efficiency/ΔT readings use `number-font → display font` at `30 px`, `number-weight → 600 + --halcyon-weight-shift`, line-height `1.1` and `display-spacing`. Compact tile readings use `number-font → num-font → body font`, `number-weight → num-weight → 650 + --halcyon-weight-shift`, line-height `1.2` and `num-spacing`. Units inherit their reading's colour and follow the native `15 px / 500 + shift / opacity .7` or `12 px / 600 + shift / opacity .8` roles. Neutral labels, helper text and ordinary controls continue to use Home Assistant's typographic scale with the Halcyon weight shift and font roles; function-tile labels retain natural word wrapping.
- **Responsive scale** — the card root is the named inline-size container `wa3-card`. Compact readings are `19 px` on wide cards and switch to `17 px` when that container is at most `520 px`, like Halcyon's compact `.dd b` scale. The top status/date/time row keeps each pill intact and moves the date/time pair together below the status when the container is too narrow; it does not use ellipsis or split a date. Telemetry uses `auto-fit` with a content-driven `160 px` minimum, so the two large tiles stack when needed. Schedule days and periods use their own unnamed inline-size containers. The ventilator diagram retains its existing native Home Assistant responsive overrides.
- **Geometry** — card and surface padding, tile gaps and radii, icon wells, panels and matching controls use inherited `--halcyon-pad`, `--halcyon-gap`, `--halcyon-round`, `--halcyon-circle` and `--halcyon-pill` in place of fixed values. The root follows `--halcyon-zoom`. Modern and standard Home Assistant therefore keep the accepted proportions while profiles with other token values change geometry. Explicit px overrides in appearance configuration remain literal user choices; legacy controls that do not yet have a native Halcyon counterpart keep their Home Assistant sizing and the weight shift.
- **Surfaces and effects** — tile, raised, well and dialog roles read `surface-2`, `surface-3`, `surface`/`dialog`, while text, accent, line, tile-shadow, well-shadow and active `on` / `on-ink` / `on-shadow` roles use their semantic Halcyon tokens with Home Assistant fallbacks. The optional `--hx-g` sheen is applied only where a component has a native active state. Neutral cards, banners and controls no longer use accent tints as decoration; semantic warning/error/success colours remain limited to those states.

The 3.8.15 validation uses a test-only snapshot of the 11 shipped profiles and 21 profile/mode variants from Halcyon v1.15.2 (`961c90edac31cedf4b092dc1ff33e53cfea7b8a5`). It contains token values, not Halcyon runtime code. The card remains independent of the theme and functional without it.

Configuration schema, public card options and Home Assistant service/entity contracts are unchanged.

## Requirements

- Home Assistant. The card is tested with Home Assistant 2026.12.2.
- The original [WANAS Home Assistant Integration](https://github.com/micpub/homeassistant-wanas) installed and configured with a supported WANAS ventilation unit.
- A modern browser.

**Important:** this repository contains the frontend card only. The WANAS integration handles communication with the ventilation unit and provides its entities and services. WANAS Adaptive Card does not replace the integration or work as a standalone backend. Available features depend on the entities exposed by your installed integration version.

## Installation

<!-- ha-marketplace:exclude-start -->

### Install from the Home Assistant Marketplace or HACS

1. Install and configure the original WANAS Home Assistant Integration first.
2. On Home Assistant 2026.11 or newer, open **Settings → Marketplace**, choose **Add from link**, and paste `https://github.com/marcpst/wanas-adaptive-card` (category **Dashboard** / plugin if asked). Once the card is in the default catalog, you can find it by searching for **WANAS Adaptive Card**.
   On older Home Assistant versions with HACS, open HACS → **Custom repositories**, add the same URL with category **Dashboard**, then install **WANAS Adaptive Card** 3.8.15.
3. Reload your browser page. A Home Assistant restart is normally not needed for a static card.
4. Edit a dashboard, choose **Add card**, and search for **WANAS Adaptive**. Alternatively, add a Manual card with the YAML from [Configuration](#configuration).

### Manual installation

1. Download `dist/wanas-adaptive-card.js` from the [latest release](https://github.com/marcpst/wanas-adaptive-card/releases/latest).
2. Copy it to `/config/www/wanas-adaptive-card/wanas-adaptive-card.js`.
3. In Home Assistant open **Settings → Dashboards → Resources**, add a **JavaScript module** with URL `/local/wanas-adaptive-card/wanas-adaptive-card.js?v=3.8.15`.
4. Reload your browser and add a Manual card with the YAML below.

<!-- ha-marketplace:exclude-end -->

## Configuration

The card keeps the custom element name `wanas-adaptive-v3-card` for compatibility with existing dashboards. A minimal card is:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
name: Ventilation
```

`schema_version` is `4` in the current release. Older card configurations are migrated in memory by the editor when saved.

### Device and entities

The card automatically finds your WANAS device and its entities through Home Assistant's device and presentation entity registries. For the selected device it matches `platform: wanas`, `device_id` and the integration's `translation_key` to each presentation role, then uses the actual `entity_id` stored in Home Assistant. Install the WANAS integration first; no entity mapping is needed for a standard single-unit setup. The card does not guess entity IDs from states or use hardcoded fallback identifiers.

If you have more than one WANAS unit, choose the unit in the card's visual editor (**WANAS device**) or set it in YAML:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
device: your_device_registry_id
```

Entity IDs are read from Home Assistant, so renamed or non-standard IDs work without extra configuration. You can still override individual roles explicitly under `entities:` with the card's role keys. Registry entries are used first and explicit YAML mappings take precedence over them; `null` disables a role. For example:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
entities:
  weekly_schedule: sensor.my_wanas_weekly_schedule
  outdoor_temp: sensor.my_outdoor_temperature
  cooler_mode: number.my_cooling_mode
```

Use the role keys defined by the card and the existing entity IDs from your Home Assistant installation. For example, `weekly_schedule` overrides the weekly-schedule entity, `outdoor_temp` the outdoor temperature, and `cooler_mode` the Cooling control.

### Sections and options

Show or hide the main sections with the visual editor or the `sections` map:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
sections:
  diagram: true
  status: true
  schedule: true
  settings: true
  extraSensors: true
  customTiles: true
  diagnostics: false
```

The visual editor also provides controls for the diagram image and positions, responsive overrides, animations, function-tile layout and appearance, custom tiles and diagnostics. Advanced YAML/JSON output is available in the editor's last section; unknown fields in existing configurations are preserved.

To save changes, select **Save** in the dashboard editor. Clicking a header pill or opening a section only changes the local view and does not change the ventilation unit.

### Diagnostics

When `sections.diagnostics` is enabled, the card shows a full-width **Diagnostyka** disclosure at the bottom of the card. It starts collapsed, follows the PowerWalker UPS Card diagnostic pattern and is independent of the header Settings/Schedule pills. It reads only existing Home Assistant data: WANAS device-registry metadata, entity states, connection attributes, the device-time heartbeat, active device errors, configuration warnings/errors and integration limitations.

The expanded panel is organized into six sections: **Informacje o urządzeniu**, **Komunikacja i połączenie**, **Wersje oprogramowania**, **Walidacja i dostępność encji**, **Ostrzeżenia i ograniczenia integracji** and **Podsumowanie diagnostyki**. Each parameter is presented as an uppercase label above its value, with long identifiers wrapping on narrow screens and the existing card/Halcyon theme tokens controlling colors, typography and status tones. The communication section separates the last connection error and reconnect-attempt count into readable rows instead of exposing raw backend attribute names. The software section shows the card version from `VERSION`; the WANAS integration version is shown as `Niedostępna` because neither Home Assistant's presentation registries nor the current integration exposes a reliable integration-version value.

Diagnostics distinguishes `OK`, `UNKNOWN`, `UNAVAILABLE`, `MISSING`, `OPTIONAL`, `STALE`, `COMMUNICATION ERROR` and `UNSUPPORTED`. Mapping rows report how many roles were resolved from the Home Assistant registry, explicitly overridden in YAML, intentionally disabled with YAML `null`, or left without a mapping. A role absent from the registry is `MISSING` even if an old state still exists under a historical entity ID. Required entities without a value are reported separately as `UNKNOWN`, `UNAVAILABLE` or `MISSING`; the twelve optional external sensor roles are explicitly marked optional and listed under **Opcjonalne encje bez wartości** with the sensor name as the label and `state · entity_id` as the value, without alarms. Integration limitations are listed as named items with their descriptions, and the final dynamic summary reflects communication, required-entity availability and active errors or warnings; the healthy message is shown only when no problem is detected. The device serial number row only shows `serial_number` supplied by Home Assistant; it never substitutes the normalized integration device identifier. Communication status is derived from `connection_status` together with its `last_error` and `reconnect_attempts` attributes; a missing, unknown or unavailable connection entity is not presented as a confirmed communication error. `STALE` is only reported when the existing `device_time` minute heartbeat is reliable and stops advancing while communication is confirmed `OK`. Stable sensor values are not marked stale merely because their `last_updated` timestamp is old, and without a reliable freshness signal diagnostics does not claim `STALE`. The `diagnostics.stale_after_minutes` option (default `15`) controls the heartbeat freshness threshold. The section is read-only and does not call services or write to the unit.

## Troubleshooting

- **No WANAS device found** — make sure the original WANAS integration is installed, configured and connected to your unit. With multiple units, select the right one in the visual editor or with `device:`.
- **Entities show as unavailable** — check the WANAS integration and the entity IDs in Home Assistant. If needed, override the affected roles under `entities:`.
- **The card does not appear or looks outdated** — confirm the JavaScript module resource is loaded, update the resource's version query string, and reload the browser page with cache disabled.
- **Some features are missing** — features are shown only when the installed WANAS integration version and unit expose the corresponding entities.
- **Theme looks different from the screenshots** — the screenshots use Halcyon. The card also works with standard Home Assistant themes; select your preferred theme in your Home Assistant profile.

## Credits & Acknowledgements

- **WANAS Home Assistant Integration** — [micpub/homeassistant-wanas](https://github.com/micpub/homeassistant-wanas). The original backend integration communicates with the WANAS unit and provides the entities and services used by this card. This card is an independent frontend project and is not an official part of that integration.
- **Halcyon Theme** — [M1ck0/halcyon](https://github.com/M1ck0/halcyon). The screenshots were captured with the Halcyon theme. The card optionally uses Halcyon theme tokens and styles when Halcyon is installed, and includes fallbacks so it works without Halcyon. Halcyon is an independent project and is not part of this repository.

The authors of the WANAS integration and Halcyon are not co-authors of WANAS Adaptive Card. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for license and attribution notices.

## License

This project is licensed under the [MIT License](LICENSE).
