# WANAS Adaptive Card

An independent Home Assistant Lovelace card for **WANAS 355 XF** ventilation units. It works with the original [WANAS Home Assistant Integration](https://github.com/micpub/homeassistant-wanas), which provides the device connection and exposes the entities and services used by the card. The integration is not bundled here.

The card shows temperatures, fan speeds and airflows on a ventilation diagram, with heat-recovery efficiency, ΔT history, function tiles, weekly schedule and settings in one compact interface.

## Screenshots

The screenshots in this repository were captured with the optional [Halcyon theme](https://github.com/M1ck0/halcyon). WANAS Adaptive Card also works in standard Home Assistant light and dark themes.

<p><img src="docs/screenshots/basic.png" alt="WANAS Adaptive Card — main view" width="240" align="top"> <img src="docs/screenshots/settings.png" alt="WANAS Adaptive Card — Settings section" width="240" align="top"> <img src="docs/screenshots/schedule.png" alt="WANAS Adaptive Card — Weekly schedule" width="240" align="top"></p>

### Fan animation

<p><img src="docs/screenshots/fans.gif" alt="WANAS Adaptive Card with spinning ventilation fans" width="240" align="top"></p>

## Features

- **Ventilation overview** — supply, extract, outdoor and exhaust temperatures, fan state, airflow and a responsive unit diagram.
- **Heat recovery and ΔT** — efficiency gauge, temperature difference and optional read-only history from Home Assistant recorder data when available.
- **Compact function tiles** — filter use, bypass, frost protection, primary heater, vacation and cooling according to the entities exposed by the integration.
- **Settings** — switches and numeric settings for supported functions, fan levels, comfort temperature and operating modes. Changes are sent through the existing Home Assistant entities and services.
- **Weekly schedule** — seven-day view with automatic saves to the WANAS integration. Schedule editing stays unavailable when the integration does not expose the required schedule entity.
- **Header shortcuts** — quick access to the existing Cooling and Fireplace settings, plus Settings and Schedule navigation pills.
- **Diagnostics** — optional disclosure for device registry information, entity availability, communication status, integration limitations and mapping summary. It reads existing Home Assistant data and performs no device writes.
- **Visual editor** — configure card visibility, diagram, appearance and advanced YAML/JSON while preserving unknown fields.
- **Themes** — standard Home Assistant tokens by default, with optional inherited Halcyon visual tokens when that theme is active.

## Optional Halcyon integration

**Halcyon is not required to install or use WANAS Adaptive Card.** It is not listed as a dependency, does not need to be installed, and the card does not import Halcyon code or require any `halcyon-*` elements.

When Halcyon is installed and active, the card can use its inherited CSS tokens for typography, spacing, radii, semantic surfaces, shadows and active states. When a token is absent — or when Halcyon is not installed at all — those roles fall back to standard Home Assistant tokens and native values. Removing or changing the theme therefore changes appearance only; it does not disable functionality.

The visual layer targets the Halcyon **v1.15.2** token contract. Automated visual checks cover representative **Modern**, **Minimal** and **Tactile** profiles in light and dark mode, in addition to standard Home Assistant light/dark without any Halcyon variables. A theme is optional visual enrichment, not a runtime feature dependency.

## Requirements

- **Home Assistant with Lovelace dashboards.** The card is tested with Home Assistant 2026.12.2. No older Home Assistant release is currently declared as a guaranteed minimum; other versions may work but are not validated by this project.
- **The original [WANAS Home Assistant Integration](https://github.com/micpub/homeassistant-wanas)** installed, configured and connected to the unit. The card is a frontend only and cannot communicate with the ventilation unit directly.
- **A supported WANAS unit and matching integration entities.** The targeted and tested configuration is **WANAS 355 XF**. Features appear only when the installed integration version exposes the corresponding entities and services.
- **No entity mapping is normally required for one unit.** The card resolves roles from Home Assistant's device/presentation entity registries using the integration platform, device ID and translation key. Multiple units can be distinguished with `device:` or explicit entity overrides.
- **No Halcyon installation is required.** Standard Home Assistant supplies the base theme tokens; WANAS also contains native numeric fallbacks for roles Halcyon would otherwise provide.

The integration and the card are independent projects. The original integration authors do not co-author this card.

## Installation

Home Assistant must already have the WANAS integration configured. Install one JavaScript asset, `wanas-adaptive-card.js`; there is no build step or runtime package installation for end users.

### Home Assistant Marketplace or HACS

1. Install and configure the original WANAS Home Assistant Integration first.
2. On Home Assistant 2026.11 or newer, open **Settings → Marketplace**, choose **Add from link**, and paste `https://github.com/marcpst/wanas-adaptive-card` (category **Dashboard** / plugin if asked). If the card is available in your catalog, search for **WANAS Adaptive Card** instead.
   On older Home Assistant versions with HACS, open HACS → **Custom repositories**, add the same URL with category **Dashboard**, then install **WANAS Adaptive Card** 3.8.22.
3. Reload the browser page. A Home Assistant restart is normally not needed for a static card.
4. Edit a dashboard, choose **Add card**, and search for **WANAS Adaptive**. Alternatively add a Manual card using the YAML below.

### Manual installation

1. Download `wanas-adaptive-card.js` from the [latest GitHub Release](https://github.com/marcpst/wanas-adaptive-card/releases/latest). The published release asset is the card's `dist/wanas-adaptive-card.js` file and its name is `wanas-adaptive-card.js`.
2. Copy it into your Home Assistant configuration, for example `/config/www/wanas-adaptive-card/wanas-adaptive-card.js`.
3. Open **Settings → Dashboards → Resources** and add a **JavaScript module** with URL `/local/wanas-adaptive-card/wanas-adaptive-card.js?v=3.8.22`.
4. Reload the browser and add a Manual card.

### Updating

Install the newer release through the same method you used before. For a manual installation, replace the JS file and increment the resource query string, for example `?v=3.8.22` → `?v=3.8.23`, then hard-refresh the browser. The version query avoids a stale cached module.

## Configuration

The custom element name remains `wanas-adaptive-v3-card` for compatibility with existing dashboards. A minimal card is:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
name: Ventilation
```

`schema_version` is `4` in the current release. Older card configurations are migrated in memory by the editor when saved.

### Device and entities

The card automatically finds a WANAS device through Home Assistant's device and presentation entity registries. For multiple units, select the unit in the visual editor (**WANAS device**) or set its registry ID:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
device: your_device_registry_id
```

Entity IDs are read from Home Assistant, so renamed IDs work without extra configuration. Explicit YAML mappings take precedence over registry lookup; `null` disables a role. Example overrides using role keys defined by the card:

```yaml
type: custom:wanas-adaptive-v3-card
schema_version: 4
entities:
  weekly_schedule: sensor.my_wanas_weekly_schedule
  outdoor_temp: sensor.my_outdoor_temperature
  cooler_mode: number.my_cooling_mode
```

### Sections and options

Show or hide main sections with the visual editor or the `sections` map. Defaults are shown here; diagnostics is opt-in:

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

The visual editor also exposes diagram image/position settings, responsive overrides, animations, function-tile layout and appearance, custom tiles and diagnostics. Its advanced YAML/JSON view preserves unknown fields from existing configurations.

Select **Save** in the dashboard editor to keep card settings. Header pills and section switches only change the local view; changing a ventilation setting or schedule cell invokes the existing Home Assistant entity/service and writes to the unit through the WANAS integration.

### Tile spacing

The default layout uses one shared CSS token, `--wa3-grid-gap: calc(12px * var(--halcyon-gap, 1))`, for both horizontal and vertical external spacing across telemetry, function, settings, custom tiles, group transitions and section content. It matches PowerWalker UPS Card 3.3.2 and the Power Outages 12 px base, scales with Halcyon and uses the local fallback `1` in standard Home Assistant. The existing `function_tiles.layout.gap_x` and `gap_y` settings (default `12`/`12`) remain accepted for compatibility: saved legacy defaults `8`/`8` now inherit the canonical Halcyon-scaled token, other explicit equal values use one literal gap, and legacy configurations with different horizontal and vertical values retain their separate overrides. Container `gap` owns the spacing, with no tile/section child margins or alias `--wa3-layout-gap`.

### Diagnostics

With `sections.diagnostics: true`, a full-width **Diagnostyka** disclosure appears at the bottom of the card. It starts collapsed and is independent of the Settings and Schedule pills. It only reads available Home Assistant data: device metadata, states, connection attributes, heartbeat, configuration and mapping information.

The panel groups device information, communication, versions, entity availability, limitations and a diagnostic summary. Statuses distinguish healthy, optional, unavailable, unknown, missing, stale and communication-error conditions. Long entity identifiers wrap on narrow cards.

## Compatibility and architecture

- **Independent frontend:** the card has its own role contract in `WA3_ROLE_TOKENS_CSS`; Halcyon is optional and never a runtime package dependency. See [Optional Halcyon integration](#optional-halcyon-integration).
- **Stable configuration:** `SCHEMA_VERSION = 4` and the public card/editor elements are unchanged. Existing schema 4 configuration remains compatible; older schemas are migrated in memory by the editor.
- **Functional boundary:** version **3.8.15** changed only the frontend visual layer and presentation behaviour. It did not change the micpub backend/integration, Modbus communication, entity identifiers, services, ventilation/cooling/fireplace control, schedule logic or settings persistence. Version **3.8.16** updates tests, CI and documentation only apart from its version identifier. Version **3.8.17** changes only presentation: it makes the connected status pill neutral with a green status dot only. Version **3.8.18** corrects tile spacing architecture: the existing `function_tiles.layout.gap_x`/`gap_y` settings now define one shared horizontal/vertical tile rhythm for every tile grid and group transition, with spacing managed by container gaps instead of child margins; it does not change logic, controls, entities, services or integration boundaries. Version **3.8.19** removes only the extra bottom padding below the unit diagram so its visible frame sits at the same shared row gap as adjacent tiles; it does not resize the diagram or change other spacing, logic, controls, entities, services or integration boundaries. Version **3.8.20** removes the remaining outer wrapper padding around the diagram as well, so `.wa3-content` owns vertical spacing on both sides of the frame using the same shared gap token as every tile grid; it does not resize the diagram or change logic, controls, entities, services or integration boundaries. Version **3.8.21** unifies the default external tile rhythm with Power Outages: one `--wa3-grid-gap` token at a 12 px base scaled by `--halcyon-gap`, with legacy `gap_x`/`gap_y` configuration compatibility preserved; it changes no integration, control, entity, service or schedule logic. Version **3.8.22** fixes saved legacy `gap_x`/`gap_y: 8/8` configurations so they inherit that canonical 12 px Halcyon-scaled token instead of freezing a literal 8 px override, matching PowerWalker UPS Card 3.3.2 in actual rendering; integration, controls, entities, services and schedules remain unchanged.
- **No direct device access:** the card uses Home Assistant states and calls existing integration services through the frontend. It has no fetch/WebSocket device transport, CDN import or bundled backend.
- **Local responsiveness:** layout adapts to the card's own inline-size containers and content flow; it does not depend on a particular operating system or exact font metrics.

## Troubleshooting

- **No WANAS device or missing entities** — verify that the original integration is installed, connected and exposing its entities. With multiple units choose the correct `device:`; if an entity has a non-standard role mapping, override it under `entities:`.
- **Unavailable or unknown data** — the card stays rendered and marks affected tiles, readings, diagnostics and schedule as unavailable/unknown/missing. Check the integration connection and the source entity in Home Assistant; the card cannot repair missing backend data.
- **Card does not appear or an old version loads** — confirm the JavaScript resource URL is reachable under `/local/...`, check **Settings → Dashboards → Resources**, bump the `?v=` query after updating, and reload with cache disabled. Look for a 404 or JavaScript error in the browser developer console.
- **Card did not refresh after an edit or data change** — reload the browser page, verify the dashboard resource version and inspect Home Assistant logs/state history. The card redraws from Home Assistant state updates; a stale cached JS asset can keep the previous version active.
- **Appearance differs from the screenshots** — screenshots use the optional Halcyon theme. With standard Home Assistant the card uses standard tokens and may look different in colour, fonts, spacing and radii. Different active themes intentionally produce different visual results without changing functionality.

## Development and testing

The published artifact is plain JavaScript generated from `src/wanas-adaptive-card.js` into `dist/wanas-adaptive-card.js` by `npm run build`. Node 22 or newer is used for development.

```sh
npm run check          # build, package validation, focused Node tests
python3 -m pip install -r requirements-test.txt
python3 -m playwright install chromium
python3 scripts/run-browser-tests.py --browser chromium
```

The Node suite focuses on package/runtime metadata, configuration migration, entity mapping, controls, diagnostics, degraded states and schedule service payloads. The browser suite uses an isolated mock Home Assistant harness and Playwright: Chromium is the primary environment, while Firefox is an optional compatibility run (`--browser firefox`). Browser tests cover core user interactions, standard Home Assistant light/dark without Halcyon, and representative Modern/Minimal/Tactile Halcyon profiles at 280, 390 and 610 px. They check functional behaviour, visibility, readability/contrast, meaningful text collisions and horizontal overflow rather than exact cross-platform font metrics.

## Credits & Acknowledgements

- **WANAS Home Assistant Integration** — [micpub/homeassistant-wanas](https://github.com/micpub/homeassistant-wanas). The original backend integration communicates with the WANAS unit and provides the entities and services used by this card. This card is an independent frontend project and is not an official part of that integration.
- **Halcyon Theme** — [M1ck0/halcyon](https://github.com/M1ck0/halcyon). The screenshots use Halcyon. WANAS optionally consumes compatible inherited theme tokens and includes standard Home Assistant/native fallbacks, so Halcyon is not required. Halcyon is an independent project and is not bundled with this repository.

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full attribution and license notices, including the test-only Halcyon token snapshot derived from MIT-licensed theme values.

## License

This project is licensed under the [MIT License](LICENSE).
