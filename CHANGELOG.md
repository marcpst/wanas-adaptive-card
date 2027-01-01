# Changelog

All notable changes to WANAS Adaptive Card are documented here.

## [3.8.22] — 2027-01-01

### Saved legacy gap defaults now match PowerWalker spacing

- **Fixed production mismatch despite the correct canonical token.** Version 3.8.21 correctly defined `--wa3-grid-gap: calc(12px * var(--halcyon-gap, 1))`, but saved dashboard configurations still containing the old built-in `function_tiles.layout.gap_x: 8` / `gap_y: 8` were treated as custom overrides and emitted inline `--wa3-grid-gap: 8px`. That bypassed Halcyon scaling and produced real gaps of 8 px versus 12 px in PowerWalker 3.3.2 (and 16.797 / 13.797 px versus 8 px in Minimal Light / Tactile Dark).
- **Legacy default pair inherits the canonical token.** `_renderHtml()` now recognises `8`/`8` as the old saved default pair, not a custom spacing choice, and emits no inline gap override. Such configurations receive the same `calc(12px * var(--halcyon-gap, 1))` behavior as new defaults. Other explicit equal overrides (for example `16/16`), asymmetric legacy values (for example `14/10`) and zero gaps remain compatible; the internal icon-to-copy `--wa3-tile-gap` is untouched.
- **Regression coverage and measured parity.** Extended Chromium/Playwright coverage for saved `8/8` configurations across all six themes and widths 360/390/640/1440 px, comparing real DOM edges with PowerWalker 3.3.2. Default and legacy-saved layouts now produce 12 px in Modern/HA, 16.797 px in Minimal Light and 13.797 px in Tactile Dark with identical X/Y; no runtime logic, entities, integration, schedule or control behavior changed.

## [3.8.21] — 2027-01-01

### Unified external tile gap at 12 px

- Replaced the split external `--wa3-tile-gap-x` / `--wa3-tile-gap-y` values with one canonical `--wa3-grid-gap: calc(12px * var(--halcyon-gap, 1))` on `.wa3-card`. Default `function_tiles.layout.gap_x/gap_y` are now `12`/`12`; `.wa3-content`, sections/bodies, telemetry, function tiles, settings, custom, extra, errors, schedule and diagnostics all consume the same token for horizontal and vertical spacing.
- Existing configuration stays compatible: canonical defaults inherit the Halcyon scale, explicit equal overrides use one literal value, and legacy asymmetric `gap_x`/`gap_y` values retain separate horizontal/vertical overrides through a compatibility fallback. The internal icon-to-copy `--wa3-tile-gap` and the removed `--wa3-layout-gap` alias are unchanged/not restored.
- Card version: `3.8.21`. `SCHEMA_VERSION = 4`, public elements, micpub integration, entities, Modbus, schedules, controls and card behaviour remain unchanged. The new canonical gap base is 12 px; Halcyon scales it through `--halcyon-gap` and standard Home Assistant uses fallback `1`.

## [3.8.20] — 2027-01-01

**Diagram wrapper no longer adds spacing outside the shared container gap**

### Fixed

- **Removed the remaining outer padding around the unit diagram.** Version 3.8.19 removed the wrapper's 6 px bottom padding, but `.wa3-diagram` still carried `padding-top: calc(8px * var(--halcyon-pad, 1))`. That made the actual top-row-to-frame gap 16 px in Halcyon Modern/default themes (21.578 px in Minimal Light, 18.141 px in Tactile Dark) instead of the shared row gap. The wrapper and its section now have zero padding and margins on both sides; `.wa3-content` owns the vertical spacing with `var(--wa3-tile-gap-y)`, inherited from the existing Halcyon gap scale with local fallback `1`.
- **One measured vertical rhythm below and around the diagram.** In real Chromium DOM-edge measurements the diagram frame, the first telemetry row and every following compact tile row use the same gap: 8 px in Halcyon Modern Dark/Light and default HA Light/Dark, 11.188 px in Halcyon Minimal Light and 9.188 px in Halcyon Tactile Dark (fractional theme-scaled values). With configured `gap_x`/`gap_y: 12/12` all measured gaps are 12 px. The diagram frame and tile dimensions, internal diagram layout, typography, colours, icons, radii and control logic remain unchanged.
- **Expanded regression coverage.** The browser suite now checks the real outer edges of the diagram frame and consecutive tile rows across all six themes, widths 360/390/640/1440 px, and standard, wrapped-telemetry, conditional-tile, hidden-section, diagnostics-open and offline states. It asserts zero wrapper/section outer padding and margins, zero hidden space around the frame, and equality of diagram → first row → second row → third row; at 1440 px a supported two-column compact layout renders the additional rows needed for the C measurement.

## [3.8.19] — 2027-01-01

**Diagram-to-tile gap now matches the shared tile row gap**

### Fixed

- **Removed the extra 6 px below the unit diagram.** `.wa3-diagram` kept `padding-bottom: calc(6px * var(--halcyon-pad, 1))` inside the diagram section, so the visible `.wa3-diagram-frame` sat 14 px above the first telemetry row: 6 px of wrapper padding plus the 8 px `.wa3-content` gap from `--wa3-tile-gap-y`. The wrapper now has zero bottom padding and the parent grid owns the whole gap, giving the same 8 px as between tile rows. With configured `gap_x`/`gap_y: 12/12` the visual gap changes from 18 px to 12 px.
- **Measured across widths and themes.** Real Chromium DOM-edge measurements at 360, 390, 640 and 1440 px on Halcyon Modern Dark/Light and default HA light/dark confirm diagram frame to first tile row equals the tile row gap. The diagram frame dimensions, top padding, tile dimensions, all other section gaps, typography, colours, radii, icons, internal tile padding and integration/control logic remain unchanged.
- **Regression coverage.** Added browser assertions for zero diagram-wrapper bottom padding, zero hidden space below the frame, no telemetry top padding/margin, and equality of the diagram-to-first-row gap with actual first-to-second row gaps (including a rendered three-column configuration at 1440 px where the default grids occupy one row).

## [3.8.18] — 2027-01-01

**One shared tile-gap architecture across all WANAS tile groups**

### Fixed

- **Configured tile gaps now apply to the whole card, not only function tiles.** Version 3.8.17 used a separate `--wa3-layout-gap` token for most containers while `function_tiles.layout.gap_x`/`gap_y` still overrode only `.wa3-status-grid`. With a real configuration such as `gap_x: 12` / `gap_y: 12`, function tiles used 12 px while telemetry, custom, settings, extra-sensor and diagnostic grids used 8 px, and top-level group transitions stayed at 8 px. The existing `--wa3-tile-gap-x`/`--wa3-tile-gap-y` tokens are now set once on `.wa3-card` from the normalised `function_tiles.layout` values; default `8`/`8` remains `calc(8px * var(--halcyon-gap, 1))`, while explicit values (for example `12/12` or `14/10`) are preserved and inherited by every grid.
- **Container `gap` replaces collapsing child margins and extra padding.** Added the `.wa3-content` grid that owns the vertical gap between the top row and every main block (banners, errors, diagram, telemetry, function tiles, extra sensors, schedule/settings, custom tiles and diagnostics). Sections and their bodies are flex columns using the same vertical gap, all tile grids use `row-gap: gap_y` and `column-gap: gap_x`, and child margins/paddings were removed from sections, banners, schedule messages, settings notes and diagnostic panels/groups/rows. This eliminates double spacing such as the former diagnostic group `margin-top` + `padding-top` pair and mixed 8/10/12/16 px transitions.
- **Compatibility and hierarchy.** `.wa3-card` keeps the 12 px header-to-pills hierarchy and the 8–6 px dot/pill internals unchanged. `SCHEMA_VERSION = 4`, the public elements, the connected status pill from 3.8.17, tile dimensions, typography, colours, radii, internal tile padding and all integration/control logic remain unchanged; no backend, Modbus, entity, service or configuration change is included.

## [3.8.17] — 2027-01-01

**Unified tile spacing and neutral connected status pill**

### Fixed

- **One spacing token for every tile grid and card section.** Added `--wa3-layout-gap: calc(8px * var(--halcyon-gap, 1))` on the card and wired telemetry, function, settings, custom, extra-sensor/error grids, diagnostic groups, section heads/bodies and top-level card sections to it. This removes the old mixed gaps: the telemetry `clamp(8px, 2.2cqw, 12px)` gap, the custom grid's `8px`/`6px` mismatch, extra-chip gaps of `6px`/`10px`, the `12px` telemetry bottom margin, the `10px` diagnostics margin, the `16px` schedule/settings head margins and the separate `10px`/`8px` section-head/body paddings. Adjacent tiles and sections now use predictable, equal horizontal and vertical gaps in standard HA light/dark and Halcyon themes, without changing tile dimensions, typography, colours or radii.
- **Connected status pill matches the Power Outages pattern.** When the device is connected, the pill keeps the normal neutral surface, muted text colour and body font weight used by the other top pills; only the small status dot is green. Removed the full green background and green text override while keeping the existing 28px pill, padding, radius, 4-6px dot and dot-to-text gap. Offline, unavailable, unknown and missing states keep their existing messages, error colour dot/text and connection logic unchanged.

### Compatibility

- Card version: `3.8.17`.
- No changes to `SCHEMA_VERSION = 4`, public custom elements/API, backend/integration, Modbus, entities, services, ventilation control, schedule logic or settings persistence.

## [3.8.16] — 2026-12-30

**Independent-operation verification, focused tests and documentation**

### Changed

- Audited the optional Halcyon visual layer without changing the card's UI behaviour: all inherited `--halcyon-*` and `--hx-g` uses remain optional CSS variables with Home Assistant/native fallbacks. Added explicit browser verification in standard Home Assistant light/dark with no Halcyon properties, elements or scripts loaded, at 280, 390 and 610 px for the main view, telemetry, tiles, schedule, settings, diagnostics, modals and interactions.
- Replaced the oversized assertion suites with focused regressions: Node tests went from 1332 to 65 assertions, and the primary Chromium browser suite from 10285 to 919 assertions. The browser suite now covers core functional journeys plus standard HA and representative Halcyon Modern, Minimal and Tactile profiles (light/dark) at 280, 390 and 610 px. It checks visibility, readability/contrast, meaningful collisions, clipping and overflow instead of exact cross-platform font metrics or every CSS property.
- Reduced the real-theme test snapshot from 21 variants to the six selected Modern/Minimal/Tactile modes, removed unused graphic-upload fixtures and old theme/native-component mocks, and replaced the custom Marionette runner with Playwright.
- Simplified GitHub Actions to one minimal CI workflow: checkout, `npm ci`, build and package validation. Removed browser/Firefox jobs and the separate Marketplace workflow; the existing tag-driven GitHub Release workflow is unchanged. A test-only `requirements-test.txt` remains available for optional local browser checks; the published card has no runtime dependencies.

### Compatibility

- Card version: `3.8.16`.
- No changes to card functionality, `SCHEMA_VERSION = 4`, public custom elements/API, backend/integration, Modbus, entities, services, controls, schedule logic or settings persistence. Standard Home Assistant requires no Halcyon installation.

### Documentation

- Rewrote the English README around what the card is, explicit requirements (including that Halcyon is optional), Marketplace/HACS/manual installation and updating, supported configuration, compatibility boundaries, troubleshooting and the focused test workflow. No `README.pl.md` exists.

## [3.8.15] — 2026-12-30

**Visual architecture and Halcyon compatibility**

### Changed

- Integrates the card's visual layer with Halcyon v1.15.2 through inherited CSS roles and tokens for typography, surfaces, geometry and active states. Halcyon is neither imported nor detected at runtime; standard Home Assistant tokens and native fallbacks remain in use when it is absent. No runtime dependency was added.
- Organizes typography and visual hierarchy with real Halcyon numeric tokens and weight shifts: large readings follow `number-font → display font` and `number-weight → 600 + --halcyon-weight-shift`, while compact tiles follow `number-font → num-font → body font` and `number-weight → num-weight → 650 + --halcyon-weight-shift`. Reading and unit sizes, line heights, tracking, unavailable states, titles, section headings, status pills and metadata now use consistent semantic roles instead of universal fixed weights or ad-hoc overrides.
- Scales geometry, spacing and corner radii with `--halcyon-pad`, `--halcyon-gap`, `--halcyon-round`, `--halcyon-circle`, `--halcyon-pill` and `--halcyon-zoom`. Cards, tiles, panels, controls and active states consume semantic surface, text, accent, line, shadow and `on` / `on-ink` / `on-shadow` roles; neutral components no longer use decorative accent tints, and the `--hx-g` sheen is limited to matching active states.
- Uses local inline-size containers and natural content flow instead of viewport-driven compensations. The named `wa3-card` container switches compact readings from `19 px` to `17 px` at `520 px`; telemetry uses a content-driven `auto-fit` minimum; metadata keeps dates and times intact and wraps the pair together; tiles and schedule days/periods reflow without ellipsis, word splitting or value–gauge collisions.
- Keeps the existing diagram responsiveness and functional UI, including header navigation, settings, schedule, diagnostics and modals. Request/response behaviour and public card interfaces are unchanged.

### Compatibility

- No changes to the micpub backend/integration, Modbus communication, entities, services, controls, fan/device logic, schedule logic or settings persistence.
- Configuration schema remains `SCHEMA_VERSION = 4`; existing configuration and public card API remain compatible.
- Halcyon remains optional. Without the theme the card uses standard Home Assistant fallbacks. No production HAOS deployment is part of this release.

### Tests

- Added the test-only snapshot of Halcyon v1.15.2 (`961c90edac31cedf4b092dc1ff33e53cfea7b8a5`) with all 11 profiles and 21 profile/mode variants; it contains token values, not Halcyon runtime code.
- Browser regressions verify computed native roles for every variant across container widths `240, 280, 320, 360, 390, 480, 610, 768` and `900 px`, plus continuous width changes without reload, custom tokens and fonts, large/fallback fonts, standard HA light/dark, geometry, wrapping, overflow and functional interactions.
- `npm run check`: 1332 Node assertions PASS. `npm run test:browser`: 10285 assertions PASS in 40 groups; no JavaScript/console errors, service calls, WebSocket calls or network attempts.

## [3.8.14] — 2026-12-29

**Adjust metric value left inset**

### Changed

- Increased only the value text's left inset in the six default small function tiles. `.wa3-tile-copy` now adds `padding-left: 3px` on top of the tile's existing `1px` border and `8px` left padding, placing every value exactly at **12 px from the tile's outer left edge**, matching the measured PowerWalker UPS value inset.
- In narrow responsive tiles, where the value container reclaims part of the tile's horizontal padding, the copy inset grows by half of that reclaimed width. The value therefore stays exactly **12 px** from the tile's outer left edge at every width while the icon, name, tile padding and outer dimensions remain unchanged.
- The value remains in the lower row under the icon/header and starts well to the left of the name. Values and units, typography, colors, theme tokens, fallbacks, icons/discs, tile dimensions, grid gaps, wrapping and interactions are unchanged. The value box's right edge stays where it was in 3.8.13; only its left inset and content width change by the added 3 px.

### Compatibility

- Card version: `3.8.14`.
- Configuration schema version: `4` (unchanged).
- No changes to the micpub integration, backend, entities, services, Modbus communication, schedules, controls or device state. No production HAOS deployment.
- Halcyon remains optional; no theme detection, token reading, mapping or fallback logic was modified.

### Tests

- Added G38 browser regression checks measuring the actual bounding-box X of the `.wa3-tile-value` relative to its tile's left edge for all six tiles at desktop 610 px and mobile 390 px: each must be exactly 12 px, with no horizontal overflow and unchanged lower-row Y alignment. Updated G8/G28/G35/G37 geometry expectations and Node CSS assertions; all typography, theme, wrapping and appearance regressions remain covered.

## [3.8.13] — 2026-12-29

**Match UPS tile content alignment**

### Changed

- Rebuilt the default small function-tile structure to mirror the actual PowerWalker UPS metric tile: `.wa3-tile-head` now groups the existing `40 px` icon disc and the name in the top row, while `.wa3-tile-copy` holds only the value (and optional helper) in the lower row. The button is a vertical flex column with `align-items: flex-start`, `justify-content: space-between` and an `8 px` gap; the header is a wrapping flex row with `column-gap: 7px`.
- The value now begins at the tile's inner left edge directly below the header — underneath the icon — instead of below the name to the right of the icon. On desktop the value and icon share the same left coordinate, while the name sits `7 px` to the right of the icon.
- Replaced arbitrary word splitting with natural wrapping only between words: removed `overflow-wrap: anywhere` from tile names and set `overflow-wrap: normal`, `word-break: normal`, `hyphens: manual` and `text-overflow: clip`. The name flex item keeps its `min-content` width. **Nagrzewnica pierwotna** wraps in full at the space into up to two lines, and **Antyzamarzanie** remains one complete word beside the icon on mobile instead of breaking into `Antyzamarzan` / `ie`.
- Added narrow-tile container rules that temporarily reclaim the tile's existing horizontal padding and smoothly reduce the icon–name gap only when the tile is too narrow for a `14 px` word beside the `40 px` icon. If a font still cannot fit, the complete word moves to the next header line as a unit; it is never split inside a word.
- Preserved the exact 3.8.12 UPS typography (label `14 px`, medium weight with theme shift, `1.25` line-height; fluid value formula, bold numeric weight, `1.05` line-height and `-0.02em`; `14 px` semibold unit), colors, values, units, icon sizes (`18 px` icon in a `40 px` disc), backgrounds, radii, tile gaps, grid and interactions. Explicit legacy `icon_position: top` / `end` configurations keep their previous DOM and layout behaviour.

### Compatibility

- Card version: `3.8.13`.
- Configuration schema version: `4` (unchanged).
- Custom element, configuration keys and public API: unchanged.
- Theme integration, token resolution and fallbacks: unchanged; no dependency on Halcyon or on the UPS card. The default HA themes and Halcyon Modern/Tactile work at desktop and mobile widths.
- No changes to the micpub WANAS integration, backend, entities, services, Modbus communication, schedules, controls, values or device state. No production HAOS deployment.

### Tests

- Added G37 Node and Firefox regression coverage for the UPS DOM structure (`head` grouping icon + name, `copy` below holding only the value), vertical tile flex rules, header row alignment, value left alignment with the icon rather than the name, absence of collisions/overflow and natural full-word presentation of **Antyzamarzanie** and **Nagrzewnica pierwotna** across desktop/mobile widths, default HA themes and Halcyon profiles. Existing typography, theme, value/unit, interaction and legacy-appearance tests remain in place.

## [3.8.12] — 2026-12-29

**Match UPS tile typography precisely**

### Changed

- Matched the six compact function tiles to the actual PowerWalker UPS card implementation rather than a scaled approximation. Labels use the existing `--ha-font-size-m` / `14 px` token, medium weight plus the theme weight shift, `1.25` line-height, normal label letter-spacing, the label font and the muted text token.
- Applied the UPS value mechanism to numeric readings: `clamp(calc(var(--wa3-fs-xl) * 0.95), 11cqw, calc(var(--wa3-fs-xl) * 1.4))` inside the tile's inline-size container, numeric/heading font, bold weight plus the theme weight shift, `1.05` line-height, `-0.02em` numeric letter-spacing, tabular numerals and the primary text token. Numeric values and their units are rendered as separate number/unit spans; units keep the muted label font, `14 px`, semibold weight plus the theme weight shift and `1.1` line-height. The rendered text, units, model values and formatting remain unchanged.
- Removed ellipsis truncation from tile names. Names now wrap with `overflow-wrap: anywhere` to at most two full lines (`1.25` line-height), so **Nagrzewnica pierwotna** and every other function name remain fully readable without overlapping the icon or value.
- Updated the built-in default `function_tiles.appearance` to `14 px` labels and `19 px` values. Exact built-in 3.8.11, 3.8.10 and older default blocks are migrated in memory to the 3.8.12 defaults without rewriting saved YAML; custom appearance overrides remain respected.
- Kept the two main telemetry tiles borderless and shadowless, and preserved icon sizes (`18 px`), icon discs (`40 px`), icon colors, backgrounds, horizontal tile layout, spacing, radii, the 2 × 3 grid, values, states and interactions.

### Compatibility

- Card version: `3.8.12`.
- Configuration schema version: `4` (unchanged).
- Custom element name and card YAML contract: unchanged.
- The card remains independent of Halcyon: the existing theme-aware token layer is reused without new theme detection, token-resolution logic, fallbacks or dependencies. With Halcyon installed its typography/color tokens participate; with standard Home Assistant themes or no Halcyon tokens the card uses its existing fallbacks and remains fully functional.
- No changes to the micpub WANAS integration, backend, entities, services, Modbus communication, schedules, controls or device state. No production HAOS deployment.

### Tests

- Added and updated Node and Firefox coverage for the literal UPS typography mechanism and tokens, number/unit structure, full two-line names without truncation or collisions, overflow-free desktop/mobile layouts, themes with and without Halcyon, built-in appearance migration, unchanged main tiles/icons/values and regression checks across the rest of the card.

## [3.8.11] — 2026-12-29

**Align ventilation tiles with the UPS visual hierarchy**

### Changed

- Removed the border and tile box-shadow from the two main telemetry tiles (**Sprawność odzysku** and **ΔT**) so they integrate with the card surface like the UPS reference tiles. Their shared `surface-2` background, radius, dimensions, gauge, value, unit, chart and interactions are unchanged.
- Corrected the typography hierarchy of the six compact function tiles to match the UPS metric tiles: the label is now the smaller, muted description (`12 px`, medium weight, secondary/muted text token) and the value is the larger, prominent reading (`16 px`, bold numeric weight, primary text token, tabular numerals). Default size relationships use the existing `--ha-font-size-m` scaling and do not increase the compact tile height.
- Corrected the semantic token assignment on `.wa3-tile-name` / `.wa3-tile-value`: names use `--halcyon-muted` with the existing `--secondary-text-color` fallback; values use `--halcyon-text` with the existing `--primary-text-color` fallback. Active/status tile colors, icon discs, icon sizes, backgrounds, units, values and grid layout remain unchanged.
- Exact built-in default `function_tiles.appearance` blocks from 3.8.10 are migrated in memory to the new 12/16 px hierarchy without rewriting saved YAML; custom appearance values continue to be respected.

### Compatibility

- Card version: `3.8.11`.
- Configuration schema version: `4` (unchanged).
- Custom element name and card YAML contract: unchanged.
- Works with standard Home Assistant themes without Halcyon and with the existing Halcyon token layer; no new theme detection, token resolution, fallback mechanism or dependency was introduced.
- No changes to the micpub WANAS integration, backend, entities, services, Modbus communication, schedules, controls or device state. No production HAOS deployment.

### Tests

- Updated Node and Firefox assertions for borderless telemetry, inverted semantic typography, default size migration, all theme profiles (with and without Halcyon), 2 × 3 grid, unchanged icons/values and narrow/desktop overflow-free layout.

## [3.8.10] — 2026-12-29

**Reorganize the diagnostics panel layout**

### Changed

- Rebuilt the read-only diagnostics presentation into six ordered sections: device information, communication and connection, software versions, entity validation and availability, warnings and integration limitations, and a final diagnostics summary.
- Changed every diagnostic row from a two-column key/value grid to a stacked layout with an uppercase label above its value. Long values, identifiers and `entity_id`s wrap within the panel on mobile and desktop widths without horizontal overflow.
- Split communication details into separate readable rows: **Ostatni błąd połączenia** and **Liczba ponownych prób połączenia**. The aggregate **Szczegóły połączenia** row and raw `last_error` / `reconnect_attempts` labels were removed; backend error codes/messages are shown unchanged and reconnect attempts are presented as an integer.
- Added a software-version section showing the card version from `VERSION` and the WANAS integration version. Home Assistant's presentation registries and the current micpub integration expose no reliable integration-version value, so the card intentionally shows **Niedostępna** instead of guessing or deriving it from the card version or device firmware.
- Replaced repeated detail-label prefixes with clean per-entity entries. All twelve optional external sensors are listed under **Opcjonalne encje bez wartości**, using the sensor name as the label and `state · entity_id` as the value. Missing, unavailable, unknown and stale detail rows follow the same pattern.
- Presented integration limitations as three named items with descriptions, and replaced the old conditional no-issues row with a dynamic final summary covering communication state, required-entity availability and active errors or warnings. The healthy summary text is shown only when no problem exists.
- Preserved the existing status-tone semantics and theme tokens, including green for `ok` and the warning token for `warn`, plus the 3.8.8/3.8.9 freshness, heartbeat, optional-entity, mapping and configuration diagnostics.

### Compatibility

- Card version: `3.8.10`.
- Configuration schema version: `4` (unchanged, compatible with existing YAML, explicit `entities` overrides, `null` disables, legacy keys, device selection and mapping precedence).
- Custom element name: `wanas-adaptive-v3-card` (unchanged).
- No changes to the micpub WANAS integration, backend, entities, services, Modbus registers, device communication, controls or schedule logic. Diagnostics remains read-only and calls no services or writes to the unit.

### Tests

- Updated Node and Firefox diagnostics coverage for the six-section model, stacked label/value geometry, readable communication rows, version fallback, all twelve optional entity entries, named limitations, dynamic summary variants, theme/status colors, long-ID wrapping and unchanged behavior of mapping, controls, schedule and services.

## [3.8.9] — 2026-12-29

**Fix entity mapping from the Home Assistant registry**

### Fixed

- Entity roles are now resolved from Home Assistant's presentation entity registry (`hass.entities`) using `platform: wanas`, the selected device registry ID and the integration's `translation_key`. The resulting `entity_id` is always the actual identifier stored by Home Assistant, including renamed and non-standard IDs.
- Removed the invalid attempt to read `unique_id` from `hass.entities` (that field is intentionally absent from HA's display registry) and removed all 69 hardcoded fallback entity identifiers.
- Removed automatic ID guessing from `hass.states`: a role absent from the selected device's registry is reported as `MISSING` even when a state still exists under a historical entity ID.
- Device selection now mixes no entities between units: an automatic match is used only for a single WANAS device, and multiple devices require an explicit `device`.
- Fixed diagnostics that previously presented the normalized integration device identifier as a serial number. The serial row now only uses `serial_number` supplied by Home Assistant.
- Replaced the fallback-mapping counter and notice with real mapping counters: roles resolved from the HA registry, explicit YAML overrides, roles intentionally disabled with YAML `null`, unmapped roles, available required entities and optional entities without values.

### Changed

- Preserved the YAML contract (`schema_version: 4`): explicit `config.entities` mappings take precedence over registry matches, legacy `ext_*` keys remain supported, `null`/empty disables a role, and an override pointing to a missing entity is reported as `MISSING`.
- Preserved the 3.8.8 diagnostic classification: reliable `device_time` heartbeat, no false `STALE` for stable values, separate `OK`/`OPTIONAL`/`MISSING`/`UNKNOWN`/`UNAVAILABLE` states and correct handling of the twelve optional external sensor roles.

### Tests

- Updated Node and Firefox fixtures to the real display-registry contract without `unique_id`. Added regression coverage for registry mapping, all entity IDs renamed, missing registry entries, platform/device/translation-key isolation, multiple WANAS devices, YAML overrides and `null`, switch/number/time/schedule service targets, diagnostic counters, themes and responsiveness.

### Compatibility

- Card version: `3.8.9`.
- Configuration schema version: `4` (unchanged, compatible with 3.8.8 and earlier supported configurations).
- Custom element name: `wanas-adaptive-v3-card` (unchanged).
- No changes to the micpub WANAS integration, backend, entities, services, Modbus registers, device communication, controls or schedule logic.

## [3.8.8] — 2026-12-29

**Fix diagnostic freshness classification and optional sensor handling**

### Fixed

- Removed the universal `last_updated` age check that marked 54 stable WANAS entities as stale after 15 minutes even while communication was healthy. A stable value is no longer treated as stale merely because it has not changed.
- Diagnostics now uses one explicit classification model: `OK`, `UNKNOWN`, `UNAVAILABLE`, `MISSING`, `OPTIONAL`, `STALE`, `COMMUNICATION ERROR` and `UNSUPPORTED`.
- The twelve optional external sensor roles (`group: extra`) are explicitly marked as optional. A missing, unavailable or `unknown` optional sensor is classified as `OPTIONAL` and is no longer counted as a required readout failure or a warning alarm; required entities without a value remain separately reported as `UNKNOWN`, `UNAVAILABLE` or `MISSING`.
- Communication status is evaluated from `connection_status`, including `last_error` and `reconnect_attempts`. `COMMUNICATION ERROR` is reported only for confirmed connection loss or explicit connection error attributes; missing, unknown or unavailable connection state is classified separately and is not automatically treated as a communication error.
- `STALE` now requires a reliable freshness signal: the existing `device_time` minute heartbeat with confirmed `OK` communication. When the heartbeat stops advancing beyond `diagnostics.stale_after_minutes`, only the heartbeat freshness is classified as `STALE`; stable sensor values are not marked stale. If no reliable heartbeat or timestamp is available, diagnostics does not infer `STALE`.

### Changed

- The read-only diagnostic panel now shows the communication classification, heartbeat state, connection error details (`last_error`, `reconnect_attempts`), required readout count, and a separate `OPTIONAL` count. Optional entities are listed as informational rows; the existing grouped label/value panel, Halcyon theme tokens, responsive wrapping, collapsed-by-default disclosure and independent open state are preserved.
- The existing `diagnostics.stale_after_minutes` option (default `15`) remains supported and now controls the heartbeat freshness threshold; no configuration schema change is required.

### Tests

- Added Node and Firefox regression coverage for stable old values with healthy communication, valid heartbeat, optional `unknown` and missing optional entities, required `UNKNOWN`/`UNAVAILABLE`/`MISSING`, confirmed communication loss, stale heartbeat, unavailable freshness data, deterministic updates and existing diagnostic panel behavior.

### Compatibility

- Card version: `3.8.8`.
- Configuration schema version: `4` (unchanged, compatible with 3.8.7 and earlier configurations).
- Custom element name: `wanas-adaptive-v3-card` (unchanged).
- No changes to WANAS integration, entities, services, Modbus registers, device communication, controls, schedule or other card sections.

## [3.8.7] — 2026-12-29

### Fixed

- Rebuilt the **Diagnostyka** presentation to follow the PowerWalker UPS Card diagnostic panel model while keeping the WANAS `mdi:stethoscope` header icon.
- Replaced the diagnostic tile grid and separate notice cards with one shared rounded diagnostic panel containing grouped, read-only `label/value` rows.
- Restored clear information hierarchy: secondary labels on the left, stronger values on the right, group headings and subtle separators between groups.
- Improved readability and responsiveness: long labels and values wrap in full without ellipsis or horizontal scrolling, including on narrow cards.
- Preserved the collapsed-by-default native disclosure, rotating chevron, independent open state and all existing diagnostic data, severity semantics and read-only behavior.

### Compatibility

- Card version: `3.8.7`.
- Configuration schema version: `4` (unchanged, compatible with 3.8.6 configurations).
- Custom element name: `wanas-adaptive-v3-card` (unchanged).
- No changes to WANAS integration, entities, services, Modbus registers or device communication.

## [3.8.6] — 2026-12-29

### Added

- Full-width **Diagnostyka** disclosure at the bottom of the card, modeled on the PowerWalker UPS Card diagnostic pattern: `mdi:stethoscope` icon well, title and rotating chevron.
- Grouped diagnostic tiles for device metadata, communication and readouts, and configuration messages: device registry information, connection and integration status, readout counts, missing/unavailable/unknown/stale entities, stale threshold, active errors, configuration warnings/errors, validation, integration limitations and fallback mapping.
- Severity-styled diagnostic notices (`danger`, `warn`, `ok`, `info`) with labels and helper details for device errors, configuration issues, connection state and entity-level problems.

### Changed

- Diagnostics is collapsed by default, expands and collapses through a native disclosure, remembers its open state during data updates, and remains independent of the Settings and Schedule header pills.
- Theme-aware styling uses Halcyon tokens with standard Home Assistant fallbacks; responsive tile layout switches from two columns to one column on very narrow cards.
- Smooth reveal and chevron transitions respect reduced-motion preferences.
- Added Node and Firefox regression coverage for the diagnostics section.

### Compatibility

- Card version: `3.8.6`.
- Configuration schema version: `4` (unchanged, compatible with 3.8.5 configurations).
- Custom element name: `wanas-adaptive-v3-card` (unchanged).
- Diagnostics remains read-only and uses existing WANAS entities and Home Assistant data; it does not add services, Modbus registers or device writes.

## [3.8.5] — 2026-12-29

Initial public release of WANAS Adaptive Card.

### Added

- Standalone, dependency-free Lovelace card and visual configuration editor for WANAS ventilation units with the original WANAS Home Assistant integration.
- Main ventilation view with diagram, telemetry, heat-recovery efficiency, ΔT history, function tiles and diagnostics.
- Header navigation pills for Cooling, Fireplace, Schedule and Settings, with shared active-state styling.
- Weekly schedule editor with automatic saving through the existing WANAS integration service.
- Settings tiles and vertical sliders for fan speeds, temperatures and operating modes, with automatic saving through existing Home Assistant services.
- Theme-aware styling with optional Halcyon theme tokens and standard Home Assistant fallbacks.
- English user documentation, Marketplace/HACS manifest, release workflow, tests and screenshots.

### Compatibility

- Card version: `3.8.5`.
- Configuration schema version: `4` (earlier schema versions are migrated in memory by the editor).
- Custom element name: `wanas-adaptive-v3-card`.
- Requires the original WANAS Home Assistant integration for device communication and entities.
- No runtime npm dependencies and no direct device or Modbus access.
