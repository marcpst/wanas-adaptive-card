# Changelog

All notable changes to WANAS Adaptive Card are documented here.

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
