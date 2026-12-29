# Changelog

All notable changes to WANAS Adaptive Card are documented here.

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
